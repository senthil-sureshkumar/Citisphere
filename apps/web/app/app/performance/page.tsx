import { PerformanceView } from '../../ledger/organisation-pages';

export const metadata = { title: 'Performance' };

export default function PerformancePage() {
  return (
    <>
      <header className="cl-page-head">
        <div>
          <h1 className="cl-title">Performance</h1>
          <p className="cl-subtitle">Reviews and goals across the organization.</p>
        </div>
      </header>
      <PerformanceView />
    </>
  );
}
