import { ReportsView } from '../../ledger/organisation-pages';

export const metadata = { title: 'Reports' };

export default function ReportsPage() {
  return (
    <>
      <header className="cl-page-head">
        <div>
          <h1 className="cl-title">Reports</h1>
          <p className="cl-subtitle">A summary of the workforce and the plans in progress.</p>
        </div>
      </header>
      <ReportsView />
    </>
  );
}
