'use client';

import { useCallback, useEffect, useState } from 'react';
import { ChevronRight, FileText, Trash2 } from 'lucide-react';
import { apiFileUrl, apiGet, apiRequest } from './api';
import {
  WorkflowEmpty as Empty,
  WorkflowHeading as Heading,
  WorkflowLoading as Loading,
  WorkflowNotice as Notice,
} from './workflow-ui';

type DocumentRow = {
  id: string;
  title: string;
  category: string;
  fileName: string;
  sizeBytes: number;
  createdAt: string;
};

function fileBase64(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Unable to read the selected file'));
    reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
    reader.readAsDataURL(file);
  });
}

export function DocumentsPage() {
  const [rows, setRows] = useState<DocumentRow[]>([]);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRows(await apiGet<DocumentRow[]>('/documents'));
      setLoadFailed(false);
    } catch (error) {
      setLoadFailed(true);
      setMessage(error instanceof Error ? error.message : 'Unable to load documents');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  async function create(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const file = data.get('file');
    if (!(file instanceof File) || !file.size) {
      setMessage('Choose a file to upload.');
      return;
    }
    if (file.size > 25_000_000) {
      setMessage('Documents must be 25 MB or smaller.');
      return;
    }
    setPending('upload');
    try {
      await apiRequest('/documents', {
        method: 'POST',
        body: JSON.stringify({
          title: data.get('title'),
          category: data.get('category'),
          fileName: file.name,
          contentType: file.type || 'application/octet-stream',
          contentBase64: await fileBase64(file),
        }),
      });
      setMessage('Document encrypted path and file content saved securely.');
      form.reset();
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to upload document');
    } finally {
      setPending(null);
    }
  }
  async function remove(id: string) {
    setPending(id);
    try {
      await apiRequest(`/documents/${id}`, { method: 'DELETE' });
      setMessage('Document removed.');
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to remove document');
    } finally {
      setPending(null);
    }
  }
  if (loading) return <Loading label="Loading your documents" />;
  if (loadFailed)
    return (
      <section className="page-surface connected-page">
        <Heading
          eyebrow="Secure employee files"
          title="Documents"
          copy="Your permitted document records could not be loaded."
          action={
            <button
              type="button"
              className="button small"
              onClick={() => {
                setMessage('');
                void load();
              }}
            >
              Try again
            </button>
          }
        />
        <Notice text={message} />
      </section>
    );
  return (
    <section className="page-surface connected-page">
      <Heading
        eyebrow="Secure employee files"
        title="Documents"
        copy="Upload and download real files through tenant-isolated, permission-aware storage."
      />
      <Notice text={message} />
      <form className="live-form live-document-form" onSubmit={create}>
        <label>
          Title
          <input name="title" required />
        </label>
        <label>
          Category
          <select name="category">
            <option>CONTRACT</option>
            <option>IDENTITY</option>
            <option>PAYROLL</option>
            <option>POLICY</option>
            <option>OTHER</option>
          </select>
        </label>
        <label>
          Document file
          <input name="file" type="file" accept=".pdf,.png,.jpg,.jpeg,.txt,.doc,.docx" required />
        </label>
        <button className="button small" disabled={pending !== null}>
          <FileText size={16} /> {pending === 'upload' ? 'Uploading…' : 'Upload securely'}
        </button>
      </form>
      <div className="document-grid">
        {rows.map((d) => (
          <article key={d.id}>
            <FileText size={19} />
            <div>
              <b>{d.title}</b>
              <small>
                {d.category} · {d.fileName} · {Math.max(1, Math.round(d.sizeBytes / 1024))} KB
              </small>
            </div>
            <div className="document-actions">
              <a aria-label={`Download ${d.title}`} href={apiFileUrl(`/documents/${d.id}/content`)}>
                <ChevronRight size={15} />
              </a>
              <button disabled={pending !== null} aria-label={`Delete ${d.title}`} onClick={() => void remove(d.id)}>
                <Trash2 size={15} />
              </button>
            </div>
          </article>
        ))}
        {!rows.length && <Empty label="No documents in scope" />}
      </div>
    </section>
  );
}
