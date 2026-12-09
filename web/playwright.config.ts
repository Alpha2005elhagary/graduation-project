import { defineConfig, devices } from "@playwright/test";

// End-to-end tests run against the built app, which the .NET API serves at
// http://127.0.0.1:5080/app/. Start the backend first (see README), then run
// `npm run test:e2e`. E2E_EMAIL and E2E_PASSWORD give the test account.
const baseURL = process.env.E2E_BASE_URL ?? "http://127.0.0.1:5080/app/";

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL,
    headless: true,
    locale: "en-US",
    trace: "off",
    video: "off",
    screenshot: "only-on-failure",
    ...devices["Desktop Chrome"],
  },
});
