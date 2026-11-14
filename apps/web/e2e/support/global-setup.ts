import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { assertDisposableDatabase } from './database-guard';

/** Brings the disposable database to the current schema and loads the fictional seed data (both are repeatable). */
export default function globalSetup() {
  const databaseUrl = assertDisposableDatabase(process.env.E2E_DATABASE_URL);
  const apiDirectory = resolve(__dirname, '../../../api');
  for (const args of [
    ['exec', 'prisma', 'migrate', 'deploy'],
    ['exec', 'prisma', 'db', 'seed'],
  ]) {
    const result = spawnSync('pnpm', args, {
      cwd: apiDirectory,
      env: { ...process.env, DATABASE_URL: databaseUrl },
      shell: true,
      encoding: 'utf8',
    });
    if (result.status !== 0) throw new Error(`pnpm ${args.join(' ')} failed:\n${result.stdout}\n${result.stderr}`);
  }
}
