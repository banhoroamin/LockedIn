// Mini-système de traduction, sans dépendance.
// Utilisation : t("auth.codeSent", { email: "a@b.c" })
// La langue est fixée à "fr" pour l'instant ; ajouter "en"/"de" ici plus tard.
import { fr, type Messages } from "./fr";

const dictionaries: Record<string, Messages> = { fr };
const currentLocale = "fr";

// Construit le type union de toutes les clés « a.b.c » qui mènent à une chaîne.
type Paths<T, P extends string = ""> = {
  [K in keyof T & string]: T[K] extends string
    ? `${P}${K}`
    : Paths<T[K], `${P}${K}.`>;
}[keyof T & string];

export type TranslationKey = Paths<Messages>;

export function t(
  key: TranslationKey,
  vars?: Record<string, string | number>,
): string {
  const dict = dictionaries[currentLocale];
  const value = key
    .split(".")
    .reduce<unknown>(
      (obj, part) => (obj as Record<string, unknown> | undefined)?.[part],
      dict,
    );
  if (typeof value !== "string") return key; // clé manquante : on l'affiche telle quelle
  if (!vars) return value;
  return value.replace(/\{(\w+)\}/g, (_, name: string) =>
    name in vars ? String(vars[name]) : `{${name}}`,
  );
}

/** Toutes les valeurs d'un groupe de messages (ex. les citations du mode concentration). */
export function tGroup(group: "focusMode.quotes"): string[] {
  const [a, b] = group.split(".");
  const dict = dictionaries[currentLocale] as unknown as Record<string, Record<string, Record<string, string>>>;
  return Object.values(dict[a][b]);
}
