import { expect, test, type Browser } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { canCreateTestUsers, createTestUser, deleteTestUser, signIn } from "./helpers/test-user";

// Étape 4 : deux comptes jetables, Alice et Bob.
// Demande d'ami → acceptation → fil d'activité + réaction → statut en direct (Realtime)
// → profil → retrait de l'ami.

const db = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false },
  });

async function pageFor(browser: Browser, email: string) {
  const context = await browser.newContext({ ...test.info().project.use });
  const page = await context.newPage();
  await signIn(page, email);
  return page;
}

test.describe("amis", () => {
  test.skip(!canCreateTestUsers, "Supabase n'est pas configuré (.env.local)");
  test.describe.configure({ mode: "serial", timeout: 60_000 });

  let alice: { id: string; email: string };
  let bob: { id: string; email: string };
  let bobHandle = "";
  let bobActivity = "";

  test.beforeAll(async () => {
    alice = await createTestUser();
    bob = await createTestUser();
    bobHandle = `bob_${Date.now().toString(36)}`;
    await db().from("profiles").update({ display_name: "Bob E2E", handle: bobHandle }).eq("id", bob.id);
    const { data } = await db().from("activities").select("id").eq("user_id", bob.id).limit(1).single();
    bobActivity = data!.id;
  });
  test.afterAll(async () => {
    if (alice) await deleteTestUser(alice.id);
    if (bob) await deleteTestUser(bob.id);
  });

  test("demande d'ami puis acceptation", async ({ browser }) => {
    const a = await pageFor(browser, alice.email);
    await a.goto("/friends");
    await expect(a.getByText("Tu n'as pas encore d'amis ici").filter({ visible: true })).toBeVisible();
    await a.goto("/friends/manage");
    await a.getByRole("searchbox", { name: "Rechercher un ami" }).fill(`@${bobHandle}`);
    const result = a.getByRole("listitem").filter({ hasText: "Bob E2E" });
    await result.getByRole("button", { name: "Ajouter" }).click();
    await expect(result.getByRole("button", { name: "Annuler la demande" })).toBeVisible();

    const b = await pageFor(browser, bob.email);
    await expect(b.getByLabel("1 demande(s) d'ami").filter({ visible: true })).toBeVisible(); // pastille de la barre du bas
    await b.goto("/friends/manage");
    await b.getByRole("button", { name: "Accepter" }).click();
    await expect(b.getByRole("heading", { name: "Amis (1)" })).toBeVisible();
    await a.context().close();
    await b.context().close();
  });

  test("fil d'activité, réaction et statut en direct", async ({ browser }) => {
    const start = new Date(Date.now() - 50 * 60_000);
    const end = new Date(Date.now() - 5 * 60_000);
    const { error } = await db().from("sessions").insert({
      user_id: bob.id,
      activity_id: bobActivity,
      status: "finished",
      started_at: start.toISOString(),
      ended_at: end.toISOString(),
      segments: [{ kind: "focus", start: start.toISOString(), end: end.toISOString(), phase: 0 }],
      focus_seconds: 45 * 60,
      note: "Révisions e2e",
    });
    if (error) throw error;

    const a = await pageFor(browser, alice.email);
    await a.goto("/friends");
    const item = a.getByTestId("feed-item").filter({ hasText: "Révisions e2e", visible: true });
    await expect(item).toContainText("Bob E2E");
    await expect(item).toContainText("45 min");
    await expect(a.getByText("Aucun ami en session pour l'instant.").filter({ visible: true })).toBeVisible();

    // On attend la réponse du serveur avant de recharger la page.
    const saved = a.waitForResponse((r) => r.request().method() === "POST" && r.url().includes("/friends"));
    await item.getByRole("button", { name: "Réagir avec 🔥" }).click();
    await saved;
    await expect(item.getByRole("button", { name: "Réagir avec 🔥" })).toHaveAttribute("aria-pressed", "true");
    await a.reload();
    await expect(
      a.getByTestId("feed-item").filter({ hasText: "Révisions e2e", visible: true }).getByRole("button", { name: "Réagir avec 🔥" }),
    ).toContainText("1");

    // Bob démarre une session : elle apparaît chez Alice sans recharger (Supabase Realtime).
    await expect(a.locator("html")).toHaveAttribute("data-realtime", "ready", { timeout: 15_000 });
    const liveStart = new Date(Date.now() - 2 * 60_000).toISOString();
    const { error: liveErr } = await db().from("sessions").insert({
      user_id: bob.id,
      activity_id: bobActivity,
      status: "running",
      started_at: liveStart,
      segments: [{ kind: "focus", start: liveStart, end: null, phase: 0 }],
      note: "En direct e2e",
    });
    if (liveErr) throw liveErr;
    await expect(a.getByText(/en focus/)).toBeVisible({ timeout: 15_000 });
    await expect(a.getByTestId("live-clock").filter({ visible: true })).toHaveText(/^0[2-3]:\d\d$/);
    await a.screenshot({ path: "test-results/friends-feed.png" });

    // Bob, lui, voit la réaction d'Alice sur sa session (non cliquable).
    const b = await pageFor(browser, bob.email);
    await b.goto("/friends");
    const own = b.getByTestId("feed-item").filter({ hasText: "Révisions e2e", visible: true });
    await expect(own).toContainText("Toi");
    await expect(own.getByText("🔥")).toBeVisible();
    await expect(own.getByRole("button")).toHaveCount(0);
    await a.context().close();
    await b.context().close();
  });

  test("profil d'un ami puis retrait", async ({ browser }) => {
    const a = await pageFor(browser, alice.email);
    await a.goto(`/u/${bobHandle}`);
    await expect(a.getByRole("heading", { name: "Bob E2E" })).toBeVisible();
    await expect(a.getByText("Cette semaine")).toBeVisible();
    await expect(a.getByText("Révisions e2e")).toBeVisible();

    await a.getByRole("button", { name: "Retirer" }).click();
    await a.getByRole("dialog").getByRole("button", { name: "Retirer" }).click();
    await expect(a.getByText("Ce profil n'est visible que par ses amis.")).toBeVisible();
    await expect(a.getByRole("button", { name: "Ajouter" })).toBeVisible();
    await a.context().close();
  });
});
