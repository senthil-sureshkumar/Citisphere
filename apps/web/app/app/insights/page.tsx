import { InsightsView } from '../../ledger/organisation-pages';

export const metadata = { title: 'Insights' };

export default function InsightsPage() {
  return (
    <>
      <header className="cl-page-head">
        <div>
          <h1 className="cl-title">Insights</h1>
          <p className="cl-subtitle">Conditions the system found, with the evidence behind each one.</p>
        </div>
      </header>
      <InsightsView />
    </>
  );
}
