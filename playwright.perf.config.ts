import { defineConfig, devices } from "@playwright/test";

// Mesure de la latence sur une VERSION DE PRODUCTION locale (npm run perf).
// Le mode dev (npm run dev) est beaucoup plus lent et fausserait les chiffres.
export default defineConfig({
  testDir: "tests/perf",
  timeout: 120_000,
  reporter: "list",
  use: { baseURL: "http://localhost:3100" },
  projects: [{ name: "mobile", use: { ...devices["iPhone 13"], browserName: "chromium" } }],
  webServer: {
    command: "npm run build && npm run start -- -p 3100",
    url: "http://localhost:3100/login",
    reuseExistingServer: true,
    timeout: 300_000,
  },
});
