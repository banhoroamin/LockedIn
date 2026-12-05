// Fonctions serveur pour récupérer l'utilisateur connecté et son profil.
import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/types/database";

export type CurrentUser = { id: string; email: string | null };

// `cache` évite de refaire la requête si plusieurs composants l'appellent pendant le même rendu.
// getClaims() vérifie la signature du jeton de connexion SUR PLACE (clé publique ES256 du
// projet, mise en cache) : pas d'aller-retour vers Supabase, contrairement à getUser().
// Le proxy (src/proxy.ts) a déjà rafraîchi le jeton s'il était expiré.
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return null;
  return { id: claims.sub, email: typeof claims.email === "string" ? claims.email : null };
});

export const getCurrentProfile = cache(async (): Promise<Profile | null> => {
  const user = await getCurrentUser();
  if (!user) return null;
  const supabase = await createClient();
  const { data } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single();
  return data ?? null;
});

/**
 * À appeler en haut des pages réservées aux membres.
 * - pas connecté → /login
 * - connecté mais compte pas encore activé (code d'invitation) → /onboarding
 */
export async function requireProfile(): Promise<Profile> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const profile = await getCurrentProfile();
  if (!profile || !profile.is_activated) redirect("/onboarding");
  return profile;
}
