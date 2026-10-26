'use client';

import { useCallback, useEffect, useState } from 'react';
import { Download, Eye, FileImage, FileText, Trash2, Upload } from 'lucide-react';
import { apiFileUrl, apiGet, apiRequest } from './api';
import {
  AppButton,
  DataTable,
  EmptyState,
  ErrorState,
  FeedbackSurface,
  FormField,
  Input,
  LoadingState,
  Modal,
  PageHeader,
  Select,
  StatusBadge,
} from './ui-foundation';

type DocumentRow = {
  id: string;
  title: string;
  category: string;
  fileName: string;
  contentType: string;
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

function fileSize(bytes: number) {
  return bytes >= 1_000_000 ? `${(bytes / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1000))} KB`;
}

export function EmployeeDocumentsPage() {
  const [rows, setRows] = useState<DocumentRow[]>([]);
  const [preview, setPreview] = useState<DocumentRow | null>(null);
  const [message, setMessage] = useState('');
  const [tone, setTone] = useState<'success' | 'error' | 'info'>('info');
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setRows(await apiGet<DocumentRow[]>('/documents?scope=mine'));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load documents');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => void load(), [load]);

  async function upload(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const file = data.get('file');
    if (!(file instanceof File) || !file.size) return;
    if (file.size > 25_000_000) {
      setMessage('Documents must be 25 MB or smaller.');
      setTone('error');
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
      form.reset();
      await load();
      setMessage('Document uploaded to your protected employee record.');
      setTone('success');
    } catch (uploadError) {
      setMessage(uploadError instanceof Error ? uploadError.message : 'Unable to upload document');
      setTone('error');
    } finally {
      setPending(null);
    }
  }

  async function remove(document: DocumentRow) {
    setPending(document.id);
    try {
      await apiRequest(`/documents/${document.id}`, { method: 'DELETE' });
      setPreview(null);
      await load();
      setMessage('Document deleted.');
      setTone('success');
    } catch (deleteError) {
      setMessage(deleteError instanceof Error ? deleteError.message : 'Unable to delete document');
      setTone('error');
    } finally {
      setPending(null);
    }
  }

  if (loading) return <LoadingState title="Loading your protected documents" />;
  if (error)
    return (
      <section className="page-surface employee-documents-page">
        <ErrorState
          title="Documents could not be loaded"
          description={error}
          action={<AppButton onClick={() => void load()}>Try again</AppButton>}
        />
      </section>
    );

  return (
    <section className="page-surface employee-documents-page">
      <PageHeader
        eyebrow="Protected employee files"
        title="Documents"
        description="Upload, preview and download files through authenticated private storage."
      />
      <FeedbackSurface message={message} tone={tone} />
      <form className="ui-form-grid employee-document-form" onSubmit={upload}>
        <FormField label="Title" required>
          <Input name="title" required maxLength={160} />
        </FormField>
        <FormField label="Category">
          <Select name="category">
            <option>CONTRACT</option>
            <option>IDENTITY</option>
            <option>PAYROLL</option>
            <option>POLICY</option>
            <option>OTHER</option>
          </Select>
        </FormField>
        <FormField label="Document file" required helper="PDF, image, text or Office document. Maximum 25 MB.">
          <Input name="file" type="file" accept=".pdf,.png,.jpg,.jpeg,.txt,.doc,.docx" required />
        </FormField>
        <AppButton loading={pending === 'upload'} loadingLabel="Uploading…">
          <Upload size={16} /> Upload securely
        </AppButton>
      </form>
      <DataTable
        label="Personal documents"
        empty={
          !rows.length ? (
            <EmptyState title="No documents" description="Files uploaded to your employee record will appear here." />
          ) : undefined
        }
      >
        {rows.length ? (
          <table>
            <thead>
              <tr>
                <th>Document</th>
                <th>Category</th>
                <th>Type</th>
                <th>Size</th>
                <th>Uploaded</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((document) => {
                const previewable = /^(application\/pdf|image\/(png|jpeg)|text\/plain)$/.test(document.contentType);
                return (
                  <tr key={document.id}>
                    <td>
                      <span className="employee-document-name">
                        {document.contentType.startsWith('image/') ? <FileImage size={17} /> : <FileText size={17} />}
                        <span>
                          <b>{document.title}</b>
                          <small>{document.fileName}</small>
                        </span>
                      </span>
                    </td>
                    <td>
                      <StatusBadge status={document.category} />
                    </td>
                    <td>{document.contentType}</td>
                    <td>{fileSize(document.sizeBytes)}</td>
                    <td>{new Date(document.createdAt).toLocaleDateString()}</td>
                    <td>
                      <div className="employee-document-actions">
                        {previewable ? (
                          <AppButton
                            variant="icon"
                            aria-label={`Preview ${document.title}`}
                            onClick={() => setPreview(document)}
                          >
                            <Eye size={16} />
                          </AppButton>
                        ) : null}
                        <a
                          className="ui-button ui-button-icon"
                          aria-label={`Download ${document.title}`}
                          href={apiFileUrl(`/documents/${document.id}/content`)}
                        >
                          <Download size={16} />
                        </a>
                        <AppButton
                          variant="icon"
                          aria-label={`Delete ${document.title}`}
                          disabled={pending !== null}
                          onClick={() => void remove(document)}
                        >
                          <Trash2 size={16} />
                        </AppButton>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : null}
      </DataTable>
      <Modal
        open={Boolean(preview)}
        title={preview?.title ?? 'Document preview'}
        description={preview?.fileName}
        onClose={() => setPreview(null)}
        footer={
          preview ? (
            <a className="ui-button ui-button-secondary" href={apiFileUrl(`/documents/${preview.id}/content`)}>
              <Download size={16} /> Download
            </a>
          ) : undefined
        }
      >
        {preview ? (
          preview.contentType.startsWith('image/') ? (
            // This authenticated, short-lived object response cannot be served by Next Image optimization.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              className="employee-document-preview"
              src={apiFileUrl(`/documents/${preview.id}/content?preview=1`)}
              alt={preview.title}
            />
          ) : (
            <iframe
              className="employee-document-preview-frame"
              title={preview.title}
              sandbox=""
              src={apiFileUrl(`/documents/${preview.id}/content?preview=1`)}
            />
          )
        ) : null}
      </Modal>
    </section>
  );
}
