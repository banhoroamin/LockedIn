// ─────────────────────────────────────────────────────────────────────────────
// Classements (logique pure, testée par Vitest).
// Le total par personne est calculé dans la base (fonction SQL `leaderboard`) ;
// ici on choisit la période, on attribue les rangs et on calcule l'écart à combler.
// ─────────────────────────────────────────────────────────────────────────────
import { periodRange } from "./stats";
import { addDays, zonedToUtc } from "./time";

export type LeaderboardScope = "friends" | "global";
export type LeaderboardPeriod = "day" | "week" | "month" | "all";
export const LEADERBOARD_SCOPES: LeaderboardScope[] = ["friends", "global"];
export const LEADERBOARD_PERIODS: LeaderboardPeriod[] = ["day", "week", "month", "all"];

/** Début de l'historique pour « Depuis toujours » (avant la création de l'app). */
const ALL_TIME_START = new Date("2020-01-01T00:00:00Z");

/**
 * Instants UTC [début, fin[ de la période qui contient `today` (jour local AAAA-MM-JJ),
 * dans le fuseau de la personne qui regarde le classement.
 */
export function leaderboardRange(period: LeaderboardPeriod, today: string, tz: string): { from: Date; to: Date } {
  const tomorrow = zonedToUtc(addDays(today, 1), "00:00", tz);
  if (period === "all") return { from: ALL_TIME_START, to: tomorrow };
  if (period === "day") return { from: zonedToUtc(today, "00:00", tz), to: tomorrow };
  const r = periodRange(period, today);
  return { from: zonedToUtc(r.start, "00:00", tz), to: zonedToUtc(addDays(r.end, 1), "00:00", tz) };
}

export type LeaderboardRow = {
  user_id: string;
  handle: string;
  display_name: string;
  avatar_url: string | null;
  avatar_color: string;
  title?: string | null; // titre acheté en boutique
  avatar_frame?: string | null; // cadre acheté en boutique
  focus_seconds: number;
  sessions: number;
};

export type RankedRow = LeaderboardRow & { rank: number };

/**
 * Trie par temps décroissant et attribue les rangs « sportifs » : deux personnes à égalité
 * partagent le rang, la suivante saute (1, 2, 2, 4). À égalité, ordre alphabétique du pseudo.
 * Ceux qui n'ont rien fait sur la période sont gardés, avec le dernier rang partagé.
 */
export function rankRows(rows: LeaderboardRow[]): RankedRow[] {
  const sorted = [...rows].sort(
    (a, b) => b.focus_seconds - a.focus_seconds || a.handle.localeCompare(b.handle),
  );
  let rank = 0;
  return sorted.map((row, i) => {
    if (i === 0 || row.focus_seconds !== sorted[i - 1].focus_seconds) rank = i + 1;
    return { ...row, rank };
  });
}

/**
 * Pour me motiver : de combien de secondes je dois progresser pour dépasser la personne
 * juste devant moi (null si je suis premier·e ou absent·e du classement).
 */
export function gapToNext(rows: RankedRow[], me: string): { seconds: number; who: RankedRow } | null {
  const mine = rows.find((r) => r.user_id === me);
  if (!mine || mine.rank === 1) return null;
  // La personne devant moi = le dernier qui a strictement plus de temps que moi.
  const ahead = rows.filter((r) => r.focus_seconds > mine.focus_seconds).at(-1);
  if (!ahead) return null;
  return { seconds: ahead.focus_seconds - mine.focus_seconds + 1, who: ahead };
}

/** Médaille des trois premiers. */
export function medal(rank: number): string | null {
  return rank === 1 ? "🥇" : rank === 2 ? "🥈" : rank === 3 ? "🥉" : null;
}

/** Suffixe ordinal français : 1 → « er » (1er), sinon « e » (2e, 3e…). */
export function ordinalSuffix(rank: number): string {
  return rank === 1 ? "er" : "e";
}
