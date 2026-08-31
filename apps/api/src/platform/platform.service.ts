import { ConflictException, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { CreateOrganizationDto, PlatformLoginDto, UpdateOrganizationDto } from './platform.dto';

@Injectable()
export class PlatformService {
  constructor(private readonly prisma: PrismaService) {}

  private secret() {
    const configured = process.env.PLATFORM_TOKEN_SECRET;
    if (process.env.NODE_ENV === 'production' && (!configured || configured.length < 32)) throw new Error('PLATFORM_TOKEN_SECRET must contain at least 32 characters');
    return configured || 'citisphere-local-platform-secret-change-me';
  }

  private safeEqual(left: string, right: string) {
    const a = Buffer.from(left); const b = Buffer.from(right);
    return a.length === b.length && timingSafeEqual(a, b);
  }

  private sign(payload: string) { return createHmac('sha256', this.secret()).update(payload).digest('base64url'); }

  login(input: PlatformLoginDto) {
    const expectedEmail = process.env.PLATFORM_ADMIN_EMAIL || (process.env.NODE_ENV === 'production' ? '' : 'owner@citisphere.local');
    const expectedPassword = process.env.PLATFORM_ADMIN_PASSWORD || (process.env.NODE_ENV === 'production' ? '' : 'CitiSphereAdmin2026!');
    if (!expectedEmail || !expectedPassword || !this.safeEqual(input.email.trim().toLowerCase(), expectedEmail.toLowerCase()) || !this.safeEqual(input.password, expectedPassword)) {
      throw new UnauthorizedException('Platform administrator credentials are invalid');
    }
    const payload = Buffer.from(JSON.stringify({ sub: input.email.trim().toLowerCase(), exp: Date.now() + 8 * 3_600_000 })).toString('base64url');
    return { accessToken: `${payload}.${this.sign(payload)}`, expiresIn: 28_800 };
  }

  authorize(header?: string) {
    const token = header?.startsWith('Bearer ') ? header.slice(7) : '';
    const [payload, signature] = token.split('.');
    if (!payload || !signature || !this.safeEqual(signature, this.sign(payload))) throw new ForbiddenException('Platform administrator access is required');
    try {
      const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString()) as { exp: number };
      if (!decoded.exp || decoded.exp <= Date.now()) throw new Error('expired');
    } catch { throw new ForbiddenException('Platform administrator session is invalid or expired'); }
  }

  list() {
    return this.prisma.organization.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        subscriptions: { where: { status: { in: ['TRIALING', 'ACTIVE', 'PAST_DUE'] } }, orderBy: { createdAt: 'desc' }, take: 1 },
        _count: { select: { employees: true, users: true, invitations: { where: { status: 'PENDING' } } } },
      },
    });
  }

  async create(input: CreateOrganizationDto) {
    const slug = input.slug.trim().toLowerCase(); const email = input.adminEmail.trim().toLowerCase();
    if (await this.prisma.organization.findUnique({ where: { slug } })) throw new ConflictException('That company code is already in use');
    const token = randomBytes(32).toString('base64url'); const tokenHash = createHash('sha256').update(token).digest('hex');
    const webOrigin = (process.env.WEB_ORIGIN || 'http://localhost:3000').split(',')[0]!.trim();
    const activationUrl = `${webOrigin}/activate?token=${token}`;
    const employeeLimit = { TEAM: 25, STARTER: 75, PROFESSIONAL: 500, ENTERPRISE: null }[input.plan];
    const periodStart = new Date(); const periodEnd = new Date(periodStart); periodEnd.setUTCFullYear(periodEnd.getUTCFullYear() + 1);
    const result = await this.prisma.$transaction(async (tx) => {
      const organization = await tx.organization.create({ data: { name: input.name.trim(), slug } });
      const people = await tx.department.create({ data: { organizationId: organization.id, code: 'PEOPLE', name: 'People Operations' } });
      await tx.department.create({ data: { organizationId: organization.id, code: 'GENERAL', name: 'General' } });
      const user = await tx.user.create({ data: { organizationId: organization.id, email, status: 'INVITED' } });
      const employee = await tx.employee.create({ data: { organizationId: organization.id, userId: user.id, employeeNumber: 'OWNER-001', firstName: input.adminFirstName.trim(), lastName: input.adminLastName.trim(), workEmail: email, jobTitle: input.adminJobTitle.trim(), departmentId: people.id, status: 'PREBOARDING', joinedAt: new Date() } });
      await tx.roleAssignment.create({ data: { organizationId: organization.id, userId: user.id, role: 'HR', scope: 'ORGANIZATION' } });
      const invitation = await tx.invitation.create({ data: { organizationId: organization.id, email, tokenHash, role: 'HR', scope: 'ORGANIZATION', expiresAt: new Date(Date.now() + 72 * 3_600_000) } });
      const subscription = await tx.subscription.create({ data: { organizationId: organization.id, plan: input.plan, status: 'TRIALING', employeeLimit, currentPeriodStart: periodStart, currentPeriodEnd: periodEnd } });
      await tx.emailOutbox.create({ data: { organizationId: organization.id, recipient: email, template: 'EMPLOYEE_ACTIVATION', subject: `Activate your ${organization.name} CitiSphere workspace`, payload: { firstName: input.adminFirstName.trim(), organizationName: organization.name, organizationSlug: slug, activationUrl, expiresInHours: 72 } } });
      await tx.auditLog.create({ data: { organizationId: organization.id, actorUserId: user.id, action: 'ORGANIZATION_PROVISIONED', resourceType: 'Organization', resourceId: organization.id, metadata: { plan: input.plan, ownerEmail: email } } });
      return { organization, employee, invitation, subscription };
    });
    return { ...result, invitation: { ...result.invitation, activationUrl: process.env.NODE_ENV === 'production' ? undefined : activationUrl, delivery: 'QUEUED' } };
  }

  async update(id: string, input: UpdateOrganizationDto) {
    const organization = await this.prisma.organization.update({ where: { id }, data: { status: input.status } });
    if (input.status === 'SUSPENDED') await this.prisma.session.deleteMany({ where: { organizationId: id } });
    await this.prisma.auditLog.create({ data: { organizationId: id, action: `ORGANIZATION_${input.status}`, resourceType: 'Organization', resourceId: id } });
    return organization;
  }

  async remove(id: string) {
    await this.prisma.organization.delete({ where: { id } });
    return { deleted: true };
  }
}
