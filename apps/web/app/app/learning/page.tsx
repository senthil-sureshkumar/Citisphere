import { LearningView } from '../../ledger/employee-pages';

export const metadata = { title: 'Learning' };

export default function LearningPage() {
  return (
    <>
      <header className="cl-page-head">
        <div>
          <h1 className="cl-title">Learning</h1>
          <p className="cl-subtitle">Courses available to you and how far you have got.</p>
        </div>
      </header>
      <LearningView />
    </>
  );
}
