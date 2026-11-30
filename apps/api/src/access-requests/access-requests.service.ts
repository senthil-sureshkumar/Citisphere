import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateAccessRequestDto, UpdateAccessRequestDto } from './access-requests.dto';

const DUPLICATE_WINDOW_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class AccessRequestsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Always answers the same way, so the form cannot be used to learn which emails or companies are known.
   * A bot that fills the hidden field, or a repeat of a still-open request, is accepted silently and stored once.
   */
  async submit(input: CreateAccessRequestDto) {
    if (input.website?.trim()) return { received: true };
    const workEmail = input.workEmail.trim().toLowerCase();
    const recent = await this.prisma.accessRequest.findFirst({
      where: {
        workEmail,
        status: 'NEW',
        createdAt: { gte: new Date(Date.now() - DUPLICATE_WINDOW_MS) },
      },
      select: { id: true },
    });
    if (!recent)
      await this.prisma.accessRequest.create({
        data: {
          fullName: input.fullName.trim(),
          workEmail,
          companyName: input.companyName.trim(),
          companySize: input.companySize,
          planInterest: input.planInterest,
          message: input.message?.trim() || null,
        },
      });
    return { received: true };
  }

  /** For the platform operator only; the controller authorizes before calling. */
  list() {
    return this.prisma.accessRequest.findMany({ orderBy: { createdAt: 'desc' }, take: 200 });
  }

  async update(id: string, input: UpdateAccessRequestDto) {
    const result = await this.prisma.accessRequest.updateMany({ where: { id }, data: { status: input.status } });
    if (result.count !== 1) throw new NotFoundException('Access request not found');
    return this.prisma.accessRequest.findUniqueOrThrow({ where: { id } });
  }
}
