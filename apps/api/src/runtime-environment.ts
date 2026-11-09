/**
 * True for every environment that is not plainly local development or a test run.
 *
 * Security behaviour (CSRF origin checks, Secure cookies, hidden dev tokens, no default credentials, API docs off)
 * must not depend on NODE_ENV being exactly "production": a hosted "staging" or "preview" deployment is reachable by
 * other people and needs the same protection. An unset NODE_ENV is treated as local development.
 */
export function isProductionLike(): boolean {
  const environment = (process.env.NODE_ENV ?? '').trim().toLowerCase();
  return !['', 'development', 'test'].includes(environment);
}
