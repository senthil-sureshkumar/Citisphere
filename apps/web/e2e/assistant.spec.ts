import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { accounts, signInAs } from './support/accounts';

const panel = (page: Page) => page.getByRole('dialog', { name: 'Help assistant' });

async function ask(page: Page, question: string) {
  const input = panel(page).getByLabel('Ask a question');
  await input.fill(question);
  await input.press('Enter');
}
const lastReply = (page: Page) => panel(page).locator('.assistant-message.assistant').last();

test.describe('help assistant', () => {
  test('answers an employee from their own leave balance and opens the page', async ({ page }) => {
    await signInAs(page, accounts.employee);
    await page.getByRole('button', { name: 'Help', exact: true }).click();
    await ask(page, 'How much leave do I have?');
    await expect(lastReply(page)).toContainText(/Annual Leave: \d+ days? available/);
    await lastReply(page).getByRole('button', { name: 'Open Leave' }).click();
    await expect(page).toHaveURL(/leave/i);
    await expect(panel(page)).toBeHidden();
  });

  test('does not answer about another person, and says what it can do otherwise', async ({ page }) => {
    await signInAs(page, accounts.employee);
    await page.getByRole('button', { name: 'Help', exact: true }).click();
    await ask(page, "What is Maya's salary?");
    await expect(lastReply(page)).toContainText('only answer about your own records');
    await ask(page, 'qwerty');
    await expect(lastReply(page)).toContainText('I can help with');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Help', exact: true })).toBeFocused();
  });

  test('treats time words as your own records, not as another person', async ({ page }) => {
    await signInAs(page, accounts.employee);
    await page.getByRole('button', { name: 'Help', exact: true }).click();
    for (const question of ["today's attendance", "this month's salary", 'payslip for December', 'salary for March']) {
      await ask(page, question);
      await expect(lastReply(page)).toContainText(/checked in|payslip/i);
    }
    for (const question of ["Priya's salary", 'salary of Priya', 'payslip for Marcus', "my manager's salary"]) {
      await ask(page, question);
      await expect(lastReply(page)).toContainText('only answer about your own records');
    }
  });

  test('tells HR how many leave requests are waiting', async ({ page }) => {
    await signInAs(page, accounts.hr);
    await page.getByRole('button', { name: 'Help', exact: true }).click();
    await ask(page, 'What is waiting for approval?');
    await expect(lastReply(page)).toContainText(/\d+ leave requests? waiting/);
  });

  test('fits a phone and passes the accessibility scan', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await signInAs(page, accounts.employee);
    await page.getByRole('button', { name: 'Help', exact: true }).click();
    await ask(page, 'When is the next holiday?');
    await expect(lastReply(page)).toContainText(/holiday/i);
    const box = await panel(page).boundingBox();
    expect(box && box.x >= 0 && box.x + box.width <= 375).toBeTruthy();
    const scan = await new AxeBuilder({ page }).include('.assistant-panel').analyze();
    expect(scan.violations.map((item) => item.id)).toEqual([]);
  });
});
