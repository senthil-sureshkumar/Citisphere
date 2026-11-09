import { Injectable } from '@nestjs/common';
import type { AuthContext } from '../auth/auth.types';
import { PrismaService } from '../prisma/prisma.service';

const plans = [
  { code: 'TEAM', name: 'Team', employeeLimit: 25, features: ['Employee records', 'Attendance', 'Leave', 'Documents'] },
  {
    code: 'STARTER',
    name: 'Starter',
    employeeLimit: 75,
    features: ['Team features', 'Recruitment', 'Onboarding', 'Goals'],
  },
  {
    code: 'PROFESSIONAL',
    name: 'Professional',
    employeeLimit: 500,
    features: ['Starter features', 'Payroll', 'Performance', 'Learning', 'Workforce analytics'],
  },
  {
    code: 'ENTERPRISE',
    name: 'Enterprise',
    employeeLimit: null,
    features: ['Professional features', 'Advanced controls', 'SSO readiness', 'Priority support'],
  },
] as const;

@Injectable()
export class SubscriptionsService {
  constructor(private readonly prisma: PrismaService) {}
  plans() {
    return plans;
  }
  current(auth: AuthContext) {
    return this.prisma.subscription.findFirst({
      where: { organizationId: auth.organizationId },
      orderBy: { createdAt: 'desc' },
      // Provider identifiers are operational data and are not returned to tenant users.
      omit: { externalCustomerId: true, externalSubscriptionId: true },
    });
  }
}
