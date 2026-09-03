import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import type { AuthContext } from '../auth/auth.types';
import { PrismaService } from '../prisma/prisma.service';
import { CreateEmployeeDto, UpdateEmployeeContactDto, UpdateEmployeeDto } from './people.dto';

@Injectable()
export class PeopleService {
  constructor(private readonly prisma: PrismaService) {}
  private isHr(auth: AuthContext) { return auth.roles.some((entry) => entry.role === 'HR' && entry.scope === 'ORGANIZATION'); }
  private scope(auth: AuthContext) { const organizationAccess = this.isHr(auth) || auth.roles.some((entry) => entry.role === 'EXECUTIVE' && entry.scope === 'ORGANIZATION'); const departmentId = auth.roles.find((entry) => entry.role === 'EXECUTIVE' && entry.scope === 'DEPARTMENT')?.departmentId; return organizationAccess ? { organizationId: auth.organizationId } : departmentId ? { organizationId: auth.organizationId, departmentId } : { organizationId: auth.organizationId, id: auth.employeeId }; }
  private snapshot(employee: { firstName:string;lastName:string;jobTitle:string;departmentId:string|null;managerId:string|null;locationId:string|null;teamId:string|null;status:string;personalEmail:string|null;phone:string|null;addressLine:string|null;city:string|null;emergencyContactName:string|null;emergencyContactPhone:string|null }) { return { firstName:employee.firstName,lastName:employee.lastName,jobTitle:employee.jobTitle,departmentId:employee.departmentId,managerId:employee.managerId,locationId:employee.locationId,teamId:employee.teamId,status:employee.status,personalEmail:employee.personalEmail,phone:employee.phone,addressLine:employee.addressLine,city:employee.city,emergencyContactName:employee.emergencyContactName,emergencyContactPhone:employee.emergencyContactPhone }; }

  departments(auth: AuthContext) {
    return this.prisma.department.findMany({ where: { organizationId: auth.organizationId }, orderBy: { name: 'asc' } });
  }

  list(auth: AuthContext) {
    return this.prisma.employee.findMany({
      where: this.scope(auth),
      orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }],
      select: {
        id: true, employeeNumber: true, firstName: true, lastName: true, workEmail: true,
        jobTitle: true, status: true, joinedAt: true,
        department: { select: { id: true, name: true } }, location: { select: { id: true, name: true } }, team: { select: { id: true, name: true } },
        manager: { select: { id: true, firstName: true, lastName: true } },
      },
    });
  }

  async detail(auth: AuthContext, id: string) {
    const employee = await this.prisma.employee.findFirst({ where: { AND: [this.scope(auth), { id }] }, include: { department: true, location: true, team: true, manager: { select: { id:true,firstName:true,lastName:true } }, changes: { include: { actor: { select: { email:true,employee:{select:{firstName:true,lastName:true}} } } }, orderBy: { effectiveAt: 'desc' }, take: 30 } } });
    if (!employee) throw new NotFoundException('Employee not found or outside your scope');
    if (!this.isHr(auth) && employee.id !== auth.employeeId) return { ...employee, personalEmail: undefined, phone: undefined, addressLine: undefined, city: undefined, emergencyContactName: undefined, emergencyContactPhone: undefined, changes: employee.changes.map((change) => ({ id:change.id,changeType:change.changeType,reason:change.reason,effectiveAt:change.effectiveAt,createdAt:change.createdAt })) };
    return employee;
  }

  async update(auth: AuthContext, id: string, input: UpdateEmployeeDto) {
    if (!this.isHr(auth)) throw new ForbiddenException('Organization HR access is required');
    const employee = await this.prisma.employee.findFirst({ where: { id, organizationId: auth.organizationId } });
    if (!employee) throw new NotFoundException('Employee not found');
    if (input.managerId === id) throw new BadRequestException('An employee cannot be their own manager');
    if (input.departmentId && !await this.prisma.department.findFirst({ where: { id: input.departmentId, organizationId: auth.organizationId } })) throw new NotFoundException('Department not found');
    if (input.managerId && !await this.prisma.employee.findFirst({ where: { id: input.managerId, organizationId: auth.organizationId } })) throw new NotFoundException('Manager not found');
    if (input.locationId && !await this.prisma.location.findFirst({ where: { id: input.locationId, organizationId: auth.organizationId, active: true } })) throw new NotFoundException('Active location not found');
    const departmentId = input.departmentId === undefined ? employee.departmentId : input.departmentId || null;
    if (input.teamId) { const team = await this.prisma.team.findFirst({ where: { id: input.teamId, organizationId: auth.organizationId, active: true } }); if (!team) throw new NotFoundException('Active team not found'); if (team.departmentId !== departmentId) throw new BadRequestException('The selected team must belong to the employee department'); }
    const data = { firstName:input.firstName?.trim(),lastName:input.lastName?.trim(),jobTitle:input.jobTitle?.trim(),departmentId:input.departmentId === undefined ? undefined : input.departmentId || null,managerId:input.managerId === undefined ? undefined : input.managerId || null,locationId:input.locationId === undefined ? undefined : input.locationId || null,teamId:input.teamId === undefined ? (input.departmentId !== undefined && input.departmentId !== employee.departmentId ? null : undefined) : input.teamId || null,status:input.status };
    const before = this.snapshot(employee);
    return this.prisma.$transaction(async (tx) => { const updated = await tx.employee.update({ where: { id }, data }); const after = this.snapshot(updated); const changeType = input.status && input.status !== employee.status ? 'STATUS' : input.departmentId !== undefined || input.managerId !== undefined || input.locationId !== undefined || input.teamId !== undefined || input.jobTitle !== undefined ? 'ASSIGNMENT' : 'PROFILE'; await tx.employeeChange.create({ data: { organizationId:auth.organizationId,employeeId:id,actorUserId:auth.userId,changeType,reason:input.reason.trim(),before,after,effectiveAt:new Date(input.effectiveAt) } }); await tx.auditLog.create({ data: { organizationId:auth.organizationId,actorUserId:auth.userId,action:'EMPLOYEE_RECORD_UPDATED',resourceType:'Employee',resourceId:id,reason:input.reason.trim(),metadata:{changeType,effectiveAt:input.effectiveAt} } }); return updated; });
  }

  async updateContact(auth: AuthContext, id: string, input: UpdateEmployeeContactDto) {
    if (id !== auth.employeeId && !this.isHr(auth)) throw new ForbiddenException('You can only update your own contact information');
    const employee = await this.prisma.employee.findFirst({ where: { id, organizationId: auth.organizationId } });
    if (!employee) throw new NotFoundException('Employee not found');
    const clean = (value?:string|null) => value === undefined ? undefined : value?.trim() || null;
    const data = { personalEmail:clean(input.personalEmail),phone:clean(input.phone),addressLine:clean(input.addressLine),city:clean(input.city),emergencyContactName:clean(input.emergencyContactName),emergencyContactPhone:clean(input.emergencyContactPhone) };
    const before = this.snapshot(employee);
    return this.prisma.$transaction(async (tx) => { const updated=await tx.employee.update({where:{id},data}); await tx.employeeChange.create({data:{organizationId:auth.organizationId,employeeId:id,actorUserId:auth.userId,changeType:'CONTACT',reason:input.reason.trim(),before,after:this.snapshot(updated),effectiveAt:new Date()}}); await tx.auditLog.create({data:{organizationId:auth.organizationId,actorUserId:auth.userId,action:'EMPLOYEE_CONTACT_UPDATED',resourceType:'Employee',resourceId:id,reason:input.reason.trim()}}); return updated; });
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
