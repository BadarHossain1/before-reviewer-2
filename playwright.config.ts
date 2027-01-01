import { defineConfig } from "@playwright/test";

// Runs on the built site: npm run build, then npm run test:browser.
// For the live site: SITE=https://... npm run test:browser
const site = process.env.SITE;
export default defineConfig({
  testDir: "tests/browser",
  fullyParallel: true,
  workers: 4,
  expect: { timeout: 20_000 }, // several browsers at once are slow to start
  use: { baseURL: site ?? "http://127.0.0.1:4173", trace: "retain-on-failure" },
  // Every iPhone browser uses Safari's engine (webkit). First time: npx playwright install webkit firefox
  projects: [
    { name: "chrome", use: { channel: "chrome" } },
    { name: "safari", use: { browserName: "webkit" } },
    { name: "firefox", use: { browserName: "firefox" } },
  ],
  webServer: site ? undefined : { command: "node scripts/serve.mjs 4173", url: "http://127.0.0.1:4173", reuseExistingServer: true },
});
