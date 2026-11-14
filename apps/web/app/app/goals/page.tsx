import { GoalsView } from '../../ledger/employee-pages';

export const metadata = { title: 'Goals & reviews' };

export default function GoalsPage() {
  return (
    <>
      <header className="cl-page-head">
        <div>
          <h1 className="cl-title">Goals &amp; reviews</h1>
          <p className="cl-subtitle">Your goals, and each review you are part of.</p>
        </div>
      </header>
      <GoalsView />
    </>
  );
}
