// Comptes de test jetables pour les tests de bout en bout.
// On passe par la clé secrète Supabase (lue dans .env.local) : création du compte,
// activation, puis lien de connexion généré directement — aucun e-mail n'est envoyé.
// Chaque test supprime son compte à la fin (les sessions partent avec, en cascade).
import { existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import type { Page } from "@playwright/test";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;

/** Faux si Supabase n'est pas configuré : les tests concernés sont alors ignorés. */
export const canCreateTestUsers = Boolean(url && secret);

function admin() {
  return createClient(url!, secret!, { auth: { persistSession: false } });
}

export async function createTestUser() {
  const db = admin();
  // Suffixe aléatoire : plusieurs fichiers de test peuvent créer un compte à la même milliseconde.
  const uid = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const email = `lockedin-e2e-${uid}@example.com`;
  const { data: created, error } = await db.auth.admin.createUser({ email, email_confirm: true });
  if (error) throw error;
  const id = created.user.id;
  const { error: upd } = await db
    .from("profiles")
    .update({
      is_activated: true,
      handle: `e2e_${uid}`,
      display_name: "Test E2E",
      timezone: "Europe/Paris",
      onboarded_at: new Date().toISOString(),
    })
    .eq("id", id);
  if (upd) throw upd;
  return { id, email };
}

/** Connecte la page Playwright au compte (via le lien magique, comme un vrai clic dans l'e-mail). */
export async function signIn(page: Page, email: string) {
  const { data, error } = await admin().auth.admin.generateLink({ type: "magiclink", email });
  if (error) throw error;
  // Ferme d'avance la bannière « Installe LockedIn », qui recouvre le bas de l'écran.
  await page.addInitScript(() => localStorage.setItem("lockedin:install-dismissed", "1"));
  await page.goto(`/auth/callback?token_hash=${data.properties.hashed_token}&type=magiclink`);
}

export async function deleteTestUser(id: string) {
  await admin().auth.admin.deleteUser(id);
}
