'use client';

import { useState, type ReactNode } from 'react';
import { AppButton, FeedbackSurface, Modal } from '../../ui-foundation';
import './record-form.css';

export type Fields = Record<string, FormDataEntryValue>;

export function DialogForm({
  title,
  description,
  submitLabel,
  onClose,
  onSubmit,
  children,
}: {
  title: string;
  description: string;
  submitLabel: string;
  onClose: () => void;
  onSubmit: (fields: Fields) => Promise<void>;
  children: ReactNode;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  return (
    <Modal open title={title} description={description} onClose={onClose}>
      <form
        className="person-form"
        onSubmit={async (event) => {
          event.preventDefault();
          setPending(true);
          setError('');
          try {
            await onSubmit(Object.fromEntries(new FormData(event.currentTarget)));
            onClose();
          } catch (failure) {
            setError(failure instanceof Error ? failure.message : 'Unable to save');
          } finally {
            setPending(false);
          }
        }}
      >
        <FeedbackSurface message={error} tone="error" />
        <div className="person-form-grid">{children}</div>
        <footer>
          <AppButton type="button" variant="ghost" onClick={onClose}>
            Cancel
          </AppButton>
          <AppButton type="submit" loading={pending} loadingLabel="Saving…">
            {submitLabel}
          </AppButton>
        </footer>
      </form>
    </Modal>
  );
}
