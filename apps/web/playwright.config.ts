import { defineConfig } from '@playwright/test';
import { assertDisposableDatabase } from './e2e/support/database-guard';

/**
 * Browser tests run the real API and web app against a disposable PostgreSQL database, never the demo database.
 * Start one first (see docs/design/BROWSER_TESTING.md), then:
 *
 *   E2E_DATABASE_URL=postgresql://audit:audit@127.0.0.1:55432/audit pnpm --filter @citisphere/web test:e2e
 */
const databaseUrl = assertDisposableDatabase(process.env.E2E_DATABASE_URL);
const apiPort = 4100;
const webPort = 3100;
const webOrigin = `http://localhost:${webPort}`;
const useJavaApi = process.env.E2E_API === 'java';

/** The Java API takes a JDBC URL and separate credentials instead of one connection string. */
function javaDatabaseEnv(connection: string) {
  const url = new URL(connection);
  return {
    DB_URL: `jdbc:postgresql://${url.host}${url.pathname}?stringtype=unspecified`,
    DB_USER: decodeURIComponent(url.username),
    DB_PASSWORD: decodeURIComponent(url.password),
  };
}

export default defineConfig({
  testDir: './e2e',
  outputDir: './e2e/.results',
  // One worker: the tests share one seeded database and the API rate-limits sign-in.
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  globalSetup: './e2e/support/global-setup.ts',
  use: {
    baseURL: webOrigin,
    // Locally the installed Chrome is used; CI installs Chromium with `playwright install chromium`.
    channel: process.env.CI ? undefined : 'chrome',
    trace: 'retain-on-failure',
  },
  webServer: [
    useJavaApi
      ? {
          // Run `mvn -q package -DskipTests` in apps/api-java first so the jar exists.
          command: 'java -jar target/citisphere-core-0.1.0-SNAPSHOT.jar',
          cwd: '../api-java',
          url: `http://127.0.0.1:${apiPort}/api/v1/health`,
          reuseExistingServer: false,
          timeout: 120_000,
          env: {
            ...javaDatabaseEnv(databaseUrl),
            PORT: String(apiPort),
            WEB_ORIGIN: webOrigin,
            THROTTLE_DEFAULT_LIMIT: '5000',
          },
        }
      : {
          command: 'node dist/src/main.js',
          cwd: '../api',
          url: `http://127.0.0.1:${apiPort}/api/v1/health`,
          reuseExistingServer: false,
          env: {
            DATABASE_URL: databaseUrl,
            PORT: String(apiPort),
            NODE_ENV: 'development',
            WEB_ORIGIN: webOrigin,
            // Every page load makes several API calls from one address; sign-in keeps its own, stricter limit.
            THROTTLE_DEFAULT_LIMIT: '5000',
          },
        },
    {
      command: `pnpm exec next dev --port ${webPort}`,
      url: webOrigin,
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        API_PROXY_TARGET: `http://127.0.0.1:${apiPort}/api/v1`,
        NEXT_PUBLIC_API_URL: '/api/citisphere',
        NEXT_PUBLIC_SITE_URL: webOrigin,
      },
    },
  ],
});
