import { PayBenefitsView } from '../../ledger/organisation-pages';

export const metadata = { title: 'Pay & benefits' };

export default function PayBenefitsPage() {
  return (
    <>
      <header className="cl-page-head">
        <div>
          <h1 className="cl-title">Pay &amp; benefits</h1>
          <p className="cl-subtitle">Payroll runs with their totals, and benefit plans.</p>
        </div>
      </header>
      <PayBenefitsView />
    </>
  );
}
