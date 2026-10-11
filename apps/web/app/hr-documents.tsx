'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronRight, FileText, Search, Trash2, Upload } from 'lucide-react';
import { apiFileUrl, apiGet, apiRequest } from './api';
import {
  WorkflowEmpty as Empty,
  WorkflowHeading as Heading,
  WorkflowLoading as Loading,
  WorkflowNotice as Notice,
} from './workflow-ui';

type Employee = {
  id: string;
  employeeNumber: string;
  firstName: string;
  lastName: string;
  jobTitle: string;
  status: string;
};

type EmployeeDocument = {
  id: string;
  title: string;
  category: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  createdAt: string;
  updatedAt: string;
  employee: Pick<Employee, 'id' | 'firstName' | 'lastName'>;
};

function fileBase64(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Unable to read the selected file'));
    reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
    reader.readAsDataURL(file);
  });
}

function formatFileSize(sizeBytes: number) {
  if (sizeBytes < 1_000_000) return `${Math.max(1, Math.round(sizeBytes / 1024))} KB`;
  return `${(sizeBytes / 1_048_576).toFixed(1)} MB`;
}

export function HrDocumentsPage() {
  const [documents, setDocuments] = useState<EmployeeDocument[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [employeeFilter, setEmployeeFilter] = useState('');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [documentRows, employeeRows] = await Promise.all([
        apiGet<EmployeeDocument[]>('/documents'),
        apiGet<Employee[]>('/people'),
      ]);
      setDocuments(documentRows);
      setEmployees(employeeRows);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to load employee documents');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filteredDocuments = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return documents.filter((document) => {
      if (employeeFilter && document.employee.id !== employeeFilter) return false;
      if (!normalizedQuery) return true;
      return [
        document.title,
        document.fileName,
        document.category,
        document.employee.firstName,
        document.employee.lastName,
      ].some((value) => value.toLowerCase().includes(normalizedQuery));
    });
  }, [documents, employeeFilter, query]);

  async function upload(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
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
    setUploading(true);
    try {
      await apiRequest('/documents', {
        method: 'POST',
        body: JSON.stringify({
          employeeId: data.get('employeeId'),
          title: data.get('title'),
          category: data.get('category'),
          fileName: file.name,
          contentType: file.type || 'application/octet-stream',
          contentBase64: await fileBase64(file),
        }),
      });
      setMessage('Document uploaded to the selected employee record.');
      form.reset();
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to upload document');
    } finally {
      setUploading(false);
    }
  }

  async function remove(document: EmployeeDocument) {
    if (!window.confirm(`Delete ${document.title} from ${document.employee.firstName} ${document.employee.lastName}?`))
      return;
    try {
      await apiRequest(`/documents/${document.id}`, { method: 'DELETE' });
      setMessage('Employee document deleted.');
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to delete document');
    }
  }

  if (loading) return <Loading label="Loading organization employee documents" />;

  return (
    <section className="page-surface connected-page">
      <Heading
        eyebrow="Organization document administration"
        title="Employee documents"
        copy="Upload, locate and manage employee-owned files within your authorized organization scope."
      />
      <Notice text={message} />
      <form className="live-form live-form-grid live-document-form" onSubmit={upload}>
        <label>
          Employee
          <select name="employeeId" required defaultValue="">
            <option value="" disabled>
              Select employee
            </option>
            {employees.map((employee) => (
              <option key={employee.id} value={employee.id}>
                {employee.firstName} {employee.lastName} · {employee.employeeNumber}
              </option>
            ))}
          </select>
        </label>
        <label>
          Document title
          <input name="title" maxLength={120} required />
        </label>
        <label>
          Category
          <select name="category" defaultValue="OTHER">
            <option value="CONTRACT">Contract</option>
            <option value="IDENTITY">Identity</option>
            <option value="PAYROLL">Payroll</option>
            <option value="POLICY">Policy</option>
            <option value="OTHER">Other</option>
          </select>
        </label>
        <label>
          Document file
          <input name="file" type="file" accept=".pdf,.png,.jpg,.jpeg,.txt,.doc,.docx" required />
        </label>
        <button className="button small" disabled={uploading}>
          <Upload size={16} /> {uploading ? 'Uploading…' : 'Upload for employee'}
        </button>
      </form>

      <div className="people-controls">
        <label className="people-search">
          <Search size={16} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search title, file, category or employee"
            aria-label="Search employee documents"
          />
        </label>
        <select
          value={employeeFilter}
          onChange={(event) => setEmployeeFilter(event.target.value)}
          aria-label="Filter documents by employee"
        >
          <option value="">All employees</option>
          {employees.map((employee) => (
            <option key={employee.id} value={employee.id}>
              {employee.firstName} {employee.lastName}
            </option>
          ))}
        </select>
      </div>

      <div className="document-grid">
        {filteredDocuments.map((document) => (
          <article key={document.id}>
            <FileText size={19} />
            <div>
              <b>{document.title}</b>
              <small>
                {document.employee.firstName} {document.employee.lastName} · {document.category} ·{' '}
                {formatFileSize(document.sizeBytes)}
              </small>
              <details>
                <summary>Document details</summary>
                <span>File: {document.fileName}</span>
                <span>Type: {document.contentType}</span>
                <span>Uploaded: {new Date(document.createdAt).toLocaleString()}</span>
              </details>
            </div>
            <div className="document-actions">
              <a
                aria-label={`Download ${document.title} for ${document.employee.firstName} ${document.employee.lastName}`}
                href={apiFileUrl(`/documents/${document.id}/content`)}
              >
                <ChevronRight size={15} />
              </a>
              <button
                aria-label={`Delete ${document.title} for ${document.employee.firstName} ${document.employee.lastName}`}
                onClick={() => void remove(document)}
              >
                <Trash2 size={15} />
              </button>
            </div>
          </article>
        ))}
      </div>
      {!filteredDocuments.length && <Empty label="No employee documents match these filters" />}
    </section>
  );
}
