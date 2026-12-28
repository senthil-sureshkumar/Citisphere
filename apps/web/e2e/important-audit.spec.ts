import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { expect, test } from '@playwright/test';
import { accounts, signInAs } from './support/accounts';
import { screens, viewports } from './support/screens';

/**
 * Measures which `!important` declarations actually matter. For every rule that is in effect on a screen, each
 * `!important` is removed on its own, the computed style of the elements the rule matches is compared, and the
 * flag is put back. A declaration that changes nothing on any screen is a candidate for removal.
 * Runs only with E2E_AUDIT=1 (scripts/e2e-java.ps1 -ImportantAudit) and writes apps/web/e2e/.audit/important-audit.json.
 */
test.skip(!process.env.E2E_AUDIT, 'Set E2E_AUDIT=1 to run the !important audit.');

type Entry = { selector: string; property: string; value: string; seen: number; changed: number; screens: number };
const REPORT = join(__dirname, '.audit', 'important-audit.json');

function merge(found: Entry[]) {
  let all: Record<string, Entry> = {};
  try {
    all = JSON.parse(readFileSync(REPORT, 'utf8'));
  } catch {
    all = {};
  }
  for (const e of found) {
    const key = `${e.selector}|${e.property}`;
    const old = all[key];
    all[key] = old
      ? { ...old, seen: old.seen + e.seen, changed: old.changed + e.changed, screens: old.screens + e.screens }
      : e;
  }
  mkdirSync(dirname(REPORT), { recursive: true });
  writeFileSync(REPORT, JSON.stringify(all, null, 1));
}

test.beforeAll(() => {
  mkdirSync(dirname(REPORT), { recursive: true });
  writeFileSync(REPORT, '{}');
});

for (const viewport of viewports) {
  for (const [name, account, path] of screens) {
    test(`important audit: ${name} at ${viewport.name}`, async ({ page }) => {
      test.setTimeout(120_000);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      if (account) await signInAs(page, accounts[account]);
      await page.goto(path);
      await page.getByRole('heading', { level: 1 }).first().waitFor();
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(400);

      const found = await page.evaluate(() => {
        const out: Array<{
          selector: string;
          property: string;
          value: string;
          seen: number;
          changed: number;
          screens: number;
        }> = [];
        const snapshot = (els: Element[]) =>
          els.map((el) => {
            const cs = getComputedStyle(el);
            let s = '';
            for (let i = 0; i < cs.length; i++) s += cs.getPropertyValue(cs[i]) + '|';
            return s;
          });
        const rules: CSSStyleRule[] = [];
        const collect = (list: CSSRuleList) => {
          for (const r of Array.from(list)) {
            if (r instanceof CSSStyleRule) rules.push(r);
            else if (r instanceof CSSMediaRule) {
              if (window.matchMedia(r.conditionText).matches) collect(r.cssRules);
            } else if (r instanceof CSSSupportsRule) {
              if (CSS.supports(r.conditionText)) collect(r.cssRules);
            }
          }
        };
        for (const sheet of Array.from(document.styleSheets)) {
          try {
            collect(sheet.cssRules);
          } catch {
            /* cross-origin sheet */
          }
        }
        for (const rule of rules) {
          const selector = rule.selectorText;
          if (selector.includes('::')) continue;
          const decls: Array<{ property: string; value: string }> = [];
          for (let i = 0; i < rule.style.length; i++) {
            const p = rule.style[i];
            if (rule.style.getPropertyPriority(p) === 'important')
              decls.push({ property: p, value: rule.style.getPropertyValue(p) });
          }
          if (!decls.length) continue;
          let els: Element[] = [];
          try {
            els = Array.from(document.querySelectorAll(selector));
          } catch {
            continue;
          }
          for (const d of decls) {
            let changed = 0;
            if (els.length) {
              const before = snapshot(els);
              rule.style.setProperty(d.property, d.value, '');
              const after = snapshot(els);
              rule.style.setProperty(d.property, d.value, 'important');
              changed = before.some((b, i) => b !== after[i]) ? 1 : 0;
            }
            out.push({ selector, property: d.property, value: d.value, seen: els.length, changed, screens: 1 });
          }
        }
        return out;
      });
      expect(found.length).toBeGreaterThan(0);
      merge(found);
    });
  }
}
