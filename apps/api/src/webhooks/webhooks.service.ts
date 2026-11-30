import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import type { AuthContext } from '../auth/auth.types';
import { requireOrganizationHr } from '../auth/organization-scope';
import { PrismaService } from '../prisma/prisma.service';
import { CreateWebhookDto, UpdateWebhookDto } from './webhooks.dto';
import { signWebhook, webhookUrlProblem, WEBHOOK_EVENTS } from './webhook-signing';

const TIMEOUT_MS = 5000;

@Injectable()
export class WebhooksService {
  private readonly logger = new Logger(WebhooksService.name);
  constructor(private readonly prisma: PrismaService) {}

  // Local http targets are allowed only when explicitly enabled for development.
  private get allowLocal() {
    return process.env.WEBHOOKS_ALLOW_LOCAL === 'true' && process.env.NODE_ENV !== 'production';
  }

  events() {
    return [...WEBHOOK_EVENTS];
  }

  async list(auth: AuthContext) {
    requireOrganizationHr(auth);
    const endpoints = await this.prisma.webhookEndpoint.findMany({
      where: { organizationId: auth.organizationId },
      orderBy: { createdAt: 'desc' },
      select: { id: true, url: true, events: true, active: true, createdAt: true },
    });
    const recent = await this.prisma.webhookDelivery.findMany({
      where: { organizationId: auth.organizationId },
      orderBy: { createdAt: 'desc' },
      take: 25,
      select: {
        id: true,
        endpointId: true,
        event: true,
        success: true,
        responseStatus: true,
        error: true,
        durationMs: true,
        createdAt: true,
      },
    });
    return { endpoints, recentDeliveries: recent };
  }

  /** The secret is returned once, here, and never again. */
  async create(auth: AuthContext, input: CreateWebhookDto) {
    requireOrganizationHr(auth);
    const problem = await webhookUrlProblem(input.url, this.allowLocal);
    if (problem) throw new BadRequestException(problem);
    const count = await this.prisma.webhookEndpoint.count({ where: { organizationId: auth.organizationId } });
    if (count >= 10) throw new BadRequestException('A company can have up to 10 webhook endpoints');
    const secret = `whsec_${randomBytes(24).toString('hex')}`;
    const endpoint = await this.prisma.webhookEndpoint.create({
      data: { organizationId: auth.organizationId, url: input.url, events: [...new Set(input.events)], secret },
    });
    await this.audit(auth, 'WEBHOOK_CREATED', endpoint.id);
    return { id: endpoint.id, url: endpoint.url, events: endpoint.events, active: endpoint.active, secret };
  }

  async update(auth: AuthContext, id: string, input: UpdateWebhookDto) {
    requireOrganizationHr(auth);
    const found = await this.prisma.webhookEndpoint.findFirst({ where: { id, organizationId: auth.organizationId } });
    if (!found) throw new NotFoundException('Webhook not found');
    const updated = await this.prisma.webhookEndpoint.update({
      where: { id },
      data: {
        ...(input.active === undefined ? {} : { active: input.active }),
        ...(input.events ? { events: [...new Set(input.events)] } : {}),
      },
      select: { id: true, url: true, events: true, active: true },
    });
    await this.audit(auth, 'WEBHOOK_UPDATED', id);
    return updated;
  }

  async remove(auth: AuthContext, id: string) {
    requireOrganizationHr(auth);
    const found = await this.prisma.webhookEndpoint.findFirst({ where: { id, organizationId: auth.organizationId } });
    if (!found) throw new NotFoundException('Webhook not found');
    await this.prisma.webhookEndpoint.delete({ where: { id } });
    await this.audit(auth, 'WEBHOOK_DELETED', id);
    return { deleted: true };
  }

  async test(auth: AuthContext, id: string) {
    requireOrganizationHr(auth);
    const endpoint = await this.prisma.webhookEndpoint.findFirst({
      where: { id, organizationId: auth.organizationId },
    });
    if (!endpoint) throw new NotFoundException('Webhook not found');
    return this.deliver(endpoint, 'webhook.test', { message: 'This is a test delivery from CitiSphere.' });
  }

  /** Fire and forget: a slow or broken receiver must never delay or fail the action that triggered it. */
  emit(organizationId: string, event: (typeof WEBHOOK_EVENTS)[number], data: Record<string, unknown>) {
    void this.prisma.webhookEndpoint
      .findMany({ where: { organizationId, active: true, events: { has: event } } })
      .then((endpoints) => Promise.all(endpoints.map((endpoint) => this.deliver(endpoint, event, data))))
      .catch((error: unknown) =>
        this.logger.warn(`Webhook dispatch failed: ${error instanceof Error ? error.message : 'unknown'}`),
      );
  }

  private async deliver(
    endpoint: { id: string; organizationId: string; url: string; secret: string },
    event: string,
    data: Record<string, unknown>,
  ) {
    const started = Date.now();
    const body = JSON.stringify({
      id: `evt_${randomBytes(8).toString('hex')}`,
      event,
      createdAt: new Date().toISOString(),
      data,
    });
    const timestamp = String(Math.floor(Date.now() / 1000));
    let responseStatus: number | null = null;
    let error: string | null = null;
    try {
      // Re-checked at send time so a host that later resolves to a private address is still refused.
      const problem = await webhookUrlProblem(endpoint.url, this.allowLocal);
      if (problem) throw new Error(problem);
      const response = await fetch(endpoint.url, {
        method: 'POST',
        redirect: 'manual',
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'CitiSphere-Webhooks/1',
          'X-CitiSphere-Event': event,
          'X-CitiSphere-Timestamp': timestamp,
          'X-CitiSphere-Signature': signWebhook(endpoint.secret, timestamp, body),
        },
        body,
      });
      responseStatus = response.status;
      if (!response.ok) error = `Receiver answered ${response.status}`;
    } catch (caught) {
      error = caught instanceof Error ? caught.message.slice(0, 200) : 'Delivery failed';
    }
    const success = error === null;
    await this.prisma.webhookDelivery
      .create({
        data: {
          organizationId: endpoint.organizationId,
          endpointId: endpoint.id,
          event,
          success,
          responseStatus,
          error,
          durationMs: Date.now() - started,
        },
      })
      .catch(() => undefined);
    return { success, responseStatus, error };
  }

  private audit(auth: AuthContext, action: string, resourceId: string) {
    return this.prisma.auditLog.create({
      data: {
        organizationId: auth.organizationId,
        actorUserId: auth.userId,
        action,
        resourceType: 'WebhookEndpoint',
        resourceId,
      },
    });
  }
}
