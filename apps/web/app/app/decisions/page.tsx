import { PlansList } from '../../ledger/plans-list';

export const metadata = { title: 'Decisions' };

export default function DecisionsPage() {
  return (
    <>
      <header className="cl-page-head">
        <div>
          <h1 className="cl-title">Decisions</h1>
          <p className="cl-subtitle">Workforce plans, and the decision thread behind each one.</p>
        </div>
      </header>
      <PlansList />
    </>
  );
}
