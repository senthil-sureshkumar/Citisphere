import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import type { AuthContext } from '../auth/auth.types';
import { PrismaService } from '../prisma/prisma.service';
import { CreateEmployeeDto } from './people.dto';

@Injectable()
export class PeopleService {
  constructor(private readonly prisma: PrismaService) {}

  departments(auth: AuthContext) {
    return this.prisma.department.findMany({ where: { organizationId: auth.organizationId }, orderBy: { name: 'asc' } });
  }

  list(auth: AuthContext) {
    const hr = auth.roles.some((entry) => entry.role === 'HR');
    const departmentScope = auth.roles.find((entry) => entry.role === 'EXECUTIVE' && entry.scope === 'DEPARTMENT')?.departmentId;
    const where = hr
      ? { organizationId: auth.organizationId }
      : departmentScope
        ? { organizationId: auth.organizationId, departmentId: departmentScope }
        : { organizationId: auth.organizationId, id: auth.employeeId };
    return this.prisma.employee.findMany({
      where,
      orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }],
      select: {
        id: true, employeeNumber: true, firstName: true, lastName: true, workEmail: true,
        jobTitle: true, status: true, joinedAt: true,
        department: { select: { id: true, name: true } },
        manager: { select: { id: true, firstName: true, lastName: true } },
      },
    });
  }

  async create(auth: AuthContext, input: CreateEmployeeDto) {
    if (!auth.roles.some((entry) => entry.role === 'HR' && entry.scope === 'ORGANIZATION')) throw new ForbiddenException('Organization HR access is required');
    const email = input.workEmail.trim().toLowerCase();
    if (await this.prisma.user.findUnique({ where: { organizationId_email: { organizationId: auth.organizationId, email } } })) {
      throw new ConflictException('A user with this work email already exists');
    }
    const department = await this.prisma.department.findFirst({ where: { id: input.departmentId, organizationId: auth.organizationId } });
    if (!department) throw new NotFoundException('Department not found');
    if (input.managerId && !await this.prisma.employee.findFirst({ where: { id: input.managerId, organizationId: auth.organizationId } })) {
      throw new NotFoundException('Manager not found');
    }
    const token = randomBytes(32).toString('base64url');
    const tokenHash = createHash('sha256').update(token).digest('hex');
    const result = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({ data: { organizationId: auth.organizationId, email, status: 'INVITED' } });
      const employee = await tx.employee.create({
        data: {
          organizationId: auth.organizationId,
          userId: user.id,
          employeeNumber: input.employeeNumber.trim(),
          firstName: input.firstName.trim(),
          lastName: input.lastName.trim(),
          workEmail: email,
          jobTitle: input.jobTitle.trim(),
          departmentId: department.id,
          managerId: input.managerId,
          status: 'PREBOARDING',
          joinedAt: new Date(),
        },
      });
      await tx.roleAssignment.create({
        data: {
          organizationId: auth.organizationId,
          userId: user.id,
          role: input.role,
          scope: input.scope,
          departmentId: input.scope === 'DEPARTMENT' ? department.id : null,
        },
      });
      const invitation = await tx.invitation.create({
        data: {
          organizationId: auth.organizationId,
          email,
          tokenHash,
          role: input.role,
          scope: input.scope,
          expiresAt: new Date(Date.now() + 72 * 3_600_000),
        },
      });
      await tx.emailOutbox.create({
        data: {
          organizationId: auth.organizationId,
          recipient: email,
          template: 'EMPLOYEE_ACTIVATION',
          subject: 'Activate your CitiSphere account',
          payload: {
            firstName: input.firstName.trim(),
            organizationSlug: auth.organizationSlug,
            activationUrl: `${process.env.WEB_ORIGIN ?? 'http://localhost:3000'}/activate?token=${token}`,
            expiresInHours: 72,
          },
        },
      });
      await tx.auditLog.create({ data: { organizationId: auth.organizationId, actorUserId: auth.userId, action: 'EMPLOYEE_INVITED', resourceType: 'Employee', resourceId: employee.id, metadata: { email, role: input.role } } });
      return { employee, invitation };
    });
    return {
      ...result,
      activationToken: process.env.NODE_ENV === 'production' ? undefined : token,
      delivery: process.env.NODE_ENV === 'production' ? 'QUEUED' : 'DEVELOPMENT_TOKEN_RETURNED',
    };
  }
}
