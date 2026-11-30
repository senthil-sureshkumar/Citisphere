import { expect, test } from '@playwright/test';
import { ORGANIZATION } from './support/accounts';

test.describe('account recovery', () => {
  test('forgot password gives the same answer for any address', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /sign in to your workspace/i }).click();
    await page.getByRole('button', { name: 'Forgot password?' }).click();
    await expect(page.getByRole('heading', { name: 'Recover your account' })).toBeVisible();
    await page.getByLabel('Company code').fill(ORGANIZATION);
    await page.getByLabel('Work email').fill('nobody-here@northstar.local');
    await page.getByRole('button', { name: 'Send verification code' }).click();
    // The next step is shown whether or not the address exists, so the page never reveals who has an account.
    await expect(page.getByRole('heading', { name: 'Recover your account' })).toBeHidden();
  });

  test('forgot password requires both fields', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /sign in to your workspace/i }).click();
    await page.getByRole('button', { name: 'Forgot password?' }).click();
    await page.getByRole('button', { name: 'Send verification code' }).click();
    await expect(page.getByRole('heading', { name: 'Recover your account' })).toBeVisible();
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
