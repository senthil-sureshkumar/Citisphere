import { LeaveOverview } from '../../ledger/leave-overview';

export const metadata = { title: 'Leave' };

export default function LeavePage() {
  return (
    <>
      <header className="cl-page-head">
        <div>
          <h1 className="cl-title">Leave</h1>
          <p className="cl-subtitle">Your balances, and the decision on each request you have made.</p>
        </div>
      </header>
      <LeaveOverview />
    </>
  );
}
