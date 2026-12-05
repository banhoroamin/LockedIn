import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { canCreateTestUsers, createTestUser, deleteTestUser, signIn } from "./helpers/test-user";

// Étape 5 : classement entre amis (rangs, écart, session manuelle exclue) et global.

const db = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false },
  });

test.describe("classement", () => {
  test.skip(!canCreateTestUsers, "Supabase n'est pas configuré (.env.local)");
  test.describe.configure({ mode: "serial", timeout: 60_000 });

  let me: { id: string; email: string };
  let rival: { id: string; email: string };

  /** Ajoute une session terminée (finie il y a 1 min) de `minutes` minutes. */
  async function addSession(userId: string, minutes: number, isManual = false) {
    const { data: act } = await db().from("activities").select("id").eq("user_id", userId).limit(1).single();
    const end = new Date(Date.now() - 60_000);
    const start = new Date(end.getTime() - minutes * 60_000);
    const { error } = await db().from("sessions").insert({
      user_id: userId,
      activity_id: act!.id,
      status: "finished",
      started_at: start.toISOString(),
      ended_at: end.toISOString(),
      segments: [{ kind: "focus", start: start.toISOString(), end: end.toISOString(), phase: 0 }],
      focus_seconds: minutes * 60,
      is_manual: isManual,
    });
    if (error) throw error;
  }

  test.beforeAll(async () => {
    me = await createTestUser();
    rival = await createTestUser();
    await db().from("profiles").update({ display_name: "Rival E2E" }).eq("id", rival.id);
    const { error } = await db()
      .from("friendships")
      .insert({ requester_id: me.id, addressee_id: rival.id, status: "accepted", accepted_at: new Date().toISOString() });
    if (error) throw error;
    await addSession(me.id, 20);
    await addSession(me.id, 120, true); // manuelle : ne doit PAS compter
    await addSession(rival.id, 50);
  });
  test.afterAll(async () => {
    if (me) await deleteTestUser(me.id);
    if (rival) await deleteTestUser(rival.id);
  });

  test("classement entre amis de la semaine", async ({ page }) => {
    await signIn(page, me.email);
    // Carte sur l'accueil.
    await expect(page.getByTestId("home-rank").filter({ visible: true })).toHaveText("2e");
    // le rang (en haut à droite) mène au classement
    await page.getByRole("link", { name: "2e sur 2 parmi tes amis" }).filter({ visible: true }).click();

    await expect(page).toHaveURL(/\/leaderboard/);
    const rows = page.getByTestId("leaderboard-row");
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0)).toContainText("Rival E2E");
    await expect(rows.nth(0)).toContainText("50 min");
    await expect(rows.nth(1)).toContainText("(toi)");
    await expect(rows.nth(1)).toContainText("20 min"); // la session manuelle de 2 h est exclue
    await expect(page.getByTestId("my-rank").filter({ visible: true })).toHaveText("Tu es 2e sur 2");
    await expect(page.getByText("Plus que 30 min pour dépasser Rival E2E")).toBeVisible();
    await page.screenshot({ path: "test-results/leaderboard.png" });

    // Une nouvelle session terminée : le classement se met à jour tout seul (Realtime).
    await expect(page.locator("html")).toHaveAttribute("data-realtime", "ready", { timeout: 15_000 });
    await addSession(me.id, 40);
    await expect(page.getByTestId("my-rank").filter({ visible: true })).toHaveText("Tu es en tête 👑", { timeout: 15_000 });
  });

  test("classement global : profil privé absent", async ({ page }) => {
    await signIn(page, me.email);
    await page.goto("/leaderboard?scope=global&period=week");
    await expect(page.getByText(/tu n'apparais pas dans le classement global/).filter({ visible: true })).toBeVisible();
    await expect(page.getByTestId("leaderboard-row").filter({ hasText: "(toi)" })).toHaveCount(0);

    await db().from("profiles").update({ visibility: "public" }).eq("id", me.id);
    await page.reload();
    await expect(page.getByTestId("leaderboard-row").filter({ hasText: "(toi)" })).toHaveCount(1);
    await expect(page.getByTestId("leaderboard-row").filter({ hasText: "Rival E2E" })).toHaveCount(0); // rival privé
  });
});
