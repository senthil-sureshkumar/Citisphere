import { expect, test, type Route } from '@playwright/test';
import { accounts, signInAs } from './support/accounts';

const unavailable = (route: Route) =>
  route.fulfill({
    status: 503,
    contentType: 'application/json',
    body: JSON.stringify({ message: 'Internal server error' }),
  });

test.describe('a failing endpoint does not blank the interface', () => {
  test('branding and notifications that fail leave the shell and page usable, say so, and recover on Retry', async ({
    page,
  }) => {
    let failing = true;
    for (const path of ['organization/branding', 'notifications'])
      await page.route(`**/api/citisphere/${path}`, (route) => (failing ? unavailable(route) : route.continue()));

    await page.setViewportSize({ width: 1440, height: 900 });
    await signInAs(page, accounts.hr);

    // The page itself still renders.
    await expect(page.getByRole('heading', { level: 1, name: /^Good (morning|afternoon|evening)/ })).toBeVisible();
    const bar = page.locator('header.cl-topbar');
    const organisationRetry = bar.getByRole('button', { name: /Organisation name unavailable/ });
    const notificationsRetry = bar.getByRole('button', { name: /Notifications unavailable/ });
    await expect(organisationRetry).toBeVisible();
    await expect(notificationsRetry).toBeVisible();
    // An unknown count is never presented as zero.
    await expect(bar.getByRole('link', { name: /^Notifications/ })).not.toContainText('0 unread');
    await expect(bar).not.toContainText('Northstar Labs');

    failing = false;
    await organisationRetry.click();
    await notificationsRetry.click();
    await expect(bar).toContainText('Northstar Labs');
    await expect(organisationRetry).toHaveCount(0);
    await expect(notificationsRetry).toHaveCount(0);
    await expect(bar.getByRole('link', { name: /^Notifications/ })).toContainText('unread');
  });

  test('a panel whose endpoint fails shows an error with Retry inside the shell, and recovers', async ({ page }) => {
    let failing = true;
    await page.route('**/api/citisphere/workforce-plans', (route) => (failing ? unavailable(route) : route.continue()));

    await page.setViewportSize({ width: 1440, height: 900 });
    await signInAs(page, accounts.hr);
    await page.goto('/app/decisions');

    // Next also renders a route announcer with role=alert, so pick the panel by its text.
    const alert = page.getByRole('alert').filter({ hasText: 'Workforce plans could not be loaded' });
    await expect(alert).toContainText('Workforce plans could not be loaded');
    // The shell is still there around the failed panel.
    await expect(page.locator('header.cl-topbar')).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();

    failing = false;
    await alert.getByRole('button', { name: 'Retry' }).click();
    await expect(alert).toHaveCount(0);
    await expect(page.locator('.cl-plan-list, .cl-state').first()).toBeVisible();
  });
});
