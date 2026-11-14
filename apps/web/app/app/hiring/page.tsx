import { HiringOverview } from '../../ledger/hiring-overview';

export const metadata = { title: 'Hiring' };

export default function HiringPage() {
  return (
    <>
      <header className="cl-page-head">
        <div>
          <h1 className="cl-title">Hiring</h1>
          <p className="cl-subtitle">The pipeline, and each opening’s approved seats and what is left to fill.</p>
        </div>
      </header>
      <HiringOverview />
    </>
  );
}
