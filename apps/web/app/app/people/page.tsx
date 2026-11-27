import { InvitePersonForm } from '../../ledger/invite-person-form';
import { PeopleDirectory } from '../../ledger/people-directory';

export const metadata = { title: 'People' };

export default function PeoplePage() {
  return (
    <>
      <header className="cl-page-head">
        <div>
          <h1 className="cl-title">People</h1>
          <p className="cl-subtitle">Everyone in your organization, with search and a department filter.</p>
        </div>
      </header>
      <PeopleDirectory />
      <section className="cl-panel cl-section" aria-labelledby="invite-title">
        <h2 id="invite-title">Invite a person</h2>
        <InvitePersonForm />
      </section>
    </>
  );
}
