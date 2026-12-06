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

export type ShopKind = "freeze" | "accent" | "title" | "frame" | "effect" | "share";

export type ShopItem = {
  id: string;
  kind: ShopKind;
  name: string;
  emoji: string;
  description: string;
  price: number;
  /** Nombre maximum en réserve (1 pour un objet permanent). */
  maxOwned: number;
  /** Badge à posséder pour pouvoir l'acheter (id de src/lib/domain/progression.ts). */
  requiresBadge?: string;
};

// ─── Phase 2 : titres, cadres, effets de fin de session, thèmes de partage ─────

/** Titres de profil (affichés sous le nom). Les plus prestigieux demandent le badge assorti. */
export const TITLES: { id: string; name: string; price: number; requiresBadge?: string }[] = [
  { id: "title_focused", name: "Concentré·e", price: 200 },
  { id: "title_zen", name: "Esprit zen", price: 300 },
  { id: "title_workhorse", name: "Bourreau de travail", price: 300 },
  { id: "title_early", name: "Lève-tôt", price: 300, requiresBadge: "early_bird" },
  { id: "title_night", name: "Oiseau de nuit", price: 300, requiresBadge: "night_owl" },
  { id: "title_marathon", name: "Marathonien·ne", price: 400, requiresBadge: "marathon" },
  { id: "title_champion", name: "Champion·ne", price: 500, requiresBadge: "challenge_win" },
  { id: "title_unstoppable", name: "Inarrêtable", price: 500, requiresBadge: "streak_30" },
];

export function titleName(id: string | null | undefined): string | null {
  return TITLES.find((t) => t.id === id)?.name ?? null;
}

/** Cadres d'avatar : un anneau autour de la photo (`ring` = fond CSS de l'anneau). */
export const FRAMES: { id: string; name: string; price: number; ring: string; requiresBadge?: string }[] = [
  { id: "frame_paper", name: "Papier", price: 250, ring: "linear-gradient(135deg, #f1ebdf, #cfc4af)" },
  { id: "frame_gold", name: "Or", price: 250, ring: "linear-gradient(135deg, #f3c76a, #a14a07 50%, #f3c76a)" },
  {
    id: "frame_flame",
    name: "Flamme",
    price: 250,
    ring: "conic-gradient(from 200deg, #f0773c, #fcd34d, #b13a0a, #f0773c)",
    requiresBadge: "streak_30",
  },
];

export function frameRing(id: string | null | undefined): string | null {
  return FRAMES.find((f) => f.id === id)?.ring ?? null;
}

/** Animations de l'écran de fin de session. */
export const EFFECTS: { id: string; name: string; emoji: string; price: number }[] = [
  { id: "effect_confetti", name: "Confettis", emoji: "🎉", price: 300 },
  { id: "effect_ink", name: "Encre qui coule", emoji: "🖋️", price: 300 },
  { id: "effect_stamp", name: "Tampon", emoji: "🔖", price: 300 },
];

export type ShareTheme = {
  id: string;
  name: string;
  background: string; // fond (couleur ou dégradé CSS)
  text: string;
  muted: string;
  accent: string; // chiffres mis en avant, barre du jour
  bar: string; // jours avec l'objectif atteint
  barOff: string; // jours sans l'objectif
  card: string; // fond des encadrés
  logoBg: string;
  logoText: string;
};

/** Thèmes de l'image partagée. « encre » = celui du design Papier, gratuit. */
export const SHARE_THEMES: (ShareTheme & { price: number })[] = [
  {
    id: "encre",
    name: "Encre",
    price: 0,
    background: "#15130f",
    text: "#f1ebdf",
    muted: "#a69e8e",
    accent: "#f0773c",
    bar: "#f1ebdf",
    barOff: "#3a352c",
    card: "rgba(241,235,223,0.07)",
    logoBg: "#f1ebdf",
    logoText: "#15130f",
  },
  {
    id: "share_paper",
    name: "Papier",
    price: 200,
    background: "#f3ede2",
    text: "#1b1a17",
    muted: "#635d51",
    accent: "#b13a0a",
    bar: "#1b1a17",
    barOff: "#dcd2c0",
    card: "rgba(27,26,23,0.06)",
    logoBg: "#15130f",
    logoText: "#f1ebdf",
  },
  {
    id: "share_ember",
    name: "Braise",
    price: 200,
    background: "linear-gradient(160deg, #f0773c 0%, #b13a0a 60%, #5a1d05 100%)",
    text: "#fbf8f2",
    muted: "#fde0cf",
    accent: "#fcd34d",
    bar: "#fbf8f2",
    barOff: "rgba(251,248,242,0.25)",
    card: "rgba(21,19,15,0.18)",
    logoBg: "#15130f",
    logoText: "#fbf8f2",
  },
  {
    id: "share_midnight",
    name: "Minuit",
    price: 200,
    background: "linear-gradient(160deg, #1e1035 0%, #0b0b12 60%)",
    text: "#ffffff",
    muted: "#a1a1aa",
    accent: "#a78bfa",
    bar: "#7c3aed",
    barOff: "#3f3f46",
    card: "rgba(255,255,255,0.06)",
    logoBg: "#7c3aed",
    logoText: "#ffffff",
  },
];

export function shareTheme(id: string | null | undefined): ShareTheme {
  return SHARE_THEMES.find((t) => t.id === id) ?? SHARE_THEMES[0];
}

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
  ...TITLES.map(
    (t): ShopItem => ({
      id: t.id,
      kind: "title",
      name: `Titre « ${t.name} »`,
      emoji: "🏷️",
      description: "Affiché sous ton nom : profil, classement, fil d'activité, défis.",
      price: t.price,
      maxOwned: 1,
      requiresBadge: t.requiresBadge,
    }),
  ),
  ...FRAMES.map(
    (f): ShopItem => ({
      id: f.id,
      kind: "frame",
      name: `Cadre ${f.name}`,
      emoji: "🖼️",
      description: "Un anneau autour de ta photo, visible partout où elle apparaît.",
      price: f.price,
      maxOwned: 1,
      requiresBadge: f.requiresBadge,
    }),
  ),
  ...EFFECTS.map(
    (e): ShopItem => ({
      id: e.id,
      kind: "effect",
      name: `Effet ${e.name}`,
      emoji: e.emoji,
      description: "Animation sur l'écran de fin de session.",
      price: e.price,
      maxOwned: 1,
    }),
  ),
  ...SHARE_THEMES.filter((t) => t.price > 0).map(
    (t): ShopItem => ({
      id: t.id,
      kind: "share",
      name: `Thème de partage ${t.name}`,
      emoji: "📸",
      description: "Change les couleurs de l'image que tu partages (story et carré).",
      price: t.price,
      maxOwned: 1,
    }),
  ),
];

export function shopItem(id: string): ShopItem | undefined {
  return SHOP_ITEMS.find((i) => i.id === id);
}

/** Emplacement du profil où s'équipe chaque genre d'objet (les jokers ne s'équipent pas). */
export const EQUIP_COLUMN = {
  title: "title",
  frame: "avatar_frame",
  effect: "recap_effect",
  share: "share_theme",
} as const satisfies Partial<Record<ShopKind, string>>;

export type EquipSlot = keyof typeof EQUIP_COLUMN;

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
