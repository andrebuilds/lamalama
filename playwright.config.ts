import { defineConfig, devices } from "@playwright/test"

const port = 3100
const baseURL = `http://localhost:${port}`

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  // GitHub's standard runners have 2 cores, so Playwright's default (half
  // the cores) ran one test at a time. Tests are independent: run two.
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI ? "github" : "list",
  // Locally every test talks to Neon over the internet while the app and
  // the worker run too; 5s per assertion was too tight under that load.
  expect: { timeout: 10_000 },
  use: {
    baseURL,
    trace: "on-first-retry",
    // Start with the cookie notice already dismissed, so the fixed card never
    // covers what a test clicks. legal.spec.ts opts back in to test it.
    storageState: {
      cookies: [],
      origins: [
        {
          origin: baseURL,
          localStorage: [{ name: "lamalama:cookie-notice", value: "e2e" }],
        },
      ],
    },
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    // Definition of Done: responsive down to 375px.
    {
      name: "mobile",
      use: { ...devices["iPhone 13 Mini"], defaultBrowserType: "chromium" },
    },
  ],
  webServer: [
    {
      command: "npm run build && npm start",
      url: baseURL,
      reuseExistingServer: !process.env.CI,
      // Better Auth only accepts requests from BETTER_AUTH_URL's origin, so
      // the test server must use its own port, not .env's localhost:3000.
      // The standalone server takes its port from PORT, not from a flag.
      env: {
        PORT: String(port),
        BETTER_AUTH_URL: baseURL,
        NEXT_PUBLIC_APP_URL: baseURL,
      },
      timeout: 180_000,
    },
    {
      // The job worker, so uploaded footage gets processed during tests.
      command: "npm run worker",
      // No real AI vision calls from test runs (unit tests mock it).
      env: { AI_VISION: "off" },
      wait: { stdout: /\[worker\] running/ },
      timeout: 120_000,
    },
  ],
})
