import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { loadEnvFile } from 'node:process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
process.chdir(root);

for (const file of ['apps/api/.env', '.env']) {
  if (existsSync(file)) loadEnvFile(file);
}

if (process.env.NODE_ENV === 'production') {
  throw new Error('pnpm db:setup is for local development only. Use pnpm db:deploy in deployed environments.');
}

const env = {
  ...process.env,
  NODE_ENV: 'development',
  DATABASE_URL:
    process.env.DATABASE_URL || 'postgresql://citisphere:change-this-locally@localhost:5432/citisphere?schema=public',
};
const steps = [
  ['Generate Prisma client', ['db:generate']],
  ['Apply committed migrations', ['db:deploy']],
  ['Apply fictional development seed', ['db:seed']],
];

for (const [label, args] of steps) {
  console.log(`\n${label}`);
  const command = process.platform === 'win32' ? (process.env.ComSpec ?? 'cmd.exe') : 'pnpm';
  const commandArgs = process.platform === 'win32' ? ['/d', '/s', '/c', `pnpm ${args.join(' ')}`] : args;
  const result = spawnSync(command, commandArgs, { cwd: root, env, stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

console.log('\nLocal database is ready. Start CitiSphere with pnpm dev.');
