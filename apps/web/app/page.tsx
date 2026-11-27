'use client';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  Award,
  Building2,
  Check,
  CheckCircle2,
  Clock3,
  Eye,
  EyeOff,
  HeartPulse,
  History,
  LockKeyhole,
  Mail,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserPlus,
  UserSearch,
  UsersRound,
  WalletCards,
} from 'lucide-react';
import {
  ApiRequestError,
  ApiSession,
  MfaChallenge,
  apiActivate,
  apiInvitation,
  apiLogin,
  apiRequest,
  apiResendLoginOtp,
  apiResetPassword,
  apiVerifyMfa,
  restoreSession,
  storeSession,
} from './api';
import { takeReturnTo } from './ledger/return-to';
import { maskEmail, OtpVerification, type OtpUiStatus } from './otp-verification';
import { PasswordResetFlow } from './password-reset-flow';
import { tenantColor } from './brand-color';

const AccessibleWorkspace = dynamic(() => import('./workspace'), {
  loading: () => (
    <main className="workspace-loading">
      <span>Loading your workspace…</span>
    </main>
  ),
});
const modules = [
  {
    name: 'People',
    copy: 'Maintain one governed record for every employee and employment change.',
    features: ['Profiles and job history', 'Teams, roles and documents', 'Scoped employee directory'],
    tone: 'blue',
    icon: UsersRound,
  },
  {
    name: 'Recruitment',
    copy: 'Move approved positions and applicants through a consistent hiring process.',
    features: ['Job openings and applicants', 'Interview-stage tracking', 'Offer-to-hire conversion'],
    tone: 'orange',
    icon: UserSearch,
  },
  {
    name: 'Onboarding',
    copy: 'Coordinate a new hire’s tasks, access and first-day milestones.',
    features: ['Reusable task templates', 'Owners and due dates', 'Progress and exceptions'],
    tone: 'green',
    icon: UserPlus,
  },
  {
    name: 'Attendance & Leave',
    copy: 'Keep working time, leave balances and approval decisions connected.',
    features: ['Check-in and attendance history', 'Leave requests and balances', 'Manager and HR approvals'],
    tone: 'blue',
    icon: Clock3,
  },
  {
    name: 'Payroll',
    copy: 'Prepare accurate pay inputs while separating preparation and approval duties.',
    features: ['Readiness and exception checks', 'Compensation records', 'Private employee payslips'],
    tone: 'orange',
    icon: WalletCards,
  },
  {
    name: 'Performance',
    copy: 'Turn goals, feedback and review cycles into an ongoing development record.',
    features: ['Goals and progress', 'Review cycles and feedback', 'Learning connections'],
    tone: 'green',
    icon: Award,
  },
  {
    name: 'Engagement',
    copy: 'Collect responsible employee feedback and act on meaningful team signals.',
    features: ['Pulse surveys', 'Privacy thresholds', 'Scoped engagement trends'],
    tone: 'blue',
    icon: HeartPulse,
  },
  {
    name: 'Workforce Intelligence',
    copy: 'Give leaders timely reporting that respects organization and department scope.',
    features: ['Workforce summaries', 'Role-aware reporting', 'Auditable exports'],
    tone: 'orange',
    icon: Sparkles,
  },
];
function Logo() {
  return (
    <span className="brand">
      <i className="brand-mark" aria-hidden="true" />
      <b>
        Citi<span>Sphere</span>
      </b>
    </span>
  );
}
function ProductPreview({ onOpen }: { onOpen: () => void }) {
  return (
    <div className="product-preview product-story" aria-label="CitiSphere product workflow">
      <div className="preview-canvas">
        <header>
          <div>
            <small>One governed workforce record</small>
            <b>From daily HR work to human decisions</b>
          </div>
          <span>
            <ShieldCheck size={15} /> Scope-aware by design
          </span>
        </header>
        <section className="preview-activity">
          {[
            ['Manage', 'Employee records and operational workflows'],
            ['Understand', 'Real workforce metrics and explainable evidence'],
            ['Plan', 'Scenarios, workforce plans and controlled recruitment demand'],
          ].map(([title, description], index) => (
            <span key={title}>
              <i className={['blue', 'green', 'orange'][index]} />
              <b>{title}</b>
              <small>{description}</small>
            </span>
          ))}
        </section>
        <section className="preview-insight">
          <div>
            <small>Designed for accountable decisions</small>
            <b>Evidence stays attached to the workflow</b>
            <p>CitiSphere presents persisted records and scoped calculations without automated employment decisions.</p>
            <button type="button" onClick={onOpen}>
              Sign in to your workspace →
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
function Marketing({ onLogin }: { onLogin: () => void }) {
  const [billingPeriod, setBillingPeriod] = useState<'Monthly' | '6 Months' | 'Yearly'>('Monthly');
  const accessRequestEmail = process.env.NEXT_PUBLIC_ACCESS_REQUEST_EMAIL || 'contact@citisphere.local';
  const plans = [
    {
      name: 'Team',
      people: 'Up to 25',
      prices: { Monthly: '₹499', '6 Months': '₹2,699', Yearly: '₹4,999' },
      copy: 'Core workforce management for small teams.',
      features: ['Employee profiles and directory', 'Organization structure', 'Leave management', 'Core reports'],
    },
    {
      name: 'Starter',
      people: 'Up to 75',
      prices: { Monthly: '₹999', '6 Months': '₹5,499', Yearly: '₹9,999' },
      copy: 'Connected people operations for growing organizations.',
      features: ['Everything in Team', 'Goals and performance', 'Learning and engagement', 'Workforce analytics'],
    },
    {
      name: 'Professional',
      people: 'Up to 500',
      prices: { Monthly: '₹2,499', '6 Months': '₹13,499', Yearly: '₹24,999' },
      copy: 'Workforce intelligence and governed planning for established teams.',
      features: [
        'Everything in Starter',
        'Executive workspace',
        'Explainable workforce insights',
        'Scenarios and workforce plans',
      ],
    },
    {
      name: 'Enterprise',
      people: '500+ employees',
      prices: { Monthly: 'Custom', '6 Months': 'Custom', Yearly: 'Contact Sales' },
      copy: 'Configuration and controls for complex organizations.',
      features: [
        'Everything in Professional',
        'Organization and department scope',
        'Extended auditability',
        'Assisted organization setup',
      ],
    },
  ] as const;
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
            <button className="button" onClick={onLogin}>
              Sign In <span>→</span>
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
          <h2>
            Every people moment,
            <br />
            connected.
          </h2>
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
      <section id="pricing" className="section public-pricing">
        <header className="platform-heading">
          <div>
            <p className="eyebrow">Plans built around how teams grow</p>
            <h2>Core HR for everyone. Intelligence when you need it.</h2>
          </div>
          <p className="section-lead">
            Start with a governed people foundation and add deeper workforce intelligence, planning and scope controls
            as your organization grows.
          </p>
        </header>
        <div className="billing-toggle" aria-label="Billing period">
          {(['Monthly', '6 Months', 'Yearly'] as const).map((period) => (
            <button
              key={period}
              type="button"
              className={billingPeriod === period ? 'active' : ''}
              onClick={() => setBillingPeriod(period)}
            >
              {period}
              {period === 'Yearly' && <span>Best value</span>}
            </button>
          ))}
        </div>
        <div className="pricing-grid four-plans landing-pricing-grid">
          {plans.map((plan) => (
            <article key={plan.name} className={plan.name === 'Professional' ? 'featured' : ''}>
              {plan.name === 'Professional' && <em>Most popular</em>}
              <span className="plan-icon">
                <Building2 size={21} />
              </span>
              <h3>{plan.name}</h3>
              <small className="plan-people">{plan.people}</small>
              <p>{plan.copy}</p>
              <strong>
                {plan.prices[billingPeriod]}
                {plan.name !== 'Enterprise' && <small> total</small>}
              </strong>
              <span className="plan-period">{billingPeriod} billing</span>
              <ul>
                {plan.features.map((feature) => (
                  <li key={feature}>
                    <Check size={15} /> {feature}
                  </li>
                ))}
              </ul>
              <a
                className="button"
                href={`mailto:${accessRequestEmail}?subject=${encodeURIComponent(`CitiSphere ${plan.name} access request`)}&body=${encodeURIComponent(`I am interested in the ${plan.name} package with ${billingPeriod.toLowerCase()} billing. Please contact me about a controlled CitiSphere evaluation workspace.`)}`}
              >
                Request access
              </a>
            </article>
          ))}
        </div>
        <p className="pricing-access-note">
          Selecting a plan sends an access request; no payment is taken here. CitiSphere administration provisions
          approved evaluation workspaces and invites the initial organization administrator.
        </p>
      </section>
      <section className="section final-public-cta">
        <div>
          <p className="eyebrow">Ready for a controlled evaluation?</p>
          <h2>Bring operations, intelligence and planning into one workforce system.</h2>
          <p>No payment is taken online. CitiSphere administration provisions approved evaluation workspaces.</p>
        </div>
        <a
          href={`mailto:${accessRequestEmail}?subject=${encodeURIComponent('CitiSphere controlled access request')}`}
          className="button"
        >
          Request access <span aria-hidden="true">→</span>
        </a>
      </section>
      <footer>
        <Logo />
        <p>Workforce intelligence for better decisions.</p>
        <span>© 2026 CitiSphere</span>
      </footer>
    </main>
  );
}
function Login({
  onBack,
  onEnter,
  onPlatform,
}: {
  onBack: () => void;
  onEnter: (role: string, persona: string, session: ApiSession) => void;
  onPlatform: () => void;
}) {
  const [organizationSlug, setOrganizationSlug] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [challenge, setChallenge] = useState<MfaChallenge | null>(null);
  const [otpStatus, setOtpStatus] = useState<OtpUiStatus>('IDLE');
  const [otpAttempts, setOtpAttempts] = useState(0);
  const [recovering, setRecovering] = useState(false);
  useEffect(() => {
    const saved = window.localStorage.getItem('citisphere-remembered-email');
    const savedOrganization = window.localStorage.getItem('citisphere-organization-slug');
    if (saved || savedOrganization) {
      const timer = window.setTimeout(() => {
        if (saved) setEmail(saved);
        if (savedOrganization) setOrganizationSlug(savedOrganization);
      }, 0);
      return () => window.clearTimeout(timer);
    }
  }, []);
  function enterSession(session: ApiSession, normalized: string) {
    const assignment =
      session.user.assignments.find((item) => item.role === 'HR') ??
      session.user.assignments.find((item) => item.role === 'EXECUTIVE') ??
      session.user.assignments[0];
    const nextRole = assignment?.role === 'HR' ? 'HR' : assignment?.role === 'EXECUTIVE' ? 'Executive' : 'Employee';
    const nextPersona =
      assignment?.executivePosition === 'DEPARTMENT_HEAD'
        ? 'Department Head'
        : (assignment?.executivePosition ?? 'CEO');
    if (remember) window.localStorage.setItem('citisphere-remembered-email', normalized);
    else window.localStorage.removeItem('citisphere-remembered-email');
    window.localStorage.setItem('citisphere-organization-slug', organizationSlug.trim().toLowerCase());
    storeSession(session, remember);
    onEnter(nextRole, nextPersona, session);
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    const normalized = email.trim().toLowerCase();
    setLoading(true);
    setMessage('');
    try {
      const result = await apiLogin(normalized, password, organizationSlug.trim().toLowerCase());
      if ('mfaRequired' in result) {
        setChallenge(result);
        setOtpStatus('CODE_SENT');
        setOtpAttempts(0);
        setMessage('A six-digit verification code was sent to your work email.');
        setLoading(false);
        return;
      }
      enterSession(result, normalized);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to connect to CitiSphere.');
      setLoading(false);
    }
  }

  async function verifyLoginOtp(code: string) {
    if (!challenge) return;
    setLoading(true);
    setOtpStatus('VERIFYING');
    setMessage('');
    try {
      enterSession(await apiVerifyMfa(challenge.challengeToken, code), email.trim().toLowerCase());
    } catch (error) {
      const nextAttempts = otpAttempts + 1;
      setOtpAttempts(nextAttempts);
      setOtpStatus(nextAttempts >= 5 ? 'ATTEMPTS_EXHAUSTED' : 'INVALID');
      setMessage(
        nextAttempts >= 5
          ? 'This code can no longer be used. Request a new code to continue.'
          : error instanceof Error
            ? error.message
            : 'The verification code is invalid or expired.',
      );
      setLoading(false);
    }
  }

  async function resendLoginOtp() {
    if (!challenge) return;
    setOtpStatus('SENDING');
    setMessage('');
    try {
      const result = await apiResendLoginOtp(challenge.challengeToken);
      setChallenge(result);
      setOtpAttempts(0);
      setOtpStatus('CODE_SENT');
      setMessage('A new verification code was sent. The previous code is no longer valid.');
    } catch (error) {
      if (error instanceof ApiRequestError && error.retryAfterSeconds) {
        setChallenge({
          ...challenge,
          resendAvailableAt: new Date(Date.now() + error.retryAfterSeconds * 1_000).toISOString(),
        });
        setOtpStatus('COOLDOWN');
      } else setOtpStatus('ERROR');
      setMessage(error instanceof Error ? error.message : 'Unable to resend the verification code.');
    }
  }

  if (recovering)
    return (
      <main className="login-view signin-view">
        <section className="login-story signin-story">
          <Logo />
          <div>
            <p className="eyebrow">Secure recovery</p>
            <h1>
              Recover access.
              <br />
              Keep your account protected.
            </h1>
            <p>A purpose-bound verification code confirms identity before a password can be changed.</p>
          </div>
        </section>
        <section className="login-panel auth-login">
          <PasswordResetFlow
            initialOrganizationSlug={organizationSlug}
            initialEmail={email}
            onBack={() => {
              setRecovering(false);
              setMessage('');
            }}
          />
        </section>
      </main>
    );

  if (challenge)
    return (
      <main className="login-view signin-view">
        <button
          className="back-home"
          onClick={() => {
            setChallenge(null);
            setOtpStatus('IDLE');
            setOtpAttempts(0);
            setMessage('');
          }}
        >
          ← Back to login
        </button>
        <section className="login-story signin-story">
          <Logo />
          <div>
            <p className="eyebrow">Two-step verification</p>
            <h1>
              One more step.
              <br />
              Confirm it’s you.
            </h1>
            <p>A short-lived code protects your workspace even when a password is exposed.</p>
          </div>
        </section>
        <section className="login-panel auth-login">
          <div>
            <div className="login-panel-mark">
              <span>
                <ShieldCheck size={20} />
              </span>
              <div>
                <b>Two-step verification</b>
                <small>{maskEmail(email)}</small>
              </div>
            </div>
            <OtpVerification
              description={`We sent a six-digit code to ${maskEmail(email)}. It expires after ten minutes.`}
              status={otpStatus}
              message={message}
              expiresAt={challenge.expiresAt}
              resendAvailableAt={challenge.resendAvailableAt}
              resetKey={challenge.challengeToken}
              verifyLabel="Verify and enter workspace"
              onVerify={verifyLoginOtp}
              onResend={resendLoginOtp}
            />
          </div>
        </section>
      </main>
    );
  return (
    <main className="login-view signin-view">
      <button className="back-home" onClick={onBack}>
        ← Back to homepage
      </button>
      <section className="login-story signin-story">
        <Logo />
        <div>
          <p className="eyebrow">One secure people platform</p>
          <h1>
            Welcome back.
            <br />
            Your workspace is ready.
          </h1>
          <p>Continue to the exact employee, HR or leadership scope assigned to your account.</p>
        </div>
        <div className="login-value-card">
          <span>
            <ShieldCheck size={22} />
          </span>
          <div>
            <b>Protected by role and scope</b>
            <p>Personal records stay private. Organization data follows your assigned permissions.</p>
          </div>
          {[
            ['Workforce signals', 'Live'],
            ['Audit trail', 'Enabled'],
            ['Data scope', 'Verified'],
          ].map(([label, value]) => (
            <article key={label}>
              <small>{label}</small>
              <strong>{value}</strong>
            </article>
          ))}
        </div>
      </section>
      <section className="login-panel auth-login standard-login-panel">
        <div>
          <div className="login-panel-mark">
            <span>
              <LockKeyhole size={20} />
            </span>
            <div>
              <b>Secure access</b>
              <small>Invite-only company workspace</small>
            </div>
          </div>
          <p className="eyebrow">Welcome back</p>
          <h2>Log in to CitiSphere</h2>
          <p className="login-help">Enter the company code included in your invitation and your work account.</p>
          <form onSubmit={submit}>
            <label htmlFor="company-code">Company code</label>
            <div className="form-field">
              <Building2 size={18} />
              <input
                id="company-code"
                value={organizationSlug}
                onChange={(event) => setOrganizationSlug(event.target.value)}
                placeholder="company-name"
                required
              />
            </div>
            <label htmlFor="work-email">Work email</label>
            <div className="form-field">
              <Mail size={18} />
              <input
                id="work-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="name@company.com"
                required
              />
            </div>
            <div className="password-label">
              <label htmlFor="work-password">Password</label>
              <button type="button" onClick={() => setRecovering(true)}>
                Forgot password?
              </button>
            </div>
            <div className="form-field">
              <LockKeyhole size={18} />
              <input
                id="work-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
              <button
                type="button"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((value) => !value)}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
            <label className="remember-row">
              <input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} />{' '}
              Remember my work email on this device
            </label>
            {message && (
              <div className="auth-message" role="status" aria-live="polite">
                {message}
              </div>
            )}
            <button className="button sign-in" disabled={loading}>
              {loading ? 'Signing in…' : 'Sign in →'}
            </button>
          </form>
          <button className="platform-admin-entry" onClick={onPlatform}>
            CitiSphere platform administration
          </button>
        </div>
      </section>
    </main>
  );
}
function AccountAccessPage({
  mode,
  token,
  onLogin,
}: {
  mode: 'activate' | 'reset';
  token: string;
  onLogin: () => void;
}) {
  const [info, setInfo] = useState<{
    email: string;
    firstName: string;
    organization: { name: string; primaryColor: string };
  } | null>(null);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [message, setMessage] = useState('');
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (mode === 'activate')
        apiInvitation(token)
          .then((data) => setInfo(data))
          .catch((error) => setMessage(error instanceof Error ? error.message : 'Invitation is unavailable'))
          .finally(() => setLoading(false));
      else setLoading(false);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [mode, token]);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (password !== confirm) {
      setMessage('Passwords do not match.');
      return;
    }
    setLoading(true);
    setMessage('');
    try {
      if (mode === 'activate') await apiActivate(token, password);
      else await apiResetPassword(token, password);
      setDone(true);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to update the account.');
    } finally {
      setLoading(false);
    }
  }
  return (
    <main className="account-access-page">
      <button className="back-home" onClick={onLogin}>
        ← Back to login
      </button>
      <section className="account-access-card">
        <Logo />
        <span className="access-icon">
          <ShieldCheck size={25} />
        </span>
        {done ? (
          <>
            <p className="eyebrow">Account secured</p>
            <h1>{mode === 'activate' ? 'Welcome to CitiSphere.' : 'Password updated.'}</h1>
            <p>Your account is ready. Continue with your company code and work email.</p>
            <button className="button" onClick={onLogin}>
              Continue to login →
            </button>
          </>
        ) : (
          <>
            <p className="eyebrow">{mode === 'activate' ? 'Secure account activation' : 'Account recovery'}</p>
            <h1>
              {loading
                ? 'Checking your link…'
                : mode === 'activate'
                  ? `Welcome${info?.firstName ? `, ${info.firstName}` : ''}.`
                  : 'Create a new password.'}
            </h1>
            {info && (
              <div
                className="activation-tenant"
                style={{ '--tenant-color': tenantColor(info.organization.primaryColor) } as React.CSSProperties}
              >
                <Building2 size={19} />
                <div>
                  <b>{info.organization.name}</b>
                  <small>{info.email}</small>
                </div>
              </div>
            )}
            <p>
              {mode === 'activate'
                ? 'Create your own password. This one-time invitation will become invalid immediately after activation.'
                : 'The reset link expires after 30 minutes and signs out your other sessions.'}
            </p>
            {!loading && !message && (
              <form onSubmit={submit}>
                <label>
                  New password
                  <input
                    type="password"
                    minLength={12}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    required
                  />
                </label>
                <label>
                  Confirm password
                  <input
                    type="password"
                    minLength={12}
                    value={confirm}
                    onChange={(event) => setConfirm(event.target.value)}
                    required
                  />
                </label>
                <small>Use at least 12 characters with a mix of words, numbers and symbols.</small>
                <button className="button" disabled={loading}>
                  {loading ? 'Saving securely…' : mode === 'activate' ? 'Activate account →' : 'Reset password →'}
                </button>
              </form>
            )}
            {message && (
              <div className="auth-message" role="status">
                {message}
              </div>
            )}
          </>
        )}
      </section>
    </main>
  );
}

type PlatformOrganization = {
  id: string;
  name: string;
  slug: string;
  status: string;
  subscriptions: Array<{ plan: string; status: string; employeeLimit: number | null }>;
  _count: { employees: number; users: number; invitations: number };
};
function PlatformAdminPage({ onBack }: { onBack: () => void }) {
  const [token, setToken] = useState(() =>
    typeof window === 'undefined' ? '' : window.sessionStorage.getItem('citisphere-platform-token') || '',
  );
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [organizations, setOrganizations] = useState<PlatformOrganization[]>([]);
  const [message, setMessage] = useState('');
  const [createdLink, setCreatedLink] = useState('');
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    name: '',
    slug: '',
    plan: 'PROFESSIONAL',
    adminEmail: '',
    adminFirstName: '',
    adminLastName: '',
    adminJobTitle: '',
  });
  const load = useCallback(
    async (accessToken = token) => {
      if (!accessToken) return;
      try {
        setOrganizations(await apiRequest<PlatformOrganization[]>('/platform/organizations', {}, accessToken));
      } catch (error) {
        setMessage(error instanceof Error ? error.message : 'Unable to load organizations');
      }
    },
    [token],
  );
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (token) void load(token);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [token, load]);
  async function login(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setMessage('');
    try {
      const result = await apiRequest<{ accessToken: string }>('/platform/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      window.sessionStorage.setItem('citisphere-platform-token', result.accessToken);
      setToken(result.accessToken);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Administrator login failed');
    } finally {
      setLoading(false);
    }
  }
  async function create(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setMessage('');
    setCreatedLink('');
    try {
      const result = await apiRequest<{ invitation: { activationUrl: string } }>(
        '/platform/organizations',
        { method: 'POST', body: JSON.stringify(form) },
        token,
      );
      setCreatedLink(result.invitation.activationUrl);
      setForm({ ...form, name: '', slug: '', adminEmail: '', adminFirstName: '', adminLastName: '' });
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Company creation failed');
    } finally {
      setLoading(false);
    }
  }
  async function toggle(org: PlatformOrganization) {
    setMessage('');
    try {
      await apiRequest(
        `/platform/organizations/${org.id}`,
        { method: 'PATCH', body: JSON.stringify({ status: org.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE' }) },
        token,
      );
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to update company');
    }
  }
  async function remove(org: PlatformOrganization) {
    const confirmation = window.prompt(
      `Schedule ${org.name} for deletion after a 30-day recovery period. Type the company code “${org.slug}” to continue.`,
    );
    if (confirmation === null) return;
    const reason = window.prompt(
      'Enter the customer request, ticket number, or another deletion reason (minimum 10 characters).',
    );
    if (reason === null) return;
    setMessage('');
    try {
      await apiRequest(
        `/platform/organizations/${org.id}`,
        {
          method: 'DELETE',
          body: JSON.stringify({ confirmation: confirmation.trim().toLowerCase(), reason: reason.trim() }),
        },
        token,
      );
      setMessage(`${org.name} was suspended and scheduled for deletion after the recovery period.`);
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to schedule company deletion');
    }
  }
  if (!token)
    return (
      <main className="platform-admin-page">
        <button className="back-home" onClick={onBack}>
          ← Back to login
        </button>
        <form className="platform-login" onSubmit={login}>
          <div className="platform-login-head">
            <Logo />
            <span>
              <ShieldCheck size={22} />
            </span>
          </div>
          <p className="eyebrow">Private control plane</p>
          <h1>Platform administration</h1>
          <p>Only CitiSphere operators can provision or suspend company workspaces.</p>
          <label htmlFor="administrator-email">
            Administrator email
            <input
              id="administrator-email"
              autoComplete="email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </label>
          <label htmlFor="administrator-password">
            Password
            <input
              id="administrator-password"
              autoComplete="current-password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </label>
          {message && (
            <div className="auth-message" role="status" aria-live="polite">
              {message}
            </div>
          )}
          <button className="button" disabled={loading}>
            Sign in securely →
          </button>
        </form>
      </main>
    );
  return (
    <main className="platform-admin-page platform-console">
      <header>
        <div className="platform-console-heading">
          <Logo />
          <div className="platform-console-title">
            <small>PRIVATE CONTROL PLANE</small>
            <h1>Company provisioning</h1>
            <p>Provision, monitor and manage every CitiSphere workspace.</p>
          </div>
        </div>
        <button
          onClick={() => {
            window.sessionStorage.removeItem('citisphere-platform-token');
            setToken('');
          }}
        >
          Sign out
        </button>
      </header>
      <section className="platform-console-grid">
        <form className="company-create-card" onSubmit={create}>
          <div className="admin-card-kicker">
            <span>
              <Building2 size={16} />
            </span>
            <p className="eyebrow">New customer workspace</p>
          </div>
          <h2>Create a workspace</h2>
          <p className="admin-card-copy">
            Set up the company and nominate its first workspace owner. No password is emailed.
          </p>
          <div className="provision-step">
            <span>1</span>
            <div>
              <b>Company setup</b>
              <small>Workspace identity and subscription</small>
            </div>
          </div>
          <div className="field-pair">
            <label>
              Company name
              <input
                placeholder="Acme Corporation"
                value={form.name}
                onChange={(event) =>
                  setForm({
                    ...form,
                    name: event.target.value,
                    slug: event.target.value
                      .toLowerCase()
                      .replace(/[^a-z0-9]+/g, '-')
                      .replace(/^-|-$/g, ''),
                  })
                }
                required
              />
            </label>
            <label>
              Company code
              <input
                placeholder="acme-corporation"
                value={form.slug}
                onChange={(event) => setForm({ ...form, slug: event.target.value })}
                required
              />
            </label>
          </div>
          <label>
            Subscription plan
            <select value={form.plan} onChange={(event) => setForm({ ...form, plan: event.target.value })}>
              <option>TEAM</option>
              <option>STARTER</option>
              <option>PROFESSIONAL</option>
              <option>ENTERPRISE</option>
            </select>
          </label>
          <div className="provision-step">
            <span>2</span>
            <div>
              <b>First workspace owner</b>
              <small>The person responsible for initial company setup</small>
            </div>
          </div>
          <div className="field-pair">
            <label>
              First name
              <input
                placeholder="Maya"
                value={form.adminFirstName}
                onChange={(event) => setForm({ ...form, adminFirstName: event.target.value })}
                required
              />
            </label>
            <label>
              Last name
              <input
                placeholder="Bennett"
                value={form.adminLastName}
                onChange={(event) => setForm({ ...form, adminLastName: event.target.value })}
                required
              />
            </label>
          </div>
          <label>
            Owner work email
            <input
              type="email"
              placeholder="owner@company.com"
              value={form.adminEmail}
              onChange={(event) => setForm({ ...form, adminEmail: event.target.value })}
              required
            />
            <small className="field-help">This verified work email becomes the owner’s CitiSphere sign-in ID.</small>
          </label>
          <label>
            Job title
            <input
              placeholder="e.g. Chief People Officer or Founder"
              value={form.adminJobTitle}
              onChange={(event) => setForm({ ...form, adminJobTitle: event.target.value })}
              required
            />
          </label>
          <div className="activation-delivery-note">
            <Mail size={18} />
            <div>
              <b>Secure activation</b>
              <small>CitiSphere sends a one-time activation link. The owner creates their own password.</small>
            </div>
          </div>
          {message && <div className="auth-message">{message}</div>}
          <button className="button" disabled={loading}>
            {loading ? 'Creating workspace…' : 'Create workspace & send activation →'}
          </button>
          {createdLink && (
            <div className="activation-link-result">
              <CheckCircle2 size={18} />
              <div>
                <b>Workspace created and activation queued</b>
                <a href={createdLink}>Open local activation link</a>
              </div>
            </div>
          )}
        </form>
        <section className="company-list-card">
          <div className="directory-heading">
            <div>
              <p className="eyebrow">Tenant directory</p>
              <h2>
                {organizations.length} {organizations.length === 1 ? 'company' : 'companies'}
              </h2>
            </div>
            <span className="directory-status">
              <span />
              All systems operational
            </span>
          </div>
          <div className="company-list">
            {organizations.map((org) => (
              <article key={org.id}>
                <div className="company-identity">
                  <span>
                    <Building2 size={19} />
                  </span>
                  <div>
                    <b>{org.name}</b>
                    <small>
                      {org.slug} · {org.subscriptions[0]?.plan ?? 'No plan'}
                    </small>
                    <em>
                      {org._count.employees} employees · {org._count.invitations} pending invites
                    </em>
                  </div>
                </div>
                <strong className={org.status.toLowerCase()}>{org.status}</strong>
                <div className="company-actions">
                  <button onClick={() => toggle(org)}>{org.status === 'ACTIVE' ? 'Suspend' : 'Activate'}</button>
                  <button className="danger" aria-label={`Delete ${org.name}`} onClick={() => remove(org)}>
                    <Trash2 size={14} />
                    Delete
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>
      </section>
    </main>
  );
}

export default function Home() {
  const [view, setView] = useState<'home' | 'login' | 'workspace' | 'platform' | 'activate' | 'reset'>('home');
  const [role, setRole] = useState('HR');
  const [persona, setPersona] = useState('CEO');
  const [session, setSession] = useState<ApiSession | null>(() =>
    typeof window === 'undefined' ? null : restoreSession(),
  );
  useEffect(() => {
    if (view !== 'workspace') window.scrollTo({ top: 0, behavior: 'instant' });
  }, [view]);
  const [accessToken, setAccessToken] = useState('');
  useEffect(() => {
    function restore() {
      const parts = window.location.hash.split('/');
      if (parts[0] === '#pricing') {
        setView('home');
        window.setTimeout(() => document.getElementById('pricing')?.scrollIntoView({ behavior: 'smooth' }), 0);
        return;
      }
      if (parts[0] === '#platform-operations') {
        setView('platform');
        return;
      }
      if (parts[0] === '#activate' && parts[1]) {
        setAccessToken(parts[1]);
        setView('activate');
        return;
      }
      if (parts[0] === '#reset-password' && parts[1]) {
        setAccessToken(parts[1]);
        setView('reset');
        return;
      }
      if (parts[0] === '#workspace' && ['employee', 'hr', 'executive'].includes(parts[1])) {
        const restoredRole = parts[1][0].toUpperCase() + parts[1].slice(1);
        setRole(restoredRole);
        setPersona(restoredRole === 'Executive' && parts[2] ? decodeURIComponent(parts[2]) : 'CEO');
        setView('workspace');
      } else if (!window.location.hash) setView('home');
    }
    const initial = window.setTimeout(restore, 0);
    window.addEventListener('popstate', restore);
    return () => {
      window.clearTimeout(initial);
      window.removeEventListener('popstate', restore);
    };
  }, []);
  function enterWorkspace(nextRole: string, nextPersona: string, nextSession: ApiSession) {
    // Redesigned pages live under /app. A deep link the user was sent away from, or the HR landing page while the
    // redesign is switched on, takes over here; everything else still opens the classic workspace.
    const destination =
      takeReturnTo() ?? (nextRole === 'HR' && process.env.NEXT_PUBLIC_UI_V2 === 'true' ? '/app' : null);
    if (destination) {
      window.location.assign(destination);
      return;
    }
    const defaultView = nextRole === 'Employee' ? 'Home' : nextRole === 'HR' ? 'HR Overview' : 'Executive Overview';
    const personaPath = nextRole === 'Executive' ? `/${encodeURIComponent(nextPersona)}` : '';
    window.history.pushState(
      { view: defaultView },
      '',
      `#workspace/${nextRole.toLowerCase()}${personaPath}/${encodeURIComponent(defaultView)}`,
    );
    window.scrollTo({ top: 0, behavior: 'instant' });
    setRole(nextRole);
    setPersona(nextPersona);
    setSession(nextSession);
    setView('workspace');
  }
  function returnHome() {
    window.history.replaceState({}, '', `${window.location.pathname}${window.location.search}`);
    setView('home');
  }
  if (view === 'login')
    return (
      <Login
        onBack={() => setView('home')}
        onEnter={enterWorkspace}
        onPlatform={() => {
          window.history.pushState({}, '', '#platform-operations');
          setView('platform');
        }}
      />
    );
  if (view === 'workspace' && session)
    return (
      <AccessibleWorkspace
        key={`${role}-${persona}`}
        initialRole={role}
        initialPersona={persona}
        apiSession={session}
        onHome={returnHome}
      />
    );
  if (view === 'workspace')
    return (
      <Login
        onBack={() => setView('home')}
        onEnter={enterWorkspace}
        onPlatform={() => {
          window.history.pushState({}, '', '#platform-operations');
          setView('platform');
        }}
      />
    );
  if (view === 'platform')
    return (
      <PlatformAdminPage
        onBack={() => {
          window.history.replaceState({}, '', window.location.pathname);
          setView('login');
        }}
      />
    );
  if (view === 'activate' || view === 'reset')
    return (
      <AccountAccessPage
        mode={view}
        token={accessToken}
        onLogin={() => {
          window.history.replaceState({}, '', window.location.pathname);
          setView('login');
        }}
      />
    );
  return <Marketing onLogin={() => setView('login')} />;
}
