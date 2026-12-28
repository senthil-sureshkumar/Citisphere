import { expect, test, type Page } from '@playwright/test';
import { ORGANIZATION } from './support/accounts';

/** Opens the recovery form. A click that lands before the page has hydrated is lost, so retry until the form shows. */
async function openRecovery(page: Page) {
  await page.goto('/');
  await expect(async () => {
    await page.getByRole('button', { name: /sign in to your workspace/i }).click();
    await expect(page.getByRole('button', { name: 'Forgot password?' })).toBeVisible({ timeout: 1500 });
  }).toPass({ timeout: 20_000 });
  await page.getByRole('button', { name: 'Forgot password?' }).click();
}

test.describe('account recovery', () => {
  test('forgot password gives the same answer for any address', async ({ page }) => {
    await openRecovery(page);
    await expect(page.getByRole('heading', { name: 'Recover your account' })).toBeVisible();
    await page.getByLabel('Company code').fill(ORGANIZATION);
    await page.getByLabel('Work email').fill('nobody-here@northstar.local');
    await page.getByRole('button', { name: 'Send verification code' }).click();
    // The next step is shown whether or not the address exists, so the page never reveals who has an account.
    await expect(page.getByRole('heading', { name: 'Recover your account' })).toBeHidden();
  });

  test('forgot password requires both fields', async ({ page }) => {
    await openRecovery(page);
    await page.getByRole('button', { name: 'Send verification code' }).click();
    await expect(page.getByRole('heading', { name: 'Recover your account' })).toBeVisible();
  });

  // The emailed invitation opens /activate, so this is the screen that needs the password controls.
  test('activation page can show the password and lists what a good one needs', async ({ page }) => {
    await page.goto('/activate?token=not-a-real-token');
    const password = page.getByLabel('New password', { exact: true });
    await password.fill('SomePassword123!');
    await page.getByRole('button', { name: 'Show password' }).first().click();
    await expect(password).toHaveAttribute('type', 'text');
    await expect(page.getByText('At least 12 characters')).toBeVisible();
  });

  test('activation page refuses mismatched passwords', async ({ page }) => {
    await page.goto('/activate?token=not-a-real-token');
    await page.locator('input[type="password"]').first().fill('SomePassword123!');
    await page.locator('input[type="password"]').nth(1).fill('Different123!');
    await page.getByRole('button').last().click();
    await expect(page.getByText('Passwords do not match.')).toBeVisible();
  });

  test('activation page rejects an invalid token without crashing', async ({ page }) => {
    await page.goto('/activate?token=not-a-real-token');
    await page.locator('input[type="password"]').first().fill('SomePassword123!');
    await page.locator('input[type="password"]').nth(1).fill('SomePassword123!');
    await page.getByRole('button').last().click();
    await expect(
      page
        .getByRole('alert')
        .or(page.getByText(/invalid|expired|unable/i))
        .first(),
    ).toBeVisible();
  });
});
