import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { accounts, signInAs } from './support/accounts';

/**
 * The pages that replaced the classic views for each role. Each one must load real data from the API, be the current
 * item in the navigation, and pass the automated WCAG 2.2 AA checks at desktop, tablet and phone widths.
 */
const wcagTags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const viewports = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'tablet', width: 820, height: 1100 },
  { name: 'mobile', width: 390, height: 844 },
] as const;

type RolePage = { path: string; nav: string; heading: string; shows: string | RegExp };
const roles: Array<{ role: string; account: keyof typeof accounts; pages: RolePage[] }> = [
  {
    role: 'Employee',
    account: 'employee',
    pages: [
      { path: 'profile', nav: 'My profile', heading: 'My profile', shows: 'NS-1003' },
      { path: 'attendance', nav: 'Attendance', heading: 'Attendance', shows: 'Recent days' },
      { path: 'goals', nav: 'Goals & reviews', heading: 'Goals & reviews', shows: '2026 Mid-year review' },
      { path: 'learning', nav: 'Learning', heading: 'Learning', shows: 'Manager essentials' },
      { path: 'pay', nav: 'Pay & documents', heading: 'Pay & documents', shows: 'Net pay' },
      { path: 'requests', nav: 'Requests', heading: 'Requests', shows: 'Employment letter' },
    ],
  },
  {
    role: 'Executive',
    account: 'organizationExecutive',
    pages: [
      { path: 'workforce', nav: 'Workforce', heading: 'Workforce', shows: 'By department' },
      { path: 'departments', nav: 'Departments', heading: 'Departments', shows: 'Engineering' },
      { path: 'insights', nav: 'Insights', heading: 'Insights', shows: 'Open signals' },
      { path: 'scenarios', nav: 'Scenarios', heading: 'Scenarios', shows: 'Engineering' },
      {
        path: 'hiring-demand',
        nav: 'Hiring demand',
        heading: 'Hiring demand',
        shows: /approved engineering expansion plan/i,
      },
      { path: 'reports', nav: 'Reports', heading: 'Reports', shows: 'Workforce summary' },
    ],
  },
  {
    role: 'HR',
    account: 'hr',
    pages: [
      { path: 'performance', nav: 'Performance', heading: 'Performance', shows: '2026 Mid-year review' },
      { path: 'pay-benefits', nav: 'Pay & benefits', heading: 'Pay & benefits', shows: 'Payroll runs' },
      { path: 'reports', nav: 'Reports', heading: 'Reports', shows: 'Workforce summary' },
      { path: 'settings', nav: 'Settings', heading: 'Settings', shows: 'Northstar Labs' },
    ],
  },
];

async function expectNoViolations(page: Page, label: string) {
  const results = await new AxeBuilder({ page }).withTags(wcagTags).analyze();
  const summary = results.violations.map((violation) => ({
    rule: violation.id,
    help: violation.help,
    targets: violation.nodes.slice(0, 3).map((node) => node.target.join(' ')),
  }));
  expect(summary, `${label}: axe violations`).toEqual([]);
}

/** Opens a page and waits until it has finished loading its data (no loading or error state left on screen). */
async function open(page: Page, entry: RolePage) {
  await page.goto(`/app/${entry.path}`);
  await expect(page.getByRole('heading', { level: 1, name: entry.heading })).toBeVisible();
  await expect(page.getByRole('main').getByText(entry.shows).first()).toBeVisible();
  await expect(
    page
      .getByRole('main')
      .getByRole('status')
      .filter({ hasText: /^Loading/ }),
  ).toHaveCount(0);
  await expect(page.getByRole('main').getByRole('alert')).toHaveCount(0);
}

for (const { role, account, pages } of roles) {
  test.describe(`${role} pages`, () => {
    test(`each ${role} page loads its data and is the current navigation item`, async ({ page }) => {
      await signInAs(page, accounts[account]);
      const nav = page.getByRole('navigation', { name: 'Main' });
      await expect(nav.getByText('Classic')).toHaveCount(0);
      for (const entry of pages) {
        await open(page, entry);
        await expect(nav.getByRole('link', { name: entry.nav, exact: true })).toHaveAttribute('aria-current', 'page');
        await expect(page).toHaveTitle(new RegExp(`${entry.heading.replace('&', '&')} \\| CitiSphere`));
      }
    });

    for (const viewport of viewports) {
      test(`axe on every ${role} page at ${viewport.name} (${viewport.width}px)`, async ({ page }) => {
        test.setTimeout(90_000);
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        await signInAs(page, accounts[account]);
        for (const entry of pages) {
          await open(page, entry);
          await expectNoViolations(page, `${role} ${entry.heading}`);
        }
      });
    }
  });
}

test.describe('Executive pages show aggregates only', () => {
  test('no named employee appears on the workforce, departments, reports, hiring-demand or scenarios pages', async ({
    page,
  }) => {
    await signInAs(page, accounts.organizationExecutive);
    for (const path of ['workforce', 'departments', 'reports', 'hiring-demand', 'scenarios']) {
      await page.goto(`/app/${path}`);
      await expect(page.getByRole('main').getByRole('table').first()).toBeVisible();
      for (const name of ['Olivia Carter', 'Noah Williams', 'Sophia Chen', 'Aaron Patel'])
        await expect(page.getByRole('main').getByText(name)).toHaveCount(0);
    }
  });
});
