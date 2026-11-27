import { expect, test } from '@playwright/test';
import { accounts, signInAs } from './support/accounts';

/** The sidebar is a menu below 1024px and a fixed 264px rail from 1024px up; the page never scrolls sideways. */
const widths = [
  { width: 700, rail: false },
  { width: 1024, rail: true },
  { width: 1440, rail: true },
] as const;

for (const { width, rail } of widths) {
  test(`sidebar at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await signInAs(page, accounts.hr);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    const nav = page.getByRole('navigation', { name: 'Main' });
    const menu = page.getByRole('button', { name: 'Menu', exact: true });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, 'horizontal overflow in px').toBeLessThanOrEqual(0);

    if (rail) {
      await expect(nav).toBeVisible();
      await expect(menu).toBeHidden();
      const box = await page.locator('#cl-rail').boundingBox();
      expect(box?.width).toBeGreaterThanOrEqual(263);
      expect(box?.width).toBeLessThanOrEqual(265);
      const main = await page.locator('#cl-main').boundingBox();
      expect(main?.x).toBeGreaterThanOrEqual((box?.width ?? 0) - 1);
      await expect(nav.getByRole('link', { name: 'Overview' })).toHaveAttribute('aria-current', 'page');
    } else {
      await expect(nav).toBeHidden();
      await expect(menu).toBeVisible();
      await menu.click();
      await expect(nav).toBeVisible();
      await expect(nav.getByRole('link', { name: 'Overview' })).toHaveAttribute('aria-current', 'page');
    }
  });
}
