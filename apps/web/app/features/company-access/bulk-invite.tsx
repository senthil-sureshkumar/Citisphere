'use client';

import { CheckCircle2 } from 'lucide-react';
import type { CompanyAccessState } from './use-company-access';

export function BulkInvite({ g }: { g: CompanyAccessState }) {
  const { loading, csv, fileName, preview, chooseCsv, previewCsv, importCsv, downloadTemplate } = g;
  return (
    <section className="bulk-invite-card">
      <div className="bulk-import-heading">
        <div>
          <h3>Bulk invite by CSV</h3>
          <p>
            Upload up to 200 employees, review every row, then provision Employee + Self access. Leadership access is
            assigned separately below.
          </p>
        </div>
        <button type="button" className="secondary-action" onClick={downloadTemplate}>
          Download template
        </button>
      </div>
      <div className="csv-format-note">
        <b>Required columns</b>
        <code>
          email, firstName, lastName, employeeNumber, jobTitle, departmentCode, teamCode, managerEmail, joiningDate
        </code>
        <span>Use department codes shown in Organization → Departments.</span>
      </div>
      <label className="csv-file-control">
        <span>{fileName || 'Choose employee CSV'}</span>
        <small>{fileName ? 'Select another file' : 'CSV only · maximum 100 KB'}</small>
        <input type="file" accept=".csv,text/csv" onChange={chooseCsv} />
      </label>
      <button type="button" onClick={previewCsv} disabled={loading || !csv.trim()}>
        Preview and check file
      </button>
      {preview && (
        <div className="import-preview">
          <div className="import-preview-summary">
            <span>
              <b>{preview.total}</b>Total rows
            </span>
            <span className="valid">
              <b>{preview.valid}</b>Ready
            </span>
            <span className={preview.invalid ? 'invalid' : ''}>
              <b>{preview.invalid}</b>Need attention
            </span>
            <span>
              <b>{preview.warnings}</b>Warnings
            </span>
          </div>
          <div className="import-preview-table" role="region" aria-label="CSV import preview" tabIndex={0}>
            <table>
              <thead>
                <tr>
                  <th>Row</th>
                  <th>Employee</th>
                  <th>Department</th>
                  <th>Team / manager</th>
                  <th>Joining</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {preview.rows.map((row) => (
                  <tr key={row.row} className={row.errors.length ? 'has-error' : ''}>
                    <td>{row.row}</td>
                    <td>
                      <b>
                        {row.firstName} {row.lastName}
                      </b>
                      <small>
                        {row.email} · {row.employeeNumber}
                      </small>
                    </td>
                    <td>{row.departmentName || row.departmentCode || '—'}</td>
                    <td>
                      {row.teamName || 'No team'} · {row.managerEmail || 'No manager'}
                    </td>
                    <td>{row.joinedAt || 'Import date'}</td>
                    <td>
                      {row.errors.length ? (
                        <span className="row-errors">{row.errors.join(' · ')}</span>
                      ) : row.warnings.length ? (
                        <span className="row-valid">Ready · {row.warnings.join(' · ')}</span>
                      ) : (
                        <span className="row-valid">
                          <CheckCircle2 size={15} /> Ready
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button
            type="button"
            className="button import-confirm"
            onClick={importCsv}
            disabled={loading || preview.valid === 0}
          >
            Import {preview.valid} {preview.valid === 1 ? 'employee' : 'employees'} and send invitations →
          </button>
        </div>
      )}
    </section>
  );
}
