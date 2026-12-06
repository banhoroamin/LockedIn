// ─────────────────────────────────────────────────────────────────────────────
// Boutique : catalogue, couleurs d'accent et jokers de série (logique pure, testée par Vitest).
// Feuille de route complète : docs/boutique.md.
// Règle d'or : on n'achète jamais de temps de focus, de place au classement ni d'avantage
// dans un défi ; seulement du confort (protéger sa série) et du style.
// ─────────────────────────────────────────────────────────────────────────────
import { addDays } from "./time";

export const STREAK_FREEZE = "streak_freeze";

export type AccentColors = {
  primary: string;
  primaryForeground: string;
  soft: string; // fond doux des encadrés mis en avant
};

export type Accent = {
  id: string;
  name: string;
  light: AccentColors; // thème « Papier »
  dark: AccentColors; // thème « Encre »
};

/** Couleurs d'accent. « orange » = celle du design Papier, gratuite. Contrastes testés (WCAG AA). */
export const ACCENTS: Accent[] = [
  {
    id: "orange",
    name: "Orange brûlé",
    light: { primary: "#b13a0a", primaryForeground: "#fbf8f2", soft: "#ebc3ae" },
    dark: { primary: "#f0773c", primaryForeground: "#15130f", soft: "#5a3220" },
  },
  {
    id: "forest",
    name: "Forêt",
    light: { primary: "#2f6b3a", primaryForeground: "#fbf8f2", soft: "#c5dcc0" },
    dark: { primary: "#7fc48a", primaryForeground: "#15130f", soft: "#26432b" },
  },
  {
    id: "ocean",
    name: "Océan",
    light: { primary: "#1d5c86", primaryForeground: "#fbf8f2", soft: "#bfd5e4" },
    dark: { primary: "#6fb6e3", primaryForeground: "#15130f", soft: "#1f3a4f" },
  },
  {
    id: "plum",
    name: "Prune",
    light: { primary: "#7d2f68", primaryForeground: "#fbf8f2", soft: "#e2c3d8" },
    dark: { primary: "#dc8fc7", primaryForeground: "#15130f", soft: "#4a2440" },
  },
  {
    id: "ink",
    name: "Encre",
    light: { primary: "#1b1a17", primaryForeground: "#fbf8f2", soft: "#dcd2c0" },
    dark: { primary: "#f1ebdf", primaryForeground: "#15130f", soft: "#3a352c" },
  },
];

export const DEFAULT_ACCENT = "orange";

export function accentById(id: string | null | undefined): Accent {
  return ACCENTS.find((a) => a.id === id) ?? ACCENTS[0];
}

export type ShopItem = {
  id: string;
  kind: "freeze" | "accent";
  name: string;
  emoji: string;
  description: string;
  price: number;
  /** Nombre maximum en réserve (1 pour un objet permanent). */
  maxOwned: number;
};

export const SHOP_ITEMS: ShopItem[] = [
  {
    id: STREAK_FREEZE,
    kind: "freeze",
    name: "Joker de série",
    emoji: "🧊",
    description:
      "Un jour raté ? Le joker est utilisé tout seul après minuit et ta série continue. Il protège seulement les jours qui suivent son achat.",
    price: 150,
    maxOwned: 2,
  },
  ...ACCENTS.filter((a) => a.id !== DEFAULT_ACCENT).map(
    (a): ShopItem => ({
      id: `accent_${a.id}`,
      kind: "accent",
      name: `Couleur ${a.name}`,
      emoji: "🎨",
      description: "Remplace l'orange dans toute l'app : boutons, chrono, graphiques.",
      price: 300,
      maxOwned: 1,
    }),
  ),
];

export function shopItem(id: string): ShopItem | undefined {
  return SHOP_ITEMS.find((i) => i.id === id);
}

// ─── Jokers de série ─────────────────────────────────────────────────────────

export type Joker = { id: string; since: string }; // since = jour local de l'achat (AAAA-MM-JJ)

/**
 * Jokers à utiliser maintenant : les jours ratés juste avant aujourd'hui (hier, avant-hier…)
 * qui séparent une série en cours d'aujourd'hui. On n'utilise des jokers que si TOUS les
 * jours ratés peuvent être couverts (sinon la série est perdue de toute façon : on garde
 * les jokers) et qu'un joker ne couvre qu'un jour postérieur (ou égal) à son achat.
 * Aujourd'hui n'est jamais couvert : on a jusqu'à minuit pour valider la journée.
 */
export function jokersToUse(
  isDone: (day: string) => boolean,
  frozen: ReadonlySet<string>,
  today: string,
  available: Joker[],
): { id: string; day: string }[] {
  if (available.length === 0) return [];
  const missed: string[] = [];
  let day = addDays(today, -1);
  while (!isDone(day) && !frozen.has(day)) {
    if (missed.length >= available.length) return []; // trop de jours ratés
    missed.push(day);
    day = addDays(day, -1);
  }
  // `day` est validé (ou déjà protégé) : il y a bien une série à sauver.
  if (missed.length === 0) return [];
  // Les plus anciens jokers couvrent les jours les plus anciens.
  const days = [...missed].sort();
  const jokers = [...available].sort((a, b) => a.since.localeCompare(b.since)).slice(0, days.length);
  if (jokers.some((j, i) => j.since > days[i])) return [];
  return jokers.map((j, i) => ({ id: j.id, day: days[i] }));
}
