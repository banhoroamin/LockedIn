import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { canCreateTestUsers, createTestUser, deleteTestUser, signIn } from "./helpers/test-user";

// Stats d'un ami (« Ses stats ») et mode comparatif ; stats invisibles pour un inconnu.
// Personnalisation depuis le profil.

const db = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false },
  });

type U = { id: string; email: string; handle: string };

async function makeUser(name: string): Promise<U> {
  const u = await createTestUser();
  const { data } = await db().from("profiles").update({ display_name: name }).eq("id", u.id).select("handle").single();
  return { ...u, handle: data!.handle };
}

/** Session terminée il y a 1 min, de `minutes` minutes. */
async function addSession(userId: string, minutes: number) {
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
  });
  if (error) throw error;
}

test.describe("stats d'un ami", () => {
  test.skip(!canCreateTestUsers, "Supabase n'est pas configuré (.env.local)");
  test.describe.configure({ mode: "serial", timeout: 60_000 });

  let me: U;
  let friend: U;
  let stranger: U;

  test.beforeAll(async () => {
    [me, friend, stranger] = await Promise.all([makeUser("Moi E2E"), makeUser("Ami E2E"), makeUser("Inconnu E2E")]);
    const { error } = await db()
      .from("friendships")
      .insert({ requester_id: me.id, addressee_id: friend.id, status: "accepted", accepted_at: new Date().toISOString() });
    if (error) throw error;
    await addSession(me.id, 90);
    await addSession(friend.id, 30);
    await addSession(stranger.id, 10);
  });
  test.afterAll(async () => {
    await Promise.all([me, friend, stranger].filter(Boolean).map((u) => deleteTestUser(u.id)));
  });

  test("voir ses stats puis comparer", async ({ page }) => {
    await signIn(page, me.email);
    await page.goto(`/u/${friend.handle}`);
    await page.getByRole("link", { name: "Voir ses stats" }).click();
    await expect(page.getByRole("heading", { name: "Stats de Ami E2E" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Ses stats" })).toHaveAttribute("aria-current", "page");
    await expect(page.getByText("30 min").filter({ visible: true }).first()).toBeVisible();
    // Pas d'export ni de partage sur les stats d'un autre
    await expect(page.getByRole("link", { name: /Exporter/ })).toHaveCount(0);

    await page.getByRole("link", { name: "Comparer" }).click();
    await expect(page.getByRole("link", { name: "Comparer" })).toHaveAttribute("aria-current", "page");
    await expect(page.getByTestId("compare-summary").filter({ visible: true })).toHaveText("Tu mènes de 1 h sur la période.");
    const lines = page.getByTestId("compare-lines").filter({ visible: true });
    await expect(lines.getByRole("listitem").first()).toContainText("1 h 30");
    await expect(lines.getByRole("listitem").first()).toContainText("(en tête)");

    // La période se garde en changeant d'onglet
    await page.getByRole("link", { name: "Mois" }).click();
    await expect(page).toHaveURL(/period=month.*view=compare/);
    await expect(page.getByTestId("compare-view").filter({ visible: true })).toBeVisible();
  });

  test("un inconnu (profil réservé aux amis) : stats privées", async ({ page }) => {
    await signIn(page, me.email);
    await page.goto(`/u/${stranger.handle}`);
    await expect(page.getByRole("link", { name: "Voir ses stats" })).toHaveCount(0);
    await page.goto(`/u/${stranger.handle}/stats?view=compare`);
    await expect(page.getByText("Ce profil n'est visible que par ses amis.").filter({ visible: true })).toBeVisible();
    await expect(page.getByTestId("compare-view")).toHaveCount(0);
  });

  test("personnaliser depuis le profil", async ({ page }) => {
    // Objets déjà achetés (insérés directement : l'achat est testé dans shop.spec.ts)
    await db()
      .from("user_items")
      .insert([
        { user_id: me.id, item_id: "title_zen", price: 0 },
        { user_id: me.id, item_id: "frame_gold", price: 0 },
      ]);
    await signIn(page, me.email);
    await page.goto("/profile");
    const panel = page.getByTestId("customize-panel").filter({ visible: true });
    await expect(panel.getByRole("group", { name: "Titre" })).toBeVisible();
    // Pas de couleur achetée : pas de ligne « Couleur de l'app »
    await expect(panel.getByRole("group", { name: "Couleur de l'app" })).toHaveCount(0);

    await panel.getByRole("group", { name: "Titre" }).getByRole("button", { name: "Esprit zen" }).click();
    await expect(page.getByTestId("profile-title").filter({ visible: true })).toHaveText("Esprit zen");
    await panel.getByRole("group", { name: "Cadre d'avatar" }).getByRole("button", { name: "Or" }).click();
    await expect(panel.getByRole("group", { name: "Cadre d'avatar" }).getByRole("button", { name: "Or" })).toHaveAttribute("aria-pressed", "true");
    await expect.poll(async () => (await db().from("profiles").select("title, avatar_frame").eq("id", me.id).single()).data).toEqual({
      title: "title_zen",
      avatar_frame: "frame_gold",
    });

    // Retirer le titre
    await panel.getByRole("group", { name: "Titre" }).getByRole("button", { name: "Aucun" }).click();
    await expect(page.getByTestId("profile-title")).toHaveCount(0);
  });
});
