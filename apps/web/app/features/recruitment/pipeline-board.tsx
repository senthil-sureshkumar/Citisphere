'use client';

import { Check, UserRoundCheck } from 'lucide-react';
import { AppButton, Avatar, EmptyState, Select, formatStatus } from '../../ui-foundation';
import { STAGES, type Application } from './types';

export function PipelineBoard({
  applications,
  onMove,
  onHire,
}: {
  applications: Application[];
  onMove: (application: Application, stage: string) => void;
  onHire: (application: Application) => void;
}) {
  if (!applications.length)
    return <EmptyState title="No candidates here" description="Candidates appear as applications arrive." compact />;
  return (
    <div className="pipeline-board" role="region" aria-label="Candidate pipeline" tabIndex={0}>
      {STAGES.map((stage) => {
        const items = applications.filter((application) => application.stage === stage);
        return (
          <section key={stage} className={`pipeline-column stage-${stage.toLowerCase()}`}>
            <header>
              <b>{formatStatus(stage)}</b>
              <span>{items.length}</span>
            </header>
            <div className="pipeline-cards">
              {items.map((application) => {
                const name = `${application.candidate.firstName} ${application.candidate.lastName}`;
                return (
                  <article key={application.id}>
                    <div className="pipeline-person">
                      <Avatar name={name} size="small" />
                      <div>
                        <strong>{name}</strong>
                        <small>{application.jobOpening.title}</small>
                        <em>{application.candidate.source}</em>
                      </div>
                    </div>
                    {application.stage === 'OFFER' ? (
                      <AppButton onClick={() => onHire(application)}>
                        <UserRoundCheck size={15} /> Hire
                      </AppButton>
                    ) : application.stage === 'HIRED' ? (
                      <span className="pipeline-hired">
                        <Check size={14} /> Employee
                      </span>
                    ) : (
                      <Select
                        aria-label={`Move ${name}`}
                        value={application.stage}
                        onChange={(event) => onMove(application, event.target.value)}
                      >
                        {STAGES.map((value) => (
                          <option key={value} value={value}>
                            {formatStatus(value)}
                          </option>
                        ))}
                      </Select>
                    )}
                  </article>
                );
              })}
              {!items.length && <p className="pipeline-empty">No candidates</p>}
            </div>
          </section>
        );
      })}
    </div>
  );
}
