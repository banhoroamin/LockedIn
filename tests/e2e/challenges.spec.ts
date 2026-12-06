import { expect, test, type Browser } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { canCreateTestUsers, createTestUser, deleteTestUser, signIn } from "./helpers/test-user";

// Étape 7 : Alice crée une course (1 h, mise 20) et invite Bob → Bob rejoint, écrit dans le chat
// → Bob termine une session de 65 min : il gagne la course et le pot (40), la course se clôt seule.
// Puis : annulation d'un défi (mise rendue) et clôture d'un défi arrivé à échéance.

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

async function balance(userId: string): Promise<number> {
  const { data } = await db().from("coin_ledger").select("amount").eq("user_id", userId);
  return (data ?? []).reduce((a, r) => a + r.amount, 0);
}

test.describe("défis", () => {
  test.skip(!canCreateTestUsers, "Supabase n'est pas configuré (.env.local)");
  test.describe.configure({ mode: "serial", timeout: 90_000 });

  let alice: { id: string; email: string };
  let bob: { id: string; email: string };
  let challengeUrl = "";

  test.beforeAll(async () => {
    alice = await createTestUser();
    bob = await createTestUser();
    await db().from("profiles").update({ display_name: "Alice E2E" }).eq("id", alice.id);
    await db().from("profiles").update({ display_name: "Bob E2E" }).eq("id", bob.id);
    const { error: fErr } = await db()
      .from("friendships")
      .insert({ requester_id: alice.id, addressee_id: bob.id, status: "accepted", accepted_at: new Date().toISOString() });
    if (fErr) throw fErr;
    // 100 pièces de départ chacun (ajustement)
    const { error: cErr } = await db().from("coin_ledger").insert([
      { user_id: alice.id, amount: 100, reason: "adjustment", note: "e2e" },
      { user_id: bob.id, amount: 100, reason: "adjustment", note: "e2e" },
    ]);
    if (cErr) throw cErr;
  });
  test.afterAll(async () => {
    if (alice) await db().from("challenges").delete().eq("creator_id", alice.id);
    if (alice) await deleteTestUser(alice.id);
    if (bob) await deleteTestUser(bob.id);
  });

  test("création d'une course avec mise et invitation", async ({ browser }) => {
    const a = await pageFor(browser, alice.email);
    await a.goto("/challenges/new");
    await a.getByLabel("Nom du défi").fill("Course e2e");
    await a.getByLabel("Cible (heures)").fill("1");
    await a.getByLabel("Mise par participant (pièces)").fill("20");
    await a.getByLabel(/Bob E2E/).filter({ visible: true }).check();
    await a.getByRole("button", { name: "Créer le défi" }).click();
    // la création peut prendre plusieurs secondes quand toute la suite tourne en parallèle
    await expect(a).toHaveURL(/\/challenges\/[0-9a-f-]{36}$/, { timeout: 15_000 });
    challengeUrl = new URL(a.url()).pathname;
    await expect(a.getByText("Pot : 20 pièces")).toBeVisible();
    await expect(a.getByText("Bob E2E · invité·e")).toBeVisible();
    expect(await balance(alice.id)).toBe(80);
    await a.context().close();
  });

  test("Bob rejoint et écrit dans le chat", async ({ browser }) => {
    const b = await pageFor(browser, bob.email);
    await b.goto("/challenges");
    const card = b.getByTestId("challenge-card").filter({ hasText: "Course e2e" });
    await expect(card).toContainText("Invitation de Alice E2E");
    await card.getByRole("button", { name: "Rejoindre (mise : 20 pièces)" }).click();
    // la mise + la reprise des sessions déjà faites peuvent prendre quelques secondes
    await expect(b.getByRole("heading", { name: "En cours" })).toBeVisible({ timeout: 15_000 });
    expect(await balance(bob.id)).toBe(80);

    await b.goto(challengeUrl);
    await expect(b.getByText("Pot : 40 pièces")).toBeVisible();
    await b.getByRole("textbox", { name: "Écris un message…" }).fill("Je vais gagner 😎");
    await b.getByRole("button", { name: "Envoyer" }).click();
    await expect(b.getByTestId("chat-message").filter({ hasText: "Je vais gagner" })).toHaveCount(1);

    // Alice voit le message
    const a = await pageFor(browser, alice.email);
    await a.goto(challengeUrl);
    await expect(a.getByTestId("chat-message").filter({ hasText: "Je vais gagner 😎" })).toContainText("Bob E2E");
    await a.context().close();
    await b.context().close();
  });

  test("Bob termine une session : il gagne la course", async ({ browser }) => {
    const { data: act } = await db().from("activities").select("id").eq("user_id", bob.id).limit(1).single();
    // Le défi commence aujourd'hui à minuit : juste après minuit, une session commencée il y a 65 min
    // tomberait avant le début. On avance donc le début du défi d'un jour (test indépendant de l'heure).
    const challengeId = challengeUrl.split("/").pop()!;
    await db().from("challenges").update({ starts_at: new Date(Date.now() - 86_400_000).toISOString() }).eq("id", challengeId);
    const start = new Date(Date.now() - 65 * 60_000).toISOString();
    const { error } = await db().from("sessions").insert({
      user_id: bob.id,
      activity_id: act!.id,
      status: "running",
      started_at: start,
      segments: [{ kind: "focus", start, end: null, phase: 0 }],
    });
    if (error) throw error;

    const b = await pageFor(browser, bob.email);
    await b.getByRole("button", { name: "Terminer" }).click();
    await expect(b).toHaveURL(/\/recap$/);
    const recap = b.getByTestId("recap-challenges");
    await expect(recap.getByRole("checkbox")).toBeChecked();
    await expect(recap).toContainText("Course e2e");

    await b.goto(challengeUrl);
    await expect(b.getByTestId("challenge-result").filter({ visible: true })).toContainText("Gagnant·e : toi");
    await expect(b.getByTestId("challenge-participant").first()).toContainText("+40 pièces");
    await b.screenshot({ path: "test-results/challenge-race.png", fullPage: true });

    const { data: win } = await db()
      .from("coin_ledger")
      .select("amount")
      .eq("user_id", bob.id)
      .eq("reason", "challenge_win")
      .single();
    expect(win!.amount).toBe(40);
    const { data: badge } = await db().from("user_badges").select("badge_id").eq("user_id", bob.id).eq("badge_id", "challenge_win");
    expect(badge).toHaveLength(1);
    await b.context().close();
  });

  test("annulation : la mise est rendue", async ({ browser }) => {
    const before = await balance(alice.id);
    const a = await pageFor(browser, alice.email);
    await a.goto("/challenges/new");
    await a.getByLabel("Nom du défi").fill("Défi annulé e2e");
    await a.getByLabel("Mise par participant (pièces)").fill("10");
    await a.getByRole("button", { name: "Créer le défi" }).click();
    // la création peut prendre plusieurs secondes quand toute la suite tourne en parallèle
    await expect(a).toHaveURL(/\/challenges\/[0-9a-f-]{36}$/, { timeout: 15_000 });
    expect(await balance(alice.id)).toBe(before - 10);

    await a.getByRole("button", { name: "Annuler le défi" }).click();
    await a.getByRole("dialog").getByRole("button", { name: "Annuler le défi" }).click();
    await expect(a.getByText("Annulé", { exact: true }).filter({ visible: true })).toBeVisible();
    expect(await balance(alice.id)).toBe(before);
    await a.context().close();
  });

  test("défi échu : clôture automatique (objectif solo raté, mise perdue)", async ({ browser }) => {
    const { data: c, error } = await db()
      .from("challenges")
      .insert({
        creator_id: alice.id,
        name: "Solo échu e2e",
        type: "solo_goal",
        target_seconds: 100 * 3600,
        starts_at: new Date(Date.now() - 3 * 86_400_000).toISOString(),
        ends_at: new Date(Date.now() - 60_000).toISOString(),
        timezone: "Europe/Paris",
        stake: 5,
      })
      .select("id")
      .single();
    if (error) throw error;
    // Inscription « hors délai » directement en base (la fonction refuse un défi terminé).
    await db().from("challenge_participants").insert({ challenge_id: c!.id, user_id: alice.id, status: "joined", stake_paid: 5 });

    const a = await pageFor(browser, alice.email);
    await a.goto("/challenges");
    // La clôture se fait juste après l'affichage de la page.
    await expect
      .poll(async () => (await db().from("challenges").select("status").eq("id", c!.id).single()).data?.status, { timeout: 15_000 })
      .toBe("finished");
    await a.goto(`/challenges/${c!.id}`);
    await expect(a.getByTestId("challenge-result").filter({ visible: true })).toContainText("Personne n'a réussi");
    await a.context().close();
  });
  test("admin : faire compter (ou retirer) une session ajoutée à la main", async ({ browser }) => {
    const { data: c, error } = await db()
      .from("challenges")
      .insert({
        creator_id: alice.id,
        name: "Admin e2e",
        type: "solo_goal",
        target_seconds: 10 * 3600,
        starts_at: new Date(Date.now() - 86_400_000).toISOString(),
        ends_at: new Date(Date.now() + 2 * 86_400_000).toISOString(),
        timezone: "Europe/Paris",
        stake: 0,
      })
      .select("id")
      .single();
    if (error) throw error;
    await db().from("challenge_participants").insert({ challenge_id: c!.id, user_id: alice.id, status: "joined", stake_paid: 0 });
    // Session ajoutée à la main pendant le défi : normalement, elle ne compte pas.
    const { data: act } = await db().from("activities").select("id").eq("user_id", alice.id).limit(1).single();
    const start = new Date(Date.now() - 3600_000);
    const end = new Date(start.getTime() + 30 * 60_000);
    const { data: s, error: sErr } = await db()
      .from("sessions")
      .insert({
        user_id: alice.id,
        activity_id: act!.id,
        status: "finished",
        is_manual: true,
        started_at: start.toISOString(),
        ended_at: end.toISOString(),
        segments: [{ kind: "focus", start: start.toISOString(), end: end.toISOString(), phase: 0 }],
        focus_seconds: 30 * 60,
      })
      .select("id")
      .single();
    if (sErr) throw sErr;
    const counted = async () =>
      ((await db().from("challenge_sessions").select("session_id").eq("challenge_id", c!.id)).data ?? []).length;

    // Pas admin : pas de panneau.
    const a = await pageFor(browser, alice.email);
    await a.goto(`/challenges/${c!.id}`);
    await expect(a.getByRole("heading", { name: /Admin e2e/ })).toBeVisible();
    await expect(a.getByTestId("admin-challenge-sessions")).toHaveCount(0);

    await db().from("profiles").update({ role: "admin" }).eq("id", alice.id);
    try {
      await a.reload();
      const panel = a.getByTestId("admin-challenge-sessions").filter({ visible: true });
      // Sessions regroupées par participant : on ouvre le groupe.
      await panel.getByTestId("admin-participant").first().locator("summary").click();
      const box = panel.getByRole("checkbox");
      await expect(panel).toContainText("manuelle");
      await expect(box).not.toBeChecked();
      await box.check();
      await expect.poll(counted).toBe(1);
      await a.reload();
      await expect(a.getByTestId("challenge-participant").filter({ visible: true })).toContainText("30 min");

      const panel2 = a.getByTestId("admin-challenge-sessions").filter({ visible: true });
      await panel2.getByTestId("admin-participant").first().locator("summary").click();
      await panel2.getByRole("checkbox").uncheck();
      await expect.poll(counted).toBe(0);

      // Recherche : un nom inconnu ne montre rien, l'activité retrouve la session.
      await panel2.getByRole("searchbox").fill("zzz-introuvable");
      await expect(panel2.getByText("Aucun résultat.")).toBeVisible();
      await panel2.getByRole("searchbox").fill("");

      // Ajouter une session pour le participant (il y a 3 h, 20 min), comptée tout de suite.
      const at = new Date(Date.now() - 3 * 3600_000);
      const part = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", ...o }).format(at);
      await panel2.getByRole("button", { name: /Ajouter une session pour/ }).click();
      const dialog = a.getByRole("dialog");
      await dialog.getByLabel("Date").fill(part({ year: "numeric", month: "2-digit", day: "2-digit" }));
      await dialog.getByLabel("Début").fill(part({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" }));
      await dialog.getByLabel("Heures").fill("0");
      await dialog.getByLabel("Minutes").fill("20");
      await expect(dialog.getByRole("checkbox", { name: /Compter pour/ })).toBeChecked();
      await dialog.getByRole("button", { name: "Ajouter la session" }).click();
      await expect(dialog).toHaveCount(0);
      await expect.poll(counted).toBe(1);
      const { data: added } = await db().from("sessions").select("note, is_manual, focus_seconds").eq("user_id", alice.id).eq("focus_seconds", 1200);
      expect(added).toEqual([{ note: "Ajoutée par l'admin", is_manual: true, focus_seconds: 1200 }]);
    } finally {
      await db().from("profiles").update({ role: "user" }).eq("id", alice.id);
      await db().from("sessions").delete().eq("id", s!.id);
    }
    await a.context().close();
  });

  test("défi qui commence plus tard : la date de fin suit la date de début", async ({ browser }) => {
    const a = await pageFor(browser, alice.email);
    await a.goto("/challenges/new");
    const start = a.getByLabel("Début", { exact: true });
    const end = a.getByLabel("Fin (incluse)");
    const before = { start: await start.inputValue(), end: await end.inputValue() };
    const days = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
    // Début 30 jours plus tard : bien après la fin proposée par défaut.
    const later = new Date(Date.parse(before.start) + 30 * 86_400_000).toISOString().slice(0, 10);
    await start.fill(later);
    await expect(end).toHaveValue(new Date(Date.parse(later) + days(before.start, before.end) * 86_400_000).toISOString().slice(0, 10));
    await a.getByLabel("Nom du défi").fill("Défi futur e2e");
    await a.getByRole("button", { name: "Créer le défi" }).click();
    await expect(a).toHaveURL(/\/challenges\/[0-9a-f-]{36}$/, { timeout: 15_000 });
    await a.context().close();
  });
});
