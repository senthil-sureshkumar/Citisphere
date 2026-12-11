'use client';

import type { RoleName } from '../workspace/workspace-role';
import { useState } from 'react';
import { CircleHelp, Search, ShieldAlert, X } from 'lucide-react';

export function SupportPage({ role, persona }: { role: RoleName; persona: string }) {
  const [helpQuery, setHelpQuery] = useState('');
  const [selectedGuide, setSelectedGuide] = useState('Getting started');
  const [supportOpen, setSupportOpen] = useState(false);
  const guides = [
    {
      title: 'Getting started',
      copy: 'Learn your workspace in five minutes.',
      steps: [
        'Choose the workspace module you need from the left navigation.',
        'Use global search or press / to find pages and permitted records.',
        'Complete a workflow and confirm the resulting status in its API-backed activity or history view.',
      ],
    },
    {
      title: 'Roles and scope',
      copy: 'Understand permission-aware access.',
      steps: [
        'Employees can access only their own profile and self-service records.',
        'HR can operate the full employee lifecycle for the organization.',
        'Executives receive aggregated insight; department heads stay inside their assigned department.',
      ],
    },
    {
      title: 'HRM workflows',
      copy: 'Run employee lifecycle processes.',
      steps: [
        'Recruit candidates and move accepted hires into onboarding.',
        'Review attendance, leave and payroll controls from their operational queues.',
        'Use performance, learning, engagement and offboarding workspaces for the remaining lifecycle.',
      ],
    },
    {
      title: 'Privacy and analytics',
      copy: 'Understand responsible workforce insight.',
      steps: [
        'Sensitive pay and wellbeing information stays restricted by role.',
        'Executive analytics use aggregated signals instead of private review detail.',
        'Workforce insights show scoped evidence and do not make employment decisions automatically.',
      ],
    },
    {
      title: 'Payroll and compensation',
      copy: 'Validate inputs, exceptions and approvals.',
      steps: [
        'Open Payroll & Compensation and review the readiness controls.',
        'Resolve employee changes, attendance inputs and variable-pay approvals in order.',
        'Prepare the reconciliation report before routing the run to Finance.',
      ],
    },
    {
      title: 'Reports and exports',
      copy: 'Prepare role-aware reports and scoped exports.',
      steps: [
        'Open Reports or choose an export action from a connected module.',
        'Select the permitted fields, output type and delivery date.',
        'Confirm exported values match the selected scope and date range.',
      ],
    },
    {
      title: 'Employee self-service',
      copy: 'Manage profile, leave, pay and requests.',
      steps: [
        'Use My Profile to review employment details and privacy preferences.',
        'Use Leave to check balances, policy guidance and request status.',
        'Use Pay & Benefits for private payslips, benefits and tax documents.',
      ],
    },
    {
      title: 'Troubleshooting',
      copy: 'Resolve common workspace issues quickly.',
      steps: [
        'Use Refresh in the workspace header to reload the current view.',
        'If data appears stale, refresh the workspace and confirm the current organizational scope.',
        'Contact support with the page, task and expected result if the issue continues.',
      ],
    },
  ];
  const filteredGuides = guides.filter((guide) =>
    `${guide.title} ${guide.copy} ${guide.steps.join(' ')}`.toLowerCase().includes(helpQuery.trim().toLowerCase()),
  );
  const guide = guides.find((item) => item.title === selectedGuide) || guides[0];
  return (
    <section className="page-surface narrow-page help-center">
      <div className="page-title">
        <div>
          <p className="panel-kicker">Help center</p>
          <h2>How can we help?</h2>
          <p>Search practical guidance, follow a walkthrough or review the available support channel.</p>
        </div>
        <button className="button small" onClick={() => setSupportOpen(true)}>
          Support information
        </button>
      </div>
      <div className="help-hero">
        <Search size={18} />
        <input
          aria-label="Search help"
          value={helpQuery}
          onChange={(event) => setHelpQuery(event.target.value)}
          placeholder="Search guides, features and common questions"
        />
      </div>
      {filteredGuides.length ? (
        <div className="help-layout">
          <div className="help-grid">
            {filteredGuides.map((item) => (
              <button
                key={item.title}
                className={selectedGuide === item.title ? 'active' : ''}
                onClick={() => setSelectedGuide(item.title)}
              >
                <span>
                  <CircleHelp size={22} />
                </span>
                <h3>{item.title}</h3>
                <p>{item.copy}</p>
                <i>{selectedGuide === item.title ? 'Reading now' : 'Read guide →'}</i>
              </button>
            ))}
          </div>
          <article className="help-guide">
            <div>
              <p className="panel-kicker">Step-by-step guide</p>
              <h3>{guide.title}</h3>
              <p>{guide.copy}</p>
            </div>
            <ol>
              {guide.steps.map((step, index) => (
                <li key={step}>
                  <span>{index + 1}</span>
                  <p>{step}</p>
                </li>
              ))}
            </ol>
            <footer>
              <ShieldAlert size={17} />
              <span>
                This guide is tailored to your {role}
                {role === 'Executive' ? ` · ${persona}` : ''} access.
              </span>
            </footer>
          </article>
        </div>
      ) : (
        <div className="connected-empty">
          <Search size={24} />
          <b>No matching guides</b>
          <span>Try “payroll”, “roles”, “privacy” or “getting started”.</span>
        </div>
      )}
      {supportOpen && (
        <div className="support-dialog" role="dialog" aria-modal="true" aria-labelledby="support-title">
          <header>
            <div>
              <p className="panel-kicker">CitiSphere support</p>
              <h3 id="support-title">Support information</h3>
            </div>
            <button aria-label="Close support form" onClick={() => setSupportOpen(false)}>
              <X size={18} />
            </button>
          </header>
          <div className="support-success">
            <CircleHelp size={24} />
            <h4>Support delivery is not configured</h4>
            <p>
              This local build does not send support requests. Contact the project maintainer directly and include the
              page, task and result you expected.
            </p>
            <button className="button small" onClick={() => setSupportOpen(false)}>
              Close
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
