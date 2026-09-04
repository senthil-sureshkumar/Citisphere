import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { hash } from 'argon2';
import { PrismaClient } from '../src/generated/prisma/client';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error('DATABASE_URL is required');

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });

async function upsertPerson(input: {
  organizationId: string;
  departmentId: string;
  number: string;
  firstName: string;
  lastName: string;
  email: string;
  title: string;
  passwordHash: string;
  locationId?: string;
  teamId?: string;
}) {
  const user = await prisma.user.upsert({
    where: { organizationId_email: { organizationId: input.organizationId, email: input.email } },
    update: { passwordHash: input.passwordHash, status: 'ACTIVE' },
    create: {
      organizationId: input.organizationId,
      email: input.email,
      passwordHash: input.passwordHash,
      status: 'ACTIVE',
    },
  });

  const employee = await prisma.employee.upsert({
    where: { organizationId_employeeNumber: { organizationId: input.organizationId, employeeNumber: input.number } },
    update: {
      userId: user.id,
      firstName: input.firstName,
      lastName: input.lastName,
      workEmail: input.email,
      jobTitle: input.title,
      departmentId: input.departmentId,
      locationId: input.locationId,
      teamId: input.teamId,
      status: 'ACTIVE',
    },
    create: {
      organizationId: input.organizationId,
      userId: user.id,
      employeeNumber: input.number,
      firstName: input.firstName,
      lastName: input.lastName,
      workEmail: input.email,
      jobTitle: input.title,
      departmentId: input.departmentId,
      locationId: input.locationId,
      teamId: input.teamId,
      joinedAt: new Date('2025-04-01T00:00:00.000Z'),
    },
  });

  return { user, employee };
}

async function main() {
  const passwordHash = await hash('CitiSphere2026!');
  const organization = await prisma.organization.upsert({
    where: { slug: 'northstar-labs' },
    update: { name: 'Northstar Labs', status: 'ACTIVE' },
    create: { name: 'Northstar Labs', slug: 'northstar-labs' },
  });

  const peopleDepartment = await prisma.department.upsert({
    where: { organizationId_code: { organizationId: organization.id, code: 'PEOPLE' } },
    update: { name: 'People Operations' },
    create: { organizationId: organization.id, code: 'PEOPLE', name: 'People Operations' },
  });
  const engineeringDepartment = await prisma.department.upsert({
    where: { organizationId_code: { organizationId: organization.id, code: 'ENG' } },
    update: { name: 'Engineering' },
    create: { organizationId: organization.id, code: 'ENG', name: 'Engineering' },
  });

  const chennaiLocation = await prisma.location.upsert({
    where: { organizationId_code: { organizationId: organization.id, code: 'CHENNAI' } },
    update: { name: 'Chennai Hub', city: 'Chennai', country: 'India', active: true },
    create: { organizationId: organization.id, code: 'CHENNAI', name: 'Chennai Hub', city: 'Chennai', country: 'India' },
  });
  const remoteLocation = await prisma.location.upsert({
    where: { organizationId_code: { organizationId: organization.id, code: 'REMOTE' } },
    update: { name: 'Remote', city: 'Distributed', country: 'India', active: true },
    create: { organizationId: organization.id, code: 'REMOTE', name: 'Remote', city: 'Distributed', country: 'India' },
  });
  const peopleTeam = await prisma.team.upsert({
    where: { organizationId_code: { organizationId: organization.id, code: 'PEOPLE-OPS' } },
    update: { name: 'People Operations', departmentId: peopleDepartment.id, active: true },
    create: { organizationId: organization.id, departmentId: peopleDepartment.id, code: 'PEOPLE-OPS', name: 'People Operations' },
  });
  const platformTeam = await prisma.team.upsert({
    where: { organizationId_code: { organizationId: organization.id, code: 'PLATFORM' } },
    update: { name: 'Platform Experience', departmentId: engineeringDepartment.id, active: true },
    create: { organizationId: organization.id, departmentId: engineeringDepartment.id, code: 'PLATFORM', name: 'Platform Experience' },
  });

  const hr = await upsertPerson({
    organizationId: organization.id,
    departmentId: peopleDepartment.id,
    number: 'NS-1001',
    firstName: 'Maya',
    lastName: 'Bennett',
    email: 'maya@northstar.local',
    title: 'Director of People',
    passwordHash,
    locationId: chennaiLocation.id,
    teamId: peopleTeam.id,
  });
  const manager = await upsertPerson({
    organizationId: organization.id,
    departmentId: engineeringDepartment.id,
    number: 'NS-1002',
    firstName: 'Aaron',
    lastName: 'Patel',
    email: 'aaron@northstar.local',
    title: 'Head of Engineering',
    passwordHash,
    locationId: chennaiLocation.id,
    teamId: platformTeam.id,
  });
  const employee = await upsertPerson({
    organizationId: organization.id,
    departmentId: engineeringDepartment.id,
    number: 'NS-1003',
    firstName: 'Olivia',
    lastName: 'Carter',
    email: 'olivia@northstar.local',
    title: 'Product Designer',
    passwordHash,
    locationId: remoteLocation.id,
    teamId: platformTeam.id,
  });

  await prisma.employee.update({ where: { id: employee.employee.id }, data: { managerId: manager.employee.id, personalEmail: 'olivia.carter@example.test', phone: '+91 90000 00103', city: 'Chennai', emergencyContactName: 'Daniel Carter', emergencyContactPhone: '+91 90000 00903' } });

  for (const assignment of [
    { userId: hr.user.id, role: 'HR' as const, scope: 'ORGANIZATION' as const, departmentId: null },
    { userId: manager.user.id, role: 'EMPLOYEE' as const, scope: 'SELF' as const, departmentId: null },
    { userId: manager.user.id, role: 'EXECUTIVE' as const, scope: 'DEPARTMENT' as const, departmentId: engineeringDepartment.id },
    { userId: employee.user.id, role: 'EMPLOYEE' as const, scope: 'SELF' as const, departmentId: null },
  ]) {
    await prisma.roleAssignment.deleteMany({
      where: { organizationId: organization.id, userId: assignment.userId, role: assignment.role },
    });
    await prisma.roleAssignment.create({ data: { organizationId: organization.id, ...assignment } });
  }

  const leavePolicy = await prisma.leavePolicy.upsert({
    where: { organizationId_code: { organizationId: organization.id, code: 'ANNUAL' } },
    update: { name: 'Annual Leave', annualDays: 18 },
    create: { organizationId: organization.id, code: 'ANNUAL', name: 'Annual Leave', annualDays: 18 },
  });
  const sickPolicy = await prisma.leavePolicy.upsert({
    where: { organizationId_code: { organizationId: organization.id, code: 'SICK' } },
    update: { name: 'Sick Leave', annualDays: 10, active: true },
    create: { organizationId: organization.id, code: 'SICK', name: 'Sick Leave', annualDays: 10 },
  });

  for (const holiday of [
    { name: 'Republic Day', holidayDate: new Date('2026-01-26T00:00:00.000Z') },
    { name: 'Independence Day', holidayDate: new Date('2026-08-15T00:00:00.000Z') },
    { name: 'Gandhi Jayanti', holidayDate: new Date('2026-10-02T00:00:00.000Z') },
  ]) await prisma.holiday.upsert({
    where: { organizationId_holidayDate: { organizationId: organization.id, holidayDate: holiday.holidayDate } },
    update: { name: holiday.name },
    create: { organizationId: organization.id, ...holiday },
  });

  for (const person of [hr, manager, employee]) {
    await prisma.leaveBalance.upsert({
      where: {
        organizationId_employeeId_policyId_year: {
          organizationId: organization.id,
          employeeId: person.employee.id,
          policyId: leavePolicy.id,
          year: 2026,
        },
      },
      update: { entitled: 18 },
      create: {
        organizationId: organization.id,
        employeeId: person.employee.id,
        policyId: leavePolicy.id,
        year: 2026,
        entitled: 18,
      },
    });
    await prisma.leaveBalance.upsert({
      where: { organizationId_employeeId_policyId_year: { organizationId: organization.id, employeeId: person.employee.id, policyId: sickPolicy.id, year: 2026 } },
      update: { entitled: 10 },
      create: { organizationId: organization.id, employeeId: person.employee.id, policyId: sickPolicy.id, year: 2026, entitled: 10 },
    });
  }

  const today = new Date();
  const workDate = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
  const onboardingTemplate = await prisma.lifecycleTemplate.upsert({
    where: { organizationId_code: { organizationId: organization.id, code: 'STANDARD_ONBOARDING' } },
    update: { name: 'Standard employee onboarding', type: 'ONBOARDING', active: true },
    create: { organizationId: organization.id, code: 'STANDARD_ONBOARDING', name: 'Standard employee onboarding', type: 'ONBOARDING' },
  });
  if (!await prisma.lifecycleTemplateTask.count({ where: { templateId: onboardingTemplate.id } })) await prisma.lifecycleTemplateTask.createMany({ data: [
    { organizationId: organization.id, templateId: onboardingTemplate.id, title: 'Verify identity and employment records', description: 'People Operations verifies the signed offer and required identity records.', offsetDays: -7, sortOrder: 1 },
    { organizationId: organization.id, templateId: onboardingTemplate.id, title: 'Prepare equipment and workspace', description: 'Manager and IT prepare role-specific access and equipment.', offsetDays: -3, sortOrder: 2 },
    { organizationId: organization.id, templateId: onboardingTemplate.id, title: 'Complete policy acknowledgements', description: 'The employee reviews required company policies.', offsetDays: 1, sortOrder: 3 },
    { organizationId: organization.id, templateId: onboardingTemplate.id, title: 'Schedule manager welcome meeting', description: 'Manager confirms the first-week plan and expectations.', offsetDays: 1, sortOrder: 4 },
  ] });
  const offboardingTemplate = await prisma.lifecycleTemplate.upsert({
    where: { organizationId_code: { organizationId: organization.id, code: 'STANDARD_OFFBOARDING' } },
    update: { name: 'Standard employee offboarding', type: 'OFFBOARDING', active: true },
    create: { organizationId: organization.id, code: 'STANDARD_OFFBOARDING', name: 'Standard employee offboarding', type: 'OFFBOARDING' },
  });
  if (!await prisma.lifecycleTemplateTask.count({ where: { templateId: offboardingTemplate.id } })) await prisma.lifecycleTemplateTask.createMany({ data: [
    { organizationId: organization.id, templateId: offboardingTemplate.id, title: 'Confirm final working date', offsetDays: -14, sortOrder: 1 },
    { organizationId: organization.id, templateId: offboardingTemplate.id, title: 'Transfer responsibilities and access', offsetDays: -7, sortOrder: 2 },
    { organizationId: organization.id, templateId: offboardingTemplate.id, title: 'Complete exit interview', offsetDays: -2, sortOrder: 3 },
    { organizationId: organization.id, templateId: offboardingTemplate.id, title: 'Recover equipment and close access', offsetDays: 0, sortOrder: 4 },
  ] });
  await prisma.attendanceEntry.upsert({
    where: { organizationId_employeeId_workDate: { organizationId: organization.id, employeeId: employee.employee.id, workDate } },
    update: {},
    create: {
      organizationId: organization.id,
      employeeId: employee.employee.id,
      workDate,
      checkInAt: new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate(), 3, 30)),
      checkOutAt: new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate(), 12, 0)),
      status: 'COMPLETED',
      note: 'Fictional development attendance record',
    },
  });

  if (!await prisma.lifecyclePlan.findFirst({ where: { organizationId: organization.id, employeeId: employee.employee.id, type: 'ONBOARDING' } })) {
    await prisma.lifecyclePlan.create({
      data: {
        organizationId: organization.id,
        employeeId: employee.employee.id,
        templateId: onboardingTemplate.id,
        type: 'ONBOARDING',
        status: 'IN_PROGRESS',
        targetDate: workDate,
        tasks: {
          create: [
            { organizationId: organization.id, title: 'Verify identity and employment records', status: 'COMPLETE', completedAt: new Date(), assigneeUserId: hr.user.id, dueAt: workDate },
            { organizationId: organization.id, title: 'Prepare equipment and workspace', status: 'IN_PROGRESS', assigneeUserId: manager.user.id, dueAt: workDate },
            { organizationId: organization.id, title: 'Complete policy acknowledgements', assigneeUserId: employee.user.id, dueAt: workDate },
          ],
        },
      },
    });
  }

  let job = await prisma.jobOpening.findFirst({ where: { organizationId: organization.id, title: 'Senior Product Engineer' } });
  job ??= await prisma.jobOpening.create({
    data: {
      organizationId: organization.id,
      departmentId: engineeringDepartment.id,
      title: 'Senior Product Engineer',
      description: 'Build reliable, accessible product experiences for fictional Northstar Labs.',
      location: 'Chennai · Hybrid',
      employmentType: 'FULL_TIME',
      status: 'OPEN',
      createdByUserId: hr.user.id,
    },
  });
  const candidate = await prisma.candidate.upsert({
    where: { organizationId_email: { organizationId: organization.id, email: 'jordan.lee@example.test' } },
    update: {},
    create: { organizationId: organization.id, firstName: 'Jordan', lastName: 'Lee', email: 'jordan.lee@example.test', source: 'Employee referral' },
  });
  await prisma.jobApplication.upsert({
    where: { organizationId_jobOpeningId_candidateId: { organizationId: organization.id, jobOpeningId: job.id, candidateId: candidate.id } },
    update: {},
    create: { organizationId: organization.id, jobOpeningId: job.id, candidateId: candidate.id, stage: 'SCREENING', note: 'Fictional development candidate' },
  });

  if (!await prisma.performanceGoal.findFirst({ where: { organizationId: organization.id, employeeId: employee.employee.id, title: 'Improve product discovery quality' } })) {
    await prisma.performanceGoal.create({ data: { organizationId: organization.id, employeeId: employee.employee.id, title: 'Improve product discovery quality', description: 'Run structured research and ship two validated workflow improvements.', progress: 60, targetDate: new Date('2026-12-15T00:00:00.000Z') } });
  }
  await prisma.performanceReview.upsert({
    where: { organizationId_employeeId_cycleName: { organizationId: organization.id, employeeId: employee.employee.id, cycleName: '2026 Mid-year review' } },
    update: {},
    create: { organizationId: organization.id, employeeId: employee.employee.id, cycleName: '2026 Mid-year review', status: 'SELF_REVIEW', dueDate: new Date('2026-09-30T00:00:00.000Z') },
  });
  let course = await prisma.course.findFirst({ where: { organizationId: organization.id, title: 'Privacy-aware people operations' } });
  course ??= await prisma.course.create({ data: { organizationId: organization.id, title: 'Privacy-aware people operations', description: 'Apply least-privilege and responsible data handling to everyday people workflows.', durationMinutes: 45, status: 'PUBLISHED' } });
  await prisma.courseEnrollment.upsert({
    where: { organizationId_courseId_employeeId: { organizationId: organization.id, courseId: course.id, employeeId: employee.employee.id } },
    update: {},
    create: { organizationId: organization.id, courseId: course.id, employeeId: employee.employee.id, status: 'IN_PROGRESS', progress: 50 },
  });

  if (await prisma.notification.count({ where: { organizationId: organization.id } }) === 0) {
    await prisma.notification.createMany({ data: [
      {
        organizationId: organization.id,
        userId: employee.user.id,
        title: 'Welcome to CitiSphere',
        body: 'Your Northstar Labs workspace is ready.',
        href: '/workspace',
      },
      {
        organizationId: organization.id,
        userId: manager.user.id,
        title: 'Team workspace ready',
        body: 'You can now review team requests and employee information.',
        href: '/workspace',
      },
    ] });
  }

  const currentSubscription = await prisma.subscription.findFirst({ where: { organizationId: organization.id }, orderBy: { createdAt: 'desc' } });
  if (!currentSubscription) await prisma.subscription.create({ data: { organizationId: organization.id, plan: 'PROFESSIONAL', status: 'ACTIVE', employeeLimit: 500, currentPeriodStart: new Date('2026-01-01T00:00:00.000Z'), currentPeriodEnd: new Date('2026-12-31T00:00:00.000Z') } });

  if (!await prisma.payrollRun.findFirst({ where: { organizationId: organization.id, periodStart: new Date('2026-08-01T00:00:00.000Z'), periodEnd: new Date('2026-08-31T00:00:00.000Z') } })) {
    await prisma.payrollRun.create({ data: { organizationId: organization.id, periodStart: new Date('2026-08-01T00:00:00.000Z'), periodEnd: new Date('2026-08-31T00:00:00.000Z'), payDate: new Date('2026-08-31T00:00:00.000Z'), status: 'APPROVED', currency: 'INR', createdByUserId: hr.user.id, approvedByUserId: manager.user.id, approvedAt: new Date('2026-08-28T00:00:00.000Z'), items: { create: [{ organizationId: organization.id, employeeId: employee.employee.id, basePay: 160000, allowances: 30000, deductions: 6000, netPay: 184000, status: 'VALIDATED' }] } } });
  }

  let policy = await prisma.companyPolicy.findFirst({ where: { organizationId: organization.id, code: 'FLEXIBLE_WORK', version: 1 } });
  policy ??= await prisma.companyPolicy.create({ data: {
    organizationId: organization.id, createdByUserId: hr.user.id, code: 'FLEXIBLE_WORK', version: 1,
    title: 'Flexible work policy', summary: 'How Northstar Labs coordinates hybrid work, availability and team coverage.',
    content: 'Employees may use approved hybrid-working arrangements while maintaining agreed working hours, team availability and information-security controls. Requests for a recurring change should be discussed with the manager and recorded through People Operations.',
    status: 'PUBLISHED', requiresAcknowledgement: true, publishedAt: new Date('2026-08-25T00:00:00.000Z'),
  } });
  await prisma.policyAcknowledgement.upsert({ where: { organizationId_policyId_userId: { organizationId: organization.id, policyId: policy.id, userId: hr.user.id } }, update: {}, create: { organizationId: organization.id, policyId: policy.id, userId: hr.user.id } });

  if (!await prisma.serviceRequest.findFirst({ where: { organizationId: organization.id, requesterUserId: employee.user.id, subject: 'Employment confirmation letter' } })) {
    await prisma.serviceRequest.create({ data: { organizationId: organization.id, requesterUserId: employee.user.id, category: 'Employment letter', subject: 'Employment confirmation letter', description: 'Please provide a signed employment confirmation letter for a rental application.', priority: 'NORMAL', status: 'OPEN' } });
  }

  if (!await prisma.engagementPulse.findFirst({ where: { organizationId: organization.id, title: 'Weekly team energy' } })) {
    await prisma.engagementPulse.create({ data: { organizationId: organization.id, createdByUserId: hr.user.id, title: 'Weekly team energy', question: 'How supported and sustainable has your workload felt this week?', status: 'OPEN', minimumResponses: 3, opensAt: new Date('2026-08-01T00:00:00.000Z'), closesAt: new Date('2026-12-31T23:59:59.000Z') } });
  }

  await prisma.auditLog.create({
    data: {
      organizationId: organization.id,
      action: 'DEVELOPMENT_SEED_APPLIED',
      resourceType: 'Organization',
      resourceId: organization.id,
      reason: 'Local fictional development environment',
    },
  });

  console.log('Northstar Labs fictional development seed applied.');
  console.log('Local password for fictional accounts: CitiSphere2026!');
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
