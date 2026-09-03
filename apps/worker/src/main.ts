import { Worker } from 'bullmq';
import IORedis from 'ioredis';
import nodemailer from 'nodemailer';
import { Pool, type PoolClient } from 'pg';

type OutboxRow = {
  id: string;
  recipient: string;
  subject: string;
  template: string;
  payload: Record<string, unknown>;
  attempts: number;
};

const redis = new IORedis(process.env.REDIS_URL ?? 'redis://localhost:6379', { maxRetriesPerRequest: null });
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const smtpConfigured = Boolean(process.env.SMTP_HOST && process.env.SMTP_FROM);
const transporter = smtpConfigured ? nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT ?? 587),
  secure: process.env.SMTP_SECURE === 'true',
  auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD } : undefined,
}) : null;

function escapeHtml(value: unknown) {
  return String(value ?? '').replace(/[&<>'"]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[character]!);
}

function renderEmail(row: OutboxRow) {
  const firstName = escapeHtml(row.payload.firstName);
  if (row.template === 'EMPLOYEE_ACTIVATION') {
    const activationUrl = escapeHtml(row.payload.activationUrl);
    return {
      text: `Hello ${String(row.payload.firstName ?? '')}, activate your CitiSphere account: ${String(row.payload.activationUrl ?? '')}. This link expires in ${String(row.payload.expiresInHours ?? 72)} hours.`,
      html: `<div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:auto;padding:32px;color:#202420"><h1 style="font-size:30px">Welcome to CitiSphere</h1><p>Hello ${firstName},</p><p>Your ${escapeHtml(row.payload.organizationName ?? 'company')} workspace is ready. Create your password using the secure, single-use link below.</p><p><a href="${activationUrl}" style="display:inline-block;padding:13px 20px;border-radius:12px;background:#647fd2;color:#fff;text-decoration:none;font-weight:700">Activate account</a></p><p style="color:#6e7772;font-size:13px">The link expires in ${escapeHtml(row.payload.expiresInHours ?? 72)} hours. If you were not expecting this invitation, contact your People Operations team.</p></div>`,
    };
  }
  if (row.template === 'PASSWORD_RESET') {
    const resetUrl = escapeHtml(row.payload.resetUrl);
    return {
      text: `Hello ${String(row.payload.firstName ?? '')}, reset your CitiSphere password: ${String(row.payload.resetUrl ?? '')}. This link expires in ${String(row.payload.expiresInMinutes ?? 30)} minutes.`,
      html: `<div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:auto;padding:32px;color:#202420"><h1 style="font-size:30px">Reset your password</h1><p>Hello ${firstName},</p><p>We received a password reset request for your ${escapeHtml(row.payload.organizationName ?? '')} CitiSphere account.</p><p><a href="${resetUrl}" style="display:inline-block;padding:13px 20px;border-radius:12px;background:#647fd2;color:#fff;text-decoration:none;font-weight:700">Create new password</a></p><p style="color:#6e7772;font-size:13px">This link expires in ${escapeHtml(row.payload.expiresInMinutes ?? 30)} minutes and can be used once. Ignore this message if you did not request it.</p></div>`,
    };
  }
  throw new Error(`Unsupported email template: ${row.template}`);
}

async function claimEmail(client: PoolClient) {
  await client.query('BEGIN');
  await client.query(`UPDATE "EmailOutbox" SET "status" = 'PENDING', "lastError" = 'Delivery interrupted; safely queued again', "updatedAt" = NOW() WHERE "status" = 'PROCESSING' AND "updatedAt" < NOW() - INTERVAL '10 minutes'`);
  const result = await client.query<OutboxRow>(`SELECT "id", "recipient", "subject", "template", "payload", "attempts" FROM "EmailOutbox" WHERE "status" = 'PENDING' ORDER BY "createdAt" ASC FOR UPDATE SKIP LOCKED LIMIT 1`);
  const row = result.rows[0];
  if (!row) { await client.query('COMMIT'); return null; }
  await client.query(`UPDATE "EmailOutbox" SET "status" = 'PROCESSING', "attempts" = "attempts" + 1, "updatedAt" = NOW() WHERE "id" = $1`, [row.id]);
  await client.query('COMMIT');
  return row;
}

async function processEmailOutbox() {
  if (!transporter) return;
  const client = await pool.connect();
  let row: OutboxRow | null = null;
  try {
    row = await claimEmail(client);
    if (!row) return;
    const content = renderEmail(row);
    await transporter.sendMail({ from: process.env.SMTP_FROM, to: row.recipient, subject: row.subject, ...content });
    await pool.query(`UPDATE "EmailOutbox" SET "status" = 'SENT', "sentAt" = NOW(), "lastError" = NULL, "updatedAt" = NOW() WHERE "id" = $1`, [row.id]);
    console.log(JSON.stringify({ event: 'email.sent', outboxId: row.id, recipient: row.recipient }));
  } catch (error) {
    if (row) {
      const message = error instanceof Error ? error.message : 'Unknown email delivery error';
      const nextStatus = row.attempts + 1 >= 5 ? 'FAILED' : 'PENDING';
      await pool.query(`UPDATE "EmailOutbox" SET "status" = $2::"EmailStatus", "lastError" = $3, "updatedAt" = NOW() WHERE "id" = $1`, [row.id, nextStatus, message.slice(0, 1000)]);
      console.error(JSON.stringify({ event: 'email.failed', outboxId: row.id, message }));
    } else {
      console.error(JSON.stringify({ event: 'outbox.failed', message: error instanceof Error ? error.message : String(error) }));
    }
  } finally {
    client.release();
  }
}

async function drainEmailOutbox() {
  if (!transporter) return;
  for (let count = 0; count < 20; count += 1) {
    const pending = await pool.query<{ count: string }>(`SELECT COUNT(*)::text AS "count" FROM "EmailOutbox" WHERE "status" = 'PENDING'`);
    if (Number(pending.rows[0]?.count ?? 0) === 0) return;
    await processEmailOutbox();
  }
}

const queueWorker = new Worker('citisphere-jobs', async (job) => {
  console.log(JSON.stringify({ event: 'job.started', jobId: job.id, name: job.name }));
  return { completedAt: new Date().toISOString() };
}, { connection: redis });

queueWorker.on('completed', (job) => console.log(JSON.stringify({ event: 'job.completed', jobId: job.id })));
queueWorker.on('failed', (job, error) => console.error(JSON.stringify({ event: 'job.failed', jobId: job?.id, message: error.message })));

const outboxTimer = setInterval(() => void drainEmailOutbox(), 5_000);
void drainEmailOutbox();

async function shutdown() {
  clearInterval(outboxTimer);
  await queueWorker.close();
  await redis.quit();
  await pool.end();
  process.exit(0);
}
process.on('SIGINT', () => void shutdown());
process.on('SIGTERM', () => void shutdown());
console.log(JSON.stringify({ service: 'citisphere-worker', status: 'ready', emailDelivery: smtpConfigured ? 'smtp' : 'disabled-until-smtp-configured' }));
