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
import { zonedToUtc } from "@/lib/domain/time";
import { t } from "@/lib/i18n";
import { manualColumns, ownsActivity, validateRange } from "@/lib/sessions/manual";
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
