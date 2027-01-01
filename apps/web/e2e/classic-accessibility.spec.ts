import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { accounts, signInAs } from './support/accounts';

/**
 * Automated WCAG 2.2 AA checks on the workspace and public page. Automated rules find a subset of problems; keyboard and screen reader review still apply.
 */
const wcagTags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

const screens: Array<[string, keyof typeof accounts | null, string]> = [
  ['public home page', null, '/'],
  ['HR overview', 'hr', '/#workspace/hr/hr-overview'],
  ['HR people', 'hr', '/#workspace/hr/people'],
  ['HR recruitment', 'hr', '/#workspace/hr/recruitment'],
  ['HR planning', 'hr', '/#workspace/hr/planning'],
  ['Employee home', 'employee', '/#workspace/employee/home'],
  ['Employee leave', 'employee', '/#workspace/employee/leave'],
  ['Executive overview', 'organizationExecutive', '/#workspace/executive/CEO/executive-overview'],
];

for (const theme of ['light', 'dark'] as const) {
  for (const [name, account, path] of screens) {
    test(`axe on the classic ${name}, ${theme} theme`, async ({ page }) => {
      await page.addInitScript((value) => localStorage.setItem('citisphere-theme', value), theme);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize({ width: 1440, height: 900 });
      if (account) await signInAs(page, accounts[account]);
      await page.goto(path);
      await page.getByRole('heading', { level: 1 }).first().waitFor();
      const results = await new AxeBuilder({ page }).withTags(wcagTags).analyze();
      const summary = results.violations.map((violation) => ({
        rule: violation.id,
        help: violation.help,
        targets: violation.nodes.slice(0, 3).map((node) => node.target.join(' ')),
      }));
      expect(summary, `${name}, ${theme}: axe violations`).toEqual([]);
    });
  }
}

test('the theme switch changes the page and is remembered', async ({ page }) => {
  await signInAs(page, accounts.hr);
  await page.getByRole('button', { name: 'Switch to dark mode' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.getByRole('button', { name: 'Switch to light mode' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});
