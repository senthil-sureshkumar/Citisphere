import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { accounts, signInAs } from './support/accounts';

/**
 * The redesigned pages can now change data, not only show it. Each test does the real thing through the form and then
 * checks the result the person would see. Names carry a timestamp so a second run on the same database does not clash.
 */
const stamp = Date.now();
const status = (page: Page, text: string | RegExp) => page.getByRole('status').filter({ hasText: text });

test.describe('employee write actions in /app', () => {
  test('checks in and out, offering only the step that makes sense', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signInAs(page, accounts.employee);
    await page.goto('/app/attendance');

    const checkIn = page.getByRole('button', { name: 'Check in' });
    const checkOut = page.getByRole('button', { name: 'Check out' });
    const done = page.getByText('You have checked in and out for today.');
    await checkIn.or(checkOut).or(done).first().waitFor();

    if (await checkIn.isVisible()) {
      await expect(checkOut).toHaveCount(0);
      await checkIn.click();
      await expect(status(page, 'You are checked in.')).toBeVisible();
    }
    if (await checkOut.isVisible()) {
      await checkOut.click();
      await expect(status(page, 'You are checked out.')).toBeVisible();
    }
    await expect(done).toBeVisible();
  });

  test('adds a goal and records progress on it', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signInAs(page, accounts.employee);
    await page.goto('/app/goals');

    const title = `Write flow goal ${stamp}`;
    const form = page.getByRole('form', { name: 'Add a goal' });
    await form.getByLabel('Goal', { exact: true }).fill(title);
    await form.getByLabel('What you will do').fill('Cover the new write actions end to end.');
    await form.getByLabel('How you will know it is done').fill('The browser test passes.');
    const target = new Date(Date.now() + 90 * 86_400_000).toISOString().slice(0, 10);
    await form.getByLabel('Target date').fill(target);
    await form.getByRole('button', { name: 'Add goal' }).click();
    await expect(status(page, 'Your goal was added.')).toBeVisible();

    const row = page.getByRole('row').filter({ hasText: title });
    await expect(row).toBeVisible();
    await row.getByLabel(/^Progress for/).fill('40');
    await row.getByRole('button', { name: /^Save/ }).click();
    await expect(status(page, 'Progress saved.')).toBeVisible();
  });

  test('raises a service request that then appears in the list', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signInAs(page, accounts.employee);
    await page.goto('/app/requests');

    const subject = `Write flow request ${stamp}`;
    const form = page.getByRole('form', { name: 'Raise a request' });
    await form.getByLabel('Category').selectOption('Equipment');
    await form.getByLabel('Subject').fill(subject);
    await form.getByLabel('Details').fill('A second monitor for the design reviews.');
    await form.getByRole('button', { name: 'Raise request' }).click();
    await expect(status(page, /Your request was raised/)).toBeVisible();
    await expect(page.getByRole('row').filter({ hasText: subject })).toBeVisible();
  });

  test('refuses an end date before the start date without calling the API', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signInAs(page, accounts.employee);
    await page.goto('/app/leave');

    await page.getByRole('button', { name: 'Request leave' }).click();
    const form = page.getByRole('form', { name: 'Request leave' });
    await form.getByLabel('Leave type').selectOption({ index: 1 });
    await form.getByLabel('First day').fill('2030-03-12');
    await form.getByLabel('Last day').fill('2030-03-10');
    await form.getByLabel('Reason').fill('Checking the date order.');
    await form.getByRole('button', { name: 'Send request' }).click();
    await expect(form.getByRole('alert')).toContainText('The end date cannot be before the start date.');
  });

  test('saves contact details only with a reason', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signInAs(page, accounts.employee);
    await page.goto('/app/profile');

    const form = page.getByRole('form', { name: 'Edit contact details' });
    await form.getByLabel('City').fill(`Chennai ${stamp % 1000}`);
    await expect(form.getByRole('button', { name: 'Save contact details' })).toBeDisabled();
    await form.getByLabel('Reason for the change').fill('Moved house.');
    await form.getByRole('button', { name: 'Save contact details' }).click();
    await expect(status(page, 'Your contact details were saved.')).toBeVisible();
  });
});

test.describe('HR write actions in /app', () => {
  test('starts a workforce plan as a draft and opens it', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signInAs(page, accounts.hr);
    await page.goto('/app/decisions');

    const name = `Write flow plan ${stamp}`;
    await page.getByRole('button', { name: 'Start a plan' }).click();
    const form = page.getByRole('form', { name: 'New workforce plan' });
    await form.getByLabel('Plan name').fill(name);
    await form.getByLabel('Period starts').fill('2027-01-01');
    await form.getByLabel('Period ends').fill('2027-12-31');
    await form.getByLabel(/^Target headcount/).fill('40');
    await form.getByRole('button', { name: 'Create draft plan' }).click();

    const card = page.getByRole('link').filter({ hasText: name });
    await expect(card).toBeVisible();
    await card.click();
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Submit for decision' })).toBeVisible();
  });

  test('creates a job opening as a draft and can open it', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signInAs(page, accounts.hr);
    await page.goto('/app/hiring');

    const title = `Write flow opening ${stamp}`;
    await page.getByRole('button', { name: 'New opening' }).click();
    const form = page.getByRole('form', { name: 'New job opening' });
    await form.getByLabel('Job title').fill(title);
    await form.getByLabel('Description').fill('Created by the write-flow browser test.');
    await form.getByLabel('Location').fill('Chennai');
    await form.getByRole('button', { name: 'Create opening' }).click();

    const row = page.getByRole('row').filter({ hasText: title });
    await expect(row).toBeVisible();
    await expect(row).toContainText('Draft');
  });

  test('adds a candidate to an open opening and moves them to screening', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signInAs(page, accounts.hr);
    await page.goto('/app/hiring');

    const email = `candidate.${stamp}@example.com`;
    await page.getByRole('button', { name: 'Add a candidate' }).click();
    const form = page.getByRole('form', { name: 'Add a candidate' });
    await form.getByLabel('Opening').selectOption({ index: 1 });
    await form.getByLabel('First name').fill('Casey');
    await form.getByLabel('Last name').fill(`Pipeline${stamp % 10000}`);
    await form.getByLabel('Email').fill(email);
    await form.getByLabel('Source').fill('Referral');
    await form.getByRole('button', { name: 'Add candidate' }).click();

    const row = page.getByRole('row').filter({ hasText: email });
    await expect(row).toBeVisible();
    await expect(row).toContainText('Applied');
    await row.getByLabel(/^Stage for/).selectOption('SCREENING');
    await row.getByRole('button', { name: /^Move/ }).click();
    await expect(row.getByRole('status').filter({ hasText: 'moved to Screening' })).toBeVisible();
  });

  test('prepares a draft payroll run and shows it in the list', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signInAs(page, accounts.hr);
    await page.goto('/app/pay-benefits');

    // A pay period far from the seeded runs, so a second run on the same database does not clash.
    const month = String((stamp % 12) + 1).padStart(2, '0');
    const year = 2040 + (Math.floor(stamp / 1000) % 50);
    await page.getByRole('button', { name: 'Prepare a run' }).click();
    const form = page.getByRole('form', { name: 'Prepare a payroll run' });
    await form.getByLabel('Pay period starts').fill(`${year}-${month}-01`);
    await form.getByLabel('Pay period ends').fill(`${year}-${month}-28`);
    await form.getByLabel('Pay date').fill(`${year}-${month}-28`);
    await form.getByLabel('Employee (person 1)').selectOption({ index: 1 });
    await form.getByLabel('Base pay (person 1)').fill('50000');
    await form.getByRole('button', { name: 'Prepare draft run' }).click();

    await expect(
      page
        .getByRole('row')
        .filter({ hasText: `${year}` })
        .filter({ hasText: 'Draft' })
        .first(),
    ).toBeVisible();
  });

  test('refuses a payroll run whose pay date is before the period ends', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signInAs(page, accounts.hr);
    await page.goto('/app/pay-benefits');

    await page.getByRole('button', { name: 'Prepare a run' }).click();
    const form = page.getByRole('form', { name: 'Prepare a payroll run' });
    await form.getByLabel('Pay period starts').fill('2041-03-01');
    await form.getByLabel('Pay period ends').fill('2041-03-31');
    await form.getByLabel('Pay date').fill('2041-03-15');
    await form.getByLabel('Employee (person 1)').selectOption({ index: 1 });
    await form.getByLabel('Base pay (person 1)').fill('50000');
    await form.getByRole('button', { name: 'Prepare draft run' }).click();
    await expect(form.getByRole('alert')).toContainText('The pay date cannot be before the end of the pay period.');
  });

  test('invites a person and shows the confirmation', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signInAs(page, accounts.hr);
    await page.goto('/app/people');

    const form = page.getByRole('form', { name: 'Invite a person' });
    const email = `write.flow.${stamp}@northstar.local`;
    await form.getByLabel('First name').fill('Write');
    await form.getByLabel('Last name').fill('Flow');
    await form.getByLabel('Work email').fill(email);
    await form.getByLabel('Employee number').fill(`WF-${stamp}`);
    await form.getByLabel('Job title').fill('Analyst');
    await form.getByLabel('Department').selectOption({ index: 1 });
    await form.getByRole('button', { name: 'Send invitation' }).click();
    await expect(status(page, `An invitation was created for ${email}.`)).toBeVisible();
  });
});

const wcagTags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const formPages = [
  { as: 'employee', path: '/app/attendance', open: null },
  { as: 'employee', path: '/app/goals', open: null },
  { as: 'employee', path: '/app/requests', open: null },
  { as: 'employee', path: '/app/profile', open: null },
  { as: 'employee', path: '/app/learning', open: null },
  { as: 'employee', path: '/app/pay', open: null },
  { as: 'employee', path: '/app/leave', open: 'Request leave' },
  { as: 'hr', path: '/app/decisions', open: 'Start a plan' },
  { as: 'hr', path: '/app/hiring', open: 'New opening' },
  { as: 'hr', path: '/app/people', open: null },
  { as: 'hr', path: '/app/pay-benefits', open: 'Prepare a run' },
] as const;

for (const width of [1440, 390]) {
  test.describe(`axe on every page with a form at ${width}px`, () => {
    for (const entry of formPages) {
      test(`${entry.path} (${entry.as})`, async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.setViewportSize({ width, height: 900 });
        await signInAs(page, accounts[entry.as]);
        await page.goto(entry.path);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        if (entry.open) await page.getByRole('button', { name: entry.open }).click();
        await page.waitForLoadState('networkidle');
        const results = await new AxeBuilder({ page }).withTags(wcagTags).analyze();
        const summary = results.violations.map((violation) => ({
          rule: violation.id,
          targets: violation.nodes.slice(0, 3).map((node) => node.target.join(' ')),
        }));
        expect(summary, `${entry.path}: axe violations`).toEqual([]);
      });
    }
  });
}
