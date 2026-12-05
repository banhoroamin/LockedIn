// ─────────────────────────────────────────────────────────────────────────────
// Amis, statut en direct et réactions (logique pure, testée par Vitest).
// ─────────────────────────────────────────────────────────────────────────────
import { totals, type TimerState } from "./timer";

/** Les seules réactions possibles (même liste que la contrainte SQL). */
export const REACTION_EMOJIS = ["🔥", "💪", "👏", "🎉", "🧠"] as const;
export type ReactionEmoji = (typeof REACTION_EMOJIS)[number];

export function isReactionEmoji(value: string): value is ReactionEmoji {
  return (REACTION_EMOJIS as readonly string[]).includes(value);
}

/** Ma relation avec quelqu'un, vue de mon côté. */
export type Relation = "none" | "friends" | "incoming" | "outgoing";

type FriendshipLike = {
  id: string;
  requester_id: string;
  addressee_id: string;
  status: "pending" | "accepted";
};

/** L'autre personne d'une ligne `friendships`. */
export function otherUserId(f: FriendshipLike, me: string): string {
  return f.requester_id === me ? f.addressee_id : f.requester_id;
}

export function relationOf(f: FriendshipLike | null | undefined, me: string): Relation {
  if (!f) return "none";
  if (f.status === "accepted") return "friends";
  return f.requester_id === me ? "outgoing" : "incoming";
}

/** Range mes lignes `friendships` : amis, demandes reçues, demandes envoyées. */
export function splitFriendships<T extends FriendshipLike>(rows: T[], me: string) {
  const out = { friends: [] as T[], incoming: [] as T[], outgoing: [] as T[] };
  for (const f of rows) {
    const r = relationOf(f, me);
    if (r !== "none") out[r].push(f);
  }
  return out;
}

export type ReactionSummary = { emoji: ReactionEmoji; count: number; mine: boolean };

/** Regroupe les réactions d'une session : un compteur par emoji (dans l'ordre de la liste). */
export function summarizeReactions(
  rows: { emoji: string; user_id: string }[],
  me: string,
): ReactionSummary[] {
  return REACTION_EMOJIS.map((emoji) => {
    const list = rows.filter((r) => r.emoji === emoji);
    return { emoji, count: list.length, mine: list.some((r) => r.user_id === me) };
  }).filter((r) => r.count > 0);
}

/** Temps de focus écoulé d'une session en cours (secondes), à l'instant `nowMs`. */
export function liveFocusSeconds(state: Pick<TimerState, "segments">, nowMs: number): number {
  return Math.floor(totals(state as TimerState, nowMs).focus);
}

/** Ce que fait un ami en ce moment : « focus », « pause Pomodoro » ou « en pause ». */
export function liveStatus(
  state: Pick<TimerState, "status" | "pomodoro_phase">,
): "focus" | "break" | "paused" {
  if (state.status === "paused") return "paused";
  return state.pomodoro_phase === "short_break" || state.pomodoro_phase === "long_break"
    ? "break"
    : "focus";
}

/** « à l'instant », « il y a 5 min », « il y a 3 h », « hier », puis « il y a 4 j ». */
export function timeAgo(iso: string, nowMs: number): string {
  const sec = Math.max(0, (nowMs - Date.parse(iso)) / 1000);
  if (sec < 60) return "à l'instant";
  if (sec < 3600) return `il y a ${Math.floor(sec / 60)} min`;
  if (sec < 86_400) return `il y a ${Math.floor(sec / 3600)} h`;
  const days = Math.floor(sec / 86_400);
  return days === 1 ? "hier" : `il y a ${days} j`;
}
