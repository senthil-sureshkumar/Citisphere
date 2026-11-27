import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { accounts, signIn, signInAs } from './support/accounts';

const wcagTags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

test.describe('top bar', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signInAs(page, accounts.hr);
  });

  test('shows the organization, the role context, search, notifications and the account', async ({ page }) => {
    const bar = page.locator('header.cl-topbar');
    await expect(bar).toContainText('Northstar Labs');
    await expect(bar).toContainText('People operations');
    await expect(bar.getByRole('search').getByRole('searchbox')).toBeVisible();
    await expect(bar.getByRole('link', { name: /^Notifications/ })).toBeVisible();
    await expect(bar.getByRole('button', { name: /^Account menu for maya@northstar\.local/ })).toBeVisible();
  });

  test('searches the API and links each result to its section', async ({ page }) => {
    const box = page.getByRole('searchbox');
    await box.fill('Maya');
    const results = page.locator('.cl-search-results');
    await expect(results.getByRole('link').first()).toBeVisible();
    await expect(results.getByRole('link', { name: /Maya/ }).first()).toHaveAttribute('href', /#workspace\/hr\//);
    await page.keyboard.press('Escape');
    await expect(box).toHaveValue('');
    await expect(results).toHaveCount(0);
  });

  test('says so when a search finds nothing, rather than showing an empty list', async ({ page }) => {
    await page.getByRole('searchbox').fill('zzzqqqxxx');
    await expect(page.locator('.cl-search-results')).toContainText('No results');
  });

  test('opens the account menu and keeps focus on the button when Escape closes it', async ({ page }) => {
    const button = page.getByRole('button', { name: /^Account menu for/ });
    await button.click();
    await expect(button).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByRole('link', { name: 'My workspace' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(button).toHaveAttribute('aria-expanded', 'false');
    await expect(button).toBeFocused();
  });

  test('signs out, ending the session and returning to the public page', async ({ browser }) => {
    // Signing out revokes the session on the server, so this test signs in separately instead of using the
    // session the other tests share.
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    await page.goto('/');
    await signIn(page, accounts.employee);
    await page.waitForFunction(() => window.sessionStorage.getItem('citisphere-api-session') !== null);
    await page.goto('/app');
    await page.getByRole('button', { name: /^Account menu for/ }).click();
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/localhost:\d+\/$/);
    await expect(page.evaluate(() => window.sessionStorage.getItem('citisphere-api-session'))).resolves.toBeNull();
    await context.close();
  });

  test('has no axe violations with the search results and the account menu open', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.getByRole('searchbox').fill('Maya');
    await page.locator('.cl-search-results').getByRole('link').first().waitFor();
    let results = await new AxeBuilder({ page }).withTags(wcagTags).analyze();
    expect(results.violations.map((violation) => violation.id)).toEqual([]);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: /^Account menu for/ }).click();
    results = await new AxeBuilder({ page }).withTags(wcagTags).analyze();
    expect(results.violations.map((violation) => violation.id)).toEqual([]);
  });
});

test.describe('shell colours and layout', () => {
  test('the sidebar is graphite, the workspace is pale grey, and the current page is marked on the dark rail', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signInAs(page, accounts.hr);
    const background = (selector: string) =>
      page.locator(selector).evaluate((element) => getComputedStyle(element).backgroundColor);
    expect(await background('#cl-rail')).toBe('rgb(18, 21, 28)');
    expect(await background('header.cl-topbar')).toBe('rgb(255, 255, 255)');
    expect(await background('.cl-app')).toBe('rgb(246, 247, 249)');
    const current = page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Overview' });
    expect(await current.evaluate((element) => getComputedStyle(element).backgroundColor)).toBe('rgb(34, 40, 54)');
  });

  test('marks the current page with an indicator and aria-current', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signInAs(page, accounts.hr);
    const current = page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Overview' });
    await expect(current).toHaveAttribute('aria-current', 'page');
    const indicator = await current.evaluate((element) => getComputedStyle(element, '::before').transform);
    expect(indicator).not.toBe('matrix(1, 0, 0, 0, 0, 0)'); // scaleY(0) would hide it
  });
});

test.describe('motion', () => {
  test('uses 140ms for ordinary interactions', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signInAs(page, accounts.hr);
    const duration = await page
      .getByRole('navigation', { name: 'Main' })
      .getByRole('link', { name: 'Overview' })
      .evaluate((element) => getComputedStyle(element).transitionDuration);
    expect(duration).toContain('0.14s');
  });

  test('turns every transition and animation off when the user prefers reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1440, height: 900 });
    await signInAs(page, accounts.hr);
    await page.getByTestId('hero-headcount').waitFor({ state: 'attached' });
    const durations = await page.evaluate(() => {
      const picks = ['.cl-nav a', '.cl-sparkline .line', '.cl-metric-tile', '.cl-button'];
      return picks.map((selector) => {
        const element = document.querySelector(selector);
        if (!element) return '0s';
        const style = getComputedStyle(element);
        return `${style.transitionDuration}|${style.animationDuration}`;
      });
    });
    // The classic stylesheet clamps reduced-motion durations to a hundredth of a millisecond; anything under a
    // millisecond is effectively off.
    const seconds = durations.flatMap((entry) => entry.split(/[|,]/).map((part) => parseFloat(part)));
    for (const value of seconds) expect(value).toBeLessThan(0.001);
  });

  test('shows the real headcount to assistive technology while the figure settles', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signInAs(page, accounts.hr);
    const real = await page.getByTestId('hero-headcount').textContent();
    await page.waitForTimeout(700);
    await expect(page.locator('.cl-headcount-number [aria-hidden="true"]')).toHaveText(real ?? '');
  });
});
