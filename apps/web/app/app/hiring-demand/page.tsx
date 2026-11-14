import { HiringDemandView } from '../../ledger/organisation-pages';

export const metadata = { title: 'Hiring demand' };

export default function HiringDemandPage() {
  return (
    <>
      <header className="cl-page-head">
        <div>
          <h1 className="cl-title">Hiring demand</h1>
          <p className="cl-subtitle">Approved demand, and how many seats are filled or still open.</p>
        </div>
      </header>
      <HiringDemandView />
    </>
  );
}
