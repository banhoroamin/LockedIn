import { writeFileSync } from "node:fs";
import { expect, test, type Browser } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { canCreateTestUsers, createTestUser, deleteTestUser, signIn } from "./helpers/test-user";

// Étape 8 : réglages des notifications, encouragement, alertes du chrono, job planifié,
// image de partage, page admin.
// (L'envoi réel sur un téléphone ne se teste pas ici : on vérifie la file d'envoi.)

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

const outbox = async (userId: string, kind: string) =>
  (await db().from("notification_outbox").select("title, body, send_at, session_id").eq("user_id", userId).eq("kind", kind)).data ?? [];

test.describe("notifications, partage, admin", () => {
  test.skip(!canCreateTestUsers, "Supabase n'est pas configuré (.env.local)");
  test.describe.configure({ mode: "serial", timeout: 60_000 });

  let alice: { id: string; email: string };
  let bob: { id: string; email: string };

  test.beforeAll(async () => {
    alice = await createTestUser();
    bob = await createTestUser();
    await db().from("profiles").update({ display_name: "Alice Notif" }).eq("id", alice.id);
    await db().from("profiles").update({ display_name: "Bob Notif" }).eq("id", bob.id);
    const { error } = await db()
      .from("friendships")
      .insert({ requester_id: alice.id, addressee_id: bob.id, status: "accepted", accepted_at: new Date().toISOString() });
    if (error) throw error;
  });
  test.afterAll(async () => {
    if (alice) await deleteTestUser(alice.id);
    if (bob) await deleteTestUser(bob.id);
  });

  test("réglages : interrupteurs et heure du rappel", async ({ browser }) => {
    const b = await pageFor(browser, bob.email);
    await b.goto("/settings");
    await expect(b.getByText("Notifications", { exact: true }).filter({ visible: true })).toBeVisible();
    const leaderboard = b.getByRole("switch", { name: "Classement" });
    await expect(leaderboard).toBeChecked();
    await leaderboard.click();
    await expect(leaderboard).not.toBeChecked();
    await b.getByLabel("Heure du rappel quotidien").fill("21:30");
    await b.getByLabel("Heure du rappel quotidien").blur();
    await expect
      .poll(async () => (await db().from("notification_settings").select("leaderboard, reminder_time").eq("user_id", bob.id).maybeSingle()).data)
      .toEqual({ leaderboard: false, reminder_time: "21:30:00" });
    await b.context().close();
  });

  test("encouragement « Allez ! » à un ami en session", async ({ browser }) => {
    const { data: act } = await db().from("activities").select("id").eq("user_id", bob.id).limit(1).single();
    const start = new Date(Date.now() - 5 * 60_000).toISOString();
    await db().from("sessions").insert({
      user_id: bob.id,
      activity_id: act!.id,
      status: "running",
      started_at: start,
      segments: [{ kind: "focus", start, end: null, phase: 0 }],
    });

    const a = await pageFor(browser, alice.email);
    await a.goto("/friends");
    await a.getByRole("button", { name: "Encourager Bob Notif" }).click();
    await expect(a.getByRole("button", { name: "Encourager Bob Notif" })).toBeDisabled();
    await expect.poll(async () => (await outbox(bob.id, "encourage")).map((n) => n.title)).toEqual(["Alice Notif t'encourage 💪"]);
    // Un 2e clic (après rechargement) dans les 10 minutes ne renvoie rien.
    await a.reload();
    await a.getByRole("button", { name: "Encourager Bob Notif" }).click();
    await a.waitForTimeout(1000);
    expect(await outbox(bob.id, "encourage")).toHaveLength(1);
    await a.context().close();
    await db().from("sessions").delete().eq("user_id", bob.id);
  });

  test("Pomodoro : fins de blocs programmées, effacées à la pause", async ({ browser }) => {
    const a = await pageFor(browser, alice.email);
    await a.getByRole("radio", { name: /Pomodoro/ }).click();
    await a.getByRole("button", { name: "Démarrer" }).click();
    await expect(a.getByRole("button", { name: "Pause" })).toBeVisible();
    await expect.poll(async () => (await outbox(alice.id, "timer")).length).toBeGreaterThan(1);
    const [first] = (await outbox(alice.id, "timer")).sort((x, y) => x.send_at.localeCompare(y.send_at));
    expect(first.title).toBe("Bloc de focus terminé 🎉");
    // Fin du 1er bloc ≈ dans 25 min (durée par défaut)
    const minutes = (Date.parse(first.send_at) - Date.now()) / 60_000;
    expect(minutes).toBeGreaterThan(23);
    expect(minutes).toBeLessThan(26);

    await a.getByRole("button", { name: "Pause" }).click();
    await expect.poll(async () => (await outbox(alice.id, "timer")).length).toBe(0);
    await a.context().close();
    await db().from("sessions").delete().eq("user_id", alice.id);
  });

  test("fin de bloc pendant que l'app est ouverte : l'alerte prévue part quand même", async ({ browser }) => {
    // Bloc de 25 min commencé il y a 24 min 54 s : il se termine dans ~6 s.
    const { data: act } = await db().from("activities").select("id").eq("user_id", alice.id).limit(1).single();
    const start = new Date(Date.now() - (25 * 60 - 6) * 1000);
    const end = new Date(start.getTime() + 25 * 60_000).toISOString();
    const { data: session, error } = await db()
      .from("sessions")
      .insert({
        user_id: alice.id,
        activity_id: act!.id,
        status: "running",
        mode: "pomodoro",
        started_at: start.toISOString(),
        pomodoro_config: { focus: 25, short_break: 5, long_break: 15, cycles: 4, auto_continue: true },
        pomodoro_phase: "focus",
        segments: [{ kind: "focus", start: start.toISOString(), end: null, phase: 0 }],
      })
      .select("id")
      .single();
    if (error) throw error;
    // L'alerte que le serveur aurait programmée au démarrage.
    const dedup = `timer:${session!.id}:phase:0:test`;
    await db().from("notification_outbox").insert({
      user_id: alice.id,
      kind: "timer",
      title: "Bloc de focus terminé 🎉",
      session_id: session!.id,
      send_at: end,
      dedup_key: dedup,
    });

    // L'app ouverte voit la fin du bloc et se synchronise : l'alerte ne doit PAS être effacée,
    // elle doit être envoyée (sent_at rempli).
    const a = await pageFor(browser, alice.email);
    await expect(a.getByRole("button", { name: "Terminer" })).toBeVisible();
    await expect
      .poll(
        async () => (await db().from("notification_outbox").select("sent_at").eq("dedup_key", dedup).maybeSingle()).data,
        { timeout: 30_000 },
      )
      .toMatchObject({ sent_at: expect.any(String) });
    await a.context().close();
    await db().from("sessions").delete().eq("user_id", alice.id);
  });

  test("job planifié : protégé, et « Tu es toujours là ? » après 4 h", async ({ request }) => {
    expect((await request.get("/api/cron/tick")).status()).toBe(401);

    const { data: act } = await db().from("activities").select("id").eq("user_id", alice.id).limit(1).single();
    const start = new Date(Date.now() - 5 * 3600_000).toISOString();
    await db().from("sessions").insert({
      user_id: alice.id,
      activity_id: act!.id,
      status: "running",
      started_at: start,
      last_interaction_at: start,
      segments: [{ kind: "focus", start, end: null, phase: 0 }],
    });
    const res = await request.get("/api/cron/tick", { headers: { authorization: `Bearer ${process.env.CRON_SECRET}` } });
    expect(res.status()).toBe(200);
    expect((await outbox(alice.id, "still_there")).map((n) => n.title)).toEqual(["Tu es toujours là ? 👀"]);
    await db().from("sessions").delete().eq("user_id", alice.id);
  });

  test("chrono terminé app fermée : l'ami dépassé cette semaine est prévenu", async ({ request }) => {
    const activityOf = async (id: string) =>
      (await db().from("activities").select("id").eq("user_id", id).limit(1).single()).data!.id;
    const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
    await db().from("sessions").delete().in("user_id", [alice.id, bob.id]);
    // Alice : 5 min cette semaine. Bob : chrono de 10 min qui devait s'arrêter il y a 2 min.
    const a = await db().from("sessions").insert({
      user_id: alice.id, activity_id: await activityOf(alice.id), mode: "stopwatch", status: "finished",
      started_at: ago(8), ended_at: ago(3), focus_seconds: 300,
      segments: [{ kind: "focus", start: ago(8), end: ago(3), phase: 0 }], pauses: [],
    });
    const b = await db().from("sessions").insert({
      user_id: bob.id, activity_id: await activityOf(bob.id), mode: "stopwatch", status: "running",
      started_at: ago(12), target_seconds: 600,
      segments: [{ kind: "focus", start: ago(12), end: null, phase: 0 }], pauses: [],
    });
    expect(a.error ?? b.error).toBeNull();
    const res = await request.get("/api/cron/tick", { headers: { authorization: `Bearer ${process.env.CRON_SECRET}` } });
    expect(res.ok()).toBe(true);
    const sent = await outbox(alice.id, "overtaken");
    expect(sent).toHaveLength(1);
    expect(sent[0].title).toBe("Bob Notif t'a dépassé 😱");
  });

  test("image de partage (story et carré)", async ({ browser }) => {
    const a = await pageFor(browser, alice.email);
    for (const [format, w, h] of [["story", 1080, 1920], ["square", 1080, 1080]] as const) {
      const res = await a.request.get(`/share-image?format=${format}`);
      expect(res.headers()["content-type"]).toBe("image/png");
      const png = await res.body();
      // largeur et hauteur sont écrites dans l'en-tête du PNG (octets 16 à 23)
      expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([w, h]);
      writeFileSync(`test-results/share-${format}.png`, png);
    }
    await a.goto("/stats");
    await a.getByRole("button", { name: "Partager" }).click();
    const preview = a.getByRole("img", { name: "Aperçu de l'image à partager" });
    await expect(preview).toBeVisible();
    await expect.poll(() => preview.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    await a.screenshot({ path: "test-results/share-dialog.png" });
    await a.context().close();
  });

  test("admin : liste des membres, réservée au rôle admin", async ({ browser }) => {
    const b = await pageFor(browser, bob.email);
    await b.goto("/admin");
    // (le code HTTP reste 200 à cause de l'affichage progressif : on vérifie le contenu)
    await expect(b.getByRole("heading", { name: "404" })).toBeVisible();
    await expect(b.getByTestId("admin-users")).toHaveCount(0);
    await b.context().close();

    await db().from("profiles").update({ role: "admin" }).eq("id", alice.id);
    const a = await pageFor(browser, alice.email);
    await a.goto("/admin");
    const row = a.getByTestId("admin-users").filter({ visible: true }).getByRole("listitem").filter({ hasText: bob.email });
    await expect(row).toContainText("Bob Notif");
    await row.getByRole("button", { name: /Supprimer/ }).click();
    await a.getByRole("dialog").getByRole("button", { name: "Supprimer définitivement" }).click();
    await expect(a.getByText(/supprimé$/).filter({ visible: true })).toBeVisible();
    await expect.poll(async () => (await db().from("profiles").select("id").eq("id", bob.id)).data).toEqual([]);
    await expect(row).toHaveCount(0);
    await a.context().close();
  });
});
