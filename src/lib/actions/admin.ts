"use server";

// Administration : supprimer un compte, modérer les messages des défis.
// Chaque action vérifie d'abord que l'utilisateur connecté est admin.
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentProfile } from "@/lib/auth";

type Result = { ok: true } | { ok: false; error: string };

async function requireAdmin() {
  const profile = await getCurrentProfile();
  return profile?.role === "admin" ? profile : null;
}

/** Supprime un compte et toutes ses données (sessions, amis, défis… via « on delete cascade »). */
export async function adminDeleteUser(userId: string): Promise<Result> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: "Action réservée à l'admin." };
  if (!z.uuid().safeParse(userId).success) return { ok: false, error: "Identifiant invalide." };
  if (userId === admin.id) return { ok: false, error: "Tu ne peux pas supprimer ton propre compte ici." };
  const db = createAdminClient();
  // Photos de profil : le stockage n'est pas supprimé automatiquement avec le compte.
  const { data: files } = await db.storage.from("avatars").list(userId);
  if (files && files.length > 0) await db.storage.from("avatars").remove(files.map((f) => `${userId}/${f.name}`));
  const { error } = await db.auth.admin.deleteUser(userId);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/admin");
  return { ok: true };
}

/** Masque (ou ré-affiche) un message du chat d'un défi. */
export async function adminModerateMessage(messageId: string, hidden: boolean): Promise<Result> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: "Action réservée à l'admin." };
  if (!z.uuid().safeParse(messageId).success) return { ok: false, error: "Identifiant invalide." };
  const { data, error } = await createAdminClient()
    .from("challenge_messages")
    .update({ deleted_at: hidden ? new Date().toISOString() : null })
    .eq("id", messageId)
    .select("challenge_id")
    .maybeSingle();
  if (error || !data) return { ok: false, error: "Message introuvable." };
  revalidatePath("/admin");
  revalidatePath(`/challenges/${data.challenge_id}`);
  return { ok: true };
}
