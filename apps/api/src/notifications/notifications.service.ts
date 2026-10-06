import { Injectable, NotFoundException } from '@nestjs/common';
import type { AuthContext } from '../auth/auth.types';
import { PrismaService } from '../prisma/prisma.service';
@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}
  list(auth: AuthContext) {
    return this.prisma.notification.findMany({
      where: { organizationId: auth.organizationId, userId: auth.userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }
  readAll(auth: AuthContext) {
    return this.prisma.notification.updateMany({
      where: { organizationId: auth.organizationId, userId: auth.userId, status: { not: 'READ' } },
      data: { status: 'READ', readAt: new Date() },
    });
  }
  async read(auth: AuthContext, id: string) {
    const item = await this.prisma.notification.findFirst({
      where: { id, organizationId: auth.organizationId, userId: auth.userId },
    });
    if (!item) throw new NotFoundException('Notification not found');
    return this.prisma.notification.update({ where: { id }, data: { status: 'READ', readAt: new Date() } });
  }
}
