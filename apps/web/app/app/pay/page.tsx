import { PayView } from '../../ledger/employee-pages';

export const metadata = { title: 'Pay & documents' };

export default function PayPage() {
  return (
    <>
      <header className="cl-page-head">
        <div>
          <h1 className="cl-title">Pay &amp; documents</h1>
          <p className="cl-subtitle">Your payslips and your documents.</p>
        </div>
      </header>
      <PayView />
    </>
  );
}
