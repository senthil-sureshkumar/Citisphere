import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { accounts, signInAs } from './support/accounts';

/**
 * Automated WCAG 2.2 AA checks (axe-core). Automated rules find only a subset of problems: they do not replace
 * keyboard and screen reader testing, which the keyboard-and-focus spec and manual review cover.
 */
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
    impact: violation.impact,
    help: violation.help,
    targets: violation.nodes.slice(0, 3).map((node) => node.target.join(' ')),
  }));
  expect(summary, `${label}: axe violations`).toEqual([]);
}

for (const viewport of viewports) {
  test.describe(`axe on the HR slice at ${viewport.name} (${viewport.width}px)`, () => {
    test.beforeEach(async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' }); // axe must not measure a mid-animation frame
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await signInAs(page, accounts.hr);
    });

    test('HR overview', async ({ page }) => {
      await expect(page.getByRole('heading', { level: 1, name: /^Good (morning|afternoon|evening)/ })).toBeVisible();
      await page.getByRole('region', { name: 'Needs your attention' }).waitFor();
      await expectNoViolations(page, 'HR overview');
    });

    test('plans list', async ({ page }) => {
      await page.goto('/app/decisions');
      await page.getByRole('link', { name: /approved engineering expansion plan/i }).waitFor();
      await expectNoViolations(page, 'plans list');
    });

    test('plan detail with the Decision Thread', async ({ page }) => {
      await page.goto('/app/decisions');
      await page.getByRole('link', { name: /approved engineering expansion plan/i }).click();
      await page.getByTestId('stage-outcome').waitFor();
      await expectNoViolations(page, 'plan detail and thread');
    });

    test('plan not found state', async ({ page }) => {
      await page.goto('/app/decisions/plans/does-not-exist');
      await page.getByRole('alert').filter({ hasText: 'This plan was not found' }).waitFor();
      await expectNoViolations(page, 'not found state');
    });
  });
}

for (const viewport of viewports) {
  for (const [label, account, queueHeading] of [
    ['Employee', accounts.employee, null],
    ['Executive', accounts.organizationExecutive, 'Needs your attention'],
  ] as const) {
    test(`axe on the ${label} overview at ${viewport.name} (${viewport.width}px)`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await signInAs(page, account);
      await expect(page.getByRole('heading', { level: 1, name: /^Good (morning|afternoon|evening)/ })).toBeVisible();
      if (queueHeading) await page.getByRole('region', { name: queueHeading }).waitFor();
      else await page.getByRole('term').filter({ hasText: 'Leave available' }).waitFor();
      await expectNoViolations(page, `${label} overview`);
    });
  }
}

for (const viewport of viewports.filter((entry) => entry.width < 1024)) {
  test(`axe on the open navigation menu at ${viewport.name} (${viewport.width}px)`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await signInAs(page, accounts.hr);
    await page.getByRole('button', { name: 'Menu', exact: true }).click();
    await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
    await expectNoViolations(page, 'open menu');
  });
}

test('axe on a draft plan and on a plan whose approval is blocked, at desktop width', async ({ page, browser }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const plan = (name: string, submit: boolean) => async (target: Page) => {
    const created = await target.request.post('/api/citisphere/workforce-plans', {
      data: {
        name,
        planningPeriodStart: '2027-01-01',
        planningPeriodEnd: '2027-06-30',
        baselineDate: '2026-06-30',
        targetHeadcount: 20,
      },
    });
    const { id } = (await created.json()) as { id: string };
    if (submit) await target.request.post(`/api/citisphere/workforce-plans/${id}/submit`);
    return id;
  };
  await signInAs(page, accounts.hr);
  const draftId = await plan(`Axe draft ${Date.now()}`, false)(page);
  await page.goto(`/app/decisions/plans/${draftId}`);
  await page.getByTestId('stage-outcome').waitFor();
  await expectNoViolations(page, 'draft thread (pending, unlinked)');

  const executiveContext = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    reducedMotion: 'reduce',
  });
  const executivePage = await executiveContext.newPage();
  await signInAs(executivePage, accounts.organizationExecutive);
  const blockedId = await plan(`Axe blocked ${Date.now()}`, true)(executivePage);
  await executivePage.goto(`/app/decisions/plans/${blockedId}`);
  await executivePage.getByTestId('stage-outcome').waitFor();
  await expectNoViolations(executivePage, 'blocked approval thread');
  await executiveContext.close();
});

test('the axe harness reports a known violation, so a clean run means something', async ({ page }) => {
  await page.setContent('<main><button></button><img src="x.png"></main>');
  const results = await new AxeBuilder({ page }).withTags(wcagTags).analyze();
  expect(results.violations.map((violation) => violation.id)).toEqual(
    expect.arrayContaining(['button-name', 'image-alt']),
  );
});
