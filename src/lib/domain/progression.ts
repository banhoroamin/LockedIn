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

/** Palier d'un badge : bronze → argent → or, ou « unique » (un seul niveau). */
export type BadgeTier = "bronze" | "silver" | "gold" | "unique";

/** Dessin au centre de la médaille (traduit en icône par BadgeMedal). */
export type BadgeIcon =
  | "sprout" | "target" | "mountain" | "sunrise" | "moon"
  | "tomato" | "flame" | "trophy" | "hourglass";

export type BadgeDef = {
  id: string; // stocké en base (user_badges.badge_id) : ne jamais renommer
  family: string;
  tier: BadgeTier;
  icon: BadgeIcon;
  name: string;
  description: string;
  goal: number; // seuil à atteindre, dans l'unité de la famille
  reward: number; // pièces offertes à l'obtention
};

/**
 * Une famille regroupe les paliers d'un même exploit (ex. « Heures de focus » : 10 h, 100 h, 500 h).
 * `value` lit le chiffre utile dans les stats, `format` l'affiche (« 32 h », « 7 jours »…).
 */
export type BadgeFamily = {
  id: string;
  name: string;
  icon: BadgeIcon;
  value: (s: BadgeStats) => number;
  format: (n: number) => string;
  tiers: BadgeDef[];
};

/** Pièces offertes selon le palier. */
export const TIER_REWARD: Record<BadgeTier, number> = { unique: 10, bronze: 10, silver: 25, gold: 50 };
export const TIER_LABEL: Record<BadgeTier, string> = { unique: "Unique", bronze: "Bronze", silver: "Argent", gold: "Or" };

const H = 3600;
const hours = (n: number) => `${Math.floor(n)} h`;
const plural = (word: string) => (n: number) => `${n} ${word}${n > 1 ? "s" : ""}`;

// Aide pour écrire les paliers sans répéter famille / icône / récompense.
function family(
  base: Omit<BadgeFamily, "tiers">,
  tiers: { id: string; tier: BadgeTier; goal: number; name: string; description: string }[],
): BadgeFamily {
  return {
    ...base,
    tiers: tiers.map((t) => ({ ...t, family: base.id, icon: base.icon, reward: TIER_REWARD[t.tier] })),
  };
}

// Les badges déjà existants (first_session, deep_focus, marathon…) gardent leur identifiant
// ET leur condition d'origine : seuls les paliers supérieurs sont nouveaux.
export const BADGE_FAMILIES: BadgeFamily[] = [
  family(
    { id: "first", name: "Premier pas", icon: "sprout", value: (s) => s.timedSessions, format: plural("session") },
    [{ id: "first_session", tier: "unique", goal: 1, name: "Premier pas", description: "Terminer une première session chronométrée." }],
  ),
  family(
    { id: "clean", name: "Dans la zone", icon: "target", value: (s) => s.maxCleanSeconds / H, format: hours },
    [
      { id: "deep_focus", tier: "bronze", goal: 1, name: "Dans la zone", description: "1 h d'affilée sans aucune pause manuelle." },
      { id: "deep_focus_2h", tier: "silver", goal: 2, name: "En apnée", description: "2 h d'affilée sans aucune pause manuelle." },
      { id: "deep_focus_3h", tier: "gold", goal: 3, name: "Hors du temps", description: "3 h d'affilée sans aucune pause manuelle." },
    ],
  ),
  family(
    { id: "marathon", name: "Marathon", icon: "mountain", value: (s) => s.maxSessionSeconds / H, format: hours },
    [
      { id: "marathon", tier: "bronze", goal: 3, name: "Marathon", description: "Une session de 3 h de focus." },
      { id: "marathon_5h", tier: "silver", goal: 5, name: "Ultra-trail", description: "Une session de 5 h de focus." },
      { id: "marathon_8h", tier: "gold", goal: 8, name: "Journée complète", description: "Une session de 8 h de focus." },
    ],
  ),
  family(
    { id: "early", name: "Lève-tôt", icon: "sunrise", value: (s) => s.earlySessions, format: plural("session") },
    [
      { id: "early_bird", tier: "bronze", goal: 1, name: "Lève-tôt", description: "Commencer une session avant 7 h." },
      { id: "early_bird_10", tier: "silver", goal: 10, name: "Aube studieuse", description: "10 sessions commencées avant 7 h." },
      { id: "early_bird_30", tier: "gold", goal: 30, name: "Maître de l'aube", description: "30 sessions commencées avant 7 h." },
    ],
  ),
  family(
    { id: "night", name: "Oiseau de nuit", icon: "moon", value: (s) => s.lateSessions, format: plural("session") },
    [
      { id: "night_owl", tier: "bronze", goal: 1, name: "Oiseau de nuit", description: "Commencer une session après 23 h." },
      { id: "night_owl_10", tier: "silver", goal: 10, name: "Veilleur·se", description: "10 sessions commencées après 23 h." },
      { id: "night_owl_30", tier: "gold", goal: 30, name: "Gardien·ne de la nuit", description: "30 sessions commencées après 23 h." },
    ],
  ),
  family(
    { id: "pomodoro", name: "Pomodoro", icon: "tomato", value: (s) => s.pomodoroSessions, format: plural("session") },
    [
      { id: "pomodoro_10", tier: "bronze", goal: 10, name: "Tomate confirmée", description: "Terminer 10 sessions Pomodoro." },
      { id: "pomodoro_50", tier: "silver", goal: 50, name: "Potager", description: "Terminer 50 sessions Pomodoro." },
      { id: "pomodoro_200", tier: "gold", goal: 200, name: "Grand cultivateur", description: "Terminer 200 sessions Pomodoro." },
    ],
  ),
  family(
    { id: "streak", name: "Série", icon: "flame", value: (s) => s.bestStreak, format: plural("jour") },
    [
      { id: "streak_3", tier: "bronze", goal: 3, name: "Sur la lancée", description: "3 jours d'affilée avec l'objectif atteint." },
      { id: "streak_7", tier: "silver", goal: 7, name: "Semaine parfaite", description: "7 jours d'affilée avec l'objectif atteint." },
      { id: "streak_30", tier: "gold", goal: 30, name: "Inarrêtable", description: "30 jours d'affilée avec l'objectif atteint." },
    ],
  ),
  family(
    { id: "challenge", name: "Défis gagnés", icon: "trophy", value: (s) => s.challengesWon, format: plural("défi") },
    [
      { id: "challenge_win", tier: "bronze", goal: 1, name: "Champion·ne", description: "Gagner un premier défi." },
      { id: "challenge_win_3", tier: "silver", goal: 3, name: "Habitué·e du podium", description: "Gagner 3 défis." },
      { id: "challenge_win_10", tier: "gold", goal: 10, name: "Légende", description: "Gagner 10 défis." },
    ],
  ),
  family(
    { id: "hours", name: "Heures de focus", icon: "hourglass", value: (s) => s.totalTimedSeconds / H, format: hours },
    [
      { id: "hours_10", tier: "bronze", goal: 10, name: "10 heures", description: "10 h de focus chronométré au total." },
      { id: "hours_100", tier: "silver", goal: 100, name: "100 heures", description: "100 h de focus chronométré au total." },
      { id: "hours_500", tier: "gold", goal: 500, name: "500 heures", description: "500 h de focus chronométré au total." },
    ],
  ),
];

/** Tous les badges, à plat (dans l'ordre des familles puis des paliers). */
export const BADGES: BadgeDef[] = BADGE_FAMILIES.flatMap((f) => f.tiers);

const familyById = new Map(BADGE_FAMILIES.map((f) => [f.id, f]));

export function isEarned(b: BadgeDef, stats: BadgeStats): boolean {
  return familyById.get(b.family)!.value(stats) >= b.goal;
}

/** Badges mérités d'après les chiffres, qui ne sont pas encore dans `owned`. */
export function newBadges(stats: BadgeStats, owned: Iterable<string>): BadgeDef[] {
  const have = new Set(owned);
  return BADGES.filter((b) => !have.has(b.id) && isEarned(b, stats));
}

export function badgeById(id: string): BadgeDef | undefined {
  return BADGES.find((b) => b.id === id);
}

export function badgeFamily(b: BadgeDef): BadgeFamily {
  return familyById.get(b.family)!;
}

/** Où en est-on dans une famille : meilleur palier obtenu, prochain palier et progression (0 → 1). */
export type FamilyProgress = {
  family: BadgeFamily;
  best: BadgeDef | null;
  next: BadgeDef | null;
  value: number;
  ratio: number;
};

/**
 * Un badge compte comme obtenu s'il est en base (`owned`). Les chiffres (`stats`) servent
 * seulement à la barre de progression ; sans eux (profil d'un autre), pas de barre.
 */
export function familyProgress(f: BadgeFamily, owned: Set<string>, stats: BadgeStats | null): FamilyProgress {
  const got = f.tiers.filter((b) => owned.has(b.id));
  const best = got.at(-1) ?? null;
  const next = f.tiers.find((b) => !owned.has(b.id)) ?? null;
  const value = stats ? f.value(stats) : 0;
  const ratio = next ? Math.min(1, Math.max(0, value / next.goal)) : 1;
  return { family: f, best, next, value, ratio };
}
