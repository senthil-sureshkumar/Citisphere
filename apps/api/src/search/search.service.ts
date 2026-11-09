import { Injectable } from '@nestjs/common';
import type { AuthContext } from '../auth/auth.types';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class SearchService {
  constructor(private readonly prisma: PrismaService) {}
  async search(auth: AuthContext, rawQuery: string) {
    const query = rawQuery.trim().slice(0, 100);
    if (query.length < 2) return [];
    const isHr = auth.roles.some((item) => item.role === 'HR' && item.scope === 'ORGANIZATION');
    const departmentId = auth.roles.find(
      (item) => item.role === 'EXECUTIVE' && item.scope === 'DEPARTMENT',
    )?.departmentId;
    const employeeWhere = isHr
      ? { organizationId: auth.organizationId }
      : departmentId
        ? { organizationId: auth.organizationId, departmentId }
        : { organizationId: auth.organizationId, id: auth.employeeId };
    const [people, documents, jobs] = await Promise.all([
      this.prisma.employee.findMany({
        where: {
          ...employeeWhere,
          OR: [
            { firstName: { contains: query, mode: 'insensitive' } },
            { lastName: { contains: query, mode: 'insensitive' } },
            { workEmail: { contains: query, mode: 'insensitive' } },
            { jobTitle: { contains: query, mode: 'insensitive' } },
          ],
        },
        select: { id: true, firstName: true, lastName: true, jobTitle: true, workEmail: true },
        take: 12,
      }),
      this.prisma.employeeDocument.findMany({
        where: {
          organizationId: auth.organizationId,
          // Document titles can themselves be sensitive, so only HR searches beyond its own documents.
          employee: isHr
            ? { organizationId: auth.organizationId }
            : { organizationId: auth.organizationId, id: auth.employeeId },
          OR: [
            { title: { contains: query, mode: 'insensitive' } },
            { fileName: { contains: query, mode: 'insensitive' } },
          ],
        },
        select: { id: true, title: true, fileName: true, category: true },
        take: 12,
      }),
      isHr || departmentId
        ? this.prisma.jobOpening.findMany({
            where: {
              organizationId: auth.organizationId,
              ...(departmentId && !isHr ? { departmentId } : {}),
              OR: [
                { title: { contains: query, mode: 'insensitive' } },
                { description: { contains: query, mode: 'insensitive' } },
              ],
            },
            select: { id: true, title: true, location: true, status: true },
            take: 12,
          })
        : [],
    ]);
    return [
      ...people.map((item) => ({
        id: item.id,
        type: 'PERSON',
        title: `${item.firstName} ${item.lastName}`,
        detail: `${item.jobTitle} · ${item.workEmail}`,
        destination: 'people',
      })),
      ...documents.map((item) => ({
        id: item.id,
        type: 'DOCUMENT',
        title: item.title,
        detail: `${item.category} · ${item.fileName}`,
        destination: 'documents',
      })),
      ...jobs.map((item) => ({
        id: item.id,
        type: 'JOB',
        title: item.title,
        detail: `${item.location} · ${item.status}`,
        destination: 'recruitment',
      })),
    ];
  }
}
