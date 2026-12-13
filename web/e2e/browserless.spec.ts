import { expect, test } from "@playwright/test";

// Minimal Browserless example: the `browserless` project in
// playwright.config.ts connects over CDP to a managed browser, and this test
// opens a public page on it. Set BROWSERLESS_TOKEN (see .env.example) to run:
//   npm run test:e2e:browserless

const token = process.env.BROWSERLESS_TOKEN ?? "";

test.skip(!token, "Set BROWSERLESS_TOKEN to run this test on Browserless");

test("a Browserless managed browser opens a public page", async ({ page }) => {
  await page.goto("https://example.com/", { waitUntil: "domcontentloaded" });
  await expect(page).toHaveTitle(/Example Domain/);
});