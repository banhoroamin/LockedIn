import { test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { canCreateTestUsers, createTestUser, deleteTestUser, signIn } from "../e2e/helpers/test-user";

// Chronomètre les parcours courants et affiche un tableau (médiane sur plusieurs essais).
// Lancer : npm run perf

const RUNS = 5;
const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const results: Record<string, number[]> = {};
const record = (name: string, ms: number) => (results[name] ??= []).push(Math.round(ms));

async function timed(name: string, fn: () => Promise<unknown>) {
  const t0 = performance.now();
  await fn();
  record(name, performance.now() - t0);
}

/** Attend qu'un texte apparaisse, en vérifiant à chaque image affichée (mesure précise). */
async function waitText(page: Page, selector: string, text: string) {
  await page.waitForFunction(
    ([sel, txt]) => [...document.querySelectorAll(sel)].some((el) => el.textContent?.includes(txt)),
    [selector, text] as const,
    { polling: "raf" },
  );
}

/** Temps d'une navigation interne (clic sur un onglet → contenu affiché). */
async function navTo(page: Page, link: string, heading: string, name: string) {
  // On attend que la page précédente ait fini de charger (sinon on mesure aussi sa fin).
  await page.waitForLoadState("networkidle");
  await timed(name, async () => {
    await page.getByRole("navigation", { name: "Navigation principale" }).getByRole("link", { name: link }).click();
    await waitText(page, "h1", heading);
  });
}

test("latence des parcours principaux", async ({ page }) => {
  test.skip(!canCreateTestUsers, "Supabase n'est pas configuré (.env.local)");
  const user = await createTestUser();
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false },
  });
  try {
    // Aller-retour brut vers Supabase (référence : le minimum incompressible).
    for (let i = 0; i < RUNS; i++) {
      await timed("Supabase : 1 requête simple (référence)", async () => await db.from("profiles").select("id").limit(1));
    }

    await signIn(page, user.email);
    await page.getByRole("button", { name: "Démarrer" }).waitFor();

    for (let i = 0; i < RUNS; i++) {
      await timed("Page d'accueil : chargement complet", async () => {
        await page.goto("/");
        await waitText(page, "button", "Démarrer");
      });
    }

    // Chrono : démarrer, pause, reprendre (temps jusqu'au changement visible ET jusqu'à la réponse serveur).
    await timed("Chrono : Démarrer → affiché", async () => {
      await page.getByRole("button", { name: "Démarrer" }).click();
      await waitText(page, "button", "Pause");
    });
    for (let i = 0; i < RUNS; i++) {
      const pauseResp = page.waitForResponse((r) => r.request().method() === "POST");
      const t0 = performance.now();
      await page.getByRole("button", { name: "Pause" }).click();
      await waitText(page, "p, span, div", "En pause");
      record("Chrono : Pause → affiché", performance.now() - t0);
      await pauseResp;
      record("Chrono : Pause → réponse serveur", performance.now() - t0);

      const resumeResp = page.waitForResponse((r) => r.request().method() === "POST");
      const t1 = performance.now();
      await page.getByRole("button", { name: "Reprendre" }).click();
      await waitText(page, "button", "Pause");
      record("Chrono : Reprendre → affiché", performance.now() - t1);
      await resumeResp;
      await page.waitForTimeout(300);
    }

    // Navigation entre onglets.
    for (let i = 0; i < RUNS; i++) {
      await navTo(page, "Stats", "Statistiques", "Onglet Stats");
      await navTo(page, "Amis", "Amis", "Onglet Amis");
      await navTo(page, "Profil", "Test E2E", "Onglet Profil");
      await navTo(page, "Accueil", "Salut Test !", "Onglet Accueil");
    }
  } finally {
    await deleteTestUser(user.id);
    console.log("\nLatence (médiane de " + RUNS + " essais, en ms) :");
    console.table(Object.fromEntries(Object.entries(results).map(([k, v]) => [k, { médiane: median(v), min: Math.min(...v), max: Math.max(...v) }])));
  }
});
