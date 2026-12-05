"use server";

// Notifications : enregistrer / retirer un appareil, régler ses notifications, tester.
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentProfile } from "@/lib/auth";
import { sendTest } from "@/lib/notifications/server";

type Result = { ok: true; devices?: number } | { ok: false; error: string };

async function me() {
  const profile = await getCurrentProfile();
  return profile && profile.is_activated ? profile : null;
}

const subscriptionSchema = z.object({
  // l'adresse fournie par le service de push du navigateur (Apple, Google, Mozilla…)
  endpoint: z.url().startsWith("https://").max(1000),
  keys: z.object({ p256dh: z.string().min(10).max(200), auth: z.string().min(10).max(100) }),
});

/** Enregistre l'abonnement push de CET appareil. */
export async function savePushSubscription(input: unknown, userAgent: string): Promise<Result> {
  const profile = await me();
  if (!profile) return { ok: false, error: "unauthenticated" };
  const parsed = subscriptionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid_input" };
  const { endpoint, keys } = parsed.data;
  const admin = createAdminClient();
  // Un appareil = un abonnement. S'il était lié à un autre compte (changement de compte
  // sur le même téléphone), il passe au compte actuel.
  const { error } = await admin.from("push_subscriptions").upsert(
    { user_id: profile.id, endpoint, p256dh: keys.p256dh, auth: keys.auth, user_agent: userAgent.slice(0, 200) },
    { onConflict: "endpoint" },
  );
  if (error) return { ok: false, error: "server_error" };
  return { ok: true };
}

export async function removePushSubscription(endpoint: string): Promise<Result> {
  const profile = await me();
  if (!profile) return { ok: false, error: "unauthenticated" };
  await createAdminClient().from("push_subscriptions").delete().eq("endpoint", endpoint).eq("user_id", profile.id);
  return { ok: true };
}

const settingsSchema = z
  .object({
    timer: z.boolean(),
    reminder: z.boolean(),
    streak: z.boolean(),
    friends: z.boolean(),
    leaderboard: z.boolean(),
    challenges: z.boolean(),
    reminder_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  })
  .partial();

export async function updateNotificationSettings(input: unknown): Promise<Result> {
  const profile = await me();
  if (!profile) return { ok: false, error: "unauthenticated" };
  const parsed = settingsSchema.safeParse(input);
  if (!parsed.success || Object.keys(parsed.data).length === 0) return { ok: false, error: "invalid_input" };
  const { error } = await createAdminClient()
    .from("notification_settings")
    .upsert({ user_id: profile.id, ...parsed.data, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
  if (error) return { ok: false, error: "server_error" };
  revalidatePath("/settings");
  return { ok: true };
}

export async function sendTestNotification(): Promise<Result> {
  const profile = await me();
  if (!profile) return { ok: false, error: "unauthenticated" };
  const { devices } = await sendTest(profile.id);
  return { ok: true, devices };
}

