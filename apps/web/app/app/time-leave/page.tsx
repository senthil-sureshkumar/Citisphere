import { LeaveReview } from '../../ledger/leave-review';

export const metadata = { title: 'Time & leave' };

export default function TimeLeavePage() {
  return (
    <>
      <header className="cl-page-head">
        <div>
          <h1 className="cl-title">Time &amp; leave</h1>
          <p className="cl-subtitle">Leave requests that need a decision, and today’s attendance.</p>
        </div>
      </header>
      <LeaveReview />
    </>
  );
}
