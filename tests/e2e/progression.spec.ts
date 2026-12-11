import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { canCreateTestUsers, createTestUser, deleteTestUser, signIn } from "./helpers/test-user";

// Étape 6 : série, bonus de pièces, badges, niveau.
// On prépare 6 jours d'affilée (sessions ajoutées à la main, elles comptent pour la série)
// + une session chronométrée de 65 min en cours, que l'on termine depuis l'interface :
// → série de 7 jours → bonus +5 %, et 4 badges débloqués (3 × 10 pièces + « Semaine parfaite », palier argent, 25).

const db = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false },
  });

test.describe("progression", () => {
  test.skip(!canCreateTestUsers, "Supabase n'est pas configuré (.env.local)");
  test.describe.configure({ timeout: 60_000 });

  let user: { id: string; email: string };

  test.beforeAll(async () => {
    user = await createTestUser();
    await db().from("profiles").update({ daily_goal_minutes: 30 }).eq("id", user.id);
    const { data: activity } = await db().from("activities").select("id").eq("user_id", user.id).limit(1).single();

    const day = 24 * 3600_000;
    const now = Date.now();
    // Jours J-1 à J-6, à la même heure qu'aujourd'hui : 40 min chacun (objectif : 30 min).
    const manual = [1, 2, 3, 4, 5, 6].map((k) => {
      const start = new Date(now - k * day);
      const end = new Date(start.getTime() + 40 * 60_000);
      return {
        user_id: user.id,
        activity_id: activity!.id,
        status: "finished" as const,
        is_manual: true,
        started_at: start.toISOString(),
        ended_at: end.toISOString(),
        segments: [{ kind: "focus", start: start.toISOString(), end: end.toISOString(), phase: 0 }],
        focus_seconds: 40 * 60,
      };
    });
    const liveStart = new Date(now - 65 * 60_000).toISOString();
    // Deux insertions séparées : dans un envoi groupé, les colonnes absentes d'une ligne
    // seraient mises à null au lieu de leur valeur par défaut.
    const { error } = await db().from("sessions").insert(manual);
    if (error) throw error;
    const { error: liveError } = await db().from("sessions").insert({
      user_id: user.id,
      activity_id: activity!.id,
      status: "running",
      started_at: liveStart,
      segments: [{ kind: "focus", start: liveStart, end: null, phase: 0 }],
    });
    if (liveError) throw liveError;
  });
  test.afterAll(async () => {
    if (user) await deleteTestUser(user.id);
  });

  test("fin de session : bonus de série, badges, solde et niveau", async ({ page }) => {
    // La session de test dure 65 min : entre minuit et 1 h 05 (heure de Paris), elle aurait commencé
    // la veille et la série ne se calculerait pas comme prévu. On saute le test à ces heures-là.
    const [h, m] = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" })
      .format(new Date())
      .split(":")
      .map(Number);
    test.skip(h * 60 + m < 70, "Juste après minuit : relancer après 1 h 10");
    await signIn(page, user.email);
    // Avant : série de 6 jours (aujourd'hui pas encore validé), 0 pièce.
    await expect(page.getByTestId("home-streak").filter({ visible: true })).toHaveText("6");
    await expect(page.getByTestId("home-coins").filter({ visible: true })).toHaveText("0");

    await page.getByRole("button", { name: "Terminer" }).click();
    await expect(page).toHaveURL(/\/sessions\/.+\/recap$/);
    await expect(page.getByText("Bonus de série · 7 jours")).toBeVisible();
    await expect(page.getByTestId("recap-coins")).not.toContainText("%"); // pas de décote affichée
    const badges = page.getByTestId("recap-badges");
    for (const name of ["Premier pas", "Dans la zone", "Sur la lancée", "Semaine parfaite"]) {
      await expect(badges.getByText(name)).toBeVisible();
    }
    await page.screenshot({ path: "test-results/progression-recap.png" });

    // Pièces de la session (avec bonus) + badges : 10 + 10 + 10 + 25 (argent).
    const { data: session } = await db()
      .from("sessions")
      .select("coins_earned, streak_days")
      .eq("user_id", user.id)
      .eq("is_manual", false)
      .single();
    expect(session!.streak_days).toBe(7);
    expect(session!.coins_earned).toBeGreaterThan(30);
    const expected = String(session!.coins_earned + 55);

    await page.goto("/");
    await expect(page.getByTestId("home-streak").filter({ visible: true })).toHaveText("7");
    await expect(page.getByTestId("home-coins").filter({ visible: true })).toHaveText(expected);

    await page.goto("/profile");
    const card = page.getByTestId("progress-card").filter({ visible: true });
    await expect(card).toContainText("Niveau 2"); // 65 min chronométrées ≥ 60 min
    await expect(card.getByTestId("streak-value")).toHaveText("7 j");
    await expect(card.getByTestId("coin-balance")).toHaveText(expected);
    await expect(page.getByRole("heading", { name: "Badges (4/25)" })).toBeVisible();
    // Fiche de la famille « Série » : 2 paliers obtenus sur 3.
    await page.getByTestId("badge").filter({ hasText: "Semaine parfaite" }).filter({ visible: true }).click();
    const sheet = page.getByRole("dialog");
    await expect(sheet.getByTestId("badge-tier")).toHaveCount(3);
    await expect(sheet.locator('[data-testid="badge-tier"][data-earned="true"]')).toHaveCount(2);
    await expect(sheet).toContainText("Inarrêtable");
    await page.screenshot({ path: "test-results/progression-profile.png", fullPage: true });
  });
});
