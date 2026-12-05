import { defineConfig, devices } from "@playwright/test";

// Tests de bout en bout : Playwright pilote un vrai navigateur (format iPhone).
// `npm run test:e2e` démarre l'app automatiquement si elle ne tourne pas déjà.
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 30_000,
  use: {
    baseURL: "http://localhost:3000",
    trace: "on-first-retry",
  },
  projects: [{ name: "mobile", use: { ...devices["iPhone 13"], browserName: "chromium" } }],
  webServer: {
    command: "npm run dev",
    url: "http://localhost:3000/login",
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
