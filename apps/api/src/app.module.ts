import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AppController } from './app.controller';
import { AuditModule } from './audit/audit.module';
import { AuthModule } from './auth/auth.module';
import { RoleGuard } from './auth/role.guard';
import { SessionGuard } from './auth/session.guard';
import { DashboardModule } from './dashboard/dashboard.module';
import { LeaveModule } from './leave/leave.module';
import { WebhooksModule } from './webhooks/webhooks.module';
import { NotificationsModule } from './notifications/notifications.module';
import { PeopleModule } from './people/people.module';
import { PrismaModule } from './prisma/prisma.module';
import { WorkforceModule } from './workforce/workforce.module';
import { RecruitmentModule } from './recruitment/recruitment.module';
import { CsrfGuard } from './auth/csrf.guard';
import { SearchModule } from './search/search.module';
import { TalentModule } from './talent/talent.module';
import { AccessRequestsModule } from './access-requests/access-requests.module';
import { PlatformModule } from './platform/platform.module';
import { PayrollModule } from './payroll/payroll.module';
import { SubscriptionsModule } from './subscriptions/subscriptions.module';
import { StorageModule } from './storage/storage.module';
import { ServiceRequestsModule } from './service-requests/service-requests.module';
import { PoliciesModule } from './policies/policies.module';
import { EngagementModule } from './engagement/engagement.module';
import { OrganizationModule } from './organization/organization.module';
import { BenefitsModule } from './benefits/benefits.module';
import { InsightsModule } from './insights/insights.module';
import { EmailOperationsModule } from './email-operations/email-operations.module';
import { OperationsService } from './operations/operations.service';
import { HrOperationsModule } from './hr-operations/hr-operations.module';
import { ScenariosModule } from './scenarios/scenarios.module';
import { WorkforcePlansModule } from './workforce-plans/workforce-plans.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    // Routes that need a tighter limit (sign-in, codes) set their own with @Throttle; this is only the default.
    // THROTTLE_DEFAULT_LIMIT exists so browser tests, which load many pages from one address, are not rate limited.
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: Number(process.env.THROTTLE_DEFAULT_LIMIT) || 120 }]),
    PrismaModule,
    AuthModule,
    DashboardModule,
    PeopleModule,
    LeaveModule,
    WebhooksModule,
    NotificationsModule,
    AuditModule,
    WorkforceModule,
    RecruitmentModule,
    SearchModule,
    TalentModule,
    PlatformModule,
    AccessRequestsModule,
    PayrollModule,
    SubscriptionsModule,
    StorageModule,
    ServiceRequestsModule,
    PoliciesModule,
    EngagementModule,
    OrganizationModule,
    BenefitsModule,
    InsightsModule,
    EmailOperationsModule,
    HrOperationsModule,
    ScenariosModule,
    WorkforcePlansModule,
  ],
  controllers: [AppController],
  providers: [
    OperationsService,
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: CsrfGuard },
    { provide: APP_GUARD, useClass: SessionGuard },
    { provide: APP_GUARD, useClass: RoleGuard },
  ],
})
export class AppModule {}
