// Progression côté serveur : série, niveau, solde de pièces, badges.
// Les calculs lourds (totaux par jour, chiffres des badges) sont faits par des fonctions SQL ;
// la logique (série, niveaux, quels badges) est dans src/lib/domain/progression.ts.
import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  badgeById,
  computeStreak,
  levelFromMinutes,
  newBadges,
  type BadgeDef,
  type BadgeStats,
  type LevelInfo,
  type Streak,
} from "@/lib/domain/progression";
import { addDays, localDateKey } from "@/lib/domain/time";
import { jokersToUse, STREAK_FREEZE, type Joker } from "@/lib/domain/shop";
import type { Profile } from "@/types/database";

type Client = ReturnType<typeof createAdminClient> | Awaited<ReturnType<typeof createClient>>;
type ProfileLite = Pick<Profile, "id" | "timezone" | "daily_goal_minutes">;

// On remonte au plus 2 ans en arrière pour la série (largement assez, et ≤ 1000 lignes).
const HISTORY_DAYS = 730;

/** Temps de focus par jour local (clé AAAA-MM-JJ → secondes). */
export async function dailyFocus(db: Client, profile: ProfileLite, now: Date): Promise<Map<string, number>> {
  const from = addDays(localDateKey(now, profile.timezone), -HISTORY_DAYS);
  const { data, error } = await db.rpc("focus_days", { p_user: profile.id, p_from: from });
  if (error) throw error;
  return new Map((data ?? []).map((r) => [r.day, Number(r.focus_seconds)]));
}

export async function getStreak(
  db: Client,
  profile: ProfileLite,
  now: Date,
  extra?: { day: string; seconds: number }, // session pas encore enregistrée comme terminée
): Promise<Streak> {
  const [daily, jokers] = await Promise.all([dailyFocus(db, profile, now), streakJokers(profile)]);
  if (extra) daily.set(extra.day, (daily.get(extra.day) ?? 0) + extra.seconds);
  const today = localDateKey(now, profile.timezone);
  const goal = profile.daily_goal_minutes * 60;
  const frozen = new Set(jokers.used);

  // Un jour vient d'être raté et des jokers sont en réserve : on les utilise maintenant.
  const toUse = jokersToUse((d) => (daily.get(d) ?? 0) >= goal, frozen, today, jokers.available);
  if (toUse.length > 0) {
    const admin = createAdminClient();
    for (const j of toUse) {
      // « used_on is null » + index unique (user_id, used_on) : sans risque si deux pages
      // se chargent en même temps (le 2e essai échoue, le jour reste protégé une seule fois).
      const { error } = await admin.from("user_items").update({ used_on: j.day }).eq("id", j.id).is("used_on", null);
      if (!error || error.code === "23505") frozen.add(j.day);
      else console.error(error);
    }
  }
  return computeStreak(daily, today, goal, frozen);
}

/** Jokers de série : jours déjà protégés et jokers en réserve (avec leur jour d'achat). */
async function streakJokers(profile: ProfileLite): Promise<{ used: string[]; available: Joker[] }> {
  const { data, error } = await createAdminClient()
    .from("user_items")
    .select("id, acquired_at, used_on")
    .eq("user_id", profile.id)
    .eq("item_id", STREAK_FREEZE);
  if (error) throw error;
  const rows = data ?? [];
  return {
    used: rows.flatMap((r) => (r.used_on ? [r.used_on] : [])),
    available: rows
      .filter((r) => !r.used_on)
      .map((r) => ({ id: r.id, since: localDateKey(new Date(r.acquired_at), profile.timezone) })),
  };
}

async function badgeStats(db: Client, userId: string) {
  const { data, error } = await db.rpc("badge_stats", { p_user: userId });
  if (error) throw error;
  const r = data?.[0];
  return {
    timedSessions: Number(r?.timed_sessions ?? 0),
    totalTimedSeconds: Number(r?.total_timed_seconds ?? 0),
    maxSessionSeconds: r?.max_session_seconds ?? 0,
    maxCleanSeconds: r?.max_clean_seconds ?? 0,
    pomodoroSessions: Number(r?.pomodoro_sessions ?? 0),
    earlySessions: Number(r?.early_sessions ?? 0),
    lateSessions: Number(r?.late_sessions ?? 0),
  };
}

/** Nombre de défis gagnés (on lit les id et on compte : plus rapide qu'un comptage HEAD). */
async function challengesWon(db: Client, userId: string): Promise<number> {
  const { data } = await db
    .from("challenge_participants")
    .select("challenge_id")
    .eq("user_id", userId)
    .eq("is_winner", true)
    .limit(100);
  return data?.length ?? 0;
}

/**
 * Donne les badges nouvellement mérités (pièces selon le palier) et les renvoie.
 * Appelé après chaque fin de session et après un ajout manuel (badges de série).
 * Sans risque si appelé deux fois : les clés uniques empêchent les doublons.
 */
export async function awardBadges(
  profile: ProfileLite,
  sessionId: string | null,
  now: Date,
): Promise<BadgeDef[]> {
  const admin = createAdminClient();
  const [stats, streak, owned, wins] = await Promise.all([
    badgeStats(admin, profile.id),
    getStreak(admin, profile, now),
    admin.from("user_badges").select("badge_id").eq("user_id", profile.id),
    challengesWon(admin, profile.id),
  ]);
  if (owned.error) throw owned.error;
  const all: BadgeStats = { ...stats, bestStreak: streak.best, challengesWon: wins };
  const fresh = newBadges(all, (owned.data ?? []).map((b) => b.badge_id));
  if (fresh.length === 0) return [];

  const { data: inserted, error } = await admin
    .from("user_badges")
    .upsert(
      fresh.map((b) => ({ user_id: profile.id, badge_id: b.id, session_id: sessionId })),
      { onConflict: "user_id,badge_id", ignoreDuplicates: true },
    )
    .select("badge_id");
  if (error) throw error;
  const ids = new Set((inserted ?? []).map((r) => r.badge_id));
  if (ids.size > 0) {
    // Ces badges viennent d'être ajoutés : leurs pièces ne sont pas encore dans le registre
    // (et l'index unique du registre bloquerait de toute façon un doublon → code 23505).
    const { error: ledgerError } = await admin.from("coin_ledger").insert(
      [...ids].map((id) => ({ user_id: profile.id, amount: badgeById(id)?.reward ?? 10, reason: "badge" as const, badge_id: id })),
    );
    if (ledgerError && ledgerError.code !== "23505") throw ledgerError;
  }
  return fresh.filter((b) => ids.has(b.id));
}

export type Progress = {
  streak: Streak;
  level: LevelInfo;
  badges: { badge_id: string; awarded_at: string }[];
  /** Chiffres des badges (barres de progression). */
  badgeStats: BadgeStats;
  balance: number | null; // null quand on regarde le profil de quelqu'un d'autre
};

/** Tout ce qu'il faut pour afficher la progression d'un profil (lecture sous RLS). */
export async function getProgress(profile: ProfileLite, viewerId: string, now: Date): Promise<Progress> {
  const db = await createClient();
  const isMe = profile.id === viewerId;
  const [streak, stats, badges, balance, wins] = await Promise.all([
    getStreak(db, profile, now),
    badgeStats(db, profile.id),
    db.from("user_badges").select("badge_id, awarded_at").eq("user_id", profile.id).order("awarded_at"),
    isMe ? db.rpc("coin_balance", { p_user: profile.id }) : Promise.resolve(null),
    challengesWon(db, profile.id),
  ]);
  return {
    streak,
    level: levelFromMinutes(stats.totalTimedSeconds / 60),
    badges: badges.data ?? [],
    badgeStats: { ...stats, bestStreak: streak.best, challengesWon: wins },
    balance: balance ? Number(balance.data ?? 0) : null,
  };
}

/** Version légère pour l'accueil : série + solde. */
export async function getHomeProgress(profile: ProfileLite, now: Date) {
  const db = await createClient();
  const [streak, balance] = await Promise.all([
    getStreak(db, profile, now),
    db.rpc("coin_balance", { p_user: profile.id }),
  ]);
  return { streak, balance: Number(balance.data ?? 0) };
}

/** Badges débloqués par une session (pour le récapitulatif). */
export async function getSessionBadges(sessionId: string) {
  const db = await createClient();
  const { data } = await db.from("user_badges").select("badge_id").eq("session_id", sessionId);
  return (data ?? []).map((b) => b.badge_id);
}
