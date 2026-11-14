import { expect, test } from '@playwright/test';
import { accounts, signInAs } from './support/accounts';

test.describe('keyboard use and focus', () => {
  test('desktop: every navigation link can be reached by keyboard and shows a visible focus ring', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signInAs(page, accounts.hr);
    const links = page.getByRole('navigation', { name: 'Main' }).getByRole('link');
    const count = await links.count();
    expect(count).toBeGreaterThan(5);
    await page.keyboard.press('Tab'); // the page-wide skip link comes first
    await page.keyboard.press('Tab'); // then the shell's skip link
    await expect(page.getByRole('link', { name: 'Skip to main content' }).last()).toBeFocused();
    for (let index = 0; index < count; index += 1) {
      await page.keyboard.press('Tab');
      const focused = page.locator(':focus');
      await expect(focused).toBeVisible();
      const outlineWidth = await focused.evaluate((element) => parseFloat(getComputedStyle(element).outlineWidth));
      expect(outlineWidth, 'a focused element needs a visible outline').toBeGreaterThanOrEqual(2);
    }
  });

  test('the shell skip link moves focus past the navigation to the page content', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signInAs(page, accounts.hr);
    await page.getByRole('link', { name: 'Skip to main content' }).last().focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#cl-main')).toBeFocused();
  });

  test('phone: the menu opens from the keyboard, moves into the links, and Escape returns focus to the button', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signInAs(page, accounts.hr);
    const menu = page.getByRole('button', { name: 'Menu', exact: true });
    await expect(menu).toHaveAttribute('aria-expanded', 'false');
    await menu.focus();
    await page.keyboard.press('Enter');
    await expect(menu).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Tab');
    await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link').first()).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(menu).toHaveAttribute('aria-expanded', 'false');
    await expect(menu).toBeFocused();
    await expect(page.getByRole('navigation', { name: 'Main' })).toBeHidden();
  });

  test('phone: the menu button names the controlled region and toggles with Enter and Space', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signInAs(page, accounts.hr);
    const menu = page.getByRole('button', { name: 'Menu', exact: true });
    const controlled = await menu.getAttribute('aria-controls');
    expect(controlled).toBeTruthy();
    await expect(page.locator(`#${controlled}`)).toHaveCount(1);
    await menu.focus();
    await page.keyboard.press('Space');
    await expect(menu).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Space');
    await expect(menu).toHaveAttribute('aria-expanded', 'false');
    await page.keyboard.press('Enter');
    await expect(menu).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Enter');
    await expect(menu).toHaveAttribute('aria-expanded', 'false');
  });

  test('phone: Escape with focus still on the button closes the menu and keeps focus there', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signInAs(page, accounts.hr);
    const menu = page.getByRole('button', { name: 'Menu', exact: true });
    await menu.click();
    await page.keyboard.press('Escape');
    await expect(menu).toHaveAttribute('aria-expanded', 'false');
    await expect(menu).toBeFocused();
  });

  test('phone: a closed menu leaves its links out of the tab order', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signInAs(page, accounts.hr);
    await page.getByRole('button', { name: 'Menu', exact: true }).focus();
    await page.keyboard.press('Tab');
    const focusInsideNavigation = await page.evaluate(() => document.activeElement?.closest('nav') != null);
    expect(focusInsideNavigation).toBe(false);
  });

  test('phone: choosing a page closes the menu', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signInAs(page, accounts.hr);
    const menu = page.getByRole('button', { name: 'Menu', exact: true });
    await menu.click();
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Decisions' }).click();
    await expect(page).toHaveURL(/\/app\/decisions$/);
    await expect(menu).toHaveAttribute('aria-expanded', 'false');
  });

  test('phone: the brand appears once while the menu is open', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signInAs(page, accounts.hr);
    await page.getByRole('button', { name: 'Menu', exact: true }).click();
    await expect(page.getByRole('link', { name: 'CitiSphere' }).and(page.locator(':visible'))).toHaveCount(1);
  });
});

test.describe('screen reader semantics', () => {
  test('names landmarks, the current page, and page titles', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signInAs(page, accounts.hr);
    await expect(page.getByRole('main')).toHaveCount(1);
    await expect(page.getByRole('navigation', { name: 'Main' })).toHaveCount(1);
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect(page.getByRole('link', { name: /opens the classic view/ })).toHaveCount(0);
    await expect(page).toHaveTitle(/Overview \| CitiSphere/);
    await page.goto('/app/decisions');
    await expect(page).toHaveTitle(/Decisions \| CitiSphere/);
    await expect(
      page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Decisions' }),
    ).toHaveAttribute('aria-current', 'page');
  });

  test('the decision thread is an ordered list whose stage state is text, not only colour or an icon', async ({
    page,
  }) => {
    await signInAs(page, accounts.hr);
    await page.goto('/app/decisions');
    await page.getByRole('link', { name: /approved engineering expansion plan/i }).click();
    await expect(page.locator('ol.cl-thread > li')).toHaveCount(9);
    await expect(page.getByTestId('stage-insight')).toContainText('Unlinked');
    await expect(page.getByTestId('stage-approval')).toContainText('Completed');
    await expect(page.getByRole('heading', { level: 3 })).toHaveCount(4); // the four phases
    await expect(page.getByRole('heading', { level: 4 })).toHaveCount(9); // the nine stages
  });

  test('a failed load is announced as an alert', async ({ page }) => {
    await signInAs(page, accounts.hr);
    await page.goto('/app/decisions/plans/does-not-exist');
    await expect(page.getByRole('alert').filter({ hasText: 'This plan was not found' })).toBeVisible();
  });
});
