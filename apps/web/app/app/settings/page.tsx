import { SettingsView } from '../../ledger/organisation-pages';

export const metadata = { title: 'Settings' };

export default function SettingsPage() {
  return (
    <>
      <header className="cl-page-head">
        <div>
          <h1 className="cl-title">Settings</h1>
          <p className="cl-subtitle">Your organization, its departments, teams and locations.</p>
        </div>
      </header>
      <SettingsView />
    </>
  );
}
