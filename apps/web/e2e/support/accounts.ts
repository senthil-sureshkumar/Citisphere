import { expect, type Cookie, type Page } from '@playwright/test';

/** Fictional accounts created by `apps/api/prisma/seed.ts` (listed in docs/product/DEMO_ACCOUNTS.md). */
export const SEED_PASSWORD = 'CitiSphere2026!';
export const ORGANIZATION = 'northstar-labs';

export const accounts = {
  hr: 'maya@northstar.local',
  organizationExecutive: 'elena@northstar.local',
  employee: 'olivia@northstar.local',
} as const;

/** Fills and submits the real sign-in form. */
export async function signIn(page: Page, email: string, password = SEED_PASSWORD) {
  // A deep link while signed out opens the form directly; the landing page needs a click first.
  const company = page.getByPlaceholder('company-name');
  const landingButton = page.getByRole('button', { name: /sign in to your workspace/i });
  await company.or(landingButton).first().waitFor();
  // A click that lands before the page has finished loading does nothing, so click until the form opens.
  await expect(async () => {
    if (!(await company.isVisible())) await landingButton.click({ timeout: 2000 });
    await expect(company).toBeVisible({ timeout: 2000 });
  }).toPass();
  await page.getByPlaceholder('company-name').fill(ORGANIZATION);
  await page.getByPlaceholder('name@company.com').fill(email);
  await page.locator('input[type="password"]').fill(password);
  await page
    .getByRole('button', { name: /^sign in/i })
    .last()
    .click();
}

const landing: Record<string, string> = {
  [accounts.hr]: 'hr/hr-overview',
  [accounts.organizationExecutive]: 'executive/CEO/executive-overview',
  [accounts.employee]: 'employee/home',
};

const SESSION_KEY = 'citisphere-api-session';
type SavedSignIn = { cookies: Cookie[]; session: string };

/**
 * Sign-in is rate limited to 8 attempts a minute per address, so each account signs in through the form once per
 * run and later tests reuse that session (its cookie and the session summary the app keeps in sessionStorage).
 * The run is a single worker, so this module-level cache is shared by every test file.
 */
const savedSignIns = new Map<string, SavedSignIn>();

const signedInPages = new WeakSet<Page>();

/**
 * Opens the app signed in as the given account, in the workspace. A page can hold only one account: the
 * saved session is re-applied on every navigation, so a second account needs its own context (`browser.newContext()`).
 */
export async function signInAs(page: Page, email: string) {
  if (signedInPages.has(page)) throw new Error('This page is already signed in; use a new browser context.');
  signedInPages.add(page);
  const saved = savedSignIns.get(email);
  if (saved) {
    await page.context().addCookies(saved.cookies);
    await page.addInitScript(([key, value]) => window.sessionStorage.setItem(key, value), [SESSION_KEY, saved.session]);
  } else {
    await page.goto('/');
    await signIn(page, email);
    // The session is stored once the API has accepted the credentials. The app then navigates, so reading it can
    // fail while the page changes; retry until it is there.
    let session = '';
    await expect(async () => {
      session = (await page.evaluate((key) => window.sessionStorage.getItem(key), SESSION_KEY)) ?? '';
      expect(session).not.toBe('');
    }).toPass();
    savedSignIns.set(email, { cookies: await page.context().cookies(), session });
  }
  // The workspace opens from the address hash, so go straight to the person's own overview.
  await page.goto(`/#workspace/${landing[email] ?? 'employee/home'}`);
  // The workspace renders once it has read the saved session; wait for its navigation so tests start on a settled page.
  await page.locator('aside.workspace-nav').waitFor({ state: 'attached' });
}
