import { apiGet } from '../api';

export type OrganizationLoad = { name: string | null; failed: boolean };

let pending: Promise<OrganizationLoad> | null = null;

/**
 * The organization's name, fetched once per page load and shared by everything that shows it. Only a success is
 * remembered: a failure reports `failed: true` so the caller can say so and offer a retry, and the next call asks
 * the API again. A failed load is never shown as a name.
 */
export function loadOrganization(): Promise<OrganizationLoad> {
  pending ??= apiGet<{ name: string }>('/organization/branding')
    .then((branding): OrganizationLoad => ({ name: branding.name, failed: false }))
    .catch((): OrganizationLoad => {
      pending = null;
      return { name: null, failed: true };
    });
  return pending;
}

/** For pages where the name only decorates a greeting: it simply reads as absent when it could not be loaded. */
export const loadOrganizationName = () => loadOrganization().then((result) => result.name);
