import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthContext } from '../auth/auth.types';
import { departmentScopeWhere, employeeScopeWhere, resolveOrganizationalAccess } from '../auth/organization-scope';
import { PrismaService } from '../prisma/prisma.service';
import type { Prisma } from '../generated/prisma/client';
import {
  CreateDepartmentDto,
  CreateLocationDto,
  CreateTeamDto,
  UpdateCompanySettingsDto,
  UpdateDepartmentDto,
  UpdateLocationDto,
  UpdateTeamDto,
} from './organization.dto';

@Injectable()
export class OrganizationService {
  constructor(private readonly prisma: PrismaService) {}
  private ensureHr(auth: AuthContext) {
    if (!auth.roles.some((entry) => entry.role === 'HR' && entry.scope === 'ORGANIZATION'))
      throw new ForbiddenException('Organization HR access is required');
  }
  private audit(
    auth: AuthContext,
    action: string,
    resourceType: string,
    resourceId: string,
    metadata?: Prisma.InputJsonValue,
  ) {
    return this.prisma.auditLog.create({
      data: {
        organizationId: auth.organizationId,
        actorUserId: auth.userId,
        action,
        resourceType,
        resourceId,
        metadata,
      },
    });
  }

  async settings(auth: AuthContext) {
    const row = await this.prisma.organization.findUniqueOrThrow({
      where: { id: auth.organizationId },
      select: {
        id: true,
        name: true,
        slug: true,
        timezone: true,
        locale: true,
        currency: true,
        primaryColor: true,
        status: true,
        createdAt: true,
        legalName: true,
        registeredState: true,
        corporateIdentityNumber: true,
        panNumber: true,
        tanNumber: true,
        providentFundCode: true,
        esicEmployerCode: true,
      },
    });
    const isHr = auth.roles.some((entry) => entry.role === 'HR' && entry.scope === 'ORGANIZATION');
    return isHr
      ? row
      : {
          ...row,
          corporateIdentityNumber: this.mask(row.corporateIdentityNumber),
          panNumber: this.mask(row.panNumber),
          tanNumber: this.mask(row.tanNumber),
          providentFundCode: this.mask(row.providentFundCode),
          esicEmployerCode: this.mask(row.esicEmployerCode),
        };
  }
  branding(auth: AuthContext) {
    return this.prisma.organization.findUniqueOrThrow({
      where: { id: auth.organizationId },
      select: { name: true, primaryColor: true },
    });
  }
  async updateSettings(auth: AuthContext, input: UpdateCompanySettingsDto) {
    this.ensureHr(auth);
    const before = await this.settings(auth);
    const clean = (value?: string | null) => (value === undefined ? undefined : value?.trim().toUpperCase() || null);
    const updated = await this.prisma.organization.update({
      where: { id: auth.organizationId },
      data: {
        name: input.name.trim(),
        timezone: input.timezone.trim(),
        locale: input.locale,
        currency: input.currency,
        primaryColor: input.primaryColor.toUpperCase(),
        legalName: input.legalName?.trim() || null,
        registeredState: input.registeredState?.trim() || null,
        corporateIdentityNumber: clean(input.corporateIdentityNumber),
        panNumber: clean(input.panNumber),
        tanNumber: clean(input.tanNumber),
        providentFundCode: clean(input.providentFundCode),
        esicEmployerCode: clean(input.esicEmployerCode),
      },
    });
    await this.audit(auth, 'ORGANIZATION_SETTINGS_UPDATED', 'Organization', auth.organizationId, {
      before: {
        name: before.name,
        timezone: before.timezone,
        locale: before.locale,
        currency: before.currency,
        primaryColor: before.primaryColor,
      },
      after: {
        name: input.name,
        timezone: input.timezone,
        locale: input.locale,
        currency: input.currency,
        primaryColor: input.primaryColor,
      },
    });
    return updated;
  }

  private mask(value: string | null) {
    return value ? `${'•'.repeat(Math.max(0, value.length - 4))}${value.slice(-4)}` : null;
  }

  departments(auth: AuthContext) {
    const employeeWhere = employeeScopeWhere(auth);
    return this.prisma.department.findMany({
      where: departmentScopeWhere(auth),
      include: {
        _count: {
          select: {
            employees: { where: employeeWhere },
            teams: true,
            jobOpenings: true,
          },
        },
      },
      orderBy: { name: 'asc' },
    });
  }
  async createDepartment(auth: AuthContext, input: CreateDepartmentDto) {
    this.ensureHr(auth);
    try {
      const row = await this.prisma.department.create({
        data: { organizationId: auth.organizationId, code: input.code.trim().toUpperCase(), name: input.name.trim() },
      });
      await this.audit(auth, 'DEPARTMENT_CREATED', 'Department', row.id);
      return row;
    } catch {
      throw new ConflictException('That department code is already in use');
    }
  }
  async updateDepartment(auth: AuthContext, id: string, input: UpdateDepartmentDto) {
    this.ensureHr(auth);
    const row = await this.prisma.department.findFirst({ where: { id, organizationId: auth.organizationId } });
    if (!row) throw new NotFoundException('Department not found');
    const updated = await this.prisma.department.update({ where: { id }, data: { name: input.name.trim() } });
    await this.audit(auth, 'DEPARTMENT_UPDATED', 'Department', id, { before: row.name, after: updated.name });
    return updated;
  }
  async deleteDepartment(auth: AuthContext, id: string) {
    this.ensureHr(auth);
    const row = await this.prisma.department.findFirst({
      where: { id, organizationId: auth.organizationId },
      include: { _count: { select: { employees: true, teams: true, jobOpenings: true, roleAssignments: true } } },
    });
    if (!row) throw new NotFoundException('Department not found');
    if (Object.values(row._count).some(Boolean))
      throw new BadRequestException('Move employees, teams, jobs and scoped roles before deleting this department');
    await this.prisma.department.delete({ where: { id } });
    await this.audit(auth, 'DEPARTMENT_DELETED', 'Department', id, { code: row.code });
    return { deleted: true };
  }

  locations(auth: AuthContext) {
    const access = resolveOrganizationalAccess(auth);
    const employeeWhere = employeeScopeWhere(auth);
    return this.prisma.location.findMany({
      where: {
        organizationId: access.organizationId,
        ...(access.kind === 'ORGANIZATION' ? {} : { employees: { some: employeeWhere } }),
      },
      include: { _count: { select: { employees: { where: employeeWhere } } } },
      orderBy: { name: 'asc' },
    });
  }
  async createLocation(auth: AuthContext, input: CreateLocationDto) {
    this.ensureHr(auth);
    try {
      const row = await this.prisma.location.create({
        data: {
          organizationId: auth.organizationId,
          code: input.code.trim().toUpperCase(),
          name: input.name.trim(),
          city: input.city.trim(),
          country: input.country.trim(),
        },
      });
      await this.audit(auth, 'LOCATION_CREATED', 'Location', row.id);
      return row;
    } catch {
      throw new ConflictException('That location code is already in use');
    }
  }
  async updateLocation(auth: AuthContext, id: string, input: UpdateLocationDto) {
    this.ensureHr(auth);
    const row = await this.prisma.location.findFirst({ where: { id, organizationId: auth.organizationId } });
    if (!row) throw new NotFoundException('Location not found');
    const updated = await this.prisma.location.update({
      where: { id },
      data: { ...input, name: input.name?.trim(), city: input.city?.trim(), country: input.country?.trim() },
    });
    await this.audit(auth, 'LOCATION_UPDATED', 'Location', id);
    return updated;
  }
  async deleteLocation(auth: AuthContext, id: string) {
    this.ensureHr(auth);
    const row = await this.prisma.location.findFirst({
      where: { id, organizationId: auth.organizationId },
      include: { _count: { select: { employees: true } } },
    });
    if (!row) throw new NotFoundException('Location not found');
    if (row._count.employees) throw new BadRequestException('Move assigned employees before deleting this location');
    await this.prisma.location.delete({ where: { id } });
    await this.audit(auth, 'LOCATION_DELETED', 'Location', id);
    return { deleted: true };
  }

  teams(auth: AuthContext) {
    const access = resolveOrganizationalAccess(auth);
    const employeeWhere = employeeScopeWhere(auth);
    return this.prisma.team.findMany({
      where: {
        organizationId: access.organizationId,
        ...(access.kind === 'DEPARTMENT'
          ? { departmentId: access.departmentId }
          : access.kind === 'SELF'
            ? { employees: { some: employeeWhere } }
            : {}),
      },
      include: {
        department: { select: { id: true, name: true } },
        _count: { select: { employees: { where: employeeWhere } } },
      },
      orderBy: { name: 'asc' },
    });
  }
  async createTeam(auth: AuthContext, input: CreateTeamDto) {
    this.ensureHr(auth);
    if (
      !(await this.prisma.department.findFirst({
        where: { id: input.departmentId, organizationId: auth.organizationId },
      }))
    )
      throw new NotFoundException('Department not found');
    try {
      const row = await this.prisma.team.create({
        data: {
          organizationId: auth.organizationId,
          departmentId: input.departmentId,
          code: input.code.trim().toUpperCase(),
          name: input.name.trim(),
        },
      });
      await this.audit(auth, 'TEAM_CREATED', 'Team', row.id);
      return row;
    } catch {
      throw new ConflictException('That team code is already in use');
    }
  }
  async updateTeam(auth: AuthContext, id: string, input: UpdateTeamDto) {
    this.ensureHr(auth);
    const row = await this.prisma.team.findFirst({ where: { id, organizationId: auth.organizationId } });
    if (!row) throw new NotFoundException('Team not found');
    if (
      input.departmentId &&
      !(await this.prisma.department.findFirst({
        where: { id: input.departmentId, organizationId: auth.organizationId },
      }))
    )
      throw new NotFoundException('Department not found');
    const updated = await this.prisma.team.update({ where: { id }, data: { ...input, name: input.name?.trim() } });
    await this.audit(auth, 'TEAM_UPDATED', 'Team', id);
    return updated;
  }
  async deleteTeam(auth: AuthContext, id: string) {
    this.ensureHr(auth);
    const row = await this.prisma.team.findFirst({
      where: { id, organizationId: auth.organizationId },
      include: { _count: { select: { employees: true } } },
    });
    if (!row) throw new NotFoundException('Team not found');
    if (row._count.employees) throw new BadRequestException('Move assigned employees before deleting this team');
    await this.prisma.team.delete({ where: { id } });
    await this.audit(auth, 'TEAM_DELETED', 'Team', id);
    return { deleted: true };
  }
}
