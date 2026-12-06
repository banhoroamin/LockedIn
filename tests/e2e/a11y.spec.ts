import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { canCreateTestUsers, createTestUser, deleteTestUser, signIn } from "./helpers/test-user";

// Étape 9 : audit d'accessibilité automatique (axe-core, règles WCAG 2.1 niveaux A et AA)
// sur les pages principales, en thème sombre ET clair.
// axe repère ce qu'une machine peut vérifier (contrastes, libellés, rôles, titres…) ;
// le reste (navigation au clavier, lecteur d'écran) est vérifié à la main.

const db = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false },
  });

const PAGES = [
  "/",
  "/stats",
  "/friends",
  "/friends/manage",
  "/leaderboard",
  "/challenges",
  "/challenges/new",
  "/sessions",
  "/sessions/new",
  "/profile",
  "/shop",
  "/settings",
  "/settings/activities",
];

/** Lance axe et renvoie un résumé lisible des problèmes (vide = tout va bien). */
async function audit(page: Page): Promise<string[]> {
  // on attend la fin du chargement (la copie cachée de loading.tsx disparaît)
  await expect(page.locator("[aria-busy='true']")).toHaveCount(0, { timeout: 15_000 });
  await page.waitForTimeout(400); // fin des animations d'apparition
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  return violations.flatMap((v) =>
    v.nodes.map((n) => `[${v.id}] ${v.help} → ${n.target.join(" ")} ${n.failureSummary?.split("\n")[1]?.trim() ?? ""}`),
  );
}

test.describe("accessibilité", () => {
  test.skip(!canCreateTestUsers, "Supabase n'est pas configuré (.env.local)");
  test.describe.configure({ mode: "serial", timeout: 120_000 });

  let user: { id: string; email: string };
  let friend: { id: string; email: string } | undefined;
  const detailPages: string[] = []; // pages de détail créées pour ce compte
  test.beforeAll(async () => {
    user = await createTestUser();
    // une session terminée : pages Stats et Historique avec du contenu
    const { data: act, error } = await db()
      .from("activities")
      .insert({ user_id: user.id, name: "A11y e2e", emoji: "♿", color: "#2563eb" })
      .select("id")
      .single();
    if (error) throw error;
    const start = new Date(Date.now() - 3 * 3600_000);
    const end = new Date(start.getTime() + 50 * 60_000);
    const { data: session, error: sErr } = await db().from("sessions").insert({
      user_id: user.id,
      activity_id: act.id,
      status: "finished",
      started_at: start.toISOString(),
      ended_at: end.toISOString(),
      segments: [{ kind: "focus", start: start.toISOString(), end: end.toISOString(), phase: 0 }],
      focus_seconds: 50 * 60,
      coins_earned: 27,
    }).select("id").single();
    if (sErr) throw sErr;
    // un défi d'équipe (sans mise) auquel il participe
    const { data: ch, error: cErr } = await db()
      .from("challenges")
      .insert({
        creator_id: user.id,
        name: "Défi a11y",
        type: "team_goal",
        target_seconds: 10 * 3600,
        starts_at: new Date(Date.now() - 86_400_000).toISOString(),
        ends_at: new Date(Date.now() + 6 * 86_400_000).toISOString(),
        timezone: "Europe/Paris",
      })
      .select("id")
      .single();
    if (cErr) throw cErr;
    await db().from("challenge_participants").insert({
      challenge_id: ch.id,
      user_id: user.id,
      status: "joined",
      joined_at: new Date().toISOString(),
    });
    detailPages.push(`/sessions/${session.id}`, `/sessions/${session.id}/recap`, `/challenges/${ch.id}`);
    // un ami (sans session) : son profil, ses stats et le mode comparatif
    friend = await createTestUser();
    await db()
      .from("friendships")
      .insert({ requester_id: user.id, addressee_id: friend.id, status: "accepted", accepted_at: new Date().toISOString() });
    const { data: fp } = await db().from("profiles").select("handle").eq("id", friend.id).single();
    detailPages.push(`/u/${fp!.handle}`, `/u/${fp!.handle}/stats`, `/u/${fp!.handle}/stats?view=compare`);
  });
  test.afterAll(async () => {
    if (user) await deleteTestUser(user.id);
    if (friend) await deleteTestUser(friend.id);
  });

  test("page de connexion", async ({ page }) => {
    await page.goto("/login");
    expect(await audit(page)).toEqual([]);
  });

  for (const theme of ["dark", "light"] as const) {
    test(`pages membres (thème ${theme === "dark" ? "sombre" : "clair"})`, async ({ page }) => {
      await page.addInitScript((t) => localStorage.setItem("theme", t), theme);
      await signIn(page, user.email);
      const problems: string[] = [];
      for (const path of [...PAGES, ...detailPages]) {
        await page.goto(path);
        for (const p of await audit(page)) problems.push(`${path} ${p}`);
      }
      expect(problems).toEqual([]);
    });
  }
});
