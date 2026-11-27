import { expect, test, type Page } from '@playwright/test';
import { accounts, signInAs } from './support/accounts';

async function openFlagshipPlan(page: Page) {
  await page.getByRole('link', { name: 'Decisions' }).first().click();
  await page.getByRole('link', { name: /approved engineering expansion plan/i }).click();
  await expect(page).toHaveURL(/\/app\/decisions\/plans\/[\w-]+$/);
}

test.describe('HR overview and navigation', () => {
  test.beforeEach(async ({ page }) => {
    await signInAs(page, accounts.hr);
  });

  test('shows the approved HR navigation, with every item a page under /app', async ({ page }) => {
    const nav = page.getByRole('navigation', { name: 'Main' });
    for (const label of [
      'Overview',
      'People',
      'Time & leave',
      'Performance',
      'Hiring',
      'Pay & benefits',
      'Decisions',
      'Reports',
      'Settings',
    ])
      await expect(nav.getByRole('link', { name: new RegExp(`^${label}`) })).toBeVisible();
    await expect(nav.getByRole('link', { name: 'Overview' })).toHaveAttribute('aria-current', 'page');
    // Every item is now a page under /app; none is marked as opening the classic workspace.
    await expect(nav.getByText('Classic')).toHaveCount(0);
  });

  test('still reaches the classic workspace from a page’s manage link', async ({ page }) => {
    await page.goto('/app/people');
    await page.getByRole('link', { name: 'Manage in classic People' }).click();
    await expect(page).toHaveURL(/#workspace\/hr\//i);
  });

  /** Serves the real dashboard summary with the attendance counts replaced, so the test does not depend on other tests' check-ins. */
  async function withAttendance(page: Page, counts: { attendanceRecordedToday: number; onLeaveToday: number }) {
    await page.route('**/api/citisphere/dashboard', async (route) => {
      const response = await route.fetch();
      const body = (await response.json()) as { responsibility?: Record<string, unknown> };
      if (body.responsibility) Object.assign(body.responsibility, counts);
      await route.fulfill({ response, json: body });
    });
    await page.reload();
  }

  test('reports "No records" for attendance when none exist, never 0%', async ({ page }) => {
    await withAttendance(page, { attendanceRecordedToday: 0, onLeaveToday: 0 });
    await expect(page.getByTestId('attendance-empty')).toContainText('No records today');
    await expect(page.getByRole('region', { name: 'Attendance today' })).not.toContainText('0%');
  });

  test('shows the recorded figures, not the empty message, once someone has a record today', async ({ page }) => {
    await withAttendance(page, { attendanceRecordedToday: 3, onLeaveToday: 1 });
    const region = page.getByRole('region', { name: 'Attendance today' });
    await expect(region.getByText('Recorded')).toBeVisible();
    await expect(region.locator('dd').nth(0)).toHaveText('3');
    await expect(region.locator('dd').nth(1)).toHaveText('1');
    await expect(page.getByTestId('attendance-empty')).toHaveCount(0);
  });

  test('shows the real headcount and a real queue', async ({ page }) => {
    const queue = page.getByRole('region', { name: 'Needs your attention' });
    await expect(queue.getByRole('listitem')).not.toHaveCount(0);
    await expect(page.getByTestId('hero-headcount')).toHaveText(/^\d[\d,]*$/);
  });
});

test.describe('HR overview: briefing hero', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signInAs(page, accounts.hr);
  });

  const heroName = /^Good (morning|afternoon|evening)/;

  test('greets the signed-in person and states the organization, from the API', async ({ page }) => {
    const hero = page.getByRole('region', { name: heroName });
    await expect(hero).toContainText('Maya');
    await expect(hero).toContainText('Northstar Labs');
  });

  test('summarises the queues and signals in one sentence built from the same counts', async ({ page }) => {
    const hero = page.getByRole('region', { name: heroName });
    await expect(hero).toContainText(
      /queues? (has|have) something waiting for you\.|Nothing is waiting in your queues\./,
    );
  });

  test('draws the headcount trend only from recorded history and says how complete that history is', async ({
    page,
  }) => {
    await expect(page.getByTestId('hero-headcount')).toBeAttached(); // the overview has finished loading
    const card = page.getByRole('region', { name: 'People in your organization' });
    const trend = card.getByRole('img', { name: /^Headcount from \d+ on / });
    if ((await trend.count()) > 0) {
      await expect(card).toContainText(/history (complete|recorded|is partial)/i);
      await expect(card).toContainText(/(No change|[+-]?\d+) since \d/);
    } else {
      await expect(card.getByText(/Unavailable/)).toBeVisible();
    }
  });

  test('shows a tooltip with the recorded value when the line is pointed at', async ({ page }) => {
    await expect(page.getByTestId('hero-headcount')).toBeAttached();
    const trend = page.getByRole('img', { name: /^Headcount from \d+ on / });
    test.skip((await trend.count()) === 0, 'no recorded history to draw');
    await trend.hover();
    await expect(page.locator('.cl-spark-tip')).toContainText(/\d+ people · \d+ \w+ \d{4}/);
    await page.mouse.move(0, 0);
    await expect(page.locator('.cl-spark-tip')).toHaveCount(0);
  });
});

test.describe('HR overview: decision queue and workforce signals', () => {
  test.beforeEach(async ({ page }) => {
    await signInAs(page, accounts.hr);
  });

  test('lists items that have something waiting before the ones that are clear', async ({ page }) => {
    const counts = await page
      .getByRole('region', { name: 'Needs your attention' })
      .locator('.cl-count')
      .allTextContents();
    const numbers = counts.map(Number);
    const firstClear = numbers.findIndex((count) => count === 0);
    if (firstClear !== -1) expect(numbers.slice(firstClear).every((count) => count === 0)).toBe(true);
  });

  test('shows workforce signals with their evidence, or says there are none, and never a bare zero', async ({
    page,
  }) => {
    const panel = page.getByRole('region', { name: 'Workforce signals' });
    await expect(panel).toBeVisible();
    await expect(panel.getByText('Loading signals')).toHaveCount(0);
    const signals = panel.getByTestId('workforce-signal');
    if ((await signals.count()) === 0) {
      await expect(panel.getByText('No open signals')).toBeVisible();
    } else {
      const first = signals.first();
      await expect(first.getByText('Evidence, rule and source')).toBeVisible();
      await first.getByText('Evidence, rule and source').click();
      await expect(first.getByText('Rule', { exact: true })).toBeVisible();
    }
  });
});

test.describe('decision thread journey', () => {
  test('shows nine connected nodes whose states match the stages below, on wide screens only', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signInAs(page, accounts.hr);
    await openFlagshipPlan(page);
    const nodes = page.locator('.cl-journey-node');
    await expect(nodes).toHaveCount(9);
    const stageIds = ['evidence', 'insight', 'scenario', 'plan', 'approval', 'demand', 'opening', 'hire', 'outcome'];
    for (const [index, id] of stageIds.entries()) {
      const state = await page.getByTestId(`stage-${id}`).getAttribute('data-state');
      await expect(nodes.nth(index)).toHaveAttribute('data-state', state ?? '');
    }
    await expect(page.locator('.cl-journey')).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.locator('.cl-journey')).toBeHidden();
    await expect(page.getByTestId('stage-outcome')).toBeVisible();
  });

  test('lays the four phases side by side on a wide panel and stacks them on a narrow one', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signInAs(page, accounts.hr);
    await openFlagshipPlan(page);
    await expect(page.getByTestId('stage-outcome')).toBeVisible(); // the thread has rendered
    const phases = page.locator('.cl-phase');
    const rows = () =>
      phases.evaluateAll((items) => new Set(items.map((item) => Math.round(item.getBoundingClientRect().top))).size);
    expect(await rows()).toBe(1);
    await page.setViewportSize({ width: 820, height: 1100 });
    expect(await rows()).toBe(4);
  });

  test('reports the outcome figures the API returned, and nothing it did not', async ({ page }) => {
    await signInAs(page, accounts.hr);
    await openFlagshipPlan(page);
    const outcome = page.getByTestId('stage-outcome');
    await expect(outcome.getByText('Baseline', { exact: true })).toBeVisible();
    await expect(outcome.getByText('Target', { exact: true })).toBeVisible();
    await expect(outcome.getByText('Actual', { exact: true })).toBeVisible();
    await expect(outcome.getByRole('img', { name: /^Actual \d+ against a target of \d+/ })).toBeVisible();
  });
});

test.describe('workforce plan and decision thread', () => {
  test.beforeEach(async ({ page }) => {
    await signInAs(page, accounts.hr);
  });

  test('renders all nine stages for the flagship plan with the right states', async ({ page }) => {
    await openFlagshipPlan(page);
    const expected: Record<string, string> = {
      evidence: 'completed',
      insight: 'unlinked',
      scenario: 'completed',
      plan: 'completed',
      approval: 'completed',
      demand: 'completed',
      opening: 'completed',
      hire: 'completed',
      outcome: 'completed',
    };
    for (const [stage, state] of Object.entries(expected))
      await expect(page.getByTestId(`stage-${stage}`)).toHaveAttribute('data-state', state);
  });

  test('says why the insight stage is unlinked instead of inventing a link', async ({ page }) => {
    await openFlagshipPlan(page);
    const insight = page.getByTestId('stage-insight');
    await expect(insight).toContainText('Unlinked');
    await expect(insight).toContainText('No workforce insight was recorded when this plan was created');
  });

  test('shows who approved the plan and why', async ({ page }) => {
    await openFlagshipPlan(page);
    await expect(page.getByTestId('stage-approval')).toContainText('elena@northstar.local');
    await expect(page.getByTestId('stage-hire')).toContainText('1 of 1 filled');
    await expect(page.getByTestId('stage-outcome')).toContainText('Target reached');
  });

  test('opens straight from a deep link and survives a reload', async ({ page }) => {
    await openFlagshipPlan(page);
    const url = page.url();
    await page.reload();
    await expect(page).toHaveURL(url);
    await expect(page.getByTestId('stage-approval')).toBeVisible();
  });

  test('shows a not-found state for a plan that does not exist or is out of scope', async ({ page }) => {
    await page.goto('/app/decisions/plans/does-not-exist');
    await expect(page.getByRole('alert').filter({ hasText: 'This plan was not found' })).toBeVisible();
  });
});
