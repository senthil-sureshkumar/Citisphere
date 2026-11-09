import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import nodemailer from 'nodemailer';
import { PrismaService } from '../prisma/prisma.service';

type OutboxRow = {
  id: string;
  recipient: string;
  subject: string;
  template: string;
  payload: Record<string, unknown>;
  attempts: number;
};

function escapeHtml(value: unknown) {
  return String(value ?? '').replace(
    /[&<>'"]/g,
    (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[character]!,
  );
}

export function renderEmail(row: OutboxRow) {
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

export const SENSITIVE_TEMPLATES = new Set([
  'EMPLOYEE_ACTIVATION',
  'PASSWORD_RESET',
  'LOGIN_VERIFICATION',
  'EMAIL_VERIFICATION',
  'PASSWORD_RESET_OTP',
]);

@Injectable()
export class EmailDeliveryService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(EmailDeliveryService.name);
  private timer?: NodeJS.Timeout;
  private draining = false;

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit() {
    if (process.env.EMAIL_DELIVERY_MODE !== 'embedded') return;
    const interval = Number(process.env.EMAIL_DELIVERY_POLL_MS ?? 5_000);
    this.timer = setInterval(() => void this.drain(), interval);
    this.timer.unref();
    void this.drain();
    this.logger.log('Embedded durable email-outbox delivery enabled');
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  private async claim() {
    return this.prisma.$transaction(async (transaction) => {
      await transaction.$executeRaw`
        UPDATE "EmailOutbox"
        SET "status" = 'PENDING', "lastError" = 'Delivery interrupted; safely queued again', "updatedAt" = NOW()
        WHERE "status" = 'PROCESSING' AND "updatedAt" < NOW() - INTERVAL '10 minutes'
      `;
      const rows = await transaction.$queryRaw<OutboxRow[]>`
        SELECT "id", "recipient", "subject", "template", "payload", "attempts"
        FROM "EmailOutbox"
        WHERE "status" = 'PENDING' AND "nextAttemptAt" <= NOW()
        ORDER BY "nextAttemptAt" ASC, "createdAt" ASC
        FOR UPDATE SKIP LOCKED
        LIMIT 1
      `;
      const row = rows[0];
      if (!row) return null;
      await transaction.emailOutbox.update({
        where: { id: row.id },
        data: { status: 'PROCESSING', attempts: { increment: 1 } },
      });
      return row;
    });
  }

  private async send(row: OutboxRow) {
    const secure = process.env.SMTP_SECURE === 'true';
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT ?? 2525),
      secure,
      requireTLS: !secure,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD },
      tls: { rejectUnauthorized: true },
      connectionTimeout: 15_000,
      socketTimeout: 20_000,
    });
    return transporter.sendMail({
      from: process.env.SMTP_FROM,
      to: row.recipient,
      subject: row.subject,
      ...renderEmail(row),
    });
  }

  /** Updates apply only while this attempt still owns the row, so a stalled sender cannot overwrite a newer one. */
  private ownedBy(row: OutboxRow) {
    return { id: row.id, status: 'PROCESSING' as const, attempts: row.attempts + 1 };
  }

  private async processOne() {
    const row = await this.claim();
    if (!row) return false;
    const sensitive = SENSITIVE_TEMPLATES.has(row.template);
    let providerId: string | null;
    try {
      providerId = (await this.send(row)).messageId || null;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown email delivery error';
      const failed = row.attempts + 1 >= 5;
      const delayMinutes = Math.min(60, 2 ** Math.min(row.attempts, 5));
      await this.prisma.emailOutbox.updateMany({
        where: this.ownedBy(row),
        data: {
          status: failed ? 'FAILED' : 'PENDING',
          lastError: message.slice(0, 1_000),
          nextAttemptAt: new Date(Date.now() + delayMinutes * 60_000),
          // A permanently failed message must not keep a live code or activation link at rest.
          ...(failed && sensitive ? { payload: { redacted: true } } : {}),
        },
      });
      this.logger.error(JSON.stringify({ event: 'email.failed', outboxId: row.id, message }));
      return true;
    }
    // The email has left. If recording that fails, let the error reach drain() rather than sending it again:
    // the row stays PROCESSING until stale recovery, which is the bounded duplicate risk we accept.
    await this.prisma.emailOutbox.updateMany({
      where: this.ownedBy(row),
      data: {
        status: 'SENT',
        sentAt: new Date(),
        providerId,
        lastError: null,
        ...(sensitive ? { payload: { redacted: true } } : {}),
      },
    });
    this.logger.log(JSON.stringify({ event: 'email.sent', outboxId: row.id, template: row.template }));
    return true;
  }

  async drain() {
    if (this.draining || process.env.EMAIL_DELIVERY_MODE !== 'embedded') return;
    this.draining = true;
    try {
      for (let count = 0; count < 20 && (await this.processOne()); count += 1) {
        // Keep batches bounded so request handling remains responsive on free compute.
      }
    } catch (error) {
      this.logger.error(
        JSON.stringify({ event: 'outbox.failed', message: error instanceof Error ? error.message : String(error) }),
      );
    } finally {
      this.draining = false;
    }
  }
}
