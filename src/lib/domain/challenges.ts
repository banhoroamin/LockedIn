// ─────────────────────────────────────────────────────────────────────────────
// Défis : progression, gagnants et partage du pot (logique pure, testée par Vitest).
// ─────────────────────────────────────────────────────────────────────────────
// Règles (aussi dans le README) :
//   • ne comptent que les sessions CHRONOMÉTRÉES, commencées pendant le défi, d'une
//     activité dont la catégorie est acceptée par le défi ;
//   • solo_goal : gagnent tous ceux qui atteignent la cible ; ils se partagent le pot ;
//   • race      : le premier à atteindre la cible remporte tout le pot (clôture immédiate) ;
//                 si personne n'y arrive à temps, chacun récupère sa mise ;
//   • team_goal : si le total de l'équipe atteint la cible, tout le monde gagne
//                 (le pot est partagé, donc chacun récupère sa mise) ; sinon les mises sont perdues ;
//   • streak    : gagnent ceux qui ont tenu l'objectif quotidien CHAQUE jour ; un jour raté
//                 = éliminé ;
//   • pot non gagné (personne n'a réussi un solo / une série) : les mises sont perdues.
import { addDays, localDateKey } from "./time";

export const CHALLENGE_TYPES = ["solo_goal", "race", "team_goal", "streak"] as const;
export type ChallengeType = (typeof CHALLENGE_TYPES)[number];

export type ChallengeDef = {
  type: ChallengeType;
  target_seconds: number; // total (solo, course, équipe) ou par jour (série)
  starts_at: string;
  ends_at: string;
  timezone: string;
  categories: string[] | null;
};

/** Une session comptée pour le défi. */
export type Contribution = {
  userId: string;
  startedAt: string;
  endedAt: string;
  focusSeconds: number;
};

export type Phase = "upcoming" | "active" | "ended";

export function challengePhase(c: Pick<ChallengeDef, "starts_at" | "ends_at">, nowMs: number): Phase {
  if (nowMs < Date.parse(c.starts_at)) return "upcoming";
  if (nowMs >= Date.parse(c.ends_at)) return "ended";
  return "active";
}

/** Une session peut-elle compter pour ce défi ? */
export function sessionEligible(
  c: Pick<ChallengeDef, "starts_at" | "ends_at" | "categories">,
  s: { is_manual: boolean; status: string; started_at: string; category: string | null },
): boolean {
  if (s.is_manual || s.status !== "finished") return false;
  const start = Date.parse(s.started_at);
  if (start < Date.parse(c.starts_at) || start >= Date.parse(c.ends_at)) return false;
  return !c.categories || c.categories.length === 0 || (s.category !== null && c.categories.includes(s.category));
}

/** Les jours (AAAA-MM-JJ, fuseau du défi) couverts par le défi. */
export function challengeDays(c: Pick<ChallengeDef, "starts_at" | "ends_at" | "timezone">): string[] {
  const first = localDateKey(new Date(c.starts_at), c.timezone);
  const last = localDateKey(new Date(Date.parse(c.ends_at) - 1), c.timezone);
  const days: string[] = [];
  for (let d = first; d <= last && days.length < 400; d = addDays(d, 1)) days.push(d);
  return days;
}

export type ParticipantProgress = {
  userId: string;
  totalSeconds: number;
  reachedAt: string | null; // moment où la cible a été atteinte (solo / course)
  // défi série :
  daysOk: number;
  eliminated: boolean;
  /** 0 → 1 (pour la barre de progression) */
  ratio: number;
};

export function participantProgress(
  c: ChallengeDef,
  userIds: string[],
  contributions: Contribution[],
  nowMs: number,
): ParticipantProgress[] {
  const days = c.type === "streak" ? challengeDays(c) : [];
  const today = localDateKey(new Date(nowMs), c.timezone);

  return userIds.map((userId) => {
    const mine = contributions
      .filter((x) => x.userId === userId)
      .sort((a, b) => Date.parse(a.endedAt) - Date.parse(b.endedAt));
    let total = 0;
    let reachedAt: string | null = null;
    for (const x of mine) {
      total += x.focusSeconds;
      if (reachedAt === null && total >= c.target_seconds) reachedAt = x.endedAt;
    }

    let daysOk = 0;
    let eliminated = false;
    if (c.type === "streak") {
      const perDay = new Map<string, number>();
      for (const x of mine) {
        const d = localDateKey(new Date(x.startedAt), c.timezone);
        perDay.set(d, (perDay.get(d) ?? 0) + x.focusSeconds);
      }
      for (const d of days) {
        const ok = (perDay.get(d) ?? 0) >= c.target_seconds;
        if (ok) daysOk++;
        // un jour TERMINÉ sans l'objectif = éliminé (aujourd'hui, on a jusqu'à minuit)
        else if (d < today || nowMs >= Date.parse(c.ends_at)) eliminated = true;
      }
    }

    const ratio =
      c.type === "streak"
        ? days.length === 0 ? 0 : daysOk / days.length
        : Math.min(1, total / c.target_seconds);
    return { userId, totalSeconds: total, reachedAt, daysOk, eliminated, ratio };
  });
}

/** Total cumulé de l'équipe (défi d'équipe). */
export function teamTotal(progress: ParticipantProgress[]): number {
  return progress.reduce((acc, p) => acc + p.totalSeconds, 0);
}

/** Partage `pot` en `n` parts entières ; le reste va aux premiers (1 pièce chacun). */
export function splitPot(pot: number, n: number): number[] {
  if (n <= 0) return [];
  const base = Math.floor(pot / n);
  const rest = pot - base * n;
  return Array.from({ length: n }, (_, i) => base + (i < rest ? 1 : 0));
}

/** Classement interne : meilleur d'abord. Les ex æquo partagent le même rang (1, 2, 2, 4). */
export function rankProgress(c: ChallengeDef, progress: ParticipantProgress[]): (ParticipantProgress & { rank: number })[] {
  // clé de tri : [gagné/encore en lice, critère principal, critère secondaire]
  const key = (p: ParticipantProgress): number[] => {
    switch (c.type) {
      case "race":
        // atteint la cible d'abord (le plus tôt), puis le plus d'heures
        return [p.reachedAt ? 1 : 0, p.reachedAt ? -Date.parse(p.reachedAt) : p.totalSeconds];
      case "streak":
        return [p.eliminated ? 0 : 1, p.daysOk, p.totalSeconds];
      default:
        return [p.totalSeconds];
    }
  };
  const cmp = (a: number[], b: number[]) => {
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return b[i] - a[i];
    return 0;
  };
  const sorted = [...progress].sort((a, b) => cmp(key(a), key(b)) || a.userId.localeCompare(b.userId));
  let rank = 0;
  return sorted.map((p, i) => {
    if (i === 0 || cmp(key(sorted[i - 1]), key(p)) !== 0) rank = i + 1;
    return { ...p, rank };
  });
}

export type Settlement = {
  /** true si le défi peut être clôturé maintenant */
  decided: boolean;
  results: { user_id: string; rank: number; payout: number; is_winner: boolean }[];
  /** chacun récupère sa mise (course sans gagnant) */
  refunded: boolean;
};

/**
 * Détermine si le défi est terminé et qui gagne combien.
 * `stakes` : mise payée par chaque participant inscrit.
 */
export function settleChallenge(
  c: ChallengeDef,
  stakes: Map<string, number>,
  contributions: Contribution[],
  nowMs: number,
): Settlement {
  const userIds = [...stakes.keys()];
  const ranked = rankProgress(c, participantProgress(c, userIds, contributions, nowMs));
  const ended = nowMs >= Date.parse(c.ends_at);
  const pot = [...stakes.values()].reduce((a, b) => a + b, 0);

  let winners: string[] = [];
  let decided = ended;
  let refunded = false;

  switch (c.type) {
    case "race": {
      const first = ranked.find((p) => p.reachedAt !== null && p.rank === 1);
      if (first) {
        decided = true;
        // ex æquo parfait (même seconde) : on partage
        winners = ranked.filter((p) => p.rank === 1 && p.reachedAt !== null).map((p) => p.userId);
      } else if (ended) refunded = true;
      break;
    }
    case "solo_goal":
      winners = ranked.filter((p) => p.totalSeconds >= c.target_seconds).map((p) => p.userId);
      break;
    case "team_goal":
      if (teamTotal(ranked) >= c.target_seconds) winners = ranked.map((p) => p.userId);
      break;
    case "streak":
      winners = ranked.filter((p) => !p.eliminated).map((p) => p.userId);
      break;
  }

  const shares = new Map<string, number>();
  if (refunded) for (const [id, s] of stakes) shares.set(id, s);
  else splitPot(pot, winners.length).forEach((v, i) => shares.set(winners[i], v));

  const winSet = new Set(winners);
  return {
    decided,
    refunded,
    results: ranked.map((p) => ({
      user_id: p.userId,
      rank: p.rank,
      payout: shares.get(p.userId) ?? 0,
      is_winner: winSet.has(p.userId),
    })),
  };
}

/** Mise remboursée à tous (défi annulé). */
export function refundAll(stakes: Map<string, number>): Settlement["results"] {
  return [...stakes].map(([user_id, s]) => ({ user_id, rank: 0, payout: s, is_winner: false }));
}
