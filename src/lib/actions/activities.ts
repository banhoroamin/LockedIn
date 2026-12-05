"use server";

// Création / modification / archivage des activités.
// On utilise le client « utilisateur » : la RLS garantit qu'on ne touche qu'à ses propres activités.
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/auth";
import { t } from "@/lib/i18n";
import type { ActionState } from "./types";

const CATEGORIES = [
  "study",
  "work",
  "reading",
  "sport",
  "code",
  "creative",
  "other",
] as const;

const activitySchema = z.object({
  name: z.string().trim().min(1).max(30),
  emoji: z.string().trim().min(1).max(16),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  category: z.enum(CATEGORIES),
});

function parse(formData: FormData) {
  return activitySchema.safeParse({
    name: formData.get("name"),
    emoji: formData.get("emoji"),
    color: formData.get("color"),
    category: formData.get("category"),
  });
}

function friendlyError(error: { code?: string; message: string }): ActionState {
  if (error.code === "23505") return { fieldErrors: { name: t("activities.nameTaken") } };
  return { error: error.message };
}

export async function createActivity(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await getCurrentUser();
  if (!user) return { error: "unauthenticated" };
  const parsed = parse(formData);
  if (!parsed.success) return { error: t("common.error") };

  const supabase = await createClient();
  // Nouvelle activité placée en dernier. (Lecture simple plutôt qu'un comptage HEAD,
  // nettement plus lent, voir countIncomingRequests.)
  const { data: existing } = await supabase.from("activities").select("id").eq("user_id", user.id);
  const count = existing?.length ?? 0;

  const { error } = await supabase
    .from("activities")
    .insert({ ...parsed.data, user_id: user.id, sort_order: count });
  if (error) return friendlyError(error);

  revalidatePath("/settings/activities");
  return { ok: true };
}

export async function updateActivity(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const id = String(formData.get("id") ?? "");
  const parsed = parse(formData);
  if (!id || !parsed.success) return { error: t("common.error") };

  const supabase = await createClient();
  const { error } = await supabase
    .from("activities")
    .update(parsed.data)
    .eq("id", id);
  if (error) return friendlyError(error);

  revalidatePath("/settings/activities");
  return { ok: true };
}

/** Archive (archived = true) ou restaure une activité. */
export async function setActivityArchived(
  id: string,
  archived: boolean,
): Promise<ActionState> {
  const supabase = await createClient();
  const { error } = await supabase
    .from("activities")
    .update({ archived_at: archived ? new Date().toISOString() : null })
    .eq("id", id);
  if (error) return friendlyError(error);
  revalidatePath("/settings/activities");
  return { ok: true };
}
