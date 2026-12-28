import { expect, test, type Page } from '@playwright/test';
import { accounts, signIn, signInAs } from './support/accounts';

const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test.describe('public landing page', () => {
  for (const [name, size] of [
    ['desktop', { width: 1440, height: 900 }],
    ['phone', { width: 390, height: 844 }],
  ] as const) {
    test(`${name}: shows pricing and never scrolls sideways`, async ({ page }) => {
      await page.setViewportSize(size);
      await page.goto('/');
      await page.locator('#pricing').scrollIntoViewIfNeeded();
      await expect(page.locator('#pricing')).toBeVisible();
      expect(await overflow(page)).toBe(0);
    });
  }

  test('pricing shows the saving and carries plan and billing period into the request', async ({ page }) => {
    await page.goto('/');
    const pricing = page.locator('#pricing');
    await pricing.scrollIntoViewIfNeeded();
    await pricing.getByRole('button', { name: 'Yearly', exact: false }).click();
    await expect(pricing.getByText(/Save \d+% vs monthly/).first()).toBeVisible();
    await pricing.getByRole('button', { name: /Request access to the Professional plan, Yearly billing/ }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel('Selected plan: Professional')).toContainText('Yearly billing');
    await expect(dialog.getByRole('button', { name: 'Send request' })).toBeVisible();
  });

  test('request access dialog validates before submitting', async ({ page }) => {
    await page.goto('/');
    await page
      .getByRole('button', { name: /request access/i })
      .first()
      .click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Send request' }).click();
    await expect(dialog).toBeVisible();
  });
});

test.describe('HR screens', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signInAs(page, accounts.hr);
  });

  test('People opens a record in a side drawer', async ({ page }) => {
    await page.goto('/#workspace/hr/people');
    const row = page.locator('table tbody tr').first();
    await expect(row).toBeVisible();
    await row.click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Overview' })).toBeVisible();
  });

  test('Talent tabs are tables, not long scrolls', async ({ page }) => {
    await page.goto('/#workspace/hr/Talent');
    for (const tab of ['Performance', 'Learning', 'Engagement']) {
      await page.getByRole('tab', { name: tab }).click();
      await expect(page.locator('table').first()).toBeVisible();
      const height = await page.evaluate(() => document.documentElement.scrollHeight);
      expect(height).toBeLessThan(2000);
    }
  });
});

test('sidebar on a short screen keeps the user block visible and the list scrollable', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 800 });
  await signInAs(page, accounts.hr);
  const user = page.locator('aside.workspace-nav .workspace-user');
  await expect(user).toBeInViewport();
  const nav = page.locator('aside.workspace-nav .role-nav');
  const box = await nav.boundingBox();
  expect(box?.height ?? 0).toBeGreaterThan(300);
});

// BUG-1: Back after sign-out used to render the old workspace from memory, then fail with a false connection error.
// Signs in through the form (not signInAs) because signing out revokes the session that helper caches.
test('after sign-out, the Back button lands on sign-in', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await signIn(page, accounts.employee);
  const sidebar = page.locator('aside.workspace-nav');
  await expect(sidebar).toBeVisible();
  // Open a second page so there is a workspace entry for Back to return to.
  await sidebar.locator('.role-nav button').nth(1).click();
  await expect(page).not.toHaveURL(/employee\/Home$/);
  await sidebar.getByRole('button', { name: 'Sign out' }).click();
  await expect(sidebar).toBeHidden();

  await page.goBack();

  await expect(page.getByPlaceholder('company-name')).toBeVisible();
  await expect(page.getByText('Secure connection required')).toBeHidden();
});

test.describe('saving a person record', () => {
  test('an employee with no personal email can still save their details', async ({ page }) => {
    await signInAs(page, accounts.employee);
    await page.goto('/#workspace/employee/my-profile');
    await page.getByText('Edit personal & emergency details').click();
    const form = page.locator('form.employee-profile-form');
    await form.locator('[name="personalEmail"]').fill('');
    await form.locator('[name="city"]').fill('Chennai');
    await form.getByRole('button', { name: 'Save my details' }).click();
    await expect(page.getByText('saved securely')).toBeVisible();
  });

  test('HR changing one payroll field keeps the stored PAN and UAN', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signInAs(page, accounts.hr);
    await page.locator('aside.workspace-nav .role-nav button', { hasText: 'People' }).click();
    await page.getByRole('row', { name: /Olivia/ }).click();
    const drawer = page.getByRole('dialog');

    // Private contact details, with no personal email on file.
    await drawer.getByRole('tab', { name: 'Contact' }).click();
    await drawer.locator('[name="personalEmail"]').fill('');
    await drawer.getByRole('button', { name: 'Save private details' }).click();
    await expect(drawer.getByText('Private contact details updated')).toBeVisible();

    await drawer.getByRole('tab', { name: 'Payroll identity' }).click();
    const save = drawer.getByRole('button', { name: 'Save protected records' });
    const saved = () => page.waitForResponse((r) => r.url().endsWith('/statutory') && r.ok());
    await drawer.locator('[name="panNumber"]').fill('ABCDE1234F');
    await drawer.locator('[name="uanNumber"]').fill('123456789012');
    let [response] = await Promise.all([saved(), save.click()]);
    expect((await response.json()).panNumber).toContain('234F');

    // Reopen the tab so the identifier boxes are empty again, then change only the tax regime.
    await drawer.getByRole('tab', { name: 'Overview' }).click();
    await drawer.getByRole('tab', { name: 'Payroll identity' }).click();
    await drawer.locator('[name="taxRegime"]').selectOption('OLD');
    [response] = await Promise.all([saved(), save.click()]);
    const record = await response.json();
    expect(record.panNumber).toContain('234F');
    expect(record.uanNumber).toContain('9012');
  });
});

test('adding a department reports success and empties the form', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await signInAs(page, accounts.hr);
  await page.locator('aside.workspace-nav .role-nav button', { hasText: 'Administration' }).click();
  await page.getByText('Add department', { exact: true }).click();
  const code = page.locator('form [name="code"]:visible');
  const form = page.locator('form', { has: page.locator('[name="code"]:visible') });
  await code.fill(`E${Date.now() % 100000}`);
  await form.locator('[name="name"]').fill(`Reset check ${Date.now() % 100000}`);
  await form.locator('button:not([type="button"])').click();
  await expect(page.getByText('Organization structure updated.')).toBeVisible();
  await expect(page.locator('form [name="code"]').first()).toHaveValue('');
});

test('HR can create an engagement pulse with opening and closing times', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await signInAs(page, accounts.hr);
  await page.locator('aside.workspace-nav .role-nav button', { hasText: 'Talent' }).click();
  await page.getByRole('tab', { name: 'Engagement' }).click();
  await page.getByRole('button', { name: 'New pulse' }).click();
  const form = page.locator('form', { has: page.locator('[name="question"]') });
  await form.locator('[name="title"]').fill(`Pulse ${Date.now() % 100000}`);
  await form.locator('[name="question"]').fill('How is your week going?');
  for (const label of ['Choose pulse opening date', 'Choose pulse closing date']) {
    await form.getByRole('button', { name: label }).click();
    await form.getByRole('button', { name: 'Today', exact: true }).click();
  }
  const [response] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith('/engagement/pulses') && r.request().method() === 'POST'),
    form.getByRole('button', { name: 'Create draft pulse' }).click(),
  ]);
  expect(response.status()).toBeLessThan(300);
});
