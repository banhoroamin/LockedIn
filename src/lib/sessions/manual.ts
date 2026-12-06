// Sessions ajoutées à la main (par soi-même ou par l'admin pour quelqu'un d'autre) :
// vérifications communes et colonnes à écrire.
// Fichier « server-only » (et PAS « use server ») : ces fonctions ne vérifient pas
// l'utilisateur connecté, elles ne doivent pas être appelables depuis le navigateur.
import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { MAX_SESSION_SECONDS } from "@/lib/domain/timer";
import { t } from "@/lib/i18n";
import type { Json } from "@/types/database";

/** Vérifie les bornes : durée entre 1 min et 12 h, pas dans le futur, pas de chevauchement. */
export async function validateRange(
  userId: string,
  start: Date,
  durationSeconds: number,
  ignoreId?: string,
): Promise<string | null> {
  if (durationSeconds < 60) return t("sessions.errors.tooShort");
  if (durationSeconds > MAX_SESSION_SECONDS) return t("sessions.errors.tooLong");
  const end = new Date(start.getTime() + durationSeconds * 1000);
  if (end.getTime() > Date.now() + 60_000) return t("sessions.errors.future");

  const admin = createAdminClient();
  let query = admin
    .from("sessions")
    .select("id")
    .eq("user_id", userId)
    .lt("started_at", end.toISOString())
    .or(`ended_at.gt.${start.toISOString()},ended_at.is.null`)
    .limit(1);
  if (ignoreId) query = query.neq("id", ignoreId);
  const { data } = await query;
  if (data && data.length > 0) return t("sessions.errors.overlap");
  return null;
}

export async function ownsActivity(userId: string, activityId: string) {
  const admin = createAdminClient();
  const { data } = await admin
    .from("activities")
    .select("id")
    .eq("id", activityId)
    .eq("user_id", userId)
    .maybeSingle();
  return Boolean(data);
}

export function manualColumns(start: Date, durationSeconds: number) {
  const end = new Date(start.getTime() + durationSeconds * 1000);
  return {
    status: "finished" as const,
    mode: "stopwatch" as const,
    started_at: start.toISOString(),
    ended_at: end.toISOString(),
    segments: [
      { kind: "focus", start: start.toISOString(), end: end.toISOString(), phase: 0 },
    ] as unknown as Json[],
    pauses: [] as Json[],
    pomodoro_config: null,
    pomodoro_phase: null,
    target_seconds: null,
    phase_seq: 0,
    focus_blocks_done: 0,
    focus_seconds: durationSeconds,
    break_seconds: 0,
    is_manual: true,
    coins_earned: 0,
  };
}
