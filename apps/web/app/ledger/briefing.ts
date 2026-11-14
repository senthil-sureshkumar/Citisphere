import type { QueueItem } from './decision-queue';
import type { Insight, Loaded } from './hr-overview-data';

const plural = (count: number, singular: string, many: string) => `${count} ${count === 1 ? singular : many}`;

/**
 * One sentence for the top of the overview, built only from counts the screen already shows. A part that could not
 * be loaded is left out of the sentence rather than reported as zero.
 */
export function briefingSummary(queue: QueueItem[], insights: Loaded<Insight[]>) {
  const waiting = queue.filter((item) => item.count > 0).length;
  const parts = [
    waiting === 0
      ? 'Nothing is waiting in your queues.'
      : `${plural(waiting, 'queue has', 'queues have')} something waiting for you.`,
  ];
  if (insights.status === 'ready') {
    const open = insights.value.filter((insight) => insight.status === 'OPEN');
    const high = open.filter((insight) => insight.severity === 'HIGH').length;
    if (high > 0)
      parts.push(`${plural(high, 'high-severity workforce signal is', 'high-severity workforce signals are')} open.`);
    else if (open.length > 0)
      parts.push(`${plural(open.length, 'workforce signal is', 'workforce signals are')} open.`);
    else parts.push('No workforce signals are open.');
  }
  return parts.join(' ');
}
