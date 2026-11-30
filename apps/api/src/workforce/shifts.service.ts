import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { AuthContext } from '../auth/auth.types';
import { requireOrganizationHr } from '../auth/organization-scope';
import { PrismaService } from '../prisma/prisma.service';
import { AssignShiftDto, CreateShiftDto, UpdateShiftDto } from './shifts.dto';
import { formatClock, parseClock, shiftProblem } from './shifts';

const shiftView = (shift: {
  id: string;
  name: string;
  startMinute: number;
  endMinute: number;
  graceMinutes: number;
}) => ({
  id: shift.id,
  name: shift.name,
  start: formatClock(shift.startMinute),
  end: formatClock(shift.endMinute),
  startMinute: shift.startMinute,
  endMinute: shift.endMinute,
  graceMinutes: shift.graceMinutes,
});

@Injectable()
export class ShiftsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Every signed-in person can read their own shift; the rest of this service is HR only. */
  async mine(auth: AuthContext) {
    const employee = await this.prisma.employee.findFirst({
      where: { id: auth.employeeId, organizationId: auth.organizationId },
      select: { shift: true },
    });
    return employee?.shift ? shiftView(employee.shift) : null;
  }

  async list(auth: AuthContext) {
    requireOrganizationHr(auth);
    const shifts = await this.prisma.workShift.findMany({
      where: { organizationId: auth.organizationId },
      include: { _count: { select: { employees: true } } },
      orderBy: [{ startMinute: 'asc' }, { name: 'asc' }],
    });
    return shifts.map((shift) => ({ ...shiftView(shift), employeeCount: shift._count.employees }));
  }

  async create(auth: AuthContext, input: CreateShiftDto) {
    requireOrganizationHr(auth);
    const window = {
      startMinute: parseClock(input.start)!,
      endMinute: parseClock(input.end)!,
      graceMinutes: input.graceMinutes ?? 10,
    };
    const problem = shiftProblem(window);
    if (problem) throw new BadRequestException(problem);
    const name = input.name.trim();
    if (!name) throw new BadRequestException('A shift needs a name');
    const duplicate = await this.prisma.workShift.findFirst({
      where: { organizationId: auth.organizationId, name: { equals: name, mode: 'insensitive' } },
    });
    if (duplicate) throw new ConflictException('A shift with this name already exists');
    const shift = await this.prisma.workShift.create({
      data: { organizationId: auth.organizationId, name, ...window },
    });
    await this.audit(auth, 'SHIFT_CREATED', shift.id, { name });
    return shiftView(shift);
  }

  async update(auth: AuthContext, id: string, input: UpdateShiftDto) {
    requireOrganizationHr(auth);
    const current = await this.prisma.workShift.findFirst({ where: { id, organizationId: auth.organizationId } });
    if (!current) throw new NotFoundException('Shift not found');
    const window = {
      startMinute: input.start ? parseClock(input.start)! : current.startMinute,
      endMinute: input.end ? parseClock(input.end)! : current.endMinute,
      graceMinutes: input.graceMinutes ?? current.graceMinutes,
    };
    const problem = shiftProblem(window);
    if (problem) throw new BadRequestException(problem);
    const name = input.name === undefined ? current.name : input.name.trim();
    if (!name) throw new BadRequestException('A shift needs a name');
    if (name.toLowerCase() !== current.name.toLowerCase()) {
      const duplicate = await this.prisma.workShift.findFirst({
        where: { organizationId: auth.organizationId, name: { equals: name, mode: 'insensitive' }, NOT: { id } },
      });
      if (duplicate) throw new ConflictException('A shift with this name already exists');
    }
    const shift = await this.prisma.workShift.update({ where: { id }, data: { name, ...window } });
    await this.audit(auth, 'SHIFT_UPDATED', id, { name });
    return shiftView(shift);
  }

  async remove(auth: AuthContext, id: string) {
    requireOrganizationHr(auth);
    const current = await this.prisma.workShift.findFirst({
      where: { id, organizationId: auth.organizationId },
      include: { _count: { select: { employees: true } } },
    });
    if (!current) throw new NotFoundException('Shift not found');
    // Employees keep working; they simply have no shift until HR assigns another one.
    await this.prisma.workShift.delete({ where: { id } });
    await this.audit(auth, 'SHIFT_DELETED', id, { name: current.name, employeesUnassigned: current._count.employees });
    return { deleted: true, employeesUnassigned: current._count.employees };
  }

  async assign(auth: AuthContext, input: AssignShiftDto) {
    requireOrganizationHr(auth);
    const employeeIds = [...new Set(input.employeeIds)];
    const shiftId = input.shiftId ?? null;
    if (shiftId) {
      const shift = await this.prisma.workShift.findFirst({
        where: { id: shiftId, organizationId: auth.organizationId },
      });
      if (!shift) throw new NotFoundException('Shift not found');
    }
    const found = await this.prisma.employee.count({
      where: { id: { in: employeeIds }, organizationId: auth.organizationId },
    });
    if (found !== employeeIds.length) throw new BadRequestException('One or more employees were not found');
    await this.prisma.employee.updateMany({
      where: { id: { in: employeeIds }, organizationId: auth.organizationId },
      data: { shiftId },
    });
    await this.audit(auth, shiftId ? 'SHIFT_ASSIGNED' : 'SHIFT_UNASSIGNED', shiftId ?? 'none', {
      employeeCount: employeeIds.length,
    });
    return { updated: employeeIds.length, shiftId };
  }

  private audit(auth: AuthContext, action: string, resourceId: string, metadata: Record<string, unknown>) {
    return this.prisma.auditLog.create({
      data: {
        organizationId: auth.organizationId,
        actorUserId: auth.userId,
        action,
        resourceType: 'WorkShift',
        resourceId,
        metadata: metadata as never,
      },
    });
  }
}
