import { expect, test, type Page } from '@playwright/test';
import { accounts, signInAs } from './support/accounts';

const horizontalOverflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test.describe('responsive layout', () => {
  test('phone: menu button replaces the rail, and nothing scrolls sideways', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signInAs(page, accounts.hr);
    await expect(page).toHaveURL(/\/app$/);
    const menu = page.getByRole('button', { name: 'Menu', exact: true });
    await expect(menu).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Main' })).toBeHidden();
    await menu.click();
    await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Decisions' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('navigation', { name: 'Main' })).toBeHidden();
    expect(await horizontalOverflow(page)).toBe(0);
  });

  test('phone: the decision thread and plan list stay readable', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signInAs(page, accounts.hr);
    await page.goto('/app/decisions');
    expect(await horizontalOverflow(page)).toBe(0);
    await page.getByRole('link', { name: /approved engineering expansion plan/i }).click();
    await expect(page.getByTestId('stage-outcome')).toBeVisible();
    expect(await horizontalOverflow(page)).toBe(0);
  });

  test('tablet: still uses the menu below 1024px', async ({ page }) => {
    await page.setViewportSize({ width: 820, height: 1100 });
    await signInAs(page, accounts.hr);
    await expect(page.getByRole('button', { name: 'Menu', exact: true })).toBeVisible();
    expect(await horizontalOverflow(page)).toBe(0);
  });

  test('desktop: the rail is always visible and the top bar is hidden', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signInAs(page, accounts.hr);
    await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Menu', exact: true })).toBeHidden();
  });
});

test.describe('existing flagship workflow in the classic workspace', () => {
  test('still shows the decision trace for the approved plan', async ({ page }) => {
    await signInAs(page, accounts.hr);
    await page.goto('/#workspace/hr/planning');
    await page.getByRole('tab', { name: 'Workforce Plans' }).click();
    // Other plans may exist; open the approved one.
    await page
      .getByRole('button', { name: /approved engineering expansion plan/i })
      .first()
      .click();
    await expect(page.getByText('Decision trace')).toBeVisible();
    await expect(page.getByText('Target reached')).toBeVisible();
  });
});
