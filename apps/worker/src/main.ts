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

// Anything other than local development or tests (staging, preview, ...) gets production-grade safeguards.
const productionLike = !['', 'development', 'test'].includes((process.env.NODE_ENV ?? '').trim().toLowerCase());
const bullmqEnabled = process.env.BULLMQ_ENABLED === 'true';
if (bullmqEnabled && productionLike && !process.env.REDIS_URL) {
  throw new Error('REDIS_URL is required when BULLMQ_ENABLED=true');
}
const redis = bullmqEnabled
  ? new IORedis(process.env.REDIS_URL ?? 'redis://localhost:6379', { maxRetriesPerRequest: null })
  : null;
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
// An idle client losing its connection must not take the whole process down.
pool.on('error', (error) => console.error(JSON.stringify({ event: 'database.pool.error', message: error.message })));
const smtpConfigured = Boolean(process.env.SMTP_HOST && process.env.SMTP_FROM);
const transporter = smtpConfigured
  ? nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT ?? 587),
      secure: process.env.SMTP_SECURE === 'true',
      requireTLS: productionLike || process.env.SMTP_REQUIRE_TLS === 'true',
      // Well below the 10-minute stale-claim lease, so a slow send cannot outlive its claim.
      connectionTimeout: 15_000,
      socketTimeout: 60_000,
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD } : undefined,
      tls: {
        rejectUnauthorized: productionLike || process.env.SMTP_ALLOW_INVALID_CERTIFICATES !== 'true',
      },
    })
  : null;

if (productionLike && (!smtpConfigured || !process.env.SMTP_USER || !process.env.SMTP_PASSWORD)) {
  throw new Error('Production email delivery requires SMTP_HOST, SMTP_USER, SMTP_PASSWORD and SMTP_FROM');
}

function escapeHtml(value: unknown) {
  return String(value ?? '').replace(
    /[&<>'"]/g,
    (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[character]!,
  );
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
  if (row.template === 'LOGIN_VERIFICATION') {
    return {
      text: `Hello ${String(row.payload.firstName ?? '')}, your CitiSphere verification code is ${String(row.payload.code ?? '')}. It expires in ${String(row.payload.expiresInMinutes ?? 10)} minutes.`,
      html: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:32px;color:#202420"><p style="color:#647fd2;font-weight:700;letter-spacing:.08em">CITISPHERE SECURITY</p><h1 style="font-size:28px">Confirm your sign-in</h1><p>Hello ${firstName},</p><p>Use this one-time code to finish signing in to ${escapeHtml(row.payload.organizationName ?? 'your company')}.</p><p style="font-size:32px;letter-spacing:.25em;font-weight:800;padding:18px 20px;background:#f2f5f2;border-radius:12px;text-align:center">${escapeHtml(row.payload.code)}</p><p style="color:#6e7772;font-size:13px">The code expires in ${escapeHtml(row.payload.expiresInMinutes ?? 10)} minutes. Never share it with anyone.</p></div>`,
    };
  }
  if (row.template === 'EMAIL_VERIFICATION') {
    return {
      text: `Hello ${String(row.payload.firstName ?? '')}, your CitiSphere email verification code is ${String(row.payload.code ?? '')}. It expires in ${String(row.payload.expiresInMinutes ?? 10)} minutes.`,
      html: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:32px;color:#202420"><p style="color:#647fd2;font-weight:700;letter-spacing:.08em">CITISPHERE SECURITY</p><h1 style="font-size:28px">Verify your email</h1><p>Hello ${firstName},</p><p>Use this one-time code to verify your email for ${escapeHtml(row.payload.organizationName ?? 'your company')}.</p><p style="font-size:32px;letter-spacing:.25em;font-weight:800;padding:18px 20px;background:#f2f5f2;border-radius:12px;text-align:center">${escapeHtml(row.payload.code)}</p><p style="color:#6e7772;font-size:13px">The code expires in ${escapeHtml(row.payload.expiresInMinutes ?? 10)} minutes. Never share it with anyone.</p></div>`,
    };
  }
  if (row.template === 'PASSWORD_RESET_OTP') {
    return {
      text: `Hello ${String(row.payload.firstName ?? '')}, your CitiSphere password reset code is ${String(row.payload.code ?? '')}. It expires in ${String(row.payload.expiresInMinutes ?? 10)} minutes.`,
      html: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:32px;color:#202420"><p style="color:#647fd2;font-weight:700;letter-spacing:.08em">CITISPHERE SECURITY</p><h1 style="font-size:28px">Reset your password</h1><p>Hello ${firstName},</p><p>Use this one-time code to continue resetting your ${escapeHtml(row.payload.organizationName ?? '')} CitiSphere password.</p><p style="font-size:32px;letter-spacing:.25em;font-weight:800;padding:18px 20px;background:#f2f5f2;border-radius:12px;text-align:center">${escapeHtml(row.payload.code)}</p><p style="color:#6e7772;font-size:13px">The code expires in ${escapeHtml(row.payload.expiresInMinutes ?? 10)} minutes. Ignore this message if you did not request it.</p></div>`,
    };
  }
  if (row.template === 'SECURITY_NOTICE') {
    return {
      text: `Hello ${String(row.payload.firstName ?? '')}, ${String(row.payload.action ?? 'Your CitiSphere security settings changed.')}`,
      html: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:32px;color:#202420"><p style="color:#647fd2;font-weight:700;letter-spacing:.08em">CITISPHERE SECURITY</p><h1 style="font-size:28px">Security setting changed</h1><p>Hello ${firstName},</p><p>${escapeHtml(row.payload.action)}</p><p style="color:#6e7772;font-size:13px">If you did not make this change, reset your password and contact your People Operations team immediately.</p></div>`,
    };
  }
  throw new Error(`Unsupported email template: ${row.template}`);
}

async function claimEmail(client: PoolClient) {
  try {
    await client.query('BEGIN');
    await client.query(
      `UPDATE "EmailOutbox" SET "status" = 'PENDING', "lastError" = 'Delivery interrupted; safely queued again', "updatedAt" = NOW() WHERE "status" = 'PROCESSING' AND "updatedAt" < NOW() - INTERVAL '10 minutes'`,
    );
    const result = await client.query<OutboxRow>(
      `SELECT "id", "recipient", "subject", "template", "payload", "attempts" FROM "EmailOutbox" WHERE "status" = 'PENDING' AND "nextAttemptAt" <= NOW() ORDER BY "nextAttemptAt" ASC, "createdAt" ASC FOR UPDATE SKIP LOCKED LIMIT 1`,
    );
    const row = result.rows[0];
    if (!row) {
      await client.query('COMMIT');
      return null;
    }
    await client.query(
      `UPDATE "EmailOutbox" SET "status" = 'PROCESSING', "attempts" = "attempts" + 1, "updatedAt" = NOW() WHERE "id" = $1`,
      [row.id],
    );
    await client.query('COMMIT');
    return row;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  }
}

const SENSITIVE_TEMPLATES_SQL = `'EMPLOYEE_ACTIVATION', 'PASSWORD_RESET', 'LOGIN_VERIFICATION', 'EMAIL_VERIFICATION', 'PASSWORD_RESET_OTP'`;

async function processEmailOutbox() {
  if (!transporter) return;
  // Hold the database client only for the claim, never across the SMTP send.
  const client = await pool.connect();
  let row: OutboxRow | null;
  try {
    row = await claimEmail(client);
  } finally {
    client.release();
  }
  if (!row) return;
  // Completion updates apply only while this attempt still owns the row.
  const claimedAttempts = row.attempts + 1;
  let providerId: string | null;
  try {
    const result = await transporter.sendMail({
      from: process.env.SMTP_FROM,
      to: row.recipient,
      subject: row.subject,
      ...renderEmail(row),
    });
    providerId = result.messageId || null;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown email delivery error';
    const nextStatus = claimedAttempts >= 5 ? 'FAILED' : 'PENDING';
    const delayMinutes = Math.min(60, 2 ** Math.min(row.attempts, 5));
    await pool.query(
      `UPDATE "EmailOutbox"
       SET "status" = $2::"EmailStatus", "lastError" = $3, "nextAttemptAt" = NOW() + ($4 * INTERVAL '1 minute'), "updatedAt" = NOW(),
           "payload" = CASE WHEN $2 = 'FAILED' AND "template" IN (${SENSITIVE_TEMPLATES_SQL})
             THEN '{"redacted":true}'::jsonb ELSE "payload" END
       WHERE "id" = $1 AND "status" = 'PROCESSING' AND "attempts" = $5`,
      [row.id, nextStatus, message.slice(0, 1000), delayMinutes, claimedAttempts],
    );
    console.error(JSON.stringify({ event: 'email.failed', outboxId: row.id, message }));
    return;
  }
  // The email has left: a failure recording that must not cause another send attempt here.
  await pool.query(
    `UPDATE "EmailOutbox"
     SET "status" = 'SENT', "sentAt" = NOW(), "providerId" = $2, "lastError" = NULL,
         "payload" = CASE WHEN "template" IN (${SENSITIVE_TEMPLATES_SQL})
           THEN '{"redacted":true}'::jsonb ELSE "payload" END,
         "updatedAt" = NOW()
     WHERE "id" = $1 AND "status" = 'PROCESSING' AND "attempts" = $3`,
    [row.id, providerId, claimedAttempts],
  );
  console.log(JSON.stringify({ event: 'email.sent', outboxId: row.id, template: row.template }));
}

let draining = false;

/** Runs on a timer, so it must contain its failures: a database outage is retried on the next tick. */
async function drainEmailOutbox() {
  if (!transporter || draining) return;
  draining = true;
  try {
    for (let count = 0; count < 20; count += 1) {
      const pending = await pool.query<{ count: string }>(
        `SELECT COUNT(*)::text AS "count" FROM "EmailOutbox" WHERE "status" = 'PENDING' AND "nextAttemptAt" <= NOW()`,
      );
      if (Number(pending.rows[0]?.count ?? 0) === 0) return;
      await processEmailOutbox();
    }
  } catch (error) {
    console.error(
      JSON.stringify({ event: 'outbox.failed', message: error instanceof Error ? error.message : String(error) }),
    );
  } finally {
    draining = false;
  }
}

const queueWorker = redis
  ? new Worker(
      'citisphere-jobs',
      async (job) => {
        console.log(JSON.stringify({ event: 'job.started', jobId: job.id, name: job.name }));
        return { completedAt: new Date().toISOString() };
      },
      { connection: redis },
    )
  : null;

queueWorker?.on('completed', (job) => console.log(JSON.stringify({ event: 'job.completed', jobId: job.id })));
queueWorker?.on('failed', (job, error) =>
  console.error(JSON.stringify({ event: 'job.failed', jobId: job?.id, message: error.message })),
);

const outboxTimer = setInterval(() => void drainEmailOutbox(), 5_000);
void drainEmailOutbox();

async function shutdown() {
  clearInterval(outboxTimer);
  await queueWorker?.close();
  await redis?.quit();
  await pool.end();
  process.exit(0);
}
process.on('SIGINT', () => void shutdown());
process.on('SIGTERM', () => void shutdown());
if (transporter)
  void transporter
    .verify()
    .then(() => console.log(JSON.stringify({ event: 'email.provider.ready', provider: 'smtp' })))
    .catch((error) =>
      console.error(
        JSON.stringify({
          event: 'email.provider.failed',
          provider: 'smtp',
          message: error instanceof Error ? error.message : String(error),
        }),
      ),
    );
console.log(
  JSON.stringify({
    service: 'citisphere-worker',
    status: 'ready',
    emailDelivery: smtpConfigured ? 'smtp' : 'disabled-until-smtp-configured',
    bullmq: bullmqEnabled ? 'enabled' : 'disabled-no-producers',
  }),
);
