import { expect, test } from "@playwright/test";

// Parcours clé de l'étape 1 : un visiteur non connecté est envoyé vers la connexion
// (ou vers la page d'aide si Supabase n'est pas encore configuré).

test("la page de connexion propose le code e-mail, sans bouton Google tant qu'il n'est pas activé", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "Connexion" })).toBeVisible();
  await expect(page.getByLabel("Adresse e-mail").filter({ visible: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Recevoir mon code" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Continuer avec Google" })).toHaveCount(0);
});

test("un e-mail invalide affiche une erreur sans appeler le serveur", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Adresse e-mail").filter({ visible: true }).fill("pas-un-email@");
  // on désactive la validation HTML native pour tester notre propre message
  await page.locator("form").evaluate((f) => f.setAttribute("novalidate", ""));
  await page.getByRole("button", { name: "Recevoir mon code" }).click();
  await expect(page.getByText("Adresse e-mail invalide.")).toBeVisible();
});

test("un visiteur non connecté ne voit pas l'accueil", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/(login|setup)/);
});

test("le manifest PWA est servi", async ({ request }) => {
  const res = await request.get("/manifest.webmanifest");
  expect(res.ok()).toBeTruthy();
  const manifest = await res.json();
  expect(manifest.name).toBe("LockedIn");
  expect(manifest.display).toBe("standalone");
  const icon = await request.get(manifest.icons[0].src);
  expect(icon.headers()["content-type"]).toContain("image/png");
});
