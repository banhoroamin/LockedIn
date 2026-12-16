// Lectures pour les pages Défis.
// La visibilité d'un défi est décidée par la RLS (client utilisateur). Une fois le défi
// visible, ses chiffres (sessions comptées, cartes des participants) sont lus avec le client
// admin : un participant n'est pas forcément ami avec tous les autres.
import "server-only";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getUserCards } from "@/lib/friends/queries";
import type { UserCard } from "@/lib/actions/friends";
import {
  challengePhase,
  participantProgress,
  rankProgress,
  sessionEligible,
  teamTotal,
  type ChallengeDef,
} from "@/lib/domain/challenges";
import { loadContributions } from "./server";
import type { Database } from "@/types/supabase";

export type ChallengeRow = Database["public"]["Tables"]["challenges"]["Row"];
export type ParticipantRow = Database["public"]["Tables"]["challenge_participants"]["Row"];

export type ChallengeSummary = ChallengeRow & {
  myStatus: ParticipantRow["status"] | null;
  joinedCount: number;
  pot: number;
  invitedBy: UserCard | null;
};

/** Mes défis (invité, inscrit) + défis publics de mes amis que je n'ai pas rejoints. */
export async function getChallengeList(userId: string): Promise<ChallengeSummary[]> {
  const supabase = await createClient();
  // La RLS ne renvoie que les défis visibles : les miens, et les publics de mes amis.
  const [{ data: challenges }, { data: mine }] = await Promise.all([
    supabase.from("challenges").select("*").order("ends_at", { ascending: true }).limit(200),
    supabase.from("challenge_participants").select("challenge_id, status, invited_by").eq("user_id", userId),
  ]);
  const list = challenges ?? [];
  if (list.length === 0) return [];
  const { data: joined } = await supabase
    .from("challenge_participants")
    .select("challenge_id, stake_paid")
    .in("challenge_id", list.map((c) => c.id))
    .eq("status", "joined");
  const myRows = new Map((mine ?? []).map((m) => [m.challenge_id, m]));
  const inviters = await getUserCards(
    [...new Set((mine ?? []).map((m) => m.invited_by).filter((id): id is string => Boolean(id)))],
  );

  return list.map((c) => {
    const parts = (joined ?? []).filter((p) => p.challenge_id === c.id);
    const my = myRows.get(c.id);
    return {
      ...c,
      myStatus: my?.status ?? null,
      joinedCount: parts.length,
      pot: parts.reduce((a, p) => a + p.stake_paid, 0),
      invitedBy: my?.invited_by ? (inviters.get(my.invited_by) ?? null) : null,
    };
  });
}

export async function getChallengeByCode(code: string) {
  const admin = createAdminClient();
  const { data } = await admin
    .from("challenges")
    .select("id, name, type, target_seconds, starts_at, ends_at, timezone, stake, status, creator_id")
    .eq("join_code", code)
    .maybeSingle();
  return data;
}

/** Tout ce qu'il faut pour la page d'un défi (ou null s'il n'est pas visible). */
export async function getChallengeDetail(id: string, viewerId: string, nowMs: number) {
  const supabase = await createClient();
  const { data: challenge } = await supabase.from("challenges").select("*").eq("id", id).maybeSingle();
  if (!challenge) return null;

  const admin = createAdminClient();
  const [{ data: parts }, contributions, { data: messages }, { data: sessionRows }] = await Promise.all([
    admin.from("challenge_participants").select("*").eq("challenge_id", id),
    loadContributions(admin, id),
    // chat : lu sous RLS (seuls les participants le voient)
    supabase
      .from("challenge_messages")
      .select("id, user_id, body, created_at, deleted_at")
      .eq("challenge_id", id)
      .order("created_at", { ascending: true })
      .limit(200),
    admin
      .from("challenge_sessions")
      .select("user_id, session:sessions(id, started_at, focus_seconds, note, activity:activities(name, emoji, color))")
      .eq("challenge_id", id)
      .order("created_at", { ascending: false })
      .limit(30),
  ]);
  const participants = parts ?? [];
  const cards = await getUserCards([
    ...new Set([...participants.map((p) => p.user_id), challenge.creator_id, ...(messages ?? []).map((m) => m.user_id)]),
  ]);

  const joined = participants.filter((p) => p.status === "joined");
  const def = challenge as ChallengeDef;
  const ranked = rankProgress(def, participantProgress(def, joined.map((p) => p.user_id), contributions, nowMs));
  const me = participants.find((p) => p.user_id === viewerId) ?? null;

  return {
    challenge,
    phase: challenge.status === "active" ? challengePhase(challenge, nowMs) : ("ended" as const),
    me,
    isCreator: challenge.creator_id === viewerId,
    cards,
    ranked: ranked.map((r) => ({ ...r, participant: joined.find((p) => p.user_id === r.userId)! })),
    invited: participants.filter((p) => p.status === "invited"),
    team: teamTotal(ranked),
    pot: joined.reduce((a, p) => a + p.stake_paid, 0),
    messages: messages ?? [],
    sessions: (sessionRows ?? []).filter((r) => r.session).map((r) => ({ userId: r.user_id, ...r.session! })),
  };
}

/** Récapitulatif : défis actifs compatibles avec la session, et ceux où elle est comptée. */
export async function getRecapChallenges(sessionId: string, userId: string) {
  const admin = createAdminClient();
  const [{ data: session }, { data: rows }, { data: counted }] = await Promise.all([
    admin
      .from("sessions")
      .select("is_manual, status, started_at, activity:activities(category)")
      .eq("id", sessionId)
      .maybeSingle(),
    admin
      .from("challenge_participants")
      .select("challenge:challenges(id, name, type, starts_at, ends_at, categories, status)")
      .eq("user_id", userId)
      .eq("status", "joined"),
    admin.from("challenge_sessions").select("challenge_id").eq("session_id", sessionId),
  ]);
  if (!session) return [];
  const countedIds = new Set((counted ?? []).map((c) => c.challenge_id));
  return (rows ?? [])
    .map((r) => r.challenge)
    .filter((c): c is NonNullable<typeof c> => Boolean(c))
    // un défi déjà clôturé (ex. course gagnée grâce à cette session) reste affiché s'il la compte
    .filter((c) => (c.status === "active" || countedIds.has(c.id)) &&
      sessionEligible(c, { ...session, category: session.activity?.category ?? null }))
    .map((c) => ({ id: c.id, name: c.name, type: c.type, active: c.status === "active", counted: countedIds.has(c.id) }));
}

/** Nombre de défis en cours (carte de l'accueil). */
export async function countActiveChallenges(userId: string): Promise<number> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("challenge_participants")
    .select("challenge_id, challenge:challenges!inner(status)")
    .eq("user_id", userId)
    .eq("status", "joined")
    .eq("challenge.status", "active")
    .limit(50);
  return data?.length ?? 0;
}
