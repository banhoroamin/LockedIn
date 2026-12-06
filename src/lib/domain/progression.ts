// ─────────────────────────────────────────────────────────────────────────────
// Série, niveaux et badges (logique pure, testée par Vitest).
// ─────────────────────────────────────────────────────────────────────────────
import { addDays } from "./time";

// ─── Série (streak) ──────────────────────────────────────────────────────────
// Un jour « compte » si le temps de focus du jour (sessions manuelles comprises)
// atteint l'objectif quotidien ACTUEL. La série = nombre de jours consécutifs qui comptent,
// en remontant depuis aujourd'hui. Si aujourd'hui n'est pas (encore) validé, la série
// d'hier reste affichée : on a jusqu'à minuit pour la prolonger.

export type Streak = {
  current: number;
  best: number;
  todayDone: boolean; // objectif du jour déjà atteint ?
};

export function computeStreak(
  daily: Map<string, number>,
  today: string,
  goalSeconds: number,
  // Jours protégés par un joker de série : ils ne cassent pas la série mais ne l'allongent pas.
  frozen: ReadonlySet<string> = new Set(),
): Streak {
  const ok = (day: string) => (daily.get(day) ?? 0) >= goalSeconds;
  const todayDone = ok(today);

  let current = 0;
  for (let day = todayDone ? today : addDays(today, -1); ok(day) || frozen.has(day); day = addDays(day, -1)) {
    if (ok(day)) current++;
  }

  // Meilleure série : on parcourt les jours validés (et protégés) dans l'ordre.
  const days = [...new Set([...[...daily.keys()].filter(ok), ...frozen])].filter((d) => d <= today).sort();
  let best = 0;
  let run = 0;
  let prev: string | null = null;
  for (const d of days) {
    if (prev === null || addDays(prev, 1) !== d) run = 0;
    if (ok(d)) run++;
    best = Math.max(best, run);
    prev = d;
  }
  return { current, best: Math.max(best, current), todayDone };
}

// ─── Niveaux ─────────────────────────────────────────────────────────────────
// L'expérience = les minutes de focus CHRONOMÉTRÉES (les ajouts manuels ne comptent pas).
// Passer du niveau N au niveau N+1 demande N heures : 1 h pour le niveau 2, 2 h de plus
// pour le 3… Il faut donc 30 × N × (N − 1) minutes au total pour atteindre le niveau N
// (niveau 10 ≈ 45 h, niveau 20 ≈ 190 h).

export const LEVEL_TITLES: { from: number; title: string }[] = [
  { from: 1, title: "Débutant·e" },
  { from: 5, title: "Apprenti·e" },
  { from: 10, title: "Concentré·e" },
  { from: 15, title: "Machine" },
  { from: 20, title: "Moine zen" },
  { from: 30, title: "Légende" },
];

/** Minutes totales nécessaires pour atteindre le niveau `level`. */
export function minutesForLevel(level: number): number {
  return 30 * level * (level - 1);
}

export type LevelInfo = {
  level: number;
  title: string;
  minutes: number; // expérience totale
  intoLevel: number; // minutes gagnées depuis le début du niveau
  toNext: number; // minutes manquantes pour le niveau suivant
  progress: number; // 0 → 1
};

export function levelFromMinutes(totalMinutes: number): LevelInfo {
  const minutes = Math.max(0, Math.floor(totalMinutes));
  let level = 1;
  while (minutesForLevel(level + 1) <= minutes) level++;
  const start = minutesForLevel(level);
  const next = minutesForLevel(level + 1);
  const title = [...LEVEL_TITLES].reverse().find((t) => level >= t.from)!.title;
  return {
    level,
    title,
    minutes,
    intoLevel: minutes - start,
    toNext: next - minutes,
    progress: (minutes - start) / (next - start),
  };
}

// ─── Badges ──────────────────────────────────────────────────────────────────

/** Chiffres sur lesquels reposent les badges (calculés par la fonction SQL badge_stats + la série). */
export type BadgeStats = {
  timedSessions: number;
  totalTimedSeconds: number;
  maxSessionSeconds: number;
  maxCleanSeconds: number; // plus longue session sans pause manuelle
  pomodoroSessions: number;
  earlySessions: number;
  lateSessions: number;
  bestStreak: number;
  challengesWon: number;
};

export type BadgeDef = {
  id: string;
  emoji: string;
  name: string;
  description: string;
  earned: (s: BadgeStats) => boolean;
};

/** Pièces offertes à l'obtention de chaque badge. */
export const BADGE_REWARD = 10;

const H = 3600;

export const BADGES: BadgeDef[] = [
  { id: "first_session", emoji: "🌱", name: "Premier pas", description: "Terminer une première session chronométrée.", earned: (s) => s.timedSessions >= 1 },
  { id: "deep_focus", emoji: "🎯", name: "Dans la zone", description: "1 h d'affilée sans aucune pause manuelle.", earned: (s) => s.maxCleanSeconds >= H },
  { id: "marathon", emoji: "🏃", name: "Marathon", description: "Une session de 3 h de focus.", earned: (s) => s.maxSessionSeconds >= 3 * H },
  { id: "early_bird", emoji: "🌅", name: "Lève-tôt", description: "Commencer une session avant 7 h.", earned: (s) => s.earlySessions >= 1 },
  { id: "night_owl", emoji: "🦉", name: "Oiseau de nuit", description: "Commencer une session après 23 h.", earned: (s) => s.lateSessions >= 1 },
  { id: "pomodoro_10", emoji: "🍅", name: "Tomate confirmée", description: "Terminer 10 sessions Pomodoro.", earned: (s) => s.pomodoroSessions >= 10 },
  { id: "streak_3", emoji: "🔥", name: "Sur la lancée", description: "3 jours d'affilée avec l'objectif atteint.", earned: (s) => s.bestStreak >= 3 },
  { id: "streak_7", emoji: "📅", name: "Semaine parfaite", description: "7 jours d'affilée avec l'objectif atteint.", earned: (s) => s.bestStreak >= 7 },
  { id: "streak_30", emoji: "🏆", name: "Inarrêtable", description: "30 jours d'affilée avec l'objectif atteint.", earned: (s) => s.bestStreak >= 30 },
  { id: "challenge_win", emoji: "🥇", name: "Champion·ne", description: "Gagner un premier défi.", earned: (s) => s.challengesWon >= 1 },
  { id: "hours_10", emoji: "⏳", name: "10 heures", description: "10 h de focus chronométré au total.", earned: (s) => s.totalTimedSeconds >= 10 * H },
  { id: "hours_100", emoji: "💯", name: "100 heures", description: "100 h de focus chronométré au total.", earned: (s) => s.totalTimedSeconds >= 100 * H },
];

/** Badges mérités d'après les chiffres, qui ne sont pas encore dans `owned`. */
export function newBadges(stats: BadgeStats, owned: Iterable<string>): BadgeDef[] {
  const have = new Set(owned);
  return BADGES.filter((b) => !have.has(b.id) && b.earned(stats));
}

export function badgeById(id: string): BadgeDef | undefined {
  return BADGES.find((b) => b.id === id);
}
