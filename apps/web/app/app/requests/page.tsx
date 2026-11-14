import { RequestsView } from '../../ledger/employee-pages';

export const metadata = { title: 'Requests' };

export default function RequestsPage() {
  return (
    <>
      <header className="cl-page-head">
        <div>
          <h1 className="cl-title">Requests</h1>
          <p className="cl-subtitle">Requests you have raised, and your notifications.</p>
        </div>
      </header>
      <RequestsView />
    </>
  );
}
