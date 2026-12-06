// Lectures pour les pages Amis, fil d'activité et profils.
// - Les sessions, activités et réactions sont lues avec le client « utilisateur » (RLS).
// - sessions ↔ profiles a deux liens (user_id, et via reactions) : on précise
//   « profiles!sessions_user_id_fkey » pour dire lequel suivre.
// - Les cartes des personnes avec qui j'ai une demande en cours sont lues avec le client
//   admin : tant qu'on n'est pas amis, leur profil m'est invisible par la RLS. On ne
//   renvoie alors que le strict minimum (pseudo, nom, avatar).
import "server-only";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { otherUserId, splitFriendships } from "@/lib/domain/friends";
import type { Pause, Segment, TimerState } from "@/lib/domain/timer";
import type { FriendshipRow } from "@/types/database";
import type { UserCard } from "@/lib/actions/friends";
import type { ActivityLite } from "@/lib/sessions/types";

const CARD_COLUMNS = "id, handle, display_name, avatar_url, avatar_color, title, avatar_frame";

export type FriendLink = FriendshipRow & { other: UserCard };

/** Mes amis, demandes reçues et envoyées, avec la carte de l'autre personne. */
export async function getFriendships(me: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("friendships")
    .select("*")
    .or(`requester_id.eq.${me},addressee_id.eq.${me}`)
    .order("created_at", { ascending: false });
  const rows = data ?? [];
  const cards = await getUserCards(rows.map((f) => otherUserId(f, me)));
  const withCards: FriendLink[] = rows
    .filter((f) => cards.has(otherUserId(f, me)))
    .map((f) => ({ ...f, other: cards.get(otherUserId(f, me))! }));
  const split = splitFriendships(withCards, me);
  split.friends.sort((a, b) => a.other.display_name.localeCompare(b.other.display_name, "fr"));
  return split;
}

/** Ma ligne `friendships` avec une personne donnée (ou null). */
export async function getFriendshipWith(me: string, other: string): Promise<FriendshipRow | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("friendships")
    .select("*")
    .or(`and(requester_id.eq.${me},addressee_id.eq.${other}),and(requester_id.eq.${other},addressee_id.eq.${me})`)
    .maybeSingle();
  return data;
}

/** Identifiants de mes amis (demandes acceptées). */
export async function getFriendIds(me: string): Promise<string[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("friendships")
    .select("requester_id, addressee_id")
    .eq("status", "accepted")
    .or(`requester_id.eq.${me},addressee_id.eq.${me}`);
  return (data ?? []).map((f) => (f.requester_id === me ? f.addressee_id : f.requester_id));
}

/** Nombre de demandes d'ami reçues en attente (pastille de la barre du bas). */
export async function countIncomingRequests(me: string): Promise<number> {
  // Volontairement PAS `{ count: "exact", head: true }` : les requêtes HEAD de comptage
  // mettaient ~0,9 s à revenir (contre ~0,08 s pour une lecture). On lit les quelques
  // identifiants et on compte nous-mêmes.
  const supabase = await createClient();
  const { data } = await supabase
    .from("friendships")
    .select("id")
    .eq("addressee_id", me)
    .eq("status", "pending")
    .limit(99);
  return data?.length ?? 0;
}

/** Cartes minimales (pseudo, nom, avatar) de membres activés. */
export async function getUserCards(ids: string[]): Promise<Map<string, UserCard>> {
  if (ids.length === 0) return new Map();
  const admin = createAdminClient();
  const { data } = await admin.from("profiles").select(CARD_COLUMNS).in("id", ids).eq("is_activated", true);
  return new Map((data ?? []).map((u) => [u.id, u as UserCard]));
}

/** Carte d'un membre activé à partir de son @handle (ou null). */
export async function getUserCardByHandle(handle: string): Promise<(UserCard & { is_demo: boolean }) | null> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("profiles")
    .select(`${CARD_COLUMNS}, is_demo`)
    .eq("handle", handle)
    .eq("is_activated", true)
    .maybeSingle();
  return (data as (UserCard & { is_demo: boolean }) | null) ?? null;
}

// ─── Statut en direct ────────────────────────────────────────────────────────

export type LiveSession = {
  id: string;
  user: UserCard;
  activity: ActivityLite | null;
  note: string;
  mode: "stopwatch" | "pomodoro";
  state: Pick<TimerState, "status" | "pomodoro_phase" | "segments">;
};

/** Sessions en cours (chrono qui tourne ou en pause) des utilisateurs donnés. */
export async function getLiveSessions(userIds: string[]): Promise<LiveSession[]> {
  if (userIds.length === 0) return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("sessions")
    .select(
      `id, note, mode, status, pomodoro_phase, segments, started_at,
       user:profiles!sessions_user_id_fkey(${CARD_COLUMNS}), activity:activities(id, name, emoji, color)`,
    )
    .in("user_id", userIds)
    .neq("status", "finished")
    .order("started_at", { ascending: true });
  if (error) console.error("getLiveSessions", error);
  return (data ?? [])
    .filter((s) => s.user)
    .map((s) => ({
      id: s.id,
      user: s.user as UserCard,
      activity: s.activity,
      note: s.note,
      mode: s.mode,
      state: {
        status: s.status,
        pomodoro_phase: s.pomodoro_phase as TimerState["pomodoro_phase"],
        segments: s.segments as unknown as Segment[],
      },
    }));
}

// ─── Fil d'activité ──────────────────────────────────────────────────────────

export type FeedItem = {
  id: string;
  user: UserCard;
  activity: ActivityLite | null;
  note: string;
  mode: "stopwatch" | "pomodoro";
  is_manual: boolean;
  started_at: string;
  ended_at: string;
  focus_seconds: number;
  manualPauses: number;
  reactions: { user_id: string; emoji: string }[];
};

export const FEED_PAGE = 30;

/** Sessions terminées des utilisateurs donnés, les plus récentes d'abord. */
export async function getFeed(userIds: string[], limit = FEED_PAGE): Promise<FeedItem[]> {
  if (userIds.length === 0) return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("sessions")
    .select(
      `id, note, mode, is_manual, started_at, ended_at, focus_seconds, pauses,
       user:profiles!sessions_user_id_fkey(${CARD_COLUMNS}), activity:activities(id, name, emoji, color),
       reactions(user_id, emoji)`,
    )
    .in("user_id", userIds)
    .eq("status", "finished")
    .gt("focus_seconds", 0)
    .order("ended_at", { ascending: false })
    .limit(limit);
  if (error) console.error("getFeed", error);
  return (data ?? [])
    .filter((s) => s.user && s.ended_at)
    .map((s) => ({
      id: s.id,
      user: s.user as UserCard,
      activity: s.activity,
      note: s.note,
      mode: s.mode,
      is_manual: s.is_manual,
      started_at: s.started_at,
      ended_at: s.ended_at!,
      focus_seconds: s.focus_seconds,
      manualPauses: (s.pauses as unknown as Pause[]).filter((p) => p.reason === "manual" || p.reason === "strict")
        .length,
      reactions: s.reactions,
    }));
}
