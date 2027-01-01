import { defineConfig } from "@playwright/test";

// Runs on the built site: npm run build, then npm run test:browser.
// For the live site: SITE=https://... npm run test:browser
const site = process.env.SITE;
export default defineConfig({
  testDir: "tests/browser",
  fullyParallel: true,
  workers: 4,
  expect: { timeout: 20_000 }, // several browsers at once are slow to start
  use: { baseURL: site ?? "http://127.0.0.1:4173", channel: "chrome", trace: "retain-on-failure" },
  webServer: site ? undefined : { command: "node scripts/serve.mjs 4173", url: "http://127.0.0.1:4173", reuseExistingServer: true },
});
