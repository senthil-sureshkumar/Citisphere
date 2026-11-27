'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { apiGet, type ApiDashboard } from '../api';
import type { Responsibility } from './hr-overview-data';
import { CandidatesPanel } from './candidates-panel';
import { JobForm, JobStatusButton } from './job-form';
import { HiringPipeline } from './operations-panels';
import { EmptyPanel, ErrorPanel, LoadingPanel } from './states';
import { Button } from './ui';

type Job = {
  id: string;
  title: string;
  location: string;
  status: 'DRAFT' | 'OPEN' | 'CLOSED';
  department: { name: string } | null;
  recruitmentDemand: { workforcePlan: { id: string; name: string } | null } | null;
  capacity: { approved: number; reservedByOffers: number; filled: number; available: number };
  _count: { applications: number };
};

const statusLabel: Record<Job['status'], string> = { DRAFT: 'Draft', OPEN: 'Open', CLOSED: 'Closed' };
const statusTone: Record<Job['status'], string> = { DRAFT: '', OPEN: 'is-ok', CLOSED: '' };

/** Job openings with their seats: approved, filled, reserved by offers and still available, as the API counts them. */
export function HiringOverview() {
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [responsibility, setResponsibility] = useState<Responsibility | null>(null);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);

  const load = useCallback(() => {
    setError('');
    setJobs(null);
    apiGet<Job[]>('/recruitment/jobs')
      .then(setJobs)
      .catch((reason: Error) => setError(reason.message));
    // The pipeline is a summary; if it cannot be loaded the openings are still shown.
    apiGet<ApiDashboard>('/dashboard')
      .then((dashboard) => setResponsibility(dashboard.responsibility ?? null))
      .catch(() => setResponsibility(null));
  }, []);
  useEffect(load, [load]);

  if (error) return <ErrorPanel title="Job openings could not be loaded" message={error} onRetry={load} />;
  if (!jobs) return <LoadingPanel label="Loading job openings" />;

  return (
    <>
      {responsibility ? <HiringPipeline responsibility={responsibility} showLink={false} /> : null}
      <section className="cl-panel cl-section" aria-labelledby="openings-title">
        <div className="cl-section-head">
          <h2 id="openings-title">Job openings</h2>
          <div className="cl-form-actions">
            <Button
              variant={creating ? 'secondary' : 'primary'}
              aria-expanded={creating}
              aria-controls="new-job-form"
              onClick={() => setCreating((open) => !open)}
            >
              {creating ? 'Close form' : 'New opening'}
            </Button>
          </div>
        </div>
        {creating ? (
          <div id="new-job-form" className="cl-form-panel">
            <JobForm
              onCreated={() => {
                setCreating(false);
                load();
              }}
            />
          </div>
        ) : null}
        {jobs.length === 0 ? (
          <EmptyPanel title="No job openings">
            Create an opening to start hiring. Openings linked to approved recruitment demand show their plan here.
          </EmptyPanel>
        ) : (
          <div className="cl-table-wrap" role="region" aria-label="Job openings table" tabIndex={0}>
            <table className="cl-table">
              <caption className="cl-sr-only">Job openings and their seats</caption>
              <thead>
                <tr>
                  <th scope="col">Opening</th>
                  <th scope="col">Status</th>
                  <th scope="col">Seats</th>
                  <th scope="col">Filled</th>
                  <th scope="col">Offers out</th>
                  <th scope="col">Available</th>
                  <th scope="col">Applications</th>
                  <th scope="col">Workforce plan</th>
                  <th scope="col">
                    <span className="cl-sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {jobs.map((job) => {
                  const plan = job.recruitmentDemand?.workforcePlan;
                  return (
                    <tr key={job.id}>
                      <th scope="row">
                        <strong>{job.title}</strong>
                        <small>
                          {job.department?.name ?? 'No department'} · {job.location}
                        </small>
                      </th>
                      <td>
                        <span className={`cl-badge ${statusTone[job.status]}`}>{statusLabel[job.status]}</span>
                      </td>
                      <td>{job.capacity.approved}</td>
                      <td>{job.capacity.filled}</td>
                      <td>{job.capacity.reservedByOffers}</td>
                      <td>
                        <strong>{job.capacity.available}</strong>
                      </td>
                      <td>{job._count.applications}</td>
                      <td>{plan ? <Link href={`/app/decisions/plans/${plan.id}`}>{plan.name}</Link> : 'Not linked'}</td>
                      <td>
                        <JobStatusButton id={job.id} title={job.title} status={job.status} onChanged={load} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <CandidatesPanel />
    </>
  );
}
