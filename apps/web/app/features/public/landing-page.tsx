'use client';

import { useState } from 'react';
import { Building2, Check, History, LockKeyhole, ShieldCheck, Sparkles, UsersRound } from 'lucide-react';
import { Logo } from './logo';
import { modules } from './modules';
import { ProductPreview } from './product-preview';
import { PricingSection } from './pricing-section';
import type { BillingPeriod, PlanName } from './plans';
import { RequestAccessDialog } from './request-access-dialog';
import './public-site.css';
import './landing-v2.css';

export function LandingPage({ onLogin }: { onLogin: () => void }) {
  const [request, setRequest] = useState<{ plan?: PlanName; period?: BillingPeriod } | null>(null);
  return (
    <main>
      <nav className="site-nav">
        <Logo />
        <div className="nav-links">
          <a href="#solution">Solution</a>
          <a href="#platform">Platform</a>
          <a href="#pricing">Pricing</a>
          <a href="#security">Security</a>
        </div>
        <div className="nav-actions">
          <button className="link-button" onClick={onLogin}>
            Sign In
          </button>
          <button type="button" className="button small" onClick={() => setRequest({})}>
            Request access
          </button>
        </div>
      </nav>
      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">Connected people operations</p>
          <h1>
            Operate today.
            <br />
            Plan tomorrow.
          </h1>
          <p className="lead">
            CitiSphere turns operational HR data into explainable workforce intelligence and human-controlled workforce
            planning.
          </p>
          <div className="hero-actions">
            <button className="button" type="button" onClick={() => setRequest({})}>
              Request access <span>→</span>
            </button>
            <button className="ghost-button hero-signin" type="button" onClick={onLogin}>
              Sign In
            </button>
            <a className="ghost-button" href="#platform">
              Explore Platform <span>↓</span>
            </a>
          </div>
          <div className="trust-row">
            <span>● Privacy-first</span>
            <span>● Role-aware</span>
            <span>● Actionable insight</span>
          </div>
        </div>
        <ProductPreview onOpen={onLogin} />
      </section>
      <div className="proof" aria-label="CitiSphere product principles">
        <span>Privacy-first architecture</span>
        <span>Role-based access</span>
        <span>Current workforce data</span>
        <span>Auditable decisions</span>
        <span>Built for accountable use</span>
      </div>
      <section className="section product-pillars" aria-labelledby="product-pillars-title">
        <header className="public-section-heading">
          <p className="eyebrow">One connected workforce system</p>
          <h2 id="product-pillars-title">Operate, understand and plan from the same trusted record.</h2>
          <p className="section-lead">
            Daily people operations become governed evidence for better workforce decisions—without automated employment
            decisions.
          </p>
        </header>
        <div className="product-pillar-grid">
          <article>
            <span>
              <UsersRound size={20} />
            </span>
            <small>01 · Operate workforce</small>
            <h3>Keep people operations connected.</h3>
            <p>Manage employee records, time, leave, performance, learning and lifecycle work in one place.</p>
          </article>
          <article>
            <span>
              <Sparkles size={20} />
            </span>
            <small>02 · Understand workforce</small>
            <h3>See evidence, not opaque scores.</h3>
            <p>Use scope-aware metrics and explainable conditions grounded in real operational records.</p>
          </article>
          <article>
            <span>
              <Building2 size={20} />
            </span>
            <small>03 · Plan workforce</small>
            <h3>Keep people in control of decisions.</h3>
            <p>Model scenarios, govern plans and connect approved demand to a human-led hiring workflow.</p>
          </article>
        </div>
      </section>
      <section id="solution" className="section lifecycle-story">
        <div>
          <p className="eyebrow">The complete employee lifecycle</p>
          <h2>Every people moment, connected.</h2>
          <p className="section-lead">Operational HRM and workforce intelligence share one trusted foundation.</p>
        </div>
        <div className="lifecycle-track">
          {[
            ['Recruit', 'Controlled hiring workflow'],
            ['Onboard', 'Coordinated first steps'],
            ['Manage', 'Governed employee records'],
            ['Develop', 'Goals and review history'],
            ['Reward', 'Payroll operations'],
            ['Understand', 'Scoped workforce evidence'],
            ['Plan', 'Scenarios and workforce plans'],
            ['Transition', 'Auditable lifecycle changes'],
          ].map(([name, value], index) => (
            <article key={name}>
              <span>{String(index + 1).padStart(2, '0')}</span>
              <b>{name}</b>
              <small>{value}</small>
            </article>
          ))}
        </div>
      </section>
      <section id="platform" className="section platform">
        <header className="platform-heading">
          <div>
            <p className="eyebrow">One connected platform</p>
            <h2>Connect records, workflows and reports.</h2>
          </div>
          <p className="section-lead">
            Each module works from the same governed employee record, so HR teams spend less time reconciling systems
            and leaders receive information within their assigned scope.
          </p>
        </header>
        <div className="module-grid expanded-modules">
          {modules.map(({ name, copy, features, tone, icon: Icon }, i) => (
            <article key={name} className="module-card">
              <div className="module-card-head">
                <span className={`module-icon ${tone}`}>
                  <Icon size={20} />
                </span>
                <small>{String(i + 1).padStart(2, '0')}</small>
              </div>
              <h3>{name}</h3>
              <p>{copy}</p>
              <ul>
                {features.map((feature) => (
                  <li key={feature}>
                    <Check size={14} />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>
              <button onClick={onLogin} aria-label={`Open workspace: ${name} (sign in required)`}>
                Open workspace <span aria-hidden="true">→</span>
              </button>
            </article>
          ))}
        </div>
      </section>
      <section className="section intelligence-highlight" aria-labelledby="intelligence-highlight-title">
        <div>
          <p className="eyebrow">Workforce Intelligence</p>
          <h2 id="intelligence-highlight-title">Every condition stays connected to its evidence.</h2>
          <p className="section-lead">
            Move from current workforce state to an explainable condition, a governed plan and an explicit human
            decision without losing source context.
          </p>
          <button className="secondary-action" type="button" onClick={onLogin}>
            Explore your workspace <span aria-hidden="true">→</span>
          </button>
        </div>
        <div className="intelligence-steps" aria-label="Workforce decision flow">
          {[
            ['Measure', 'Current workforce, time, leave and performance signals'],
            ['Explain', 'Visible rule, scope, period and supporting evidence'],
            ['Decide', 'Human-controlled scenarios, plans and approvals'],
          ].map(([title, description], index) => (
            <article key={title}>
              <span>{String(index + 1).padStart(2, '0')}</span>
              <div>
                <b>{title}</b>
                <small>{description}</small>
              </div>
            </article>
          ))}
        </div>
      </section>
      <section className="section workspace-roles" aria-labelledby="workspace-roles-title">
        <header className="public-section-heading">
          <p className="eyebrow">The right context for every role</p>
          <h2 id="workspace-roles-title">Personal work stays personal. Decisions stay in scope.</h2>
        </header>
        <div>
          <article>
            <small>Employee</small>
            <b>My Workspace</b>
            <p>Personal time, leave, goals, learning, pay and requests.</p>
          </article>
          <article>
            <small>HR</small>
            <b>HR Workspace</b>
            <p>Organization operations, talent, intelligence, planning and administration.</p>
          </article>
          <article>
            <small>Executive</small>
            <b>Executive Workspace</b>
            <p>Organization or department-scoped evidence, plans and decisions.</p>
          </article>
        </div>
      </section>
      <section id="security" className="section security">
        <div>
          <p className="eyebrow">Trust by design</p>
          <h2>People data deserves more than a checkbox.</h2>
          <p>Clear permissions, visible audit trails and privacy-aware analytics are built into every decision.</p>
        </div>
        <div className="security-points">
          <article>
            <span>
              <LockKeyhole size={22} />
            </span>
            <b>Role-based access</b>
            <p>Every person sees only what their role and organizational scope allow.</p>
          </article>
          <article>
            <span>
              <History size={22} />
            </span>
            <b>Auditable actions</b>
            <p>Critical decisions remain traceable and accountable.</p>
          </article>
          <article>
            <span>
              <ShieldCheck size={22} />
            </span>
            <b>Privacy-aware insight</b>
            <p>Aggregate signals protect individual confidentiality.</p>
          </article>
        </div>
      </section>
      <PricingSection onRequestAccess={(plan, period) => setRequest({ plan, period })} />
      <section className="section final-public-cta">
        <div>
          <p className="eyebrow">Ready for a controlled evaluation?</p>
          <h2>Bring operations, intelligence and planning into one workforce system.</h2>
          <p>No payment is taken online. CitiSphere administration provisions approved evaluation workspaces.</p>
        </div>
        <button type="button" className="button" onClick={() => setRequest({})}>
          Request access <span aria-hidden="true">→</span>
        </button>
      </section>
      <RequestAccessDialog
        open={request !== null}
        plan={request?.plan}
        period={request?.period}
        onClose={() => setRequest(null)}
      />
      <footer>
        <Logo />
        <p>Workforce intelligence for better decisions.</p>
        <span>© 2026 CitiSphere</span>
      </footer>
    </main>
  );
}
