"use server";

// Server Actions = fonctions exécutées sur le serveur, appelées directement par les formulaires.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentUser } from "@/lib/auth";
import { profileSchema } from "@/lib/domain/profile";
import { WELCOME_COINS, WELCOME_NOTE } from "@/lib/domain/points";
import { SUPABASE_URL } from "@/lib/env";
import { t } from "@/lib/i18n";
import type { ActionState } from "./types";

// Convertit le FormData d'un formulaire de profil en objet validé.
function parseProfile(formData: FormData) {
  return profileSchema.safeParse({
    handle: formData.get("handle") ?? "",
    display_name: formData.get("display_name") ?? "",
    bio: formData.get("bio") ?? "",
    timezone: formData.get("timezone") ?? "",
    daily_goal_minutes: formData.get("daily_goal_minutes") ?? "",
    visibility: formData.get("visibility") ?? "friends",
    avatar_color: formData.get("avatar_color") ?? undefined,
  });
}

// Transforme les erreurs de validation en messages lisibles, champ par champ.
function zodFieldErrors(
  issues: { path: PropertyKey[]; message: string }[],
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of issues) {
    const field = String(issue.path[0]);
    if (out[field]) continue;
    out[field] =
      field === "handle" ? t("profile.handleInvalid") : t("common.error");
  }
  return out;
}

/** Fin de l'inscription : code d'invitation + pseudo + préférences → compte activé. */
export async function completeOnboarding(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  // 1. Code d'invitation (si INVITE_CODE est défini dans les variables d'environnement).
  const expected = (process.env.INVITE_CODE ?? "").trim();
  const given = String(formData.get("invite_code") ?? "").trim();
  if (expected && given.toLowerCase() !== expected.toLowerCase()) {
    return { fieldErrors: { invite_code: t("onboarding.invalidInvite") } };
  }

  // 2. Validation des champs du profil.
  const parsed = parseProfile(formData);
  if (!parsed.success) {
    return { fieldErrors: zodFieldErrors(parsed.error.issues) };
  }

  // 3. Rôle admin automatique pour les e-mails listés dans ADMIN_EMAILS.
  const admins = (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  const isAdmin = Boolean(user.email && admins.includes(user.email.toLowerCase()));

  // 4. Écriture avec le client admin : `is_activated` et `role` sont protégés
  //    et ne peuvent pas être modifiés depuis le navigateur.
  const admin = createAdminClient();
  const { error } = await admin
    .from("profiles")
    .update({
      ...parsed.data,
      is_activated: true,
      onboarded_at: new Date().toISOString(),
      ...(isAdmin ? { role: "admin" as const } : {}),
    })
    .eq("id", user.id);

  if (error) {
    if (error.code === "23505") {
      return { fieldErrors: { handle: t("profile.handleTaken") } };
    }
    return { error: error.message };
  }

  // 5. Cadeau de bienvenue : 100 pièces, une seule fois (on vérifie qu'il n'a pas déjà été donné).
  const { data: gift } = await admin
    .from("coin_ledger")
    .select("id")
    .eq("user_id", user.id)
    .eq("reason", "adjustment")
    .eq("note", WELCOME_NOTE)
    .limit(1);
  if ((gift ?? []).length === 0) {
    const { error: giftError } = await admin
      .from("coin_ledger")
      .insert({ user_id: user.id, amount: WELCOME_COINS, reason: "adjustment", note: WELCOME_NOTE });
    // Un cadeau raté ne doit pas bloquer l'inscription.
    if (giftError) console.error("cadeau de bienvenue", giftError);
  }

  revalidatePath("/", "layout");
  redirect("/");
}

/** Modification du profil depuis les paramètres (la RLS garantit qu'on ne modifie que le sien). */
export async function updateProfile(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const parsed = parseProfile(formData);
  if (!parsed.success) {
    return { fieldErrors: zodFieldErrors(parsed.error.issues) };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update(parsed.data)
    .eq("id", user.id);

  if (error) {
    if (error.code === "23505") {
      return { fieldErrors: { handle: t("profile.handleTaken") } };
    }
    return { error: error.message };
  }

  revalidatePath("/", "layout");
  return { ok: true };
}

/**
 * Enregistre l'URL de la nouvelle photo (déjà envoyée dans Supabase Storage par le navigateur)
 * ou la retire (url = null). On vérifie que l'URL pointe bien vers le dossier de l'utilisateur.
 */
export async function setAvatarUrl(url: string | null): Promise<ActionState> {
  const user = await getCurrentUser();
  if (!user) return { error: "unauthenticated" };

  const allowedPrefix = `${SUPABASE_URL}/storage/v1/object/public/avatars/${user.id}/`;
  if (url !== null && !url.startsWith(allowedPrefix)) {
    return { error: "invalid avatar url" };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ avatar_url: url })
    .eq("id", user.id);
  if (error) return { error: error.message };

  // Nettoyage : on supprime les anciennes photos du dossier.
  const { data: files } = await supabase.storage.from("avatars").list(user.id);
  const keep = url?.split("/").pop();
  const toRemove = (files ?? [])
    .filter((f) => f.name !== keep)
    .map((f) => `${user.id}/${f.name}`);
  if (toRemove.length) await supabase.storage.from("avatars").remove(toRemove);

  revalidatePath("/", "layout");
  return { ok: true };
}
