import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { accounts, signInAs } from './support/accounts';

const wcagTags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const viewports = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'tablet', width: 820, height: 1100 },
  { name: 'mobile', width: 390, height: 844 },
] as const;
const stamp = Date.now();

async function expectNoViolations(page: Page, label: string) {
  const results = await new AxeBuilder({ page }).withTags(wcagTags).analyze();
  const summary = results.violations.map((violation) => ({
    rule: violation.id,
    help: violation.help,
    targets: violation.nodes.slice(0, 3).map((node) => node.target.join(' ')),
  }));
  expect(summary, `${label}: axe violations`).toEqual([]);
}

/**
 * Requests one day of leave as the signed-in user. The seed holds balances for the current year only, so the day is a
 * weekday later this year; if that day is already taken (an earlier run on the same database) another is tried.
 */
async function requestLeave(page: Page, reason: string) {
  const policies = (await (await page.request.get('/api/citisphere/leave/policies')).json()) as Array<{ id: string }>;
  const today = new Date();
  const yearEnd = Date.UTC(today.getUTCFullYear(), 11, 31);
  const start = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + 1);
  const span = Math.max(1, Math.floor((yearEnd - start) / 86_400_000));
  let lastError = '';
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const candidate = new Date(start + Math.floor(Math.random() * span) * 86_400_000);
    if (candidate.getUTCDay() === 0 || candidate.getUTCDay() === 6) continue;
    const date = candidate.toISOString().slice(0, 10);
    const created = await page.request.post('/api/citisphere/leave/requests', {
      data: { policyId: policies[0]!.id, startDate: date, endDate: date, reason },
    });
    if (created.status() === 201) return ((await created.json()) as { id: string }).id;
    lastError = await created.text();
  }
  throw new Error(`Could not create a leave request: ${lastError}`);
}

test.describe('Time & leave (HR)', () => {
  test('HR approves an employee’s request, with a note, and it moves to recent decisions', async ({
    page,
    browser,
  }) => {
    const reason = `Browser test approve ${stamp}`;
    const context = await browser.newContext();
    const employee = await context.newPage();
    await signInAs(employee, accounts.employee);
    await requestLeave(employee, reason);
    await context.close();

    await signInAs(page, accounts.hr);
    await page.goto('/app/time-leave');
    await expect(page.getByRole('heading', { level: 1, name: 'Time & leave' })).toBeVisible();
    await expect(
      page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Time & leave' }),
    ).toHaveAttribute('aria-current', 'page');

    const item = page.getByRole('listitem').filter({ hasText: reason });
    await expect(item).toContainText('Olivia Carter');
    await item.getByRole('textbox', { name: /^Note for Olivia Carter/ }).fill(`Enjoy the day ${stamp}`);
    await item.getByRole('button', { name: /^Approve/ }).click();

    await expect(
      page.getByRole('status').filter({ hasText: 'Approved Olivia Carter’s leave request.' }),
    ).toBeAttached();
    await expect(page.getByRole('listitem').filter({ hasText: reason })).toHaveCount(0);
    const decided = page.getByRole('row').filter({ hasText: `Enjoy the day ${stamp}` });
    await expect(decided).toContainText('Approved');
  });

  test('shows the API’s refusal when HR tries to decide their own request', async ({ page }) => {
    const reason = `Browser test own request ${stamp}`;
    await signInAs(page, accounts.hr);
    const id = await requestLeave(page, reason);
    await page.goto('/app/time-leave');
    const item = page.getByRole('listitem').filter({ hasText: reason });
    await item.getByRole('button', { name: /^Approve/ }).click();
    await expect(item.getByRole('alert')).toBeVisible();
    // Still pending: the refusal did not change anything.
    await expect(item.getByRole('button', { name: /^Approve/ })).toBeEnabled();
    await page.request.patch(`/api/citisphere/leave/requests/${id}/cancel`, { data: {} });
  });
});

test.describe('Hiring (HR)', () => {
  test('lists openings with their seats and links each to its workforce plan', async ({ page }) => {
    await signInAs(page, accounts.hr);
    await page.goto('/app/hiring');
    await expect(page.getByRole('heading', { level: 1, name: 'Hiring' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Hiring pipeline' })).toBeVisible();
    const table = page.getByRole('table', { name: 'Job openings and their seats' });
    await expect(table.getByRole('columnheader', { name: 'Available' })).toBeVisible();
    await table
      .getByRole('link', { name: /approved engineering expansion plan/i })
      .first()
      .click();
    await expect(page.getByTestId('stage-opening')).toBeVisible();
  });
});

for (const viewport of viewports) {
  test(`axe on Time & leave and Hiring at ${viewport.name} (${viewport.width}px)`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await signInAs(page, accounts.hr);
    await page.goto('/app/time-leave');
    await page.getByRole('heading', { name: 'Recent decisions' }).waitFor();
    await expectNoViolations(page, 'Time & leave');
    await page.goto('/app/hiring');
    await page.getByRole('table', { name: 'Job openings and their seats' }).waitFor();
    await expectNoViolations(page, 'Hiring');
  });
}
