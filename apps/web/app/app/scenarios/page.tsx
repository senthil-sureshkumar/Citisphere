import { ScenariosView } from '../../ledger/organisation-pages';

export const metadata = { title: 'Scenarios' };

export default function ScenariosPage() {
  return (
    <>
      <header className="cl-page-head">
        <div>
          <h1 className="cl-title">Scenarios</h1>
          <p className="cl-subtitle">Modelled changes to headcount, before they become plans.</p>
        </div>
      </header>
      <ScenariosView />
    </>
  );
}
