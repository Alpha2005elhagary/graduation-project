import "dotenv/config";
import { defineConfig, devices } from "@playwright/test";

// End-to-end tests run against the built app, which the .NET API serves at
// http://127.0.0.1:5080/app/. Start the backend first (see README), then run
// `npm run test:e2e`. E2E_EMAIL and E2E_PASSWORD give the test account.
const baseURL = process.env.E2E_BASE_URL ?? "http://127.0.0.1:5080/app/";

// Browserless (https://browserless.io) runs the smoke example in
// e2e/browserless.spec.ts on a managed browser. BROWSERLESS_TOKEN comes from
// web/.env or the shell; without it that test skips and nothing else changes.
// Use another region here if needed (EU: wss://production-lon.browserless.io).
const browserlessToken = process.env.BROWSERLESS_TOKEN ?? "";
const browserlessEndpoint = "wss://production-sfo.browserless.io";

// Browserless takes the API token in the query string of the CDP endpoint.
function browserlessWsEndpoint(token: string): string {
  const url = new URL(browserlessEndpoint);
  if (token) url.searchParams.set("token", token);
  return url.toString();
}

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
  projects: [
    {
      // The app suite needs the local backend on 127.0.0.1:5080.
      name: "app",
      testIgnore: /browserless\.spec\.ts/,
    },
    {
      // Managed browser in the cloud: the page is public, not the local app.
      name: "browserless",
      testMatch: /browserless\.spec\.ts/,
      use: {
        connectOptions: {
          wsEndpoint: browserlessWsEndpoint(browserlessToken),
        },
      },
    },
  ],
});
