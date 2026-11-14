import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { accounts, signInAs } from './support/accounts';

const wcagTags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const viewports = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'tablet', width: 820, height: 1100 },
  { name: 'mobile', width: 390, height: 844 },
] as const;

async function expectNoViolations(page: Page, label: string) {
  const results = await new AxeBuilder({ page }).withTags(wcagTags).analyze();
  const summary = results.violations.map((violation) => ({
    rule: violation.id,
    help: violation.help,
    targets: violation.nodes.slice(0, 3).map((node) => node.target.join(' ')),
  }));
  expect(summary, `${label}: axe violations`).toEqual([]);
}

test.describe('People directory (HR)', () => {
  test('lists everyone, and search and the department filter narrow the list', async ({ page }) => {
    await signInAs(page, accounts.hr);
    await page.goto('/app/people');
    await expect(page.getByRole('heading', { level: 1, name: 'People' })).toBeVisible();
    const status = page.getByRole('status').filter({ hasText: /^Showing/ });
    await expect(status).toHaveText('Showing 16 of 16 people');
    await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'People' })).toHaveAttribute(
      'aria-current',
      'page',
    );

    await page.getByRole('searchbox', { name: 'Filter people' }).fill('olivia');
    await expect(status).toHaveText('Showing 1 of 16 people');
    await expect(page.getByRole('rowheader', { name: /Olivia Carter/ })).toBeVisible();

    await page.getByRole('searchbox', { name: 'Filter people' }).fill('zzzz-nobody');
    await expect(page.getByText('No one matches')).toBeVisible();

    await page.getByRole('searchbox', { name: 'Filter people' }).fill('');
    await page.getByLabel('Department').selectOption('Engineering');
    await expect(status).toHaveText('Showing 7 of 16 people');
  });

  test('shows an Employee only their own record, because the API scopes the list', async ({ page }) => {
    await signInAs(page, accounts.employee);
    await page.goto('/app/people');
    await expect(page.getByRole('status').filter({ hasText: /^Showing/ })).toHaveText('Showing 1 of 1 person');
    await expect(page.getByRole('rowheader', { name: /Olivia Carter/ })).toBeVisible();
  });
});

test.describe('Leave (Employee)', () => {
  test('shows the employee’s own balances, with what remains, and their requests', async ({ page }) => {
    await signInAs(page, accounts.employee);
    await page.goto('/app/leave');
    await expect(page.getByRole('heading', { level: 1, name: 'Leave' })).toBeVisible();
    const annual = page.getByRole('row', { name: /Annual Leave/ }).first();
    // What is left is entitled minus used minus pending, whatever earlier requests exist in this database.
    const [entitled, used, pending, left] = (await annual.getByRole('cell').allInnerTexts()).map(Number);
    expect(left).toBe(entitled! - used! - pending!);
    await expect(page.getByRole('row', { name: /Family event|Pending/ }).first()).toBeVisible();
    await expect(page.getByRole('link', { name: 'Request leave' })).toHaveAttribute(
      'href',
      '/#workspace/employee/leave',
    );
  });
});

for (const viewport of viewports) {
  test(`axe on People and Leave at ${viewport.name} (${viewport.width}px)`, async ({ page, browser }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await signInAs(page, accounts.hr);
    await page.goto('/app/people');
    await expect(page.getByRole('status').filter({ hasText: /^Showing/ })).toBeVisible();
    await expectNoViolations(page, 'People directory');

    const context = await browser.newContext();
    const employee = await context.newPage();
    await employee.emulateMedia({ reducedMotion: 'reduce' });
    await employee.setViewportSize({ width: viewport.width, height: viewport.height });
    await signInAs(employee, accounts.employee);
    await employee.goto('/app/leave');
    await expect(employee.getByRole('heading', { name: 'Balances' })).toBeVisible();
    await expectNoViolations(employee, 'Leave');
    await context.close();
  });
}
