import { expect, test } from "@playwright/test";
import { canCreateTestUsers, createTestUser, deleteTestUser, signIn } from "./helpers/test-user";

// Parcours clés de l'étape 2 : chrono (démarrer → pause → reprendre → terminer → récap)
// et historique (ajout manuel → modification → suppression).

test.describe("chrono et historique", () => {
  test.skip(!canCreateTestUsers, "Supabase n'est pas configuré (.env.local)");
  test.describe.configure({ mode: "serial", timeout: 60_000 });

  let user: { id: string; email: string };
  test.beforeAll(async () => {
    user = await createTestUser();
  });
  test.afterAll(async () => {
    if (user) await deleteTestUser(user.id);
  });

  test("session chrono complète jusqu'au récap", async ({ page }) => {
    await signIn(page, user.email);
    await expect(page.getByRole("button", { name: "Démarrer" })).toBeVisible();

    await page.getByRole("button", { name: "Démarrer" }).click();
    await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();

    await page.getByRole("button", { name: "Pause" }).click();
    await expect(page.getByText("En pause")).toBeVisible();
    await page.getByRole("button", { name: "Reprendre" }).click();
    await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();

    await page.waitForTimeout(2_000);
    await page.getByRole("button", { name: "Terminer" }).click();
    await expect(page).toHaveURL(/\/sessions\/.+\/recap$/);
    await expect(page.getByRole("heading", { name: /Session terminée/ })).toBeVisible();
    await expect(page.getByText("Pauses manuelles")).toBeVisible();
  });

  test("ajout manuel, modification et suppression", async ({ page }) => {
    await signIn(page, user.email);
    await page.goto("/sessions/new");

    // Hier à 10:00, pour ne chevaucher aucune session du test précédent.
    const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
    await page.getByLabel("Date").filter({ visible: true }).fill(yesterday);
    await page.getByLabel("Heure de début").filter({ visible: true }).fill("10:00");
    await page.getByLabel("heures").filter({ visible: true }).fill("1");
    await page.getByLabel("minutes").filter({ visible: true }).fill("30");
    await page.getByLabel("Note (facultatif)").filter({ visible: true }).fill("Test e2e");
    await page.getByRole("button", { name: "Enregistrer" }).click();

    await expect(page).toHaveURL(/\/sessions$/);
    const row = page.getByRole("link", { name: /Test e2e/ });
    await expect(row).toContainText("1 h 30");
    await expect(row).toContainText("ajoutée manuellement");

    await row.click();
    await page.getByLabel("heures").filter({ visible: true }).fill("0");
    await page.getByLabel("minutes").filter({ visible: true }).fill("45");
    await page.getByRole("button", { name: "Enregistrer" }).click();
    await expect(page).toHaveURL(/\/sessions$/);
    await expect(page.getByRole("link", { name: /Test e2e/ })).toContainText("45 min");

    await page.getByRole("link", { name: /Test e2e/ }).click();
    await page.getByRole("button", { name: "Supprimer" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Supprimer" }).click();
    await expect(page).toHaveURL(/\/sessions$/);
    await expect(page.getByRole("link", { name: /Test e2e/ })).toHaveCount(0);
  });
});
