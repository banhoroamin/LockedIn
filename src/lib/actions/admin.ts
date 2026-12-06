"use server";

// Administration : supprimer un compte, modérer les messages des défis,
// choisir les sessions qui comptent pour un défi.
// Chaque action vérifie d'abord que l'utilisateur connecté est admin.
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentProfile } from "@/lib/auth";
import { settleIfDue } from "@/lib/challenges/server";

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

/**
 * Admin : fait compter (ou retire) une session pour un défi, sans les règles habituelles
 * (une session ajoutée à la main peut compter). Limites gardées : le défi doit être en cours
 * (pas encore clôturé, sinon le pot est déjà distribué), la session terminée, faite par un
 * participant pendant la période du défi.
 */
export async function adminSetChallengeSession(challengeId: string, sessionId: string, counted: boolean): Promise<Result> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: "Action réservée à l'admin." };
  if (!z.uuid().safeParse(challengeId).success || !z.uuid().safeParse(sessionId).success) {
    return { ok: false, error: "Identifiant invalide." };
  }
  const db = createAdminClient();
  const [{ data: c }, { data: s }] = await Promise.all([
    db.from("challenges").select("status, starts_at, ends_at").eq("id", challengeId).maybeSingle(),
    db.from("sessions").select("user_id, status, started_at").eq("id", sessionId).maybeSingle(),
  ]);
  if (!c || !s) return { ok: false, error: "Introuvable." };
  if (c.status !== "active") return { ok: false, error: "Ce défi est clôturé : ses résultats ne changent plus." };

  if (counted) {
    const start = Date.parse(s.started_at);
    if (s.status !== "finished" || start < Date.parse(c.starts_at) || start >= Date.parse(c.ends_at)) {
      return { ok: false, error: "Session hors de la période du défi." };
    }
    const { data: member } = await db
      .from("challenge_participants")
      .select("user_id")
      .eq("challenge_id", challengeId)
      .eq("user_id", s.user_id)
      .eq("status", "joined")
      .maybeSingle();
    if (!member) return { ok: false, error: "Cette personne ne participe pas au défi." };
    const { error } = await db
      .from("challenge_sessions")
      .upsert({ challenge_id: challengeId, session_id: sessionId, user_id: s.user_id }, {
        onConflict: "challenge_id,session_id",
        ignoreDuplicates: true,
      });
    if (error) return { ok: false, error: error.message };
    await settleIfDue(challengeId); // une course peut être gagnée à cet instant
  } else {
    const { error } = await db.from("challenge_sessions").delete().eq("challenge_id", challengeId).eq("session_id", sessionId);
    if (error) return { ok: false, error: error.message };
  }
  revalidatePath(`/challenges/${challengeId}`);
  return { ok: true };
}
