import { expect, test, type Page } from '@playwright/test';
import { accounts, signInAs } from './support/accounts';

const stamp = Date.now();

/** Creates a plan through the API as the signed-in user and returns its id. */
async function createPlan(page: Page, name: string, submit: boolean) {
  const created = await page.request.post('/api/citisphere/workforce-plans', {
    data: {
      name,
      planningPeriodStart: '2027-01-01',
      planningPeriodEnd: '2027-06-30',
      baselineDate: '2026-06-30',
      targetHeadcount: 20,
    },
  });
  expect(created.status(), await created.text()).toBe(201);
  const { id } = (await created.json()) as { id: string };
  if (submit) {
    const submitted = await page.request.post(`/api/citisphere/workforce-plans/${id}/submit`);
    expect(submitted.status(), await submitted.text()).toBeLessThan(300);
  }
  return id;
}

test.describe('decision thread states from persisted plans', () => {
  test('a draft plan waits at the plan stage, with later steps pending and no link inferred', async ({ page }) => {
    await signInAs(page, accounts.hr);
    const id = await createPlan(page, `Draft thread ${stamp}`, false);
    // Insights are recorded on a plan only if any existed when it was created, so the expected insight state is
    // read from the persisted trace rather than assumed.
    const trace = (await (await page.request.get(`/api/citisphere/workforce-plans/${id}/trace`)).json()) as {
      evidence: { insights: unknown[]; unlinkedReason: string | null };
    };
    const insightState = trace.evidence.insights.length
      ? 'completed'
      : trace.evidence.unlinkedReason
        ? 'unlinked'
        : 'unavailable';
    await page.goto(`/app/decisions/plans/${id}`);
    for (const [stage, state] of Object.entries({
      evidence: 'completed',
      insight: insightState,
      scenario: 'unlinked',
      plan: 'pending',
      approval: 'pending',
      demand: 'pending',
      opening: 'pending',
      hire: 'pending',
    }))
      await expect(page.getByTestId(`stage-${stage}`)).toHaveAttribute('data-state', state);
  });

  test('a submitted plan is pending for an executive who did not write it', async ({ page, browser }) => {
    await signInAs(page, accounts.hr);
    const id = await createPlan(page, `Submitted thread ${stamp}`, true);
    const executiveContext = await browser.newContext();
    const executivePage = await executiveContext.newPage();
    await signInAs(executivePage, accounts.organizationExecutive);
    await executivePage.goto(`/app/decisions/plans/${id}`);
    await expect(executivePage.getByTestId('stage-plan')).toHaveAttribute('data-state', 'completed');
    await expect(executivePage.getByTestId('stage-approval')).toHaveAttribute('data-state', 'pending');
    await executiveContext.close();
  });

  test('approval is blocked, with the reason, for an executive who wrote and submitted the plan', async ({ page }) => {
    await signInAs(page, accounts.organizationExecutive);
    const id = await createPlan(page, `Own plan thread ${stamp}`, true);
    await page.goto(`/app/decisions/plans/${id}`);
    const approval = page.getByTestId('stage-approval');
    await expect(approval).toHaveAttribute('data-state', 'blocked');
    await expect(approval).toContainText('You cannot approve this plan');
  });
});
