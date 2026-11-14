import Link from 'next/link';

export type QueueItem = { label: string; count: number; href: string };

function QueueRow({ item }: { item: QueueItem }) {
  const content = (
    <>
      <span className="cl-queue-label">{item.label}</span>
      <span className={`cl-count${item.count > 0 ? ' is-active' : ''}`}>{item.count}</span>
    </>
  );
  // Classic views are hash-routed, so they need a real navigation rather than a client route.
  return item.href.startsWith('/app') ? <Link href={item.href}>{content}</Link> : <a href={item.href}>{content}</a>;
}

/**
 * Work that needs a person. Queues with something waiting are the panel; queues that are clear are listed
 * underneath, quieter, so the page shows what to do first without hiding that the rest were checked.
 */
export function DecisionQueue({ items }: { items: QueueItem[] }) {
  const waiting = items.filter((item) => item.count > 0);
  const clear = items.filter((item) => item.count === 0);
  return (
    <section className="cl-queue-panel" aria-labelledby="queue-title">
      <header>
        <h2 id="queue-title">Needs your attention</h2>
        <p>
          {waiting.length === 0
            ? 'Every queue is clear.'
            : `${waiting.length} of ${items.length} queues have something waiting.`}
        </p>
      </header>
      {waiting.length > 0 ? (
        <ul className="cl-queue is-waiting">
          {waiting.map((item) => (
            <li key={item.label}>
              <QueueRow item={item} />
            </li>
          ))}
        </ul>
      ) : null}
      {clear.length > 0 ? (
        <ul className="cl-queue is-clear" aria-label="Queues with nothing waiting">
          {clear.map((item) => (
            <li key={item.label}>
              <QueueRow item={item} />
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
