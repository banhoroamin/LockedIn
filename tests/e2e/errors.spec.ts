import { expect, test } from "@playwright/test";
import { canCreateTestUsers, createTestUser, deleteTestUser, signIn } from "./helpers/test-user";

// Étape 9 : pages d'erreur et comportement sans réseau.

test.describe("erreurs et réseau", () => {
  test.skip(!canCreateTestUsers, "Supabase n'est pas configuré (.env.local)");
  test.describe.configure({ timeout: 60_000 });

  let user: { id: string; email: string };
  test.beforeAll(async () => {
    user = await createTestUser();
  });
  test.afterAll(async () => {
    if (user) await deleteTestUser(user.id);
  });

  test("adresse inconnue : page 404 en français", async ({ page }) => {
    // (un visiteur non connecté est d'abord envoyé vers /login : on se connecte)
    await signIn(page, user.email);
    await page.goto("/cette-page-n-existe-pas");
    await expect(page.getByRole("heading", { name: "404 · Page introuvable" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Retour à l'accueil" })).toBeVisible();
  });

  test("profil introuvable : 404 dans la mise en page (barre du bas conservée)", async ({ page }) => {
    await signIn(page, user.email);
    await page.goto("/u/personne_inconnue_xyz");
    await expect(page.getByRole("heading", { name: "404 · Page introuvable" })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Navigation principale" })).toBeVisible();
  });

  test("bandeau hors connexion et action sans réseau : message, la page reste utilisable", async ({ page, context }) => {
    await signIn(page, user.email);
    await page.goto("/friends/manage");
    const search = page.getByRole("searchbox").or(page.getByRole("textbox")).filter({ visible: true }).first();
    await expect(search).toBeVisible();

    await context.setOffline(true);
    await expect(page.getByRole("status").filter({ hasText: "Hors connexion" })).toBeVisible();
    await search.fill("lychaos");
    await expect(page.getByText("Pas de connexion internet").filter({ visible: true })).toBeVisible();
    // la page n'a pas planté : le champ est toujours là avec le texte saisi
    await expect(search).toHaveValue("lychaos");
    await expect(page.getByRole("heading", { name: "Quelque chose s'est mal passé" })).toHaveCount(0);

    await context.setOffline(false);
    await expect(page.getByRole("status").filter({ hasText: "Hors connexion" })).toHaveCount(0);
  });
});
