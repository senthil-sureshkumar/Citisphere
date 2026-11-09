import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthContext } from '../auth/auth.types';
import { assertIndependentDecision } from '../auth/independent-decision';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  AssignAssetDto,
  CreateAssetDto,
  CreateExpenseDto,
  DecideExpenseDto,
  ReturnAssetDto,
} from './hr-operations.dto';

@Injectable()
export class HrOperationsService {
  constructor(private readonly prisma: PrismaService) {}
  private isHr(auth: AuthContext) {
    return auth.roles.some((item) => item.role === 'HR' && item.scope === 'ORGANIZATION');
  }
  /** Tenant rows are HR only; `mine` keeps the personal workspace self-only even for HR. */
  private employeeScope(auth: AuthContext, scope?: string) {
    return this.isHr(auth) && scope !== 'mine' ? {} : { employeeId: auth.employeeId };
  }
  assets(auth: AuthContext, scope?: string) {
    return this.prisma.companyAsset.findMany({
      where: { organizationId: auth.organizationId, ...this.employeeScope(auth, scope) },
      include: {
        employee: { select: { id: true, firstName: true, lastName: true, employeeNumber: true, departmentId: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }
  async createAsset(auth: AuthContext, input: CreateAssetDto) {
    if (!this.isHr(auth)) throw new ForbiddenException('Organization HR access is required');
    try {
      const asset = await this.prisma.companyAsset.create({
        data: {
          organizationId: auth.organizationId,
          assetTag: input.assetTag.trim().toUpperCase(),
          name: input.name.trim(),
          category: input.category.trim(),
          serialNumber: input.serialNumber?.trim() || null,
        },
      });
      await this.audit(auth, 'ASSET_CREATED', 'CompanyAsset', asset.id);
      return asset;
    } catch {
      throw new ConflictException('That asset tag is already in use');
    }
  }
  async assignAsset(auth: AuthContext, id: string, input: AssignAssetDto) {
    if (!this.isHr(auth)) throw new ForbiddenException('Organization HR access is required');
    const [asset, employee] = await Promise.all([
      this.prisma.companyAsset.findFirst({ where: { id, organizationId: auth.organizationId } }),
      this.prisma.employee.findFirst({
        where: { id: input.employeeId, organizationId: auth.organizationId, status: { not: 'OFFBOARDED' } },
      }),
    ]);
    if (!asset) throw new NotFoundException('Asset not found');
    if (!employee) throw new NotFoundException('Employee not found');
    if (!['AVAILABLE', 'MAINTENANCE'].includes(asset.status))
      throw new ConflictException('Only an available asset can be assigned');
    const updated = await this.prisma.companyAsset.update({
      where: { id },
      data: { employeeId: employee.id, status: 'ASSIGNED', assignedAt: new Date(), returnedAt: null },
    });
    await this.audit(auth, 'ASSET_ASSIGNED', 'CompanyAsset', id, { employeeId: employee.id });
    return updated;
  }
  async returnAsset(auth: AuthContext, id: string, input: ReturnAssetDto) {
    if (!this.isHr(auth)) throw new ForbiddenException('Organization HR access is required');
    const asset = await this.prisma.companyAsset.findFirst({ where: { id, organizationId: auth.organizationId } });
    if (!asset) throw new NotFoundException('Asset not found');
    if (asset.status !== 'ASSIGNED') throw new BadRequestException('Only an assigned asset can be returned');
    const updated = await this.prisma.companyAsset.update({
      where: { id },
      data: { employeeId: null, status: 'AVAILABLE', returnedAt: new Date() },
    });
    await this.audit(auth, 'ASSET_RETURNED', 'CompanyAsset', id, {
      previousEmployeeId: asset.employeeId,
      note: input.note?.trim() || null,
    });
    return updated;
  }
  expenses(auth: AuthContext, scope?: string) {
    return this.prisma.expenseClaim.findMany({
      where: { organizationId: auth.organizationId, ...this.employeeScope(auth, scope) },
      include: {
        employee: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            employeeNumber: true,
            managerId: true,
            departmentId: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }
  async createExpense(auth: AuthContext, input: CreateExpenseDto) {
    const incurredOn = new Date(`${input.incurredOn.slice(0, 10)}T00:00:00.000Z`);
    if (incurredOn > new Date()) throw new BadRequestException('Expense date cannot be in the future');
    const claim = await this.prisma.expenseClaim.create({
      data: {
        organizationId: auth.organizationId,
        employeeId: auth.employeeId,
        category: input.category.trim(),
        amount: input.amount,
        currency: input.currency.trim().toUpperCase(),
        incurredOn,
        description: input.description.trim(),
      },
    });
    await this.audit(auth, 'EXPENSE_SUBMITTED', 'ExpenseClaim', claim.id, {
      amount: input.amount,
      currency: input.currency,
    });
    return claim;
  }
  async decideExpense(auth: AuthContext, id: string, input: DecideExpenseDto) {
    if (!['APPROVED', 'REJECTED'].includes(input.status))
      throw new BadRequestException('Expense decision must be approved or rejected');
    return this.prisma.$transaction(
      async (tx) => {
        const claim = await tx.expenseClaim.findFirst({
          where: { id, organizationId: auth.organizationId },
          include: { employee: { select: { managerId: true, userId: true } } },
        });
        if (!claim) throw new NotFoundException('Expense claim not found');
        if (!this.isHr(auth) && claim.employee.managerId !== auth.employeeId)
          throw new ForbiddenException('Only the employee manager or organization HR can decide this expense');
        await assertIndependentDecision(tx, auth, claim.employeeId, 'Deciding an expense claim');
        const changed = await tx.expenseClaim.updateMany({
          where: { id, organizationId: auth.organizationId, status: 'SUBMITTED' },
          data: {
            status: input.status,
            reviewerUserId: auth.userId,
            decisionNote: input.note.trim(),
            decidedAt: new Date(),
          },
        });
        if (changed.count !== 1) throw new ConflictException('This expense claim has already been decided');
        if (claim.employee.userId)
          await tx.notification.create({
            data: {
              organizationId: auth.organizationId,
              userId: claim.employee.userId,
              title: `Expense claim ${input.status.toLowerCase()}`,
              body: input.note.trim(),
              href: '/workspace/expenses',
            },
          });
        await tx.auditLog.create({
          data: {
            organizationId: auth.organizationId,
            actorUserId: auth.userId,
            action: `EXPENSE_${input.status}`,
            resourceType: 'ExpenseClaim',
            resourceId: id,
            reason: input.note.trim(),
          },
        });
        return tx.expenseClaim.findUniqueOrThrow({ where: { id } });
      },
      { isolationLevel: 'Serializable' },
    );
  }
  async markExpensePaid(auth: AuthContext, id: string) {
    if (!this.isHr(auth)) throw new ForbiddenException('Organization HR access is required');
    const claim = await this.prisma.expenseClaim.findFirst({
      where: { id, organizationId: auth.organizationId },
      select: { employeeId: true },
    });
    if (claim) await assertIndependentDecision(this.prisma, auth, claim.employeeId, 'Paying an expense claim');
    const changed = await this.prisma.expenseClaim.updateMany({
      where: { id, organizationId: auth.organizationId, status: 'APPROVED' },
      data: { status: 'PAID', paidAt: new Date() },
    });
    if (changed.count !== 1) throw new ConflictException('Only an approved expense can be marked paid');
    await this.audit(auth, 'EXPENSE_PAID', 'ExpenseClaim', id);
    return this.prisma.expenseClaim.findFirstOrThrow({ where: { id, organizationId: auth.organizationId } });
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
}
