import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { AuthContext } from '../auth/auth.types';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class EmailOperationsService {
  constructor(private readonly prisma: PrismaService) {}
  async summary(auth: AuthContext) {
    const [counts, recent] = await Promise.all([
      this.prisma.emailOutbox.groupBy({
        by: ['status'],
        where: { organizationId: auth.organizationId },
        _count: { _all: true },
      }),
      this.prisma.emailOutbox.findMany({
        where: { organizationId: auth.organizationId },
        select: {
          id: true,
          recipient: true,
          subject: true,
          template: true,
          status: true,
          attempts: true,
          lastError: true,
          sentAt: true,
          nextAttemptAt: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
        take: 30,
      }),
    ]);
    return { counts: Object.fromEntries(counts.map((entry) => [entry.status, entry._count._all])), recent };
  }
  async retry(auth: AuthContext, id: string) {
    const message = await this.prisma.emailOutbox.findFirst({ where: { id, organizationId: auth.organizationId } });
    if (!message) throw new NotFoundException('Email delivery record not found');
    if (message.status !== 'FAILED' && message.status !== 'PENDING')
      throw new BadRequestException('Only a failed or waiting email can be retried');
    const payload = message.payload as { redacted?: boolean } | null;
    if (payload?.redacted)
      throw new BadRequestException(
        'This message held a single-use code or link that has been removed. Resend the invitation or request a new code.',
      );
    const requeued = await this.prisma.emailOutbox.updateMany({
      where: { id, organizationId: auth.organizationId, status: message.status },
      data: { status: 'PENDING', attempts: 0, nextAttemptAt: new Date(), lastError: null },
    });
    if (requeued.count !== 1) throw new BadRequestException('This email changed status. Refresh and try again.');
    await this.prisma.auditLog.create({
      data: {
        organizationId: auth.organizationId,
        actorUserId: auth.userId,
        action: 'EMAIL_DELIVERY_REQUEUED',
        resourceType: 'EmailOutbox',
        resourceId: id,
      },
    });
    return { id, status: 'PENDING' as const };
  }
}
