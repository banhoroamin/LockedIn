"use server";

// Amis et réactions. Toutes les écritures passent par le serveur (client admin),
// après avoir vérifié qui est l'utilisateur et qu'il a le droit de faire l'action.
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentProfile } from "@/lib/auth";
import { isReactionEmoji, otherUserId, relationOf, type Relation } from "@/lib/domain/friends";
import type { FriendshipRow } from "@/types/database";
import { notify } from "@/lib/notifications/server";
import { encourageBucket } from "@/lib/domain/notifications";

export type FriendActionResult = { ok: true } | { ok: false; error: FriendErrorCode };
export type FriendErrorCode =
  | "unauthenticated"
  | "invalid_input"
  | "not_found"
  | "not_allowed"
  | "server_error";

export type UserCard = {
  id: string;
  handle: string;
  display_name: string;
  avatar_url: string | null;
  avatar_color: string;
  title: string | null; // titre acheté en boutique (id d'objet)
  avatar_frame: string | null; // cadre d'avatar acheté en boutique (id d'objet)
};

const CARD_COLUMNS = "id, handle, display_name, avatar_url, avatar_color, title, avatar_frame";

async function me() {
  const profile = await getCurrentProfile();
  return profile && profile.is_activated ? profile : null;
}

const nameOf = (p: { display_name: string; handle: string }) => p.display_name || `@${p.handle}`;

function done(): FriendActionResult {
  // Recalcule les pages Amis et les profils /u/… (la page affichée est renvoyée avec la réponse).
  revalidatePath("/friends", "layout");
  revalidatePath("/u/[handle]", "page");
  return { ok: true };
}

function fail(error: unknown): FriendActionResult {
  console.error(error);
  return { ok: false, error: "server_error" };
}

/** Ligne `friendships` entre deux personnes (dans un sens ou dans l'autre). */
async function findPair(a: string, b: string): Promise<FriendshipRow | null> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("friendships")
    .select("*")
    .or(`and(requester_id.eq.${a},addressee_id.eq.${b}),and(requester_id.eq.${b},addressee_id.eq.${a})`)
    .maybeSingle();
  if (error) throw error;
  return data;
}

// ─── Recherche ───────────────────────────────────────────────────────────────

/**
 * Cherche des membres par pseudo (début du @handle) ou par nom affiché.
 * Passe par le serveur car les profils « amis seulement » sont invisibles
 * aux non-amis : on ne renvoie que le strict minimum (pseudo, nom, avatar).
 */
export async function searchUsers(
  query: string,
): Promise<{ ok: true; users: (UserCard & { relation: Relation })[] } | { ok: false; error: FriendErrorCode }> {
  const profile = await me();
  if (!profile) return { ok: false, error: "unauthenticated" };

  // On ne garde que lettres, chiffres, espaces et « _ » (et on retire le @ éventuel).
  const q = query.replace(/^@+/, "").replace(/[^\p{L}\p{N} _]/gu, "").trim().slice(0, 40);
  if (q.length < 2) return { ok: true, users: [] };
  const like = q.replace(/_/g, "\\_"); // « _ » est un joker en SQL : on l'échappe

  try {
    const admin = createAdminClient();
    const base = () => {
      let req = admin.from("profiles").select(CARD_COLUMNS).eq("is_activated", true).neq("id", profile.id);
      if (profile.role !== "admin") req = req.eq("is_demo", false);
      return req.limit(10);
    };
    const [byHandle, byName] = await Promise.all([
      base().ilike("handle", `${like.toLowerCase()}%`),
      base().ilike("display_name", `%${like}%`),
    ]);
    if (byHandle.error) throw byHandle.error;
    if (byName.error) throw byName.error;

    const users = new Map<string, UserCard>();
    for (const u of [...(byHandle.data ?? []), ...(byName.data ?? [])]) users.set(u.id, u as UserCard);
    const list = [...users.values()].slice(0, 10);

    // Relation actuelle avec chaque résultat (pour afficher le bon bouton).
    const ids = list.map((u) => u.id);
    const { data: links } = ids.length
      ? await admin
          .from("friendships")
          .select("*")
          .or(`requester_id.eq.${profile.id},addressee_id.eq.${profile.id}`)
      : { data: [] as FriendshipRow[] };
    const byOther = new Map((links ?? []).map((f) => [otherUserId(f, profile.id), f]));

    return {
      ok: true,
      users: list.map((u) => ({ ...u, relation: relationOf(byOther.get(u.id), profile.id) })),
    };
  } catch (error) {
    console.error(error);
    return { ok: false, error: "server_error" };
  }
}

// ─── Demandes d'ami ──────────────────────────────────────────────────────────

/** Envoie une demande. Si l'autre m'en avait déjà envoyé une, on devient amis directement. */
export async function sendFriendRequest(targetId: string): Promise<FriendActionResult> {
  const profile = await me();
  if (!profile) return { ok: false, error: "unauthenticated" };
  if (!z.uuid().safeParse(targetId).success || targetId === profile.id) {
    return { ok: false, error: "invalid_input" };
  }

  try {
    const admin = createAdminClient();
    const { data: target } = await admin
      .from("profiles")
      .select("id, is_activated, is_demo")
      .eq("id", targetId)
      .maybeSingle();
    if (!target || !target.is_activated || (target.is_demo && profile.role !== "admin")) {
      return { ok: false, error: "not_found" };
    }

    const existing = await findPair(profile.id, targetId);
    if (existing) {
      if (existing.status === "pending" && existing.addressee_id === profile.id) {
        return acceptFriendRequest(existing.id);
      }
      return done(); // déjà amis, ou demande déjà envoyée
    }

    const { error } = await admin
      .from("friendships")
      .insert({ requester_id: profile.id, addressee_id: targetId });
    // 23505 = doublon : l'autre a envoyé sa demande au même moment → on accepte la sienne.
    if (error?.code === "23505") {
      const again = await findPair(profile.id, targetId);
      if (again?.status === "pending" && again.addressee_id === profile.id) return acceptFriendRequest(again.id);
      return done();
    }
    if (error) throw error;
    await notify({
      userId: targetId,
      kind: "friend_request",
      title: "Nouvelle demande d'ami 👋",
      body: `${nameOf(profile)} veut t'ajouter en ami.`,
      url: "/friends/manage",
      dedupKey: `friend_request:${profile.id}:${targetId}`,
    });
    return done();
  } catch (error) {
    return fail(error);
  }
}

/** Accepte une demande reçue. */
export async function acceptFriendRequest(friendshipId: string): Promise<FriendActionResult> {
  const profile = await me();
  if (!profile) return { ok: false, error: "unauthenticated" };
  if (!z.uuid().safeParse(friendshipId).success) return { ok: false, error: "invalid_input" };

  try {
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("friendships")
      .update({ status: "accepted", accepted_at: new Date().toISOString() })
      .eq("id", friendshipId)
      .eq("addressee_id", profile.id) // seul le destinataire peut accepter
      .eq("status", "pending")
      .select("id, requester_id")
      .maybeSingle();
    if (error) throw error;
    if (!data) return { ok: false, error: "not_found" };
    await notify({
      userId: data.requester_id,
      kind: "friend_accepted",
      title: "Demande acceptée 🤝",
      body: `${nameOf(profile)} et toi êtes maintenant amis.`,
      url: `/u/${profile.handle}`,
      dedupKey: `friend_accepted:${data.id}`,
    });
    return done();
  } catch (error) {
    return fail(error);
  }
}

/** Refuser une demande reçue, annuler une demande envoyée ou retirer un ami : on supprime la ligne. */
export async function deleteFriendship(friendshipId: string): Promise<FriendActionResult> {
  const profile = await me();
  if (!profile) return { ok: false, error: "unauthenticated" };
  if (!z.uuid().safeParse(friendshipId).success) return { ok: false, error: "invalid_input" };

  try {
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("friendships")
      .delete()
      .eq("id", friendshipId)
      .or(`requester_id.eq.${profile.id},addressee_id.eq.${profile.id}`)
      .select("id")
      .maybeSingle();
    if (error) throw error;
    if (!data) return { ok: false, error: "not_found" };
    return done();
  } catch (error) {
    return fail(error);
  }
}

// ─── Réactions ───────────────────────────────────────────────────────────────

/** Ajoute ou retire mon emoji sur la session (terminée) d'un ami. */
export async function toggleReaction(sessionId: string, emoji: string): Promise<FriendActionResult> {
  const profile = await me();
  if (!profile) return { ok: false, error: "unauthenticated" };
  if (!z.uuid().safeParse(sessionId).success || !isReactionEmoji(emoji)) {
    return { ok: false, error: "invalid_input" };
  }

  try {
    const admin = createAdminClient();
    const { data: session } = await admin
      .from("sessions")
      .select("id, user_id, status")
      .eq("id", sessionId)
      .maybeSingle();
    if (!session || session.status !== "finished") return { ok: false, error: "not_found" };
    // On ne réagit qu'aux sessions de ses amis (pas aux siennes).
    if (session.user_id === profile.id) return { ok: false, error: "not_allowed" };
    const { data: friends } = await admin.rpc("are_friends", { a: profile.id, b: session.user_id });
    if (!friends) return { ok: false, error: "not_allowed" };

    const key = { session_id: sessionId, user_id: profile.id, emoji };
    const { data: removed, error: delError } = await admin
      .from("reactions")
      .delete()
      .match(key)
      .select("emoji");
    if (delError) throw delError;
    if (!removed?.length) {
      const { error } = await admin.from("reactions").insert(key);
      if (error && error.code !== "23505") throw error;
    }
    return done();
  } catch (error) {
    return fail(error);
  }
}

// ─── Encouragements ──────────────────────────────────────────────────────────

/** « Allez ! » : envoie une notification d'encouragement à un ami (une fois par 10 min max). */
export async function encourageFriend(friendId: string): Promise<FriendActionResult> {
  const profile = await me();
  if (!profile) return { ok: false, error: "unauthenticated" };
  if (!z.uuid().safeParse(friendId).success || friendId === profile.id) return { ok: false, error: "invalid_input" };
  try {
    const link = await findPair(profile.id, friendId);
    if (link?.status !== "accepted") return { ok: false, error: "not_allowed" };
    await notify({
      userId: friendId,
      kind: "encourage",
      title: `${nameOf(profile)} t'encourage 💪`,
      body: "Allez, tu peux le faire !",
      url: "/friends",
      dedupKey: `encourage:${profile.id}:${friendId}:${encourageBucket(Date.now())}`,
    });
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}
