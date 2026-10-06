import { Controller, Get, Req } from '@nestjs/common';
import type { Request } from 'express';
import { Roles } from '../common/roles.decorator';
import { RoleCode } from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
@Roles(RoleCode.HR)
@Controller('audit')
export class AuditController {
  constructor(private readonly prisma: PrismaService) {}
  @Get() list(@Req() request: Request) {
    return this.prisma.auditLog.findMany({
      where: { organizationId: request.auth!.organizationId },
      include: { actor: { select: { email: true, employee: { select: { firstName: true, lastName: true } } } } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }
}
