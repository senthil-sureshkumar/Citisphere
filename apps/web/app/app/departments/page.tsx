import { DepartmentsView } from '../../ledger/organisation-pages';

export const metadata = { title: 'Departments' };

export default function DepartmentsPage() {
  return (
    <>
      <header className="cl-page-head">
        <div>
          <h1 className="cl-title">Departments</h1>
          <p className="cl-subtitle">Each department’s people, teams and openings.</p>
        </div>
      </header>
      <DepartmentsView />
    </>
  );
}
