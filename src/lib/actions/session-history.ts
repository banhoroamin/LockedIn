"use server";

// Ajout manuel, modification et suppression de sessions TERMINÉES.
// Règle anti-triche : une session ajoutée à la main, ou dont on modifie l'heure ou la
// durée, est marquée « ajoutée manuellement » : 0 pièce, hors classements et défis,
// mais elle compte dans les statistiques personnelles et la série.
import { revalidatePath } from "next/cache";
import { awardBadges } from "@/lib/progression/server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentProfile } from "@/lib/auth";
import { MAX_SESSION_SECONDS } from "@/lib/domain/timer";
import { zonedToUtc } from "@/lib/domain/time";
import { t } from "@/lib/i18n";
import type { Json } from "@/types/database";
import type { ActionState } from "./types";

const formSchema = z.object({
  activity_id: z.uuid(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  start_time: z.string().regex(/^\d{2}:\d{2}$/),
  hours: z.coerce.number().int().min(0).max(12),
  minutes: z.coerce.number().int().min(0).max(59),
  note: z.string().trim().max(280).default(""),
});

function parseForm(formData: FormData) {
  return formSchema.safeParse({
    activity_id: formData.get("activity_id"),
    date: formData.get("date"),
    start_time: formData.get("start_time"),
    hours: formData.get("hours") || 0,
    minutes: formData.get("minutes") || 0,
    note: formData.get("note") ?? "",
  });
}

/** Vérifie les bornes : durée entre 1 min et 12 h, pas dans le futur, pas de chevauchement. */
async function validateRange(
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

async function ownsActivity(userId: string, activityId: string) {
  const admin = createAdminClient();
  const { data } = await admin
    .from("activities")
    .select("id")
    .eq("id", activityId)
    .eq("user_id", userId)
    .maybeSingle();
  return Boolean(data);
}

function manualColumns(start: Date, durationSeconds: number) {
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

export async function addManualSession(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const profile = await getCurrentProfile();
  if (!profile) return { error: "unauthenticated" };
  const parsed = parseForm(formData);
  if (!parsed.success) return { error: t("common.error") };
  const f = parsed.data;

  if (!(await ownsActivity(profile.id, f.activity_id))) return { error: t("common.error") };
  const start = zonedToUtc(f.date, f.start_time, profile.timezone);
  const duration = f.hours * 3600 + f.minutes * 60;
  const problem = await validateRange(profile.id, start, duration);
  if (problem) return { error: problem };

  const admin = createAdminClient();
  const { error } = await admin.from("sessions").insert({
    user_id: profile.id,
    activity_id: f.activity_id,
    note: f.note,
    ...manualColumns(start, duration),
  });
  if (error) return { error: error.message };

  // Une session manuelle peut prolonger la série → badges de série.
  try {
    await awardBadges(profile, null, new Date());
  } catch (e) {
    console.error(e);
  }

  revalidatePath("/sessions");
  revalidatePath("/");
  redirect("/sessions");
}

export async function updateSession(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const profile = await getCurrentProfile();
  if (!profile) return { error: "unauthenticated" };
  const id = String(formData.get("id") ?? "");
  const parsed = parseForm(formData);
  if (!id || !parsed.success) return { error: t("common.error") };
  const f = parsed.data;

  const admin = createAdminClient();
  const { data: current } = await admin
    .from("sessions")
    .select("id, started_at, focus_seconds, status")
    .eq("id", id)
    .eq("user_id", profile.id)
    .maybeSingle();
  if (!current || current.status !== "finished") return { error: t("common.error") };
  if (!(await ownsActivity(profile.id, f.activity_id))) return { error: t("common.error") };

  const start = zonedToUtc(f.date, f.start_time, profile.timezone);
  const duration = f.hours * 3600 + f.minutes * 60;
  // Le formulaire affiche des minutes : on compare à la minute près.
  const timeChanged =
    Math.abs(start.getTime() - new Date(current.started_at).getTime()) >= 60_000 ||
    Math.floor(duration / 60) !== Math.floor(current.focus_seconds / 60);

  if (timeChanged) {
    const problem = await validateRange(profile.id, start, duration, id);
    if (problem) return { error: problem };
  }

  const { error } = await admin
    .from("sessions")
    .update({
      activity_id: f.activity_id,
      note: f.note,
      ...(timeChanged ? manualColumns(start, duration) : {}),
    })
    .eq("id", id)
    .eq("user_id", profile.id);
  if (error) return { error: error.message };

  revalidatePath("/sessions");
  revalidatePath(`/sessions/${id}`);
  redirect("/sessions");
}

export async function deleteSession(id: string): Promise<ActionState> {
  const profile = await getCurrentProfile();
  if (!profile) return { error: "unauthenticated" };
  const admin = createAdminClient();
  const { error } = await admin
    .from("sessions")
    .delete()
    .eq("id", id)
    .eq("user_id", profile.id)
    .eq("status", "finished");
  if (error) return { error: error.message };
  revalidatePath("/sessions");
  revalidatePath("/");
  return { ok: true };
}
