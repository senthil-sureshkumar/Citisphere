import { config } from 'dotenv';
import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { randomBytes } from 'node:crypto';
import { Pool } from 'pg';

export type E2eDatabase = {
  connectionString: string;
  schema: string;
  dispose: () => Promise<void>;
};

export async function createE2eDatabase(): Promise<E2eDatabase> {
  config({ path: resolve(__dirname, '../../../.env'), quiet: true });
  const configuredUrl = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!configuredUrl) throw new Error('TEST_DATABASE_URL or DATABASE_URL is required for API E2E tests');

  const adminUrl = new URL(configuredUrl);
  if (!process.env.TEST_DATABASE_URL && !['localhost', '127.0.0.1', '::1'].includes(adminUrl.hostname)) {
    throw new Error('Refusing to derive an E2E database from a non-local DATABASE_URL; set TEST_DATABASE_URL');
  }

  const schema = `citisphere_e2e_${process.pid}_${randomBytes(6).toString('hex')}`;
  const quotedSchema = `"${schema}"`;
  const admin = new Pool({ connectionString: adminUrl.toString(), max: 1 });
  await admin.query(`CREATE SCHEMA ${quotedSchema}`);

  const migrationClient = await admin.connect();
  try {
    await migrationClient.query(`SET search_path TO ${quotedSchema}`);
    const migrationsRoot = resolve(__dirname, '../prisma/migrations');
    const migrationDirectories = (await readdir(migrationsRoot, { withFileTypes: true }))
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
    for (const directory of migrationDirectories) {
      const sql = await readFile(resolve(migrationsRoot, directory, 'migration.sql'), 'utf8');
      await migrationClient.query(sql);
    }
  } catch (error) {
    await admin.query(`DROP SCHEMA IF EXISTS ${quotedSchema} CASCADE`);
    await admin.end();
    throw error;
  } finally {
    migrationClient.release();
  }

  const scopedUrl = new URL(adminUrl);
  scopedUrl.searchParams.delete('schema');
  scopedUrl.searchParams.set('options', `-c search_path=${schema}`);

  return {
    connectionString: scopedUrl.toString(),
    schema,
    dispose: async () => {
      await admin.query(`DROP SCHEMA IF EXISTS ${quotedSchema} CASCADE`);
      await admin.end();
    },
  };
}
