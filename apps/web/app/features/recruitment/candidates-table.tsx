'use client';

import { DataTable, EmptyState, StatusBadge } from '../../ui-foundation';
import type { Application } from './types';

export function CandidatesTable({ applications }: { applications: Application[] }) {
  return (
    <DataTable
      label="Candidates"
      empty={
        applications.length ? undefined : (
          <EmptyState title="No candidates match" description="Change the role filter or search." compact />
        )
      }
    >
      <table>
        <thead>
          <tr>
            <th>Candidate</th>
            <th>Role</th>
            <th>Source</th>
            <th>Stage</th>
            <th>Employee ID</th>
          </tr>
        </thead>
        <tbody>
          {applications.map((application) => (
            <tr key={application.id}>
              <td>
                <strong>
                  {application.candidate.firstName} {application.candidate.lastName}
                </strong>
                <small>{application.candidate.email}</small>
              </td>
              <td>{application.jobOpening.title}</td>
              <td>{application.candidate.source}</td>
              <td>
                <StatusBadge status={application.stage} />
              </td>
              <td>{application.employee?.employeeNumber ?? '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </DataTable>
  );
}
