'use client';

import { useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import {
  AppButton,
  ErrorState,
  FeedbackSurface,
  LoadingState,
  PageHeader,
  SearchField,
  Select,
  StatCard,
  Tabs,
  formatStatus,
} from '../../ui-foundation';
import { CandidatesTable } from './candidates-table';
import { HireDialog } from './hire-dialog';
import { OpeningsTable } from './openings-table';
import { PipelineBoard } from './pipeline-board';
import type { Application, Job } from './types';
import { useRecruitment } from './use-recruitment';
import './recruitment.css';

type View = 'pipeline' | 'openings' | 'candidates';

export function RecruitmentPage() {
  const data = useRecruitment();
  const [view, setView] = useState<View>('pipeline');
  const [jobFilter, setJobFilter] = useState('');
  const [query, setQuery] = useState('');
  const [hiring, setHiring] = useState<Application | null>(null);
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    return data.applications.filter(
      (application) =>
        (!jobFilter || application.jobOpening.id === jobFilter) &&
        (!term ||
          `${application.candidate.firstName} ${application.candidate.lastName} ${application.candidate.email} ${application.jobOpening.title}`
            .toLowerCase()
            .includes(term)),
    );
  }, [data.applications, jobFilter, query]);

  const stats = useMemo(
    () => ({
      openRoles: data.jobs.filter((job) => job.status === 'OPEN').length,
      active: data.applications.filter((a) => !['HIRED', 'REJECTED'].includes(a.stage)).length,
      interviews: data.applications.filter((a) => a.stage === 'INTERVIEW').length,
      offers: data.applications.filter((a) => a.stage === 'OFFER').length,
    }),
    [data.jobs, data.applications],
  );

  async function move(application: Application, stage: string) {
    try {
      await data.move(application.id, stage);
      setNotice({ tone: 'success', text: `${application.candidate.firstName} moved to ${formatStatus(stage)}.` });
    } catch (failure) {
      setNotice({
        tone: 'error',
        text: failure instanceof Error ? failure.message : 'Unable to update candidate stage',
      });
    }
  }

  if (data.loading && !data.jobs.length && !data.applications.length)
    return <LoadingState title="Loading recruitment" />;
  if (data.error && !data.jobs.length && !data.applications.length)
    return (
      <ErrorState
        title="Recruitment could not be loaded"
        description={data.error}
        action={<AppButton onClick={() => void data.reload()}>Try again</AppButton>}
      />
    );
  return (
    <section className="page-surface recruitment-page">
      <PageHeader
        eyebrow="Connected talent acquisition"
        title="Recruitment"
        description="Move candidates from application to a real employee record, secure invitation and onboarding plan."
        action={
          <AppButton variant="secondary" onClick={() => void data.reload()}>
            <RefreshCw size={16} /> Refresh
          </AppButton>
        }
      />
      <FeedbackSurface message={notice?.text} tone={notice?.tone} />
      <div className="ui-stat-grid">
        <StatCard label="Open roles" value={stats.openRoles} note="Approved requisitions" />
        <StatCard label="Active candidates" value={stats.active} note="Across the pipeline" />
        <StatCard label="Interviews" value={stats.interviews} note="Ready for review" tone="info" />
        <StatCard label="Offers" value={stats.offers} note="Ready to convert" tone="success" />
      </div>
      <div className="recruitment-toolbar">
        <Tabs
          label="Recruitment views"
          value={view}
          onChange={setView}
          tabs={[
            { value: 'pipeline', label: 'Pipeline', count: stats.active },
            { value: 'openings', label: 'Openings', count: data.jobs.length },
            { value: 'candidates', label: 'All candidates', count: data.applications.length },
          ]}
        />
        {view !== 'openings' && (
          <div className="recruitment-filters">
            <SearchField
              aria-label="Search candidates"
              placeholder="Search candidate or role"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <Select aria-label="Filter by role" value={jobFilter} onChange={(e) => setJobFilter(e.target.value)}>
              <option value="">All roles</option>
              {data.jobs.map((job) => (
                <option key={job.id} value={job.id}>
                  {job.title}
                </option>
              ))}
            </Select>
          </div>
        )}
      </div>
      {view === 'pipeline' && <PipelineBoard applications={visible} onMove={move} onHire={setHiring} />}
      {view === 'openings' && (
        <OpeningsTable
          jobs={data.jobs}
          onOpen={(job: Job) => {
            setJobFilter(job.id);
            setView('pipeline');
          }}
        />
      )}
      {view === 'candidates' && <CandidatesTable applications={visible} />}
      <HireDialog
        application={hiring}
        departments={data.departments}
        people={data.people}
        templates={data.templates}
        onClose={() => setHiring(null)}
        onHire={async (application, fields) => {
          const result = await data.hire(application.id, fields);
          setHiring(null);
          setNotice({
            tone: 'success',
            text: `${result.employee.firstName} ${result.employee.lastName} is now ${result.employee.employeeNumber}. An activation email was queued for ${result.invitation.email}.`,
          });
        }}
      />
    </section>
  );
}
