const LOOPBACK_HOSTS = ['127.0.0.1', 'localhost', '::1', '[::1]'];

/**
 * Browser tests sign in, create sessions and seed data, so they must never touch a real database. The target has
 * to be named explicitly, be on this machine, use a database whose name marks it as a test database, and avoid
 * 5432, the port the local demo database uses.
 */
export function assertDisposableDatabase(url: string | undefined) {
  if (!url)
    throw new Error('Set E2E_DATABASE_URL to a disposable PostgreSQL database (see docs/design/BROWSER_TESTING.md).');
  const target = new URL(url);
  const database = decodeURIComponent(target.pathname.slice(1));
  if (!LOOPBACK_HOSTS.includes(target.hostname)) throw new Error('E2E_DATABASE_URL must point at this machine.');
  if (!/(audit|e2e|test)/i.test(database))
    throw new Error('E2E_DATABASE_URL must name a test database (its name must contain "audit", "e2e" or "test").');
  if ((target.port || '5432') === '5432')
    throw new Error('Port 5432 is the demo database; use a disposable container.');
  return url;
}
