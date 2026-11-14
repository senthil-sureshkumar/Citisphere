import { expect, test } from '@playwright/test';
import { accounts, signInAs } from './support/accounts';

test.describe('role-based access in the browser', () => {
  test('gives an Employee no HR navigation and no HR data', async ({ page }) => {
    await signInAs(page, accounts.employee);
    await page.goto('/app');
    // The employee overview shows only the signed-in person's own figures.
    await expect(page.getByRole('heading', { level: 1, name: /Olivia/ })).toBeVisible();
    await expect(page.getByRole('term').filter({ hasText: 'Leave available' })).toBeVisible();
    const nav = page.getByRole('navigation', { name: 'Main' });
    await expect(nav.getByRole('link', { name: 'Decisions' })).toHaveCount(0);
    await expect(nav.getByRole('link', { name: /^Leave/ })).toHaveAttribute('href', '/app/leave');
    await expect(nav.getByRole('link', { name: /^Attendance/ })).toHaveAttribute('href', '/app/attendance');
    await expect(page.getByText('Leave requests to review')).toHaveCount(0);
  });

  test('is enforced by the API: an Employee cannot read workforce plans even by typing the address', async ({
    page,
  }) => {
    await signInAs(page, accounts.employee);
    await page.goto('/app/decisions');
    await expect(page.getByRole('alert').filter({ hasText: 'could not be loaded' })).toBeVisible();
    const response = await page.request.get('/api/citisphere/workforce-plans');
    expect(response.status()).toBe(403);
  });

  test('lets an Organization Executive read the decision thread but not the HR overview', async ({ page }) => {
    await signInAs(page, accounts.organizationExecutive);
    await page.goto('/app');
    // The executive overview is aggregate: counts and decisions, none of HR's individual work queues.
    await expect(page.getByRole('heading', { level: 1, name: /Elena/ })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Needs your attention' })).toBeVisible();
    await expect(page.getByText('Leave requests to review')).toHaveCount(0);
    await expect(page.getByText('Attendance today')).toHaveCount(0);
    const nav = page.getByRole('navigation', { name: 'Main' });
    await expect(nav.getByRole('link', { name: 'Decisions' })).toBeVisible();
    await expect(nav.getByRole('link', { name: /^Insights/ })).toHaveAttribute('href', '/app/insights');
    await page.goto('/app/decisions');
    await page.getByRole('link', { name: /approved engineering expansion plan/i }).click();
    await expect(page.getByTestId('stage-approval')).toHaveAttribute('data-state', 'completed');
    // Executives see hiring as counts only; the thread must not expose candidate details.
    await expect(page.getByTestId('stage-hire')).toContainText('1 of 1 filled');
  });

  test('opens notifications in the signed-in role’s own classic workspace, not the HR one', async ({ page }) => {
    await signInAs(page, accounts.organizationExecutive);
    await page.goto('/app/decisions');
    const bell = page.getByRole('link', { name: /^Notifications/ });
    await expect(bell).toHaveAttribute('href', '/#workspace/executive/CEO/notifications');
    await bell.click();
    await expect(page.getByText('HR Workspace', { exact: true })).toHaveCount(0);
    await expect(page).toHaveURL(/#workspace\/executive\/CEO\/notifications$/);
  });
});
