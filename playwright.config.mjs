// Browser tests for the site: `npm run test:browser` (or `npm test` for data and browser tests).
// The site is served as plain files, exactly as GitHub Pages serves it.
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "tests/browser",
  timeout: 60_000,
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["github"]] : "list",
  use: { baseURL: "http://localhost:4173", trace: process.env.CI ? "on-first-retry" : "off", viewport: { width: 1100, height: 1000 } },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1100, height: 1000 } } }],
  webServer: {
    command: "python3 -m http.server 4173 --bind 127.0.0.1",
    url: "http://localhost:4173/index.html",
    reuseExistingServer: !process.env.CI,
    stdout: "ignore",
    stderr: "ignore",
  },
});
