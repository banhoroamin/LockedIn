import { expect, test, type Browser } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { canCreateTestUsers, createTestUser, deleteTestUser, signIn } from "./helpers/test-user";

// Étape 9 : données de démo (npm run seed). Visibles par l'admin seulement.
// Ignoré si la démo n'a pas été créée.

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

test.describe("données de démo", () => {
  test.skip(!canCreateTestUsers, "Supabase n'est pas configuré (.env.local)");
  test.describe.configure({ mode: "serial", timeout: 60_000 });

  let hasDemo = false;
  let admin: { id: string; email: string };
  let user: { id: string; email: string };

  test.beforeAll(async () => {
    const { data } = await db().from("profiles").select("id").eq("handle", "demo_lea").eq("is_demo", true);
    hasDemo = (data ?? []).length > 0;
    if (!hasDemo) return;
    admin = await createTestUser();
    user = await createTestUser();
    await db().from("profiles").update({ role: "admin" }).eq("id", admin.id);
  });
  test.afterAll(async () => {
    if (admin) await deleteTestUser(admin.id);
    if (user) await deleteTestUser(user.id);
  });

  test("profil de démo : visible par l'admin, caché aux autres", async ({ browser }) => {
    test.skip(!hasDemo, "Lance `npm run seed` pour créer la démo");

    const a = await pageFor(browser, admin.email);
    await a.goto("/u/demo_lea");
    await expect(a.getByText("Léa", { exact: true }).filter({ visible: true }).first()).toBeVisible();
    await expect(a.getByText(/Badges \(\d+\/\d+\)/).filter({ visible: true })).toBeVisible();
    await a.goto("/admin");
    const row = a.getByTestId("admin-users").filter({ visible: true }).getByRole("listitem").filter({ hasText: "demo_lea" });
    await expect(row).toContainText("démo");
    await a.context().close();

    const u = await pageFor(browser, user.email);
    await u.goto("/u/demo_lea");
    await expect(u.getByRole("heading", { name: "404" })).toBeVisible();
    await u.context().close();
  });
});
