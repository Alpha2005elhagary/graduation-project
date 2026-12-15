import { expect, test } from "@playwright/test";

// The flow this file protects: a habit added in the UI must still be there
// after a full page reload (localStorage + the debounced PUT to /api/state).
// It needs a real account, so pass E2E_EMAIL and E2E_PASSWORD.

const email = process.env.E2E_EMAIL ?? "";
const password = process.env.E2E_PASSWORD ?? "";

// A fresh browser profile asks how the app should open (light/dark/device).
async function answerThemeSetup(page: import("@playwright/test").Page) {
  const dialog = page.locator('[data-testid="theme-setup-dialog"]');
  if (await dialog.isVisible().catch(() => false)) {
    await page.locator('[data-testid="theme-setup-system"]').click({ timeout: 5_000 }).catch(() => undefined);
    await expect(dialog).toHaveCount(0, { timeout: 5_000 });
  }
}

// The welcome guide can open on top of any screen and swallow clicks.
async function closeGuide(page: import("@playwright/test").Page) {
  const close = page.locator('[data-testid="guide-close-btn"]');
  for (let attempt = 0; attempt < 3; attempt += 1) {
    if (!(await close.isVisible().catch(() => false))) return;
    await close.click({ timeout: 5_000 }).catch(() => undefined);
    await page.waitForTimeout(300);
  }
}

test.skip(!email || !password, "Set E2E_EMAIL and E2E_PASSWORD to run this test");

test("a new habit survives a page reload", async ({ page }) => {
  const habitName = `E2E habit ${Date.now()}`;

  // A fresh browser profile opens on the welcome screen; #screen=auth goes
  // straight to the sign-in form, the same deep link the app itself writes.
  await page.goto("/#screen=auth");
  await answerThemeSetup(page);
  await page.locator("#auth-email-input").fill(email);
  await page.locator("#auth-password-input").fill(password);
  await page.locator('[data-testid="auth-submit-btn"]').click();

  // Signed in once the app leaves the auth screen.
  await expect(page.locator("#auth-email-input")).toHaveCount(0, { timeout: 30_000 });

  // An account with no saved profile lands on the onboarding screen first.
  // Finish it the way a real user does, so the run also covers first sign-in.
  const profilingSave = page.locator('[data-testid="profiling-save-btn"]');
  if (await profilingSave.isVisible().catch(() => false)) {
    await profilingSave.click();
    await expect(profilingSave).toHaveCount(0, { timeout: 30_000 });
  }

  await closeGuide(page);

  // Go to the habits screen. The app keeps the screen in the URL hash, so a
  // direct navigation is the same path a returning user takes.
  await page.goto("/#screen=habits");
  await expect(page.locator('[data-testid="add-habit-btn"]')).toBeVisible({ timeout: 30_000 });
  await closeGuide(page);

  await page.locator('[data-testid="add-habit-btn"]').click();
  await page.locator('[data-testid="habit-name-input"]').fill(habitName);
  await page.locator('[data-testid="habit-save-btn"]').click();

  const card = page.locator('[data-testid^="habit-card-"]').filter({ hasText: habitName });
  await expect(card).toBeVisible();

  // Give the debounced save time to reach the API before the reload.
  await page.waitForTimeout(1_500);
  await page.reload();
  await answerThemeSetup(page);

  const cardAfterReload = page
    .locator('[data-testid^="habit-card-"]')
    .filter({ hasText: habitName });
  await expect(cardAfterReload).toBeVisible({ timeout: 30_000 });

  // Clean up so the test account does not fill with test habits.
  await cardAfterReload.locator('[data-testid^="habit-delete-btn-"]').click();
  await page.locator('[data-testid="confirm-delete-habit-btn"]').click();
  await expect(page.locator('[data-testid^="habit-card-"]').filter({ hasText: habitName }))
    .toHaveCount(0);
});
