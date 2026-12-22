import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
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

    // Cadran : réglable au clavier (5 min par cran) ; le chrono s'arrêtera à cette durée.
    const dial = page.getByRole("slider");
    await dial.press("ArrowRight");
    await dial.press("ArrowRight");
    await expect(dial).toHaveAttribute("aria-valuetext", "10 min");
    await page.getByRole("button", { name: "Démarrer" }).click();
    await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
    await expect(page.getByText("Arrêt à 10 min").filter({ visible: true })).toBeVisible();

    await page.getByRole("button", { name: "Pause" }).click();
    await expect(page.getByText("En pause")).toBeVisible();
    await page.getByRole("button", { name: "Reprendre" }).click();
    await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();

    // Absence simulée (écran verrouillé ou autre app) : au retour, l'app demande où on était.
    const setVisibility = (state: "hidden" | "visible") =>
      page.evaluate((s) => {
        Object.defineProperty(document, "visibilityState", { configurable: true, get: () => s });
        if (s === "visible") {
          // On recule l'heure de départ de 10 s pour simuler une vraie absence.
          for (const k of Object.keys(localStorage)) {
            if (k.startsWith("lockedin:left:")) localStorage.setItem(k, String(Number(localStorage.getItem(k)) - 10_000));
          }
        }
        document.dispatchEvent(new Event("visibilitychange"));
      }, state);
    await setVisibility("hidden");
    await setVisibility("visible");
    const away = page.getByRole("dialog", { name: "Bon retour ! Tu étais où ?" });
    await expect(away).toBeVisible();
    await away.getByRole("button", { name: "J'avais juste verrouillé l'écran" }).click();
    await expect(away).toBeHidden();
    await expect(page.getByRole("button", { name: "Pause" })).toBeVisible(); // toujours en cours

    await page.waitForTimeout(2_000);
    await page.getByRole("button", { name: "Terminer" }).click();
    await expect(page).toHaveURL(/\/sessions\/.+\/recap$/);
    await expect(page.getByRole("heading", { name: /Session terminée/ })).toBeVisible();
    await expect(page.getByText("Pauses manuelles")).toBeVisible();
  });

  const db = () =>
    createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });

  /** Crée un chrono de 10 min déjà commencé depuis `elapsedSeconds`. */
  async function runningSession(elapsedSeconds: number) {
    const { data: activity } = await db().from("activities").select("id").eq("user_id", user.id).limit(1).single();
    const start = new Date(Date.now() - elapsedSeconds * 1000).toISOString();
    const { data, error } = await db()
      .from("sessions")
      .insert({
        user_id: user.id,
        activity_id: activity!.id,
        mode: "stopwatch",
        status: "running",
        started_at: start,
        target_seconds: 600,
        segments: [{ kind: "focus", start, end: null, phase: 0 }],
        pauses: [],
      })
      .select("id")
      .single();
    if (error) throw error;
    return { id: data.id as string, end: Date.parse(start) + 600_000 };
  }
  const saved = async (id: string) =>
    (await db().from("sessions").select("status, focus_seconds, coins_earned, ended_at").eq("id", id).single()).data!;

  test("à la durée choisie : ça sonne, le chrono s'arrête et le récap s'ouvre", async ({ page }) => {
    // On compte les bips demandés au navigateur (le son lui-même ne s'entend pas en test).
    await page.addInitScript(() => {
      const w = window as unknown as { bips: number };
      w.bips = 0;
      const original = AudioContext.prototype.createOscillator;
      AudioContext.prototype.createOscillator = function () {
        w.bips++;
        return original.call(this);
      };
    });
    await signIn(page, user.email);
    await expect(page.getByRole("button", { name: "Démarrer" })).toBeVisible();
    const s = await runningSession(585);
    await page.goto("/");
    await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`/sessions/${s.id}/recap$`), { timeout: 30_000 });
    expect(await page.evaluate(() => (window as unknown as { bips: number }).bips)).toBe(15);
    const row = await saved(s.id);
    expect(row).toMatchObject({ status: "finished", focus_seconds: 600 });
    expect(row.coins_earned).toBeGreaterThan(0);
    expect(Date.parse(row.ended_at)).toBe(s.end);
  });

  test("réseau coupé à la fin : le chrono s'arrête quand même, le récap s'ouvre au retour du réseau", async ({ page, context }) => {
    await signIn(page, user.email);
    await expect(page.getByRole("button", { name: "Démarrer" })).toBeVisible();
    const s = await runningSession(590);
    await page.goto("/");
    await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
    await context.setOffline(true);
    const recap = page.getByRole("button", { name: "Voir le récap" });
    await expect(recap).toBeEnabled({ timeout: 20_000 });
    await expect(page.getByText("10:00", { exact: true }).filter({ visible: true })).toBeVisible();
    await context.setOffline(false);
    await recap.click();
    await expect(page).toHaveURL(new RegExp(`/sessions/${s.id}/recap$`));
  });

  test("app fermée : le job de la minute termine la session à la bonne heure", async ({ request }) => {
    const s = await runningSession(900); // devait s'arrêter il y a 5 min
    const res = await request.get("/api/cron/tick", { headers: { authorization: `Bearer ${process.env.CRON_SECRET}` } });
    expect(res.ok()).toBe(true);
    const row = await saved(s.id);
    expect(row).toMatchObject({ status: "finished", focus_seconds: 600 });
    expect(Date.parse(row.ended_at)).toBe(s.end);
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
