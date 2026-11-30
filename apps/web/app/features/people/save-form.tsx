'use client';

import { useState, type ReactNode } from 'react';
import { Save } from 'lucide-react';
import { AppButton, FeedbackSurface } from '../../ui-foundation';

export type RawForm = Record<string, FormDataEntryValue>;

/** One place for pending, success and failure handling of every record form in the drawer. */
export function SaveForm({
  title,
  hint,
  submitLabel,
  successMessage,
  onSave,
  children,
}: {
  title: string;
  hint: string;
  submitLabel: string;
  successMessage: string;
  onSave: (raw: RawForm) => Promise<void>;
  children: ReactNode;
}) {
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  return (
    <form
      className="person-form"
      onSubmit={async (event) => {
        event.preventDefault();
        setPending(true);
        setFeedback(null);
        try {
          await onSave(Object.fromEntries(new FormData(event.currentTarget)));
          setFeedback({ tone: 'success', text: successMessage });
        } catch (failure) {
          setFeedback({ tone: 'error', text: failure instanceof Error ? failure.message : 'Unable to save' });
        } finally {
          setPending(false);
        }
      }}
    >
      <header>
        <h3>{title}</h3>
        <p>{hint}</p>
      </header>
      <FeedbackSurface message={feedback?.text} tone={feedback?.tone} />
      <div className="person-form-grid">{children}</div>
      <footer>
        <AppButton type="submit" loading={pending} loadingLabel="Saving…">
          <Save size={16} /> {submitLabel}
        </AppButton>
      </footer>
    </form>
  );
}
