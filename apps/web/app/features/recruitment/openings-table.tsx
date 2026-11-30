'use client';

import { DataTable, EmptyState, StatusBadge } from '../../ui-foundation';
import type { Job } from './types';

export function OpeningsTable({ jobs, onOpen }: { jobs: Job[]; onOpen: (job: Job) => void }) {
  return (
    <DataTable
      label="Job openings"
      empty={
        jobs.length ? undefined : (
          <EmptyState title="No job openings" description="Approved requisitions appear here." compact />
        )
      }
    >
      <table>
        <thead>
          <tr>
            <th>Role</th>
            <th>Department</th>
            <th>Location</th>
            <th>Positions</th>
            <th>Applicants</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {jobs.map((job) => (
            <tr
              key={job.id}
              className="is-clickable"
              tabIndex={0}
              onClick={() => onOpen(job)}
              onKeyDown={(event) => event.key === 'Enter' && onOpen(job)}
            >
              <td>
                <strong>{job.title}</strong>
                {job.recruitmentDemand && <small>From plan: {job.recruitmentDemand.workforcePlan.name}</small>}
              </td>
              <td>{job.department?.name ?? 'Organization'}</td>
              <td>
                {job.location}
                <small>{job.employmentType}</small>
              </td>
              <td>{job.headcount}</td>
              <td>{job._count.applications}</td>
              <td>
                <StatusBadge status={job.status} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </DataTable>
  );
}
