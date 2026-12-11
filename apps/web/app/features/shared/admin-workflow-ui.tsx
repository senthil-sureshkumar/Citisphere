'use client';

import { useState } from 'react';
import { PencilLine, Save, Trash2 } from 'lucide-react';
import { FeedbackSurface, LoadingState, PageHeader, formatStatus } from '../../ui-foundation';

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
    <PageHeader eyebrow={eyebrow} title={title} description={copy} action={action} className="admin-page-heading" />
  );
}
export function Feedback({ message, error = false }: { message: string; error?: boolean }) {
  return <FeedbackSurface message={message} tone={error ? 'error' : 'success'} />;
}
export function Loading() {
  return <LoadingState title="Loading company records…" description="Reading permitted organization records." />;
}
export { formatStatus };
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
