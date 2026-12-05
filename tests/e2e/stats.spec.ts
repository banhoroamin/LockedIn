import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { canCreateTestUsers, createTestUser, deleteTestUser, signIn } from "./helpers/test-user";

// Étape 3 : page Stats (chiffres, score, heatmap, navigation) et export CSV.
// On insère directement des sessions terminées pour le compte jetable.

test.describe("statistiques", () => {
  test.skip(!canCreateTestUsers, "Supabase n'est pas configuré (.env.local)");
  test.describe.configure({ mode: "serial", timeout: 60_000 });

  let user: { id: string; email: string };
  test.beforeAll(async () => {
    user = await createTestUser();
    const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
      auth: { persistSession: false },
    });
    const { data: activity, error: actErr } = await db
      .from("activities")
      .insert({ user_id: user.id, name: "Maths e2e", emoji: "📐", color: "#2563eb" })
      .select("id")
      .single();
    if (actErr) throw actErr;

    // Aujourd'hui à 6:00 UTC (7:00 ou 8:00 à Paris) : 1 h, et une session « ; formule ».
    const today = new Date();
    today.setUTCHours(6, 0, 0, 0);
    const mk = (start: Date, minutes: number, note: string) => {
      const end = new Date(start.getTime() + minutes * 60_000);
      return {
        user_id: user.id,
        activity_id: activity.id,
        status: "finished" as const,
        started_at: start.toISOString(),
        ended_at: end.toISOString(),
        segments: [{ kind: "focus", start: start.toISOString(), end: end.toISOString(), phase: 0 }],
        focus_seconds: minutes * 60,
        coins_earned: Math.round((minutes / 45) * 24),
        note,
      };
    };
    const { error } = await db.from("sessions").insert([
      mk(today, 60, "Chapitre 1"),
      mk(new Date(today.getTime() + 2 * 3600_000), 30, "=1+1; test"),
    ]);
    if (error) throw error;
  });
  test.afterAll(async () => {
    if (user) await deleteTestUser(user.id);
  });

  test("la page Stats affiche les chiffres de la semaine", async ({ page }) => {
    await signIn(page, user.email);
    await page.goto("/stats");
    await expect(page.getByRole("heading", { name: "Statistiques" })).toBeVisible();
    await expect(page.getByText("1 h 30").filter({ visible: true }).first()).toBeVisible(); // temps total
    await expect(page.getByText("Maths e2e").filter({ visible: true }).first()).toBeVisible(); // répartition par activité
    await expect(page.getByTestId("productivity-score").filter({ visible: true })).toHaveText(/^\d+$/);
    await expect(page.getByRole("img", { name: /Calendrier de l'année : 1 jours/ })).toBeVisible();
    await page.waitForTimeout(800); // laisse finir l'animation des barres
    await page.getByRole("img", { name: /Graphique du temps de focus :/ }).screenshot({ path: "test-results/stats-chart.png" });

    // Navigation : mois puis période précédente (vide).
    await page.getByRole("link", { name: "Mois" }).click();
    await expect(page).toHaveURL(/period=month/);
    await page.getByRole("link", { name: "Période précédente" }).click();
    await expect(page.getByText("Aucune session sur cette période.").filter({ visible: true })).toBeVisible();
  });

  test("export CSV", async ({ page }) => {
    await signIn(page, user.email);
    await page.goto("/stats");
    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("link", { name: /Exporter mes sessions/ }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/^lockedin-sessions-\d{4}-\d{2}-\d{2}\.csv$/);
    const csv = readFileSync((await download.path())!, "utf8");
    const lines = csv.replace(/^﻿/, "").trim().split("\r\n");
    expect(lines[0]).toBe("date;debut;fin;activite;mode;focus_minutes;pause_minutes;pieces;ajoutee_manuellement;note");
    expect(lines).toHaveLength(3);
    expect(lines[1]).toContain(";Maths e2e;stopwatch;60;0;32;non;Chapitre 1");
    expect(lines[2]).toContain(`;30;0;16;non;"'=1+1; test"`);
  });

  test("l'export est refusé sans connexion", async ({ request }) => {
    const res = await request.get("/stats/export", { maxRedirects: 0 });
    expect(res.status()).not.toBe(200);
  });
});
