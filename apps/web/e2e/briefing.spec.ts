import { expect, test } from '@playwright/test';
import { briefingSummary } from '../app/ledger/briefing';
import type { QueueItem } from '../app/ledger/decision-queue';
import type { Insight, Loaded } from '../app/ledger/hr-overview-data';

const queue = (...counts: number[]): QueueItem[] =>
  counts.map((count, index) => ({ label: `Queue ${index}`, count, href: '/x' }));

const insight = (severity: Insight['severity'], status: Insight['status'] = 'OPEN'): Insight => ({
  id: `${severity}-${status}`,
  type: 'HIRING_GAP',
  severity,
  status,
  explanation: '',
  evidence: { rule: '', window: { from: '', to: '' }, metrics: {}, references: [] },
  detectedAt: '2026-11-12T00:00:00Z',
});

const ready = (value: Insight[]): Loaded<Insight[]> => ({ status: 'ready', value });

test.describe('briefingSummary', () => {
  test('counts queues with something waiting and the open high-severity signals', () => {
    expect(briefingSummary(queue(3, 0, 2), ready([insight('HIGH'), insight('LOW')]))).toBe(
      '2 queues have something waiting for you. 1 high-severity workforce signal is open.',
    );
  });

  test('says nothing is waiting, and that no signals are open, only when that is what the data says', () => {
    expect(briefingSummary(queue(0, 0), ready([insight('HIGH', 'RESOLVED')]))).toBe(
      'Nothing is waiting in your queues. No workforce signals are open.',
    );
  });

  test('leaves the signal sentence out when signals could not be loaded, instead of claiming there are none', () => {
    expect(briefingSummary(queue(1), { status: 'failed', message: 'down' })).toBe(
      '1 queue has something waiting for you.',
    );
  });

  test('uses the plural for several open signals that are not high severity', () => {
    expect(briefingSummary(queue(0), ready([insight('MEDIUM'), insight('LOW')]))).toContain(
      '2 workforce signals are open.',
    );
  });
});
