import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { canCreateTestUsers, deleteTestUser, signIn } from "./helpers/test-user";

// Inscription : un nouveau compte qui termine son profil reçoit 100 pièces de bienvenue.

const db = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false },
  });

test.describe("inscription", () => {
  test.skip(!canCreateTestUsers, "Supabase n'est pas configuré (.env.local)");

  let userId = "";
  test.afterAll(async () => {
    if (userId) await deleteTestUser(userId);
  });

  test("nouveau compte : 100 pièces de bienvenue", async ({ page }) => {
    // Compte créé mais PAS activé (comme après un premier code de connexion).
    const email = `lockedin-e2e-new-${Date.now().toString(36)}@example.com`;
    const { data, error } = await db().auth.admin.createUser({ email, email_confirm: true });
    if (error) throw error;
    userId = data.user.id;

    await signIn(page, email);
    await expect(page.getByRole("button", { name: "Créer mon profil" })).toBeVisible();
    const invite = page.getByLabel(/code d'invitation/i);
    if (await invite.count()) await invite.fill(process.env.INVITE_CODE ?? "");
    await page.getByLabel("Pseudo (@handle)").fill(`e2e_new_${Date.now().toString(36)}`);
    await page.getByLabel("Nom affiché").fill("Nouveau E2E");
    await page.getByRole("button", { name: "Créer mon profil" }).click();

    await expect(page.getByTestId("home-coins").filter({ visible: true })).toHaveText("100", { timeout: 15_000 });
    const { data: rows } = await db().from("coin_ledger").select("amount, note").eq("user_id", userId);
    expect(rows).toEqual([{ amount: 100, note: "bienvenue" }]);
  });
});
