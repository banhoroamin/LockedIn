// Lectures de sessions pour les pages (avec le client « utilisateur » : la RLS s'applique).
import "server-only";
import { createClient } from "@/lib/supabase/server";
import { DEFAULT_POMODORO, type PomodoroConfig } from "@/lib/domain/timer";
import { localDateKey, zonedToUtc } from "@/lib/domain/time";
import type { Profile } from "@/types/database";
import type { ActivityLite } from "./types";

export async function getActiveActivities(userId: string): Promise<ActivityLite[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("activities")
    .select("id, name, emoji, color")
    .eq("user_id", userId)
    .is("archived_at", null)
    .order("sort_order")
    .order("created_at");
  return data ?? [];
}

export function pomodoroDefaultsOf(profile: Profile): PomodoroConfig {
  return { ...DEFAULT_POMODORO, ...(profile.pomodoro_defaults as Partial<PomodoroConfig>) };
}

/** Temps de focus des sessions terminées commencées aujourd'hui (jour local). */
export async function getTodayFocusSeconds(profile: Profile): Promise<number> {
  const today = localDateKey(new Date(), profile.timezone);
  const startOfDay = zonedToUtc(today, "00:00", profile.timezone);
  const supabase = await createClient();
  const { data } = await supabase
    .from("sessions")
    .select("focus_seconds")
    .eq("user_id", profile.id)
    .eq("status", "finished")
    .gte("started_at", startOfDay.toISOString());
  return (data ?? []).reduce((acc, s) => acc + s.focus_seconds, 0);
}
