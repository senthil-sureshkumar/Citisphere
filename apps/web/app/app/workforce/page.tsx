import { WorkforceView } from '../../ledger/organisation-pages';

export const metadata = { title: 'Workforce' };

export default function WorkforcePage() {
  return (
    <>
      <header className="cl-page-head">
        <div>
          <h1 className="cl-title">Workforce</h1>
          <p className="cl-subtitle">The organization in aggregate: size, open roles and progress.</p>
        </div>
      </header>
      <WorkforceView />
    </>
  );
}
