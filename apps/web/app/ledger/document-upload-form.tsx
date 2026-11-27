'use client';

import { useState } from 'react';
import { apiUploadDocument } from '../api';
import { ActionMessage, SelectField, TextField, useAction, Field } from './forms';
import { Button } from './ui';

const CATEGORIES = [
  { value: 'CONTRACT', label: 'Contract' },
  { value: 'IDENTITY', label: 'Identity' },
  { value: 'PAYROLL', label: 'Payroll' },
  { value: 'POLICY', label: 'Policy' },
  { value: 'OTHER', label: 'Other' },
];

/** Upload a document for the signed-in person. The file streams as the request body; the API checks type and size. */
export function DocumentUploadForm({ onUploaded }: { onUploaded: () => void }) {
  const action = useAction();
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('OTHER');
  const [file, setFile] = useState<File | null>(null);
  const [inputKey, setInputKey] = useState(0);

  async function submit() {
    if (!file) return;
    const ok = await action.run(() => apiUploadDocument({ file, title: title.trim(), category }), 'Document uploaded.');
    if (ok) {
      setTitle('');
      setCategory('OTHER');
      setFile(null);
      setInputKey((key) => key + 1);
      onUploaded();
    }
  }

  return (
    <form
      className="cl-form"
      aria-label="Upload a document"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div className="cl-form-row">
        <TextField label="Title" value={title} onChange={setTitle} maxLength={120} required />
        <SelectField label="Category" value={category} onChange={setCategory} options={CATEGORIES} />
      </div>
      <Field label="File">
        {(props) => (
          <input
            {...props}
            key={inputKey}
            type="file"
            required
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
          />
        )}
      </Field>
      <div className="cl-form-actions">
        <Button type="submit" disabled={action.saving || !file || !title.trim()}>
          {action.saving ? 'Uploading…' : 'Upload document'}
        </Button>
      </div>
      <ActionMessage state={action} />
    </form>
  );
}
