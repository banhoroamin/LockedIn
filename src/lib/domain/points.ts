// ─────────────────────────────────────────────────────────────────────────────
// Calcul des pièces gagnées pour une session (logique pure, testée par Vitest).
//
// Barème validé :
//   • 24 pièces pour 45 min de focus sans interruption (100 %), proportionnel à la durée.
//   • Seules les pauses MANUELLES comptent (bouton Pause ou pause auto du mode strict) ;
//     les pauses prévues d'un Pomodoro sont gratuites.
//   • Une pause de moins de 15 s est ignorée (appui par erreur).
//   • La 1re pause est gratuite, puis −5 % par pause. Plancher : 75 %.
//   • Bonus de série : +5 % par semaine complète de série, max +20 %, appliqué après la décote.
//   • Session ajoutée manuellement : 0 pièce.
//   • Arrondi à l'entier le plus proche.
// ─────────────────────────────────────────────────────────────────────────────

/** Pièces offertes une seule fois, à la fin de l'inscription (ligne « adjustment », note « bienvenue »). */
export const WELCOME_COINS = 100;
export const WELCOME_NOTE = "bienvenue";

export const POINTS_RULES = {
  coinsPerReference: 24,
  referenceSeconds: 45 * 60,
  ignoredPauseSeconds: 15,
  freePauses: 1,
  penaltyPerPause: 0.05,
  minMultiplier: 0.75,
  streakBonusPerWeek: 0.05,
  maxStreakBonus: 0.2,
} as const;

export type SessionCoinsInput = {
  /** Temps de focus effectif, en secondes. */
  focusSeconds: number;
  /** Durées (en secondes) des pauses manuelles de la session. */
  manualPauseDurations: number[];
  /** Série en cours (jours consécutifs avec objectif atteint) au moment de la session. */
  streakDays: number;
  /** Session ajoutée à la main après coup ? */
  isManual: boolean;
};

export type SessionCoinsResult = {
  coins: number;
  baseCoins: number; // avant décote et bonus (non arrondi)
  countedPauses: number; // pauses pénalisées
  pauseMultiplier: number; // 0,75 → 1
  streakBonus: number; // 0 → 0,20
};

/** Nombre de pauses pénalisées (hors pauses très courtes et hors pause gratuite). */
export function countPenalizedPauses(pauseDurations: number[]): number {
  const real = pauseDurations.filter(
    (d) => d >= POINTS_RULES.ignoredPauseSeconds,
  ).length;
  return Math.max(0, real - POINTS_RULES.freePauses);
}

/** Coefficient lié aux pauses : 1 − 5 % par pause pénalisée, jamais sous 0,75. */
export function pauseMultiplier(penalizedPauses: number): number {
  const m = 1 - penalizedPauses * POINTS_RULES.penaltyPerPause;
  // toFixed évite les erreurs d'arrondi des flottants (ex. 0.8999999)
  return Math.max(POINTS_RULES.minMultiplier, Number(m.toFixed(4)));
}

/** Bonus de série : +5 % par semaine complète, plafonné à +20 %. */
export function streakBonus(streakDays: number): number {
  const weeks = Math.floor(Math.max(0, streakDays) / 7);
  return Math.min(
    POINTS_RULES.maxStreakBonus,
    Number((weeks * POINTS_RULES.streakBonusPerWeek).toFixed(4)),
  );
}

export function computeSessionCoins(
  input: SessionCoinsInput,
): SessionCoinsResult {
  const countedPauses = countPenalizedPauses(input.manualPauseDurations);
  const multiplier = pauseMultiplier(countedPauses);
  const bonus = streakBonus(input.streakDays);
  const focus = Math.max(0, input.focusSeconds);

  const baseCoins =
    (focus / POINTS_RULES.referenceSeconds) * POINTS_RULES.coinsPerReference;

  if (input.isManual) {
    return {
      coins: 0,
      baseCoins,
      countedPauses,
      pauseMultiplier: multiplier,
      streakBonus: bonus,
    };
  }

  return {
    coins: Math.round(baseCoins * multiplier * (1 + bonus)),
    baseCoins,
    countedPauses,
    pauseMultiplier: multiplier,
    streakBonus: bonus,
  };
}

/**
 * Découpage des pièces d'une session pour l'affichage du récap :
 * la part due au temps de focus (décote des pauses déjà incluse, jamais affichée)
 * et la part due au bonus de série. La somme des deux redonne toujours le total.
 */
export function splitSessionCoins(
  totalCoins: number,
  streakDays: number,
): { focus: number; bonus: number } {
  const total = Math.max(0, Math.round(totalCoins));
  const rate = streakBonus(streakDays);
  const focus = rate > 0 ? Math.round(total / (1 + rate)) : total;
  return { focus, bonus: total - focus };
}
