import { expect, test } from '@playwright/test';
import { accounts, signIn } from './support/accounts';

test.describe('authentication and deep links', () => {
  test('sends a signed-out visitor to sign in and back to the page they asked for', async ({ page }) => {
    await page.goto('/app/decisions');
    await expect(page.getByPlaceholder('name@company.com')).toBeVisible();
    await signIn(page, accounts.hr);
    await expect(page).toHaveURL(/\/app\/decisions$/);
    await expect(page.getByRole('heading', { name: 'Decisions' })).toBeVisible();
  });

  test('refuses a wrong password with one generic message', async ({ page }) => {
    await page.goto('/');
    await signIn(page, accounts.hr, 'not-the-password');
    await expect(page.getByText(/invalid|incorrect|could not sign you in/i).first()).toBeVisible();
    await expect(page).not.toHaveURL(/\/app/);
  });

  test('ignores a remembered return address that is outside /app', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => window.sessionStorage.setItem('citisphere-return-to', 'https://example.com/steal'));
    await signIn(page, accounts.hr);
    await expect(page).toHaveURL(/\/app$/);
    await expect(page.getByRole('heading', { level: 1, name: /^Good (morning|afternoon|evening)/ })).toBeVisible();
  });
});
