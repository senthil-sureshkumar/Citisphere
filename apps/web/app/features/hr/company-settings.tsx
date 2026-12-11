'use client';

import { useEffect, useState } from 'react';
import { Building2, Save } from 'lucide-react';
import { apiGet, apiRequest } from '../../api';
import type { Settings } from '../shared/admin-types';
import { Feedback, Loading, PageHeading } from '../shared/admin-workflow-ui';
import type { RoleName } from '../workspace/workspace-role';
import { WebhooksPanel } from './webhooks-panel';
import { AppButton } from '../../ui-foundation';

export function CompanySettingsPage({ role }: { role: RoleName }) {
  const canEdit = role === 'HR';
  const [settings, setSettings] = useState<Settings | null>(null);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    void apiGet<Settings>('/organization/settings')
      .then(setSettings)
      .catch((error) => {
        setFailed(true);
        setMessage(error instanceof Error ? error.message : 'Unable to load company settings');
      });
  }, []);
  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      setFailed(false);
      const updated = await apiRequest<Settings>('/organization/settings', {
        method: 'PATCH',
        body: JSON.stringify(Object.fromEntries(new FormData(event.currentTarget))),
      });
      setSettings(updated);
      setEditing(false);
      setMessage('Company identity and India establishment settings were saved and audited.');
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : 'Unable to save company settings');
    }
  }
  if (!settings) return <Loading />;
  return (
    <section className="page-surface admin-workflow">
      <PageHeading
        eyebrow="India workspace governance"
        title="Company settings"
        copy={
          canEdit
            ? 'Maintain company identity, regional defaults and protected Indian establishment registrations.'
            : 'Review the governed company configuration. People Operations manages changes.'
        }
      />
      <Feedback message={message} error={failed} />
      <form className="settings-card" onSubmit={save}>
        <div className="settings-preview" style={{ '--company-color': settings.primaryColor } as React.CSSProperties}>
          <span>
            <Building2 size={25} />
          </span>
          <div>
            <small>ACTIVE INDIA WORKSPACE</small>
            <h3>{settings.name}</h3>
            <p>
              {settings.registeredState || 'Registration state not configured'} · {settings.slug}
            </p>
          </div>
        </div>
        {!editing ? (
          <dl className="settings-read-summary">
            <div>
              <dt>Legal name</dt>
              <dd>{settings.legalName || settings.name}</dd>
            </div>
            <div>
              <dt>Region</dt>
              <dd>{settings.registeredState || 'Not configured'}</dd>
            </div>
            <div>
              <dt>Time zone</dt>
              <dd>{settings.timezone}</dd>
            </div>
            <div>
              <dt>Locale / currency</dt>
              <dd>
                {settings.locale} / {settings.currency}
              </dd>
            </div>
          </dl>
        ) : (
          <div className="settings-fields">
            <label>
              Display name
              <input name="name" defaultValue={settings.name} disabled={!canEdit || !editing} />
            </label>
            <label>
              Legal company name
              <input name="legalName" defaultValue={settings.legalName ?? ''} disabled={!canEdit || !editing} />
            </label>
            <label>
              Workspace code
              <input value={settings.slug} disabled />
              <small>Permanent identifier used by sign-in and integrations.</small>
            </label>
            <label>
              Registered state
              <input
                name="registeredState"
                defaultValue={settings.registeredState ?? ''}
                disabled={!canEdit || !editing}
                placeholder="Tamil Nadu"
              />
            </label>
            <label>
              Corporate identity number
              <input
                name="corporateIdentityNumber"
                defaultValue={settings.corporateIdentityNumber ?? ''}
                disabled={!canEdit || !editing}
                pattern="[A-Z0-9]{21}"
                maxLength={21}
              />
            </label>
            <label>
              Company PAN
              <input
                name="panNumber"
                defaultValue={settings.panNumber ?? ''}
                disabled={!canEdit || !editing}
                pattern="[A-Z]{5}[0-9]{4}[A-Z]"
                maxLength={10}
              />
            </label>
            <label>
              TAN
              <input
                name="tanNumber"
                defaultValue={settings.tanNumber ?? ''}
                disabled={!canEdit || !editing}
                pattern="[A-Z]{4}[0-9]{5}[A-Z]"
                maxLength={10}
              />
            </label>
            <label>
              EPFO establishment code
              <input
                name="providentFundCode"
                defaultValue={settings.providentFundCode ?? ''}
                disabled={!canEdit || !editing}
              />
            </label>
            <label>
              ESIC employer code
              <input
                name="esicEmployerCode"
                defaultValue={settings.esicEmployerCode ?? ''}
                disabled={!canEdit || !editing}
              />
            </label>
            <label>
              Time zone
              <input
                name="timezone"
                defaultValue={settings.timezone}
                disabled={!canEdit || !editing}
                placeholder="Asia/Kolkata"
              />
            </label>
            <label>
              Language and region
              <input
                name="locale"
                defaultValue={settings.locale}
                disabled={!canEdit || !editing}
                placeholder="en-IN"
                pattern="[a-z]{2}(-[A-Z]{2})?"
              />
            </label>
            <label>
              Currency
              <input
                name="currency"
                defaultValue={settings.currency}
                disabled={!canEdit || !editing}
                pattern="[A-Z]{3}"
                maxLength={3}
              />
            </label>
            <label>
              Brand color
              <div className="color-field">
                <input
                  name="primaryColor"
                  defaultValue={settings.primaryColor}
                  disabled={!canEdit || !editing}
                  pattern="#[0-9A-Fa-f]{6}"
                />
                <input type="color" value={settings.primaryColor} disabled />
              </div>
            </label>
          </div>
        )}
        {canEdit && (
          <footer>
            <span>Sensitive registration identifiers are masked outside People Operations.</span>
            {editing ? (
              <>
                <AppButton type="button" variant="secondary" onClick={() => setEditing(false)}>
                  Cancel
                </AppButton>
                <button className="admin-primary">
                  <Save size={16} />
                  Save company settings
                </button>
              </>
            ) : (
              <button type="button" className="admin-primary" onClick={() => setEditing(true)}>
                Edit company settings
              </button>
            )}
          </footer>
        )}
      </form>
      {canEdit && <WebhooksPanel />}
    </section>
  );
}
