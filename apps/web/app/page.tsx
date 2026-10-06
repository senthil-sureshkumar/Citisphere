'use client';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  Award,
  BarChart3,
  BriefcaseBusiness,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock3,
  CreditCard,
  Eye,
  EyeOff,
  HeartPulse,
  History,
  LayoutDashboard,
  LockKeyhole,
  Mail,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingUp,
  User,
  UserPlus,
  UserSearch,
  UsersRound,
  WalletCards,
  X,
} from 'lucide-react';
import {
  ApiSession,
  apiActivate,
  apiForgotPassword,
  apiInvitation,
  apiLogin,
  apiRequest,
  apiResetPassword,
  apiVerifyMfa,
  restoreSession,
  storeSession,
} from './api';

const isDevelopment = process.env.NODE_ENV !== 'production';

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
    features: ['Pulse surveys', 'Privacy thresholds', 'Workload indicators'],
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
    <div className="product-preview" aria-label="CitiSphere workforce dashboard preview">
      <div className="preview-sidebar">
        <Logo />
        <span className="preview-profile">MB</span>
        {[LayoutDashboard, UsersRound, Clock3, Award, BarChart3].map((Icon, index) => (
          <i key={index} className={index === 0 ? 'active' : ''}>
            <Icon size={16} />
          </i>
        ))}
      </div>
      <div className="preview-canvas">
        <header>
          <div>
            <small>Northstar Labs · People Operations</small>
            <b>Good morning, Maya</b>
          </div>
          <span>
            <Sparkles size={15} /> Live workforce signals
          </span>
        </header>
        <section className="preview-metrics">
          {[
            ['Active workforce', '1,248', '+4.2%'],
            ['Leave today', '38', '3 pending'],
            ['Goal momentum', '78%', '+6 pts'],
          ].map(([label, value, delta], index) => (
            <article key={label}>
              <span className={['blue', 'orange', 'green'][index]}>
                {index === 0 ? <UsersRound size={17} /> : index === 1 ? <Clock3 size={17} /> : <TrendingUp size={17} />}
              </span>
              <small>{label}</small>
              <b>{value}</b>
              <em>{delta}</em>
            </article>
          ))}
        </section>
        <section className="preview-insight">
          <div>
            <small>Workforce intelligence</small>
            <b>Team health is improving</b>
            <p>Goal momentum increased while high-workload indicators declined across Product and Operations.</p>
            <button type="button" onClick={onOpen}>
              Open insight →
            </button>
          </div>
          <div className="preview-chart">
            {[43, 58, 52, 69, 64, 78, 83].map((height, index) => (
              <i key={index} style={{ height: `${height}%` }} />
            ))}
          </div>
        </section>
        <section className="preview-activity">
          <b>Priority actions</b>
          {['Approve 3 leave requests', 'Review quarterly goals', 'Payroll ready for validation'].map((item, index) => (
            <span key={item}>
              <i className={['orange', 'blue', 'green'][index]} />
              {item}
              <small>{index === 0 ? 'Due today' : index === 1 ? '12 updates' : '96% complete'}</small>
            </span>
          ))}
        </section>
      </div>
    </div>
  );
}
function Marketing({ onLogin, onDemo, onPricing }: { onLogin: () => void; onDemo: () => void; onPricing: () => void }) {
  return (
    <main>
      <nav className="site-nav">
        <Logo />
        <div className="nav-links">
          <a href="#platform">Platform</a>
          <a href="#lifecycle">Solutions</a>
          <a href="#roles">Roles</a>
          <button onClick={onPricing}>Pricing</button>
          <a href="#security">Security</a>
        </div>
        <div className="nav-actions">
          <button className="link-button" onClick={onLogin}>
            Log in
          </button>
        </div>
      </nav>
      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">Connected people operations</p>
          <h1>
            Workforce Intelligence.
            <br />
            Built for Better Decisions.
          </h1>
          <p className="lead">
            Connect employee records, daily workflows and role-aware workforce insight in one trusted workspace.
          </p>
          <div className="hero-actions">
            <button className="button" onClick={onDemo}>
              Launch Demo <span>→</span>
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
        <ProductPreview onOpen={onDemo} />
      </section>
      <section className="proof">
        <span>Privacy-first architecture</span>
        <span>Role-based access</span>
        <span>Real-time signals</span>
        <span>Auditable decisions</span>
        <span>Enterprise-ready</span>
      </section>
      <section id="lifecycle" className="section lifecycle-story">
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
            ['Recruit', '38 roles'],
            ['Onboard', '12 joining'],
            ['Manage', '1,248 people'],
            ['Develop', '76% reviews'],
            ['Reward', '96% payroll'],
            ['Retain', '68 engagement'],
            ['Maintain', '98% complete'],
            ['Offboard', '9 exits'],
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
              <button onClick={onDemo} aria-label={`Explore ${name} in the demo`}>
                Explore {name} <span aria-hidden="true">→</span>
              </button>
            </article>
          ))}
        </div>
      </section>
      <section id="roles" className="section roles">
        <div className="roles-copy">
          <p className="eyebrow">Three focused experiences</p>
          <h2>
            One platform.
            <br />
            The right perspective.
          </h2>
          <p>
            Employees manage their journey, HR Managers operate the complete people lifecycle, and executives receive
            the workforce intelligence permitted by their scope.
          </p>
          <button className="button" onClick={onDemo}>
            Choose a demo account
          </button>
        </div>
        <div className="role-stack">
          {[
            'Employee · Self-service Workspace',
            'HR Manager · People Operations Center',
            'Executive · Strategic Workforce Briefing',
          ].map((role, i) => (
            <button key={role} style={{ '--offset': `${i * 15}px` } as React.CSSProperties} onClick={onDemo}>
              <span>{String(i + 1).padStart(2, '0')}</span>
              <b>{role}</b>
              <i>→</i>
            </button>
          ))}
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
            <p>Every person sees only what their role allows.</p>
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
      <section id="demo" className="cta">
        <p className="eyebrow">Access CitiSphere</p>
        <h2>Continue to your company workspace.</h2>
        <p className="cta-copy">
          Existing customers can use their account. The Northstar Labs demo shows the complete Professional experience
          with realistic sample data.
        </p>
        <div>
          <button className="button" onClick={onLogin}>
            Log in to CitiSphere
          </button>
          <button className="ghost-button demo-entry" onClick={onDemo}>
            Open company demo →
          </button>
          <button className="ghost-button demo-entry" onClick={onPricing}>
            View plans →
          </button>
        </div>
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
  onDemo,
  onPlatform,
}: {
  onBack: () => void;
  onEnter: (role: string, persona: string, session: ApiSession) => void;
  onDemo: () => void;
  onPlatform: () => void;
}) {
  const [organizationSlug, setOrganizationSlug] = useState(isDevelopment ? 'northstar-labs' : '');
  const [email, setEmail] = useState(isDevelopment ? 'maya@northstar.local' : '');
  const [password, setPassword] = useState(isDevelopment ? 'CitiSphere2026!' : '');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [challenge, setChallenge] = useState('');
  const [verificationCode, setVerificationCode] = useState('');
  useEffect(() => {
    document.body.dataset.citisphereEnvironment = isDevelopment ? 'development' : 'production';
    return () => {
      delete document.body.dataset.citisphereEnvironment;
    };
  }, []);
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
      if (challenge) {
        enterSession(await apiVerifyMfa(challenge, verificationCode), normalized);
        return;
      }
      const result = await apiLogin(normalized, password, organizationSlug.trim().toLowerCase());
      if ('mfaRequired' in result) {
        setChallenge(result.challengeToken);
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
  async function recover() {
    if (!email.includes('@')) {
      setMessage('Enter your work email first.');
      return;
    }
    try {
      const result = await apiForgotPassword(organizationSlug.trim().toLowerCase(), email.trim().toLowerCase());
      setMessage(result.message);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to request a reset link.');
    }
  }
  if (challenge)
    return (
      <main className="login-view signin-view">
        <button
          className="back-home"
          onClick={() => {
            setChallenge('');
            setVerificationCode('');
            setMessage('');
          }}
        >
          ← Back to login
        </button>
        <section className="login-story signin-story">
          <Logo />
          <div>
            <p className="eyebrow">Email verification</p>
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
                <small>{email}</small>
              </div>
            </div>
            <p className="eyebrow">Secure sign-in</p>
            <h2>Enter your verification code</h2>
            <p className="login-help">Use the six-digit code sent to your work email. It expires after ten minutes.</p>
            <form onSubmit={submit}>
              <label htmlFor="verification-code">Verification code</label>
              <div className="form-field">
                <LockKeyhole size={18} />
                <input
                  id="verification-code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  value={verificationCode}
                  onChange={(event) => setVerificationCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                  autoFocus
                  required
                />
              </div>
              {message && (
                <div className="auth-message" role="status" aria-live="polite">
                  {message}
                </div>
              )}
              <button className="button sign-in" disabled={loading || verificationCode.length !== 6}>
                {loading ? 'Verifying…' : 'Verify and enter workspace →'}
              </button>
            </form>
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
      <section className="login-panel auth-login">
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
              <button type="button" onClick={recover}>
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
              {loading ? 'Logging in…' : 'Log in securely →'}
            </button>
          </form>
          {isDevelopment && (
            <div className="development-credential">
              <ShieldCheck size={18} />
              <div>
                <b>Northstar development access</b>
                <span>northstar-labs · maya@northstar.local · CitiSphere2026!</span>
              </div>
            </div>
          )}
          <div className="signin-demo-link">
            <span>Want to explore without logging in?</span>
            <button onClick={onDemo}>Choose a demo account</button>
          </div>
          <button className="platform-admin-entry" onClick={onPlatform}>
            CitiSphere platform administration
          </button>
        </div>
      </section>
    </main>
  );
}
function DemoLogin({
  onBack,
  onEnter,
}: {
  onBack: () => void;
  onEnter: (role: string, persona: string, session: ApiSession | null) => void;
}) {
  const [role, setRole] = useState('HR');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const accounts = [
    {
      role: 'Employee',
      persona: 'Employee',
      name: 'Olivia Carter',
      title: 'Product Designer',
      scope: 'Personal records and self-service',
      email: 'olivia@northstar.local',
      icon: User,
      tone: 'blue',
    },
    {
      role: 'HR',
      persona: 'HR',
      name: 'Maya Bennett',
      title: 'People Operations',
      scope: 'Organization-wide people operations',
      email: 'maya@northstar.local',
      icon: UsersRound,
      tone: 'green',
    },
    {
      role: 'Executive',
      persona: 'Department Head',
      name: 'Aaron Patel',
      title: 'Engineering department head',
      scope: 'Engineering employees only',
      email: 'aaron@northstar.local',
      icon: BriefcaseBusiness,
      tone: 'orange',
    },
  ];
  const selected = accounts.find((account) => account.role === role)!;
  const email = selected.email;
  async function submit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setMessage('');
    try {
      const session = await apiLogin(email, 'CitiSphere2026!', 'northstar-labs');
      if ('mfaRequired' in session)
        throw new Error('This demo account requires email verification. Use the standard login form.');
      storeSession(session);
      onEnter(role, selected.persona, session);
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'Demo authentication failed.';
      setMessage(`Unable to open the connected demo: ${reason}`);
      setLoading(false);
    }
  }
  return (
    <main className="demo-access-view">
      <header className="demo-access-top">
        <button onClick={onBack}>← Back to homepage</button>
        <Logo />
        <span>
          <ShieldCheck size={16} /> Safe sample workspace
        </span>
      </header>
      <section className="demo-access-shell">
        <div className="demo-access-intro">
          <span className="tenant-seal">
            <Building2 size={22} />
          </span>
          <p className="eyebrow">Northstar Labs · Connected demo</p>
          <h1>
            Choose a workspace.
            <br />
            <span>Use real workflows.</span>
          </h1>
          <p>
            Explore connected workflows through the permissions assigned to an employee, HR Manager or department
            executive.
          </p>
          <div className="demo-trust-row">
            <span>
              <CheckCircle2 size={16} /> Real workflows
            </span>
            <span>
              <ShieldCheck size={16} /> Role-aware access
            </span>
            <span>
              <Sparkles size={16} /> Fictional company data
            </span>
          </div>
        </div>
        <form className="demo-access-card" onSubmit={submit}>
          <div className="demo-card-heading">
            <div>
              <small>COMPANY DEMO ACCESS</small>
              <h2>Select your account</h2>
              <p>Choose a fictional account to explore role permissions and connected workflows.</p>
            </div>
            <div className="tenant-badge">
              <Building2 size={17} />
              <span>
                <b>Northstar Labs</b>
                <small>Sample workspace</small>
              </span>
            </div>
          </div>
          <div className="demo-account-grid" role="radiogroup" aria-label="Demo accounts">
            {accounts.map((account) => {
              const Icon = account.icon;
              const label = account.role === 'HR' ? 'HR Manager' : account.role;
              return (
                <button
                  type="button"
                  role="radio"
                  aria-checked={role === account.role}
                  key={account.role}
                  className={`demo-account ${account.tone} ${role === account.role ? 'selected' : ''}`}
                  onClick={() => setRole(account.role)}
                >
                  <span>
                    <Icon size={21} />
                  </span>
                  <div>
                    <b>{label}</b>
                    <strong>{account.name}</strong>
                    <small>{account.title}</small>
                    <em>{account.scope}</em>
                  </div>
                  {role === account.role && <CheckCircle2 size={19} />}
                </button>
              );
            })}
          </div>
          <div className="demo-selected-account">
            <span>
              <Mail size={17} />
            </span>
            <div>
              <small>Selected demo account</small>
              <b>{email}</b>
            </div>
            <em>Ready</em>
          </div>
          {message && (
            <div className="demo-api-message" role="status">
              {message}
            </div>
          )}
          <button className="button sign-in" disabled={loading}>
            {loading ? 'Connecting securely…' : `Enter ${role === 'HR' ? 'HR Manager' : role} workspace →`}
          </button>
          <footer>
            <ShieldCheck size={16} /> Uses fictional records created exclusively for this demonstration.
          </footer>
        </form>
      </section>
    </main>
  );
}
function PricingPage({ onBack, onDemo }: { onBack: () => void; onDemo: () => void }) {
  const [period, setPeriod] = useState<'Monthly' | '6 Months' | 'Yearly'>('Monthly');
  const [selected, setSelected] = useState('Professional');
  const [checkout, setCheckout] = useState(false);
  const [paid, setPaid] = useState(false);
  const [expanded, setExpanded] = useState('Core HR & Workforce');
  const plans = [
    {
      name: 'Team',
      people: 'Up to 25',
      prices: { Monthly: '₹499', '6 Months': '₹2,699', Yearly: '₹4,999' },
      copy: 'Core workforce management for very small teams.',
      features: [
        'Employee profiles and directory',
        'Organization structure',
        'Leave management',
        'Basic HR dashboard and reports',
      ],
    },
    {
      name: 'Starter',
      people: 'Up to 75',
      prices: { Monthly: '₹999', '6 Months': '₹5,499', Yearly: '₹9,999' },
      copy: 'The complete people-management layer for growing organizations.',
      features: ['Everything in Team', 'Goals and performance', 'Engagement and workload', 'Basic workforce analytics'],
    },
    {
      name: 'Professional',
      people: 'Up to 500',
      prices: { Monthly: '₹2,499', '6 Months': '₹13,499', Yearly: '₹24,999' },
      copy: 'The real CitiSphere intelligence experience.',
      features: [
        'Everything in Starter',
        'Executive and organization dashboards',
        'Advanced analytics and insights',
        'Audit logs and scope controls',
      ],
    },
    {
      name: 'Enterprise',
      people: '500+ employees',
      prices: { Monthly: 'Custom', '6 Months': 'Custom', Yearly: 'Contact Sales' },
      copy: 'Configuration, controls and support for complex organizations.',
      features: [
        'Everything in Professional',
        'Custom reports and organization setup',
        'Extended audit history',
        'Assisted onboarding and integrations',
      ],
    },
  ];
  const comparison: [string, [string, string, string, string, string][]][] = [
    [
      'Core HR & Workforce',
      [
        ['Employee Profiles', '✓', '✓', '✓', '✓'],
        ['Employee Directory', '✓', '✓', '✓', '✓'],
        ['Department Management', '✓', '✓', '✓', '✓'],
        ['Team Management', '✓', '✓', '✓', '✓'],
        ['Organization Hierarchy', '✓', '✓', '✓', '✓'],
        ['Employee Status Management', '✓', '✓', '✓', '✓'],
        ['Reporting Manager Structure', '✓', '✓', '✓', '✓'],
      ],
    ],
    [
      'Leave Management',
      [
        ['Leave Requests', '✓', '✓', '✓', '✓'],
        ['Leave Approval / Rejection', '✓', '✓', '✓', '✓'],
        ['Leave Balance', '✓', '✓', '✓', '✓'],
        ['Leave History', '✓', '✓', '✓', '✓'],
        ['Leave Analytics', '—', 'Basic', '✓', '✓'],
        ['Department Leave Trends', '—', '—', '✓', '✓'],
      ],
    ],
    [
      'Goals & Performance',
      [
        ['Employee Goals', '—', '✓', '✓', '✓'],
        ['Goal Progress Tracking', '—', '✓', '✓', '✓'],
        ['Goal Status & Priority', '—', '✓', '✓', '✓'],
        ['Performance Records', '—', '✓', '✓', '✓'],
        ['Performance Dashboard', '—', 'Basic', '✓', '✓'],
        ['Performance Trends', '—', '—', '✓', '✓'],
        ['Department Comparison', '—', '—', '✓', '✓'],
      ],
    ],
    [
      'Engagement',
      [
        ['Engagement Tracking', '—', '✓', '✓', '✓'],
        ['Engagement Score', '—', '✓', '✓', '✓'],
        ['Participation Tracking', '—', '✓', '✓', '✓'],
        ['Engagement Trends', '—', '—', '✓', '✓'],
        ['Department Comparison', '—', '—', '✓', '✓'],
      ],
    ],
    [
      'Workload',
      [
        ['Workload Tracking', '—', '✓', '✓', '✓'],
        ['Low / Moderate / High Indicators', '—', '✓', '✓', '✓'],
        ['Workload Dashboard', '—', 'Basic', '✓', '✓'],
        ['Workload Trends', '—', '—', '✓', '✓'],
        ['Department Workload Comparison', '—', '—', '✓', '✓'],
        ['High Workload Indicators', '—', '—', '✓', '✓'],
      ],
    ],
    [
      'Workforce Intelligence',
      [
        ['Workforce Overview', 'Basic', '✓', '✓', '✓'],
        ['Workforce KPIs', 'Basic', 'Basic', '✓', '✓'],
        ['Productivity Analytics', '—', 'Basic', '✓', '✓'],
        ['Performance Analytics', '—', 'Basic', '✓', '✓'],
        ['Engagement Analytics', '—', '—', '✓', '✓'],
        ['Workload Analytics', '—', '—', '✓', '✓'],
        ['Leave Analytics', '—', 'Basic', '✓', '✓'],
        ['Period-over-Period Trends', '—', '—', '✓', '✓'],
        ['Department Analytics', '—', 'Basic', '✓', '✓'],
        ['Team Analytics', '—', '—', '✓', '✓'],
        ['Department Comparisons', '—', '—', '✓', '✓'],
        ['Workforce Insights', '—', '—', '✓', '✓'],
        ['Rule-Based Indicators', '—', '—', '✓', '✓'],
      ],
    ],
    [
      'Dashboards',
      [
        ['Employee Dashboard', '✓', '✓', '✓', '✓'],
        ['HR Manager Dashboard', 'Basic', '✓', '✓', '✓'],
        ['Executive Dashboard', '—', '—', '✓', '✓'],
        ['Department Dashboard', '—', 'Basic', '✓', '✓'],
        ['Organization-Wide Dashboard', '—', '—', '✓', '✓'],
        ['Interactive Dashboard Filters', '—', 'Basic', '✓', '✓'],
      ],
    ],
    [
      'Reporting',
      [
        ['Basic Reports', '✓', '✓', '✓', '✓'],
        ['Employee Reports', '✓', '✓', '✓', '✓'],
        ['Leave Reports', '✓', '✓', '✓', '✓'],
        ['Performance Reports', '—', '✓', '✓', '✓'],
        ['Engagement Reports', '—', '—', '✓', '✓'],
        ['Workload Reports', '—', '—', '✓', '✓'],
        ['Workforce Reports', '—', 'Basic', '✓', '✓'],
        ['Advanced Reports', '—', '—', '✓', '✓'],
        ['Custom Reports', '—', '—', '—', '✓'],
      ],
    ],
    [
      'Access & Security',
      [
        ['Employee Access', '✓', '✓', '✓', '✓'],
        ['HR Manager Access', '✓', '✓', '✓', '✓'],
        ['Role-Based Access Control', '✓', '✓', '✓', '✓'],
        ['Department Scope', '—', '✓', '✓', '✓'],
        ['Organization Scope', '—', '—', '✓', '✓'],
        ['Advanced Role + Scope Controls', '—', '—', '✓', '✓'],
        ['Audit Logs', '—', 'Basic', '✓', '✓'],
        ['Extended Audit History', '—', '—', '—', '✓'],
      ],
    ],
    [
      'System Features',
      [
        ['Notifications', '✓', '✓', '✓', '✓'],
        ['Global Search', 'Basic', '✓', '✓', '✓'],
        ['Profile Management', '✓', '✓', '✓', '✓'],
        ['Settings', '✓', '✓', '✓', '✓'],
        ['Responsive Web Application', '✓', '✓', '✓', '✓'],
      ],
    ],
    [
      'Enterprise Capabilities',
      [
        ['500+ Employee Support', '—', '—', '—', '✓'],
        ['Enterprise Configuration', '—', '—', '—', '✓'],
        ['Custom Organization Setup', '—', '—', '—', '✓'],
        ['Priority Support', '—', '—', '—', '✓'],
        ['Assisted Onboarding', '—', '—', '—', '✓'],
        ['Future Enterprise Integrations', '—', '—', '—', '✓'],
      ],
    ],
  ];
  function choose(name: string) {
    setSelected(name);
    setPaid(false);
    setCheckout(true);
  }
  const selectedPlan = plans.find((plan) => plan.name === selected)!;
  return (
    <main className="pricing-page">
      <nav className="site-nav">
        <Logo />
        <div className="pricing-nav-actions">
          <button onClick={() => document.getElementById('comparison')?.scrollIntoView({ behavior: 'smooth' })}>
            Compare features
          </button>
          <button className="link-button" onClick={onBack}>
            Back to homepage
          </button>
        </div>
      </nav>
      <section className="pricing-hero">
        <p className="eyebrow">Plans built around how teams grow</p>
        <h1>
          Core HR for everyone.
          <br />
          Intelligence when you need it.
        </h1>
        <p>
          Basic authorization and essential people operations are included from the start. Higher plans add deeper
          analytics, reporting, scope control and scale.
        </p>
        <div className="billing-toggle" aria-label="Billing period">
          {(['Monthly', '6 Months', 'Yearly'] as const).map((item) => (
            <button key={item} className={period === item ? 'active' : ''} onClick={() => setPeriod(item)}>
              {item}
              {item === 'Yearly' && <span>Best value</span>}
            </button>
          ))}
        </div>
      </section>
      <section className="pricing-grid four-plans">
        {plans.map((plan) => (
          <article key={plan.name} className={plan.name === 'Professional' ? 'featured' : ''}>
            {plan.name === 'Professional' && <em>Most popular</em>}
            <span className="plan-icon">
              {plan.name === 'Enterprise' ? <Building2 size={22} /> : <CreditCard size={22} />}
            </span>
            <h2>{plan.name}</h2>
            <small className="plan-people">{plan.people}</small>
            <p>{plan.copy}</p>
            <strong>
              {plan.prices[period]}
              <small>{plan.name === 'Enterprise' ? '' : ' total'}</small>
            </strong>
            <span className="plan-period">{period} billing</span>
            <ul>
              {plan.features.map((feature) => (
                <li key={feature}>
                  <Check size={16} />
                  {feature}
                </li>
              ))}
            </ul>
            <button
              className={plan.name === 'Professional' ? 'button' : 'ghost-action'}
              onClick={() => choose(plan.name)}
            >
              {plan.name === 'Enterprise' ? 'Contact sales' : `Choose ${plan.name}`}
            </button>
          </article>
        ))}
      </section>
      <section id="comparison" className="plan-comparison">
        <div className="comparison-heading">
          <p className="eyebrow">Full feature comparison</p>
          <h2>Know exactly what every plan includes.</h2>
          <p>
            Open any category to compare capabilities. Every listed capability is represented in the Northstar Labs demo
            workspace.
          </p>
        </div>
        <div className="comparison-table">
          <header>
            <b>Capability</b>
            {plans.map((plan) => (
              <strong key={plan.name}>{plan.name}</strong>
            ))}
          </header>
          {comparison.map(([category, features]) => (
            <section key={category} className={expanded === category ? 'open' : ''}>
              <button
                onClick={() => setExpanded(expanded === category ? '' : category)}
                aria-expanded={expanded === category}
              >
                <b>{category}</b>
                <span>{features.length} features</span>
                <ChevronDown size={18} />
              </button>
              {expanded === category && (
                <div>
                  {features.map(([feature, ...values]) => (
                    <article key={feature}>
                      <span>{feature}</span>
                      {values.map((value, index) => (
                        <em
                          key={`${feature}-${index}`}
                          className={value === '✓' ? 'included' : value === '—' ? 'excluded' : 'basic'}
                        >
                          {value === '✓' ? <Check size={16} /> : value}
                        </em>
                      ))}
                    </article>
                  ))}
                </div>
              )}
            </section>
          ))}
        </div>
      </section>
      <section className="pricing-demo">
        <div>
          <p className="eyebrow">Professional plan demo</p>
          <h2>Explore Northstar Labs</h2>
          <p>
            See Employee, HR Manager, CEO, CFO, CTO and Department Head experiences using the connected Professional
            feature set.
          </p>
        </div>
        <button className="button" onClick={onDemo}>
          Open company demo →
        </button>
      </section>
      {checkout && (
        <div
          className="checkout-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setCheckout(false);
          }}
        >
          <section className="checkout-panel" role="dialog" aria-modal="true" aria-label="Subscription checkout">
            <header>
              <div>
                <p className="eyebrow">CitiSphere subscription</p>
                <h2>{paid ? 'Request received' : `${selected} plan`}</h2>
              </div>
              <button aria-label="Close checkout" onClick={() => setCheckout(false)}>
                <X size={21} />
              </button>
            </header>
            {paid ? (
              <div className="payment-success">
                <span>
                  <Check size={28} />
                </span>
                <h3>{selected === 'Enterprise' ? 'Sales consultation requested' : 'Workspace setup is ready'}</h3>
                <p>
                  No charge was made. Your plan selection has been recorded for this evaluation environment; account
                  provisioning and billing remain disabled until the commercial release.
                </p>
                <button className="button" onClick={onDemo}>
                  Explore the Northstar Labs demo
                </button>
              </div>
            ) : (
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  setPaid(true);
                }}
              >
                <div className="order-summary">
                  <Building2 size={20} />
                  <div>
                    <b>
                      {selected} · {period}
                    </b>
                    <small>
                      {selectedPlan.people} · {selectedPlan.prices[period]}
                    </small>
                  </div>
                </div>
                <label>
                  Company name
                  <input defaultValue="Northstar Labs" required />
                </label>
                <label>
                  Work email
                  <input type="email" defaultValue="admin@northstar.local" required />
                </label>
                {selected !== 'Enterprise' && (
                  <>
                    <label>
                      Card number
                      <input inputMode="numeric" defaultValue="4242 4242 4242 4242" required />
                    </label>
                    <div className="payment-row">
                      <label>
                        Expiry
                        <input defaultValue="12/30" required />
                      </label>
                      <label>
                        CVC
                        <input inputMode="numeric" defaultValue="123" required />
                      </label>
                    </div>
                  </>
                )}
                <p className="payment-note">
                  <ShieldCheck size={16} /> Evaluation only. Payment details are not submitted or stored.
                </p>
                <button className="button">
                  {selected === 'Enterprise' ? 'Request sales consultation →' : 'Start workspace setup →'}
                </button>
              </form>
            )}
          </section>
        </div>
      )}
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
                style={{ '--tenant-color': info.organization.primaryColor } as React.CSSProperties}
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
  const [email, setEmail] = useState(isDevelopment ? 'owner@citisphere.local' : '');
  const [password, setPassword] = useState(isDevelopment ? 'CitiSphereAdmin2026!' : '');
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
  const [view, setView] = useState<
    'home' | 'login' | 'demo' | 'pricing' | 'workspace' | 'platform' | 'activate' | 'reset'
  >('home');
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
        setView('pricing');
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
  function enterWorkspace(nextRole: string, nextPersona: string, nextSession: ApiSession | null) {
    const defaultView = nextRole === 'Employee' ? 'Home' : 'Overview';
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
        onDemo={() => setView('demo')}
        onPlatform={() => setView('platform')}
      />
    );
  if (view === 'demo') return <DemoLogin onBack={() => setView('home')} onEnter={enterWorkspace} />;
  if (view === 'pricing') return <PricingPage onBack={returnHome} onDemo={() => setView('demo')} />;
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
        onDemo={() => setView('demo')}
        onPlatform={() => setView('platform')}
      />
    );
  if (view === 'platform') return <PlatformAdminPage onBack={() => setView('login')} />;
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
  return (
    <Marketing
      onLogin={() => setView('login')}
      onDemo={() => setView('demo')}
      onPricing={() => {
        window.history.pushState(
          { view: 'pricing' },
          '',
          `${window.location.pathname}${window.location.search}#pricing`,
        );
        setView('pricing');
      }}
    />
  );
}
