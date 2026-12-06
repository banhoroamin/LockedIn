// ─────────────────────────────────────────────────────────────────────────────
// Mode comparatif (moi contre un ami) : qui mène sur chaque chiffre, jours gagnés.
// Logique pure, testée par Vitest (tests/unit/compare.test.ts).
// ─────────────────────────────────────────────────────────────────────────────

export type Leader = "me" | "friend" | "tie";

/** Qui mène ? `null` si l'un des deux n'a pas de valeur (ex. pas de score calculable). */
export function leaderOf(me: number | null, friend: number | null): Leader | null {
  if (me === null || friend === null) return null;
  // Comparaison arrondie : 0,1 seconde d'écart ne fait pas un gagnant.
  const a = Math.round(me * 1000);
  const b = Math.round(friend * 1000);
  if (a === b) return "tie";
  return a > b ? "me" : "friend";
}

/**
 * Part de chacun dans la barre partagée (0 à 1 pour « moi »).
 * 0,5 si les deux sont à zéro (ou si une valeur manque) : la barre reste coupée au milieu.
 */
export function shareOf(me: number | null, friend: number | null): number {
  if (me === null || friend === null) return 0.5;
  const total = me + friend;
  return total > 0 ? me / total : 0.5;
}

/** Jours de la période où chacun a fait plus que l'autre (les jours à 0 – 0 ne comptent pas). */
export function dayWins(points: { me: number; friend: number }[]) {
  let me = 0;
  let friend = 0;
  let tie = 0;
  for (const p of points) {
    if (p.me === 0 && p.friend === 0) continue;
    if (p.me > p.friend) me++;
    else if (p.friend > p.me) friend++;
    else tie++;
  }
  return { me, friend, tie };
}
