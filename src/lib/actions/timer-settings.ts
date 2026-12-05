"use server";

// Réglages du chronomètre : Pomodoro par défaut et mode strict.
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/auth";
import { t } from "@/lib/i18n";
import type { ActionState } from "./types";

const schema = z.object({
  focus: z.coerce.number().int().min(1).max(180),
  short_break: z.coerce.number().int().min(1).max(60),
  long_break: z.coerce.number().int().min(1).max(120),
  cycles: z.coerce.number().int().min(1).max(12),
  auto_continue: z.boolean(),
  strict_mode_seconds: z.coerce.number().int().min(0).max(600),
});

export async function updateTimerSettings(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await getCurrentUser();
  if (!user) return { error: "unauthenticated" };
  const parsed = schema.safeParse({
    focus: formData.get("focus"),
    short_break: formData.get("short_break"),
    long_break: formData.get("long_break"),
    cycles: formData.get("cycles"),
    auto_continue: formData.get("auto_continue") === "on",
    strict_mode_seconds: formData.get("strict_mode_seconds") ?? 0,
  });
  if (!parsed.success) return { error: t("common.error") };
  const { strict_mode_seconds, ...pomodoro } = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({
      pomodoro_defaults: pomodoro,
      strict_mode_seconds: strict_mode_seconds === 0 ? null : Math.max(5, strict_mode_seconds),
    })
    .eq("id", user.id);
  if (error) return { error: error.message };
  revalidatePath("/", "layout");
  return { ok: true };
}
