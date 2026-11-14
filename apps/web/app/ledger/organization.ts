import { apiGet } from '../api';

let pending: Promise<string | null> | null = null;

/**
 * The organization's name, fetched once per page load and shared by everything that shows it (the top bar and the
 * overview greeting). A failure resolves to null and is retried on the next page load, never shown as a name.
 */
export function loadOrganizationName() {
  pending ??= apiGet<{ name: string }>('/organization/branding')
    .then((branding) => branding.name)
    .catch(() => null);
  return pending;
}
