import { loadEnvFile } from 'node:process';
import { existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createRequire } from 'node:module';
import { createConnection } from 'node:net';
import { spawn } from 'node:child_process';

const root = fileURLToPath(new URL('../../', import.meta.url));
process.chdir(root);
for (const file of ['apps/api/.env', '.env']) {
  if (existsSync(file)) loadEnvFile(file);
}
if (process.env.NODE_ENV === 'production')
  throw new Error('Local development requires NODE_ENV=development. Keep production configuration separate.');
process.env.NODE_ENV = 'development';
process.env.DATABASE_URL ||= 'postgresql://citisphere:change-this-locally@localhost:5432/citisphere?schema=public';
process.env.REDIS_URL ||= 'redis://localhost:6379';
process.env.BULLMQ_ENABLED ||= 'true';
if (!process.env.SMTP_HOST?.trim()) {
  process.env.SMTP_HOST = 'localhost';
  process.env.SMTP_PORT = '1025';
  process.env.SMTP_SECURE = 'false';
  process.env.SMTP_USER = '';
  process.env.SMTP_PASSWORD = '';
} else {
  process.env.SMTP_PORT ||= '587';
  process.env.SMTP_SECURE ||= 'false';
}
process.env.SMTP_FROM ||= 'CitiSphere <no-reply@citisphere.local>';
const require = createRequire(path.join(root, 'apps/api/package.json'));
const { Pool } = require('pg');
function reachable(port, host = '127.0.0.1') {
  return new Promise((resolve) => {
    const socket = createConnection({ port, host });
    socket.setTimeout(1500);
    const finish = (value) => {
      socket.destroy();
      resolve(value);
    };
    socket.once('connect', () => finish(true));
    socket.once('error', () => finish(false));
    socket.once('timeout', () => finish(false));
  });
}
const pool = new Pool({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 3000 });
try {
  await pool.query('SELECT 1');
  const result = await pool.query(`SELECT to_regclass('public."Organization"') AS table_name`);
  if (!result.rows[0].table_name) throw new Error('Database tables are missing. Run pnpm db:deploy.');
  const applied = await pool.query('SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL');
  const done = new Set(applied.rows.map((row) => row.migration_name));
  const pending = readdirSync(path.join(root, 'apps/api/prisma/migrations'), { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !done.has(entry.name))
    .map((entry) => entry.name);
  if (pending.length) throw new Error(`Database migrations are pending (${pending.join(', ')}). Run pnpm db:deploy.`);
  console.log('PASS PostgreSQL authentication and application schema');
} catch (error) {
  console.error(
    error.message?.includes('migrations are pending')
      ? `${error.message} No data was changed.`
      : `Database check failed (${error.code ?? 'schema'}). Check apps/api/.env credentials and run pnpm db:deploy. No data was changed.`,
  );
  process.exitCode = 1;
} finally {
  await pool.end();
}
if (process.exitCode) process.exit(process.exitCode);
const running = new Set();
for (const port of [3000, 4000]) {
  const busy = await reachable(port);
  let healthy = false;
  if (busy) {
    try {
      const response = await fetch(`http://localhost:${port}${port === 3000 ? '/api/health' : '/api/v1/ready'}`, {
        signal: AbortSignal.timeout(10000),
      });
      const body = await response.json();
      healthy =
        response.ok &&
        body.service === (port === 3000 ? 'citisphere-web' : 'citisphere-api') &&
        body.status === (port === 3000 ? 'ok' : 'ready');
    } catch {
      /* An occupied port does not necessarily belong to CitiSphere. */
    }
  }
  console.log(`${healthy ? 'RUNNING CitiSphere on' : busy ? 'BUSY unverified service on' : 'FREE'} port ${port}`);
  if (healthy) running.add(port);
  if (busy && !healthy && process.argv.includes('--start')) {
    console.error(
      `Port ${port} is occupied but its CitiSphere health check did not pass. Check the existing terminal before restarting. No process was killed.`,
    );
    process.exit(1);
  }
}
const redisUrl = new URL(process.env.REDIS_URL ?? 'redis://localhost:6379');
const redisReady = await reachable(Number(redisUrl.port || 6379), redisUrl.hostname);
const smtpReady =
  Boolean(process.env.SMTP_HOST && process.env.SMTP_FROM) &&
  (await reachable(Number(process.env.SMTP_PORT || 587), process.env.SMTP_HOST));
console.log(`${redisReady ? 'PASS' : 'MISSING'} Redis`);
console.log(
  `${smtpReady ? 'PASS' : 'MISSING'} SMTP: invitations and password-reset delivery require a running mail server`,
);
if (process.argv.includes('--start')) {
  if (running.size === 2) {
    console.log(
      'CitiSphere web and API are already running at http://localhost:3000. Keep the existing server terminal open.',
    );
  } else {
    const args = ['--parallel'];
    if (!running.has(4000)) args.push('--filter', '@citisphere/api');
    if (!running.has(3000)) args.push('--filter', '@citisphere/web');
    if (redisReady && smtpReady) args.push('--filter', '@citisphere/worker');
    else console.log('Starting web and API only. Email delivery is not available until Redis and SMTP are configured.');
    args.push('dev');
    console.log('Website: http://localhost:3000 | API readiness: http://localhost:4000/api/v1/ready');
    const command = process.platform === 'win32' ? (process.env.ComSpec ?? 'cmd.exe') : 'pnpm';
    const commandArgs = process.platform === 'win32' ? ['/d', '/s', '/c', `pnpm ${args.join(' ')}`] : args;
    const child = spawn(command, commandArgs, {
      cwd: root,
      stdio: 'inherit',
      env: {
        ...process.env,
        NEXT_PUBLIC_API_URL: '/api/citisphere',
        API_PROXY_TARGET: 'http://localhost:4000/api/v1',
        WEB_ORIGIN: 'http://localhost:3000',
        STORAGE_DRIVER: 'local',
      },
    });
    child.on('error', () => {
      console.error('Unable to start pnpm. Check that pnpm is installed.');
      process.exitCode = 1;
    });
    child.on('exit', (code) => {
      process.exitCode = code ?? 1;
    });
  }
}
