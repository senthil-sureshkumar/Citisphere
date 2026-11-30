import { expect, test, type Page } from '@playwright/test';
import { accounts, signInAs } from './support/accounts';

const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test.describe('public landing page', () => {
  for (const [name, size] of [
    ['desktop', { width: 1440, height: 900 }],
    ['phone', { width: 390, height: 844 }],
  ] as const) {
    test(`${name}: shows pricing and never scrolls sideways`, async ({ page }) => {
      await page.setViewportSize(size);
      await page.goto('/');
      await page.locator('#pricing').scrollIntoViewIfNeeded();
      await expect(page.locator('#pricing')).toBeVisible();
      expect(await overflow(page)).toBe(0);
    });
  }

  test('request access dialog validates before submitting', async ({ page }) => {
    await page.goto('/');
    await page
      .getByRole('button', { name: /request access/i })
      .first()
      .click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Send request' }).click();
    await expect(dialog).toBeVisible();
  });
});

test.describe('HR screens', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signInAs(page, accounts.hr);
  });

  test('People opens a record in a side drawer', async ({ page }) => {
    await page.goto('/#workspace/hr/people');
    const row = page.locator('table tbody tr').first();
    await expect(row).toBeVisible();
    await row.click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Overview' })).toBeVisible();
  });

  test('Talent tabs are tables, not long scrolls', async ({ page }) => {
    await page.goto('/#workspace/hr/Talent');
    for (const tab of ['Performance', 'Learning', 'Engagement']) {
      await page.getByRole('tab', { name: tab }).click();
      await expect(page.locator('table').first()).toBeVisible();
      const height = await page.evaluate(() => document.documentElement.scrollHeight);
      expect(height).toBeLessThan(2000);
    }
  });
});

test('sidebar on a short screen keeps the user block visible and the list scrollable', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 800 });
  await signInAs(page, accounts.hr);
  const user = page.locator('aside.workspace-nav .workspace-user');
  await expect(user).toBeInViewport();
  const nav = page.locator('aside.workspace-nav .role-nav');
  const box = await nav.boundingBox();
  expect(box?.height ?? 0).toBeGreaterThan(300);
});
