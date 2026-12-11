import { expect, test } from '@playwright/test';
import { accounts, signInAs } from './support/accounts';
import { screens, viewports } from './support/screens';

/**
 * Visual regression guard for CSS work. It only runs when E2E_VISUAL=1 (see scripts/e2e-java.ps1 -Visual), so normal
 * runs are unaffected. Capture a baseline first with -UpdateBaseline, change the CSS, then run again: any screen that
 * moved by more than a hair fails with an image diff in apps/web/e2e/.results.
 */
test.skip(!process.env.E2E_VISUAL, 'Set E2E_VISUAL=1 to run the visual regression screens.');

for (const viewport of viewports) {
  for (const [name, account, path] of screens) {
    test(`${name} at ${viewport.name} width looks the same`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      if (account) await signInAs(page, accounts[account]);
      await page.goto(path);
      await page.getByRole('heading', { level: 1 }).first().waitFor();
      await page.waitForLoadState('networkidle');
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(400);
      await expect(page).toHaveScreenshot(`${name}-${viewport.name}.png`, {
        fullPage: true,
        animations: 'disabled',
        caret: 'hide',
        maxDiffPixelRatio: 0.005,
      });
    });
  }
}
