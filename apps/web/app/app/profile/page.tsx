import { ProfileView } from '../../ledger/employee-pages';

export const metadata = { title: 'My profile' };

export default function ProfilePage() {
  return (
    <>
      <header className="cl-page-head">
        <div>
          <h1 className="cl-title">My profile</h1>
          <p className="cl-subtitle">Your employment and contact details.</p>
        </div>
      </header>
      <ProfileView />
    </>
  );
}
