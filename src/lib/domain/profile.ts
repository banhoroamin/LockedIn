// Règles liées au profil, partagées entre le navigateur et le serveur.
import { z } from "zod";

export const HANDLE_REGEX = /^[a-z0-9_]{3,20}$/;

/** Nettoie une saisie de pseudo : enlève le @, les espaces, passe en minuscules. */
export function normalizeHandle(input: string): string {
  return input.trim().replace(/^@+/, "").toLowerCase();
}

export function isValidHandle(handle: string): boolean {
  return HANDLE_REGEX.test(handle);
}

/** Initiales affichées quand il n'y a pas de photo (« Sarah Martin » → « SM »). */
export function initials(name: string, fallback = "?"): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return fallback;
  const letters =
    parts.length === 1
      ? parts[0].slice(0, 2)
      : parts[0][0] + parts[parts.length - 1][0];
  return letters.toUpperCase();
}

/** Vérifie qu'un fuseau horaire IANA est reconnu par le moteur JS. */
export function isValidTimezone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("fr-FR", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export const COLOR_PALETTE = [
  "#7c3aed",
  "#2563eb",
  "#0891b2",
  "#059669",
  "#65a30d",
  "#d97706",
  "#dc2626",
  "#db2777",
] as const;

// Schéma de validation des champs de profil modifiables (utilisé côté serveur).
export const profileSchema = z.object({
  handle: z
    .string()
    .transform(normalizeHandle)
    .refine(isValidHandle, "handleInvalid"),
  display_name: z.string().trim().min(1).max(40),
  bio: z.string().trim().max(160).default(""),
  timezone: z.string().refine(isValidTimezone, "timezone"),
  daily_goal_minutes: z.coerce.number().int().min(10).max(1440),
  visibility: z.enum(["friends", "public"]),
  avatar_color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .default("#7c3aed"),
});

export type ProfileInput = z.infer<typeof profileSchema>;
