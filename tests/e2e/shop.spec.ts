import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { canCreateTestUsers, createTestUser, deleteTestUser, signIn } from "./helpers/test-user";

// Boutique : acheter un joker et une couleur, joker utilisé automatiquement après un jour raté.
// Tableau de bord admin.

const db = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false },
  });

const parisDay = (offsetDays: number) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date(Date.now() + offsetDays * 86_400_000));

test.describe("boutique", () => {
  test.skip(!canCreateTestUsers, "Supabase n'est pas configuré (.env.local)");
  test.describe.configure({ mode: "serial", timeout: 60_000 });

  let user: { id: string; email: string };
  test.beforeAll(async () => {
    user = await createTestUser();
    await db().from("coin_ledger").insert({ user_id: user.id, amount: 500, reason: "adjustment", note: "test" });
  });
  test.afterAll(async () => {
    if (user) await deleteTestUser(user.id);
  });

  test("acheter un joker puis une couleur, et l'utiliser", async ({ page }) => {
    await signIn(page, user.email);
    await page.goto("/shop");
    const balance = page.getByTestId("shop-balance").filter({ visible: true });
    await expect(balance).toHaveText("500");

    await page.getByRole("button", { name: "Acheter Joker de série pour 150 pièces" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Acheter" }).click();
    await expect(balance).toHaveText("350");
    await expect(page.getByTestId("jokers-stock").filter({ visible: true })).toContainText("En réserve : 1 / 2");

    await page.getByRole("button", { name: "Acheter Couleur Océan pour 300 pièces" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Acheter" }).click();
    await expect(balance).toHaveText("50");
    // Plus assez de pièces pour un 2e joker.
    await expect(page.getByRole("button", { name: "Acheter Joker de série pour 150 pièces" })).toBeDisabled();

    const ocean = page.getByTestId("shop-accents").filter({ visible: true }).getByRole("listitem").filter({ hasText: "Océan" });
    await ocean.getByRole("button", { name: "Utiliser" }).click();
    await expect(ocean).toContainText("Utilisée");
    // Thème sombre par défaut : l'accent Océan sombre remplace l'orange.
    await expect
      .poll(() => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--primary").trim()))
      .toBe("#6fb6e3");

    const { data: ledger } = await db().from("coin_ledger").select("amount, reason, note").eq("user_id", user.id).eq("reason", "shop").order("amount");
    expect(ledger).toEqual([
      { amount: -300, reason: "shop", note: "accent_ocean" },
      { amount: -150, reason: "shop", note: "streak_freeze" },
    ]);
  });

  test("un jour raté est protégé par le joker", async ({ page }) => {
    // Objectif atteint avant-hier (et rien hier) ; joker acheté il y a 3 jours.
    const { data: act } = await db().from("activities").select("id").eq("user_id", user.id).limit(1).single();
    const start = new Date(`${parisDay(-2)}T10:00:00+01:00`);
    const end = new Date(start.getTime() + 2 * 3600_000);
    await db().from("sessions").insert({
      user_id: user.id,
      activity_id: act!.id,
      status: "finished",
      started_at: start.toISOString(),
      ended_at: end.toISOString(),
      segments: [{ kind: "focus", start: start.toISOString(), end: end.toISOString(), phase: 0 }],
      focus_seconds: 2 * 3600,
    });
    await db()
      .from("user_items")
      .update({ acquired_at: new Date(Date.now() - 3 * 86_400_000).toISOString() })
      .eq("user_id", user.id)
      .eq("item_id", "streak_freeze");

    await signIn(page, user.email);
    // Sans joker la série serait à 0 (hier raté) ; avec, elle reste à 1.
    await expect(page.getByTestId("home-streak").filter({ visible: true })).toHaveText("1");
    const { data: jokers } = await db().from("user_items").select("used_on").eq("user_id", user.id).eq("item_id", "streak_freeze");
    expect(jokers).toEqual([{ used_on: parisDay(-1) }]);
  });

  test("tableau de bord admin", async ({ page }) => {
    await db().from("profiles").update({ role: "admin" }).eq("id", user.id);
    try {
      await signIn(page, user.email);
      await page.goto("/admin?days=7");
      const dashboard = page.getByTestId("admin-dashboard").filter({ visible: true });
      await expect(dashboard.getByText("Jokers utilisés")).toBeVisible();
      await expect(dashboard.getByRole("img", { name: /Heures de focus/ })).toBeVisible();
      await expect(dashboard.getByRole("link", { name: "7 j" })).toHaveAttribute("aria-current", "page");
      // Recherche dans les membres
      await page.getByRole("searchbox", { name: "Rechercher un membre" }).fill(user.email);
      await expect(page.getByTestId("admin-users").filter({ visible: true }).getByRole("listitem")).toHaveCount(1);
    } finally {
      await db().from("profiles").update({ role: "user" }).eq("id", user.id);
    }
  });
});
