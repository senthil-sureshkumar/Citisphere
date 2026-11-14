import { AttendanceView } from '../../ledger/employee-pages';

export const metadata = { title: 'Attendance' };

export default function AttendancePage() {
  return (
    <>
      <header className="cl-page-head">
        <div>
          <h1 className="cl-title">Attendance</h1>
          <p className="cl-subtitle">Today, and the days you have recorded.</p>
        </div>
      </header>
      <AttendanceView />
    </>
  );
}
