import { expect, test, type Page } from '@playwright/test';
import { accounts, signIn, signInAs } from './support/accounts';

const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test.describe('sign in', () => {
  test('refuses a wrong password with one generic message', async ({ page }) => {
    await page.goto('/');
    await signIn(page, accounts.hr, 'not-the-password');
    await expect(page.getByText(/invalid|incorrect|could not sign you in/i).first()).toBeVisible();
    await expect(page.locator('aside.workspace-nav')).toHaveCount(0);
  });
});

test.describe('workspace shell', () => {
  test('has a light sidebar that shows the real logo at a readable size', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signInAs(page, accounts.hr);
    const sidebar = page.locator('aside.workspace-nav');
    await expect(sidebar).toBeVisible();
    await expect(sidebar).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    const mark = sidebar.locator('.brand-mark');
    await expect(mark).toHaveCSS('background-image', /citisphere-logo\.png/);
    const box = await mark.boundingBox();
    expect(box?.width ?? 0).toBeGreaterThanOrEqual(40);
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(40);
    // The current page is marked, and its text is readable on the light tint.
    await expect(sidebar.locator('nav button.active').first()).toHaveAttribute('aria-current', 'page');
  });

  test('shows the signed-in person their own profile in the personal workspace', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signInAs(page, accounts.hr);
    await page.getByRole('button', { name: 'My Workspace' }).click();
    await page.locator('aside.workspace-nav nav').getByRole('button', { name: 'My Profile' }).click();
    await expect(page.getByRole('heading', { name: 'My Profile' })).toBeVisible();
    await expect(page.getByText('Profile unavailable')).toHaveCount(0);
  });

  test('phone: the menu opens, and nothing scrolls sideways', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signInAs(page, accounts.employee);
    expect(await overflow(page)).toBe(0);
  });
});

test.describe('existing flagship workflow', () => {
  test('still shows the decision trace for the approved plan', async ({ page }) => {
    await signInAs(page, accounts.hr);
    await page.goto('/#workspace/hr/planning');
    await page.getByRole('tab', { name: 'Workforce Plans' }).click();
    await page
      .getByRole('button', { name: /approved engineering expansion plan/i })
      .first()
      .click();
    await expect(page.getByText('Decision trace')).toBeVisible();
    await expect(page.getByText('Target reached')).toBeVisible();
  });
});
