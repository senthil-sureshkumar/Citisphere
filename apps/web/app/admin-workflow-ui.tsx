'use client';

import { useState } from 'react';
import { CheckCircle2, PencilLine, Save, Trash2 } from 'lucide-react';

export function PageHeading({
  eyebrow,
  title,
  copy,
  action,
}: {
  eyebrow: string;
  title: string;
  copy: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="admin-page-heading">
      <div>
        <p>{eyebrow}</p>
        <h2>{title}</h2>
        <span>{copy}</span>
      </div>
      {action}
    </div>
  );
}
export function Feedback({ message, error = false }: { message: string; error?: boolean }) {
  return message ? (
    <div className={`admin-feedback ${error ? 'error' : ''}`}>
      {error ? null : <CheckCircle2 size={17} />}
      <span>{message}</span>
    </div>
  ) : null;
}
export function Loading() {
  return (
    <div className="admin-loading">
      <i />
      <b>Loading company records…</b>
    </div>
  );
}
export function formatStatus(value: string) {
  return value
    .toLowerCase()
    .replaceAll('_', ' ')
    .replace(/(^|\s)\S/g, (letter) => letter.toUpperCase());
}
export function StructureRow({
  title,
  meta,
  canEdit,
  active,
  onRename,
  onToggle,
  onDelete,
}: {
  title: string;
  meta: string;
  canEdit: boolean;
  active?: boolean;
  onRename: (name: string) => Promise<void>;
  onToggle?: () => Promise<void>;
  onDelete: () => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(title);
  return (
    <article className="structure-row">
      <div>
        {editing ? <input value={name} onChange={(event) => setName(event.target.value)} autoFocus /> : <b>{title}</b>}
        <small>{meta}</small>
      </div>
      {canEdit && (
        <footer>
          {editing ? (
            <>
              <button onClick={() => void onRename(name).then(() => setEditing(false))} aria-label={`Save ${title}`}>
                <Save size={15} />
              </button>
              <button
                onClick={() => {
                  setName(title);
                  setEditing(false);
                }}
                aria-label="Cancel edit"
              >
                ×
              </button>
            </>
          ) : (
            <button onClick={() => setEditing(true)} aria-label={`Rename ${title}`}>
              <PencilLine size={15} />
            </button>
          )}
          {onToggle && (
            <button className="status-toggle" onClick={() => void onToggle()}>
              {active ? 'Active' : 'Inactive'}
            </button>
          )}
          <button className="delete-action" onClick={() => void onDelete()} aria-label={`Delete ${title}`}>
            <Trash2 size={16} />
          </button>
        </footer>
      )}
    </article>
  );
}
