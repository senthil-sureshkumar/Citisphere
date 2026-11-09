import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { hash } from 'argon2';
import { PrismaClient } from '../src/generated/prisma/client';
import { workforceFactData } from '../src/insights/workforce-history.fact';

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
    include: { department: { select: { name: true } }, team: { select: { name: true } } },
  });

  const startFact = workforceFactData({
    employee,
    eventType: 'EMPLOYMENT_START',
    effectiveAt: employee.joinedAt,
    source: 'DEVELOPMENT_SEED',
    sourceKey: `development-seed:${employee.id}:start`,
  });
  await prisma.employeeWorkforceFact.upsert({
    where: { sourceKey: startFact.sourceKey },
    update: startFact,
    create: startFact,
  });

  return { user, employee };
}

type TenantPerson = {
  number: string;
  firstName: string;
  lastName: string;
  email: string;
  title: string;
  kind: 'CEO' | 'DEPARTMENT_HEAD' | 'HR' | 'EMPLOYEE';
};

type TenantSeed = {
  name: string;
  slug: string;
  businessDepartment: { code: string; name: string; teamCode: string; teamName: string };
  location: { code: string; name: string; city: string; country: string };
  plan: 'TEAM' | 'STARTER' | 'PROFESSIONAL' | 'ENTERPRISE';
  people: TenantPerson[];
};

async function seedLoginTenant(definition: TenantSeed, passwordHash: string) {
  const employeeLimit = { TEAM: 25, STARTER: 75, PROFESSIONAL: 500, ENTERPRISE: null }[definition.plan];
  const isKarnataka = definition.location.city === 'Bengaluru';
  const statutory = isKarnataka
    ? {
        legalName: `${definition.name} Private Limited`,
        registeredState: 'Karnataka',
        corporateIdentityNumber: 'U72900KA2026PTC000002',
        panNumber: 'AAACL1234G',
        tanNumber: 'BLRL12345B',
        providentFundCode: 'KN/BLR/0000002',
        esicEmployerCode: '53000000020000001',
      }
    : {
        legalName: `${definition.name} Private Limited`,
        registeredState: 'Tamil Nadu',
        corporateIdentityNumber: 'U72900TN2026PTC000001',
        panNumber: 'AAACH1234F',
        tanNumber: 'CHEH12345A',
        providentFundCode: 'TN/MAS/0000001',
        esicEmployerCode: '51000000010000001',
      };
  const organization = await prisma.organization.upsert({
    where: { slug: definition.slug },
    update: { name: definition.name, status: 'ACTIVE', ...statutory },
    create: { name: definition.name, slug: definition.slug, status: 'ACTIVE', ...statutory },
  });
  const peopleDepartment = await prisma.department.upsert({
    where: { organizationId_code: { organizationId: organization.id, code: 'PEOPLE' } },
    update: { name: 'People Operations' },
    create: { organizationId: organization.id, code: 'PEOPLE', name: 'People Operations' },
  });
  const businessDepartment = await prisma.department.upsert({
    where: { organizationId_code: { organizationId: organization.id, code: definition.businessDepartment.code } },
    update: { name: definition.businessDepartment.name },
    create: {
      organizationId: organization.id,
      code: definition.businessDepartment.code,
      name: definition.businessDepartment.name,
    },
  });
  const location = await prisma.location.upsert({
    where: { organizationId_code: { organizationId: organization.id, code: definition.location.code } },
    update: {
      name: definition.location.name,
      city: definition.location.city,
      country: definition.location.country,
      active: true,
    },
    create: { organizationId: organization.id, ...definition.location },
  });
  const peopleTeam = await prisma.team.upsert({
    where: { organizationId_code: { organizationId: organization.id, code: 'PEOPLE-OPS' } },
    update: { name: 'People Operations', departmentId: peopleDepartment.id, active: true },
    create: {
      organizationId: organization.id,
      departmentId: peopleDepartment.id,
      code: 'PEOPLE-OPS',
      name: 'People Operations',
    },
  });
  const businessTeam = await prisma.team.upsert({
    where: { organizationId_code: { organizationId: organization.id, code: definition.businessDepartment.teamCode } },
    update: { name: definition.businessDepartment.teamName, departmentId: businessDepartment.id, active: true },
    create: {
      organizationId: organization.id,
      departmentId: businessDepartment.id,
      code: definition.businessDepartment.teamCode,
      name: definition.businessDepartment.teamName,
    },
  });

  const created = new Map<TenantPerson['kind'], Array<Awaited<ReturnType<typeof upsertPerson>>>>();
  for (const person of definition.people) {
    const isHr = person.kind === 'HR';
    const record = await upsertPerson({
      organizationId: organization.id,
      departmentId: isHr ? peopleDepartment.id : businessDepartment.id,
      number: person.number,
      firstName: person.firstName,
      lastName: person.lastName,
      email: person.email,
      title: person.title,
      passwordHash,
      locationId: location.id,
      teamId: isHr ? peopleTeam.id : businessTeam.id,
    });
    created.set(person.kind, [...(created.get(person.kind) ?? []), record]);
  }

  const ceo = created.get('CEO')?.[0];
  const departmentHead = created.get('DEPARTMENT_HEAD')?.[0];
  if (!ceo || !departmentHead) throw new Error(`${definition.name} requires a CEO and department head`);
  await prisma.employee.update({ where: { id: departmentHead.employee.id }, data: { managerId: ceo.employee.id } });
  for (const employee of created.get('EMPLOYEE') ?? []) {
    await prisma.employee.update({
      where: { id: employee.employee.id },
      data: { managerId: departmentHead.employee.id },
    });
  }

  for (const [kind, records] of created) {
    for (const record of records) {
      await prisma.roleAssignment.deleteMany({ where: { organizationId: organization.id, userId: record.user.id } });
      if (kind === 'CEO') {
        await prisma.roleAssignment.createMany({
          data: [
            {
              organizationId: organization.id,
              userId: record.user.id,
              role: 'EXECUTIVE',
              scope: 'ORGANIZATION',
            },
            { organizationId: organization.id, userId: record.user.id, role: 'EMPLOYEE', scope: 'SELF' },
          ],
        });
      } else if (kind === 'DEPARTMENT_HEAD') {
        await prisma.roleAssignment.createMany({
          data: [
            {
              organizationId: organization.id,
              userId: record.user.id,
              role: 'EXECUTIVE',
              scope: 'DEPARTMENT',
              departmentId: businessDepartment.id,
            },
            { organizationId: organization.id, userId: record.user.id, role: 'EMPLOYEE', scope: 'SELF' },
          ],
        });
      } else if (kind === 'HR') {
        await prisma.roleAssignment.createMany({
          data: [
            { organizationId: organization.id, userId: record.user.id, role: 'HR', scope: 'ORGANIZATION' },
            { organizationId: organization.id, userId: record.user.id, role: 'EMPLOYEE', scope: 'SELF' },
          ],
        });
      } else {
        await prisma.roleAssignment.create({
          data: { organizationId: organization.id, userId: record.user.id, role: 'EMPLOYEE', scope: 'SELF' },
        });
      }
    }
  }

  const annualPolicy = await prisma.leavePolicy.upsert({
    where: { organizationId_code: { organizationId: organization.id, code: 'ANNUAL' } },
    update: { name: 'Annual Leave', annualDays: 18, active: true },
    create: { organizationId: organization.id, code: 'ANNUAL', name: 'Annual Leave', annualDays: 18 },
  });
  const sickPolicy = await prisma.leavePolicy.upsert({
    where: { organizationId_code: { organizationId: organization.id, code: 'SICK' } },
    update: { name: 'Sick Leave', annualDays: 10, active: true },
    create: { organizationId: organization.id, code: 'SICK', name: 'Sick Leave', annualDays: 10 },
  });
  for (const records of created.values())
    for (const record of records)
      for (const policy of [annualPolicy, sickPolicy]) {
        await prisma.leaveBalance.upsert({
          where: {
            organizationId_employeeId_policyId_year: {
              organizationId: organization.id,
              employeeId: record.employee.id,
              policyId: policy.id,
              year: 2026,
            },
          },
          update: { entitled: policy.code === 'ANNUAL' ? 18 : 10 },
          create: {
            organizationId: organization.id,
            employeeId: record.employee.id,
            policyId: policy.id,
            year: 2026,
            entitled: policy.code === 'ANNUAL' ? 18 : 10,
          },
        });
      }
  const subscription = await prisma.subscription.findFirst({
    where: { organizationId: organization.id },
    orderBy: { createdAt: 'desc' },
  });
  if (subscription)
    await prisma.subscription.update({
      where: { id: subscription.id },
      data: { plan: definition.plan, status: 'ACTIVE', employeeLimit },
    });
  else
    await prisma.subscription.create({
      data: {
        organizationId: organization.id,
        plan: definition.plan,
        status: 'ACTIVE',
        employeeLimit,
        currentPeriodStart: new Date('2026-01-01T00:00:00.000Z'),
        currentPeriodEnd: new Date('2026-12-31T00:00:00.000Z'),
      },
    });

  if (
    !(await prisma.auditLog.findFirst({
      where: {
        organizationId: organization.id,
        action: 'LOGIN_TENANT_SEED_APPLIED',
        resourceType: 'Organization',
        resourceId: organization.id,
      },
    }))
  )
    await prisma.auditLog.create({
      data: {
        organizationId: organization.id,
        action: 'LOGIN_TENANT_SEED_APPLIED',
        resourceType: 'Organization',
        resourceId: organization.id,
        reason: 'Local database-backed acceptance environment',
      },
    });
  return organization;
}

const loginTenants: TenantSeed[] = [
  {
    name: 'Harborline Logistics',
    slug: 'harborline-logistics',
    businessDepartment: {
      code: 'OPS',
      name: 'Logistics Operations',
      teamCode: 'NETWORK-OPS',
      teamName: 'Network Operations',
    },
    location: { code: 'CHENNAI', name: 'Chennai Operations Centre', city: 'Chennai', country: 'India' },
    plan: 'PROFESSIONAL',
    people: [
      {
        number: 'HL-1001',
        firstName: 'Nadia',
        lastName: 'Rahman',
        email: 'nadia.rahman@harborline.local',
        title: 'Chief Executive Officer',
        kind: 'CEO',
      },
      {
        number: 'HL-1002',
        firstName: 'Marcus',
        lastName: 'Reed',
        email: 'marcus.reed@harborline.local',
        title: 'Head of Logistics Operations',
        kind: 'DEPARTMENT_HEAD',
      },
      {
        number: 'HL-1003',
        firstName: 'Priya',
        lastName: 'Nair',
        email: 'priya.nair@harborline.local',
        title: 'People Operations Manager',
        kind: 'HR',
      },
      {
        number: 'HL-1004',
        firstName: 'Daniel',
        lastName: 'Kim',
        email: 'daniel.kim@harborline.local',
        title: 'HR Business Partner',
        kind: 'HR',
      },
      {
        number: 'HL-1005',
        firstName: 'Aisha',
        lastName: 'Khan',
        email: 'aisha.khan@harborline.local',
        title: 'Route Planning Analyst',
        kind: 'EMPLOYEE',
      },
      {
        number: 'HL-1006',
        firstName: 'Vikram',
        lastName: 'Rao',
        email: 'vikram.rao@harborline.local',
        title: 'Fleet Coordinator',
        kind: 'EMPLOYEE',
      },
      {
        number: 'HL-1007',
        firstName: 'Meera',
        lastName: 'Iyer',
        email: 'meera.iyer@harborline.local',
        title: 'Customer Operations Specialist',
        kind: 'EMPLOYEE',
      },
      {
        number: 'HL-1008',
        firstName: 'Ethan',
        lastName: 'Walker',
        email: 'ethan.walker@harborline.local',
        title: 'Warehouse Planner',
        kind: 'EMPLOYEE',
      },
      {
        number: 'HL-1009',
        firstName: 'Sofia',
        lastName: 'Martinez',
        email: 'sofia.martinez@harborline.local',
        title: 'Logistics Data Analyst',
        kind: 'EMPLOYEE',
      },
      {
        number: 'HL-1010',
        firstName: 'Arun',
        lastName: 'Kumar',
        email: 'arun.kumar@harborline.local',
        title: 'Dispatch Coordinator',
        kind: 'EMPLOYEE',
      },
      {
        number: 'HL-1011',
        firstName: 'Grace',
        lastName: 'Thomas',
        email: 'grace.thomas@harborline.local',
        title: 'Compliance Associate',
        kind: 'EMPLOYEE',
      },
      {
        number: 'HL-1012',
        firstName: 'Noah',
        lastName: 'Williams',
        email: 'noah.williams@harborline.local',
        title: 'Carrier Relations Specialist',
        kind: 'EMPLOYEE',
      },
      {
        number: 'HL-1013',
        firstName: 'Ishita',
        lastName: 'Shah',
        email: 'ishita.shah@harborline.local',
        title: 'Inventory Controller',
        kind: 'EMPLOYEE',
      },
      {
        number: 'HL-1014',
        firstName: 'Liam',
        lastName: 'Brown',
        email: 'liam.brown@harborline.local',
        title: 'Operations Scheduler',
        kind: 'EMPLOYEE',
      },
      {
        number: 'HL-1015',
        firstName: 'Ananya',
        lastName: 'Singh',
        email: 'ananya.singh@harborline.local',
        title: 'Service Quality Analyst',
        kind: 'EMPLOYEE',
      },
      {
        number: 'HL-1016',
        firstName: 'Owen',
        lastName: 'Clark',
        email: 'owen.clark@harborline.local',
        title: 'Transport Administrator',
        kind: 'EMPLOYEE',
      },
      {
        number: 'HL-1017',
        firstName: 'Kavya',
        lastName: 'Menon',
        email: 'kavya.menon@harborline.local',
        title: 'Procurement Coordinator',
        kind: 'EMPLOYEE',
      },
      {
        number: 'HL-1018',
        firstName: 'Lucas',
        lastName: 'Evans',
        email: 'lucas.evans@harborline.local',
        title: 'Safety Operations Associate',
        kind: 'EMPLOYEE',
      },
      {
        number: 'HL-1019',
        firstName: 'Riya',
        lastName: 'Patel',
        email: 'riya.patel@harborline.local',
        title: 'Network Support Specialist',
        kind: 'EMPLOYEE',
      },
    ],
  },
  {
    name: 'Lumina Health Systems',
    slug: 'lumina-health-systems',
    businessDepartment: {
      code: 'CLINICAL',
      name: 'Clinical Operations',
      teamCode: 'CARE-OPS',
      teamName: 'Care Operations',
    },
    location: { code: 'BENGALURU', name: 'Bengaluru Care Centre', city: 'Bengaluru', country: 'India' },
    plan: 'PROFESSIONAL',
    people: [
      {
        number: 'LH-1001',
        firstName: 'Amelia',
        lastName: 'Chen',
        email: 'amelia.chen@lumina.local',
        title: 'Chief Executive Officer',
        kind: 'CEO',
      },
      {
        number: 'LH-1002',
        firstName: 'Samuel',
        lastName: 'Okafor',
        email: 'samuel.okafor@lumina.local',
        title: 'Head of Clinical Operations',
        kind: 'DEPARTMENT_HEAD',
      },
      {
        number: 'LH-1003',
        firstName: 'Isabella',
        lastName: 'Rossi',
        email: 'isabella.rossi@lumina.local',
        title: 'People Operations Manager',
        kind: 'HR',
      },
      {
        number: 'LH-1004',
        firstName: 'Arjun',
        lastName: 'Mehta',
        email: 'arjun.mehta@lumina.local',
        title: 'HR Business Partner',
        kind: 'HR',
      },
      {
        number: 'LH-1005',
        firstName: 'Leah',
        lastName: 'Johnson',
        email: 'leah.johnson@lumina.local',
        title: 'Clinical Services Coordinator',
        kind: 'EMPLOYEE',
      },
      {
        number: 'LH-1006',
        firstName: 'Rohan',
        lastName: 'Desai',
        email: 'rohan.desai@lumina.local',
        title: 'Care Operations Analyst',
        kind: 'EMPLOYEE',
      },
      {
        number: 'LH-1007',
        firstName: 'Mia',
        lastName: 'Anderson',
        email: 'mia.anderson@lumina.local',
        title: 'Patient Experience Specialist',
        kind: 'EMPLOYEE',
      },
      {
        number: 'LH-1008',
        firstName: 'Aditya',
        lastName: 'Verma',
        email: 'aditya.verma@lumina.local',
        title: 'Health Information Coordinator',
        kind: 'EMPLOYEE',
      },
      {
        number: 'LH-1009',
        firstName: 'Chloe',
        lastName: 'Martin',
        email: 'chloe.martin@lumina.local',
        title: 'Quality Assurance Analyst',
        kind: 'EMPLOYEE',
      },
      {
        number: 'LH-1010',
        firstName: 'Neha',
        lastName: 'Joshi',
        email: 'neha.joshi@lumina.local',
        title: 'Scheduling Coordinator',
        kind: 'EMPLOYEE',
      },
      {
        number: 'LH-1011',
        firstName: 'James',
        lastName: 'Wilson',
        email: 'james.wilson@lumina.local',
        title: 'Clinical Compliance Associate',
        kind: 'EMPLOYEE',
      },
      {
        number: 'LH-1012',
        firstName: 'Sara',
        lastName: 'Ahmed',
        email: 'sara.ahmed@lumina.local',
        title: 'Provider Relations Specialist',
        kind: 'EMPLOYEE',
      },
      {
        number: 'LH-1013',
        firstName: 'Aarav',
        lastName: 'Gupta',
        email: 'aarav.gupta@lumina.local',
        title: 'Care Pathway Analyst',
        kind: 'EMPLOYEE',
      },
      {
        number: 'LH-1014',
        firstName: 'Emma',
        lastName: 'Davis',
        email: 'emma.davis@lumina.local',
        title: 'Training Coordinator',
        kind: 'EMPLOYEE',
      },
      {
        number: 'LH-1015',
        firstName: 'Nikhil',
        lastName: 'Bose',
        email: 'nikhil.bose@lumina.local',
        title: 'Clinical Systems Associate',
        kind: 'EMPLOYEE',
      },
      {
        number: 'LH-1016',
        firstName: 'Zoe',
        lastName: 'Taylor',
        email: 'zoe.taylor@lumina.local',
        title: 'Service Improvement Analyst',
        kind: 'EMPLOYEE',
      },
      {
        number: 'LH-1017',
        firstName: 'Kiran',
        lastName: 'Pillai',
        email: 'kiran.pillai@lumina.local',
        title: 'Resource Planning Specialist',
        kind: 'EMPLOYEE',
      },
      {
        number: 'LH-1018',
        firstName: 'Henry',
        lastName: 'Moore',
        email: 'henry.moore@lumina.local',
        title: 'Operations Support Officer',
        kind: 'EMPLOYEE',
      },
      {
        number: 'LH-1019',
        firstName: 'Divya',
        lastName: 'Reddy',
        email: 'divya.reddy@lumina.local',
        title: 'Patient Services Associate',
        kind: 'EMPLOYEE',
      },
    ],
  },
];

async function seedHarborlineDemo() {
  const organization = await prisma.organization.findUniqueOrThrow({ where: { slug: 'harborline-logistics' } });
  const department = await prisma.department.findUniqueOrThrow({
    where: { organizationId_code: { organizationId: organization.id, code: 'OPS' } },
  });
  const primaryTeam = await prisma.team.findUniqueOrThrow({
    where: { organizationId_code: { organizationId: organization.id, code: 'NETWORK-OPS' } },
  });
  const fleetTeam = await prisma.team.upsert({
    where: { organizationId_code: { organizationId: organization.id, code: 'FLEET-OPS' } },
    update: { name: 'Fleet Operations', departmentId: department.id, active: true },
    create: {
      organizationId: organization.id,
      departmentId: department.id,
      code: 'FLEET-OPS',
      name: 'Fleet Operations',
    },
  });
  const hr = await prisma.user.findUniqueOrThrow({
    where: { organizationId_email: { organizationId: organization.id, email: 'priya.nair@harborline.local' } },
  });
  const employees = await prisma.employee.findMany({
    where: {
      organizationId: organization.id,
      employeeNumber: { in: ['HL-1005', 'HL-1006', 'HL-1007'] },
    },
    include: { user: true, department: { select: { name: true } }, team: { select: { name: true } } },
    orderBy: { employeeNumber: 'asc' },
  });
  if (employees.length !== 3 || employees.some((person) => !person.user))
    throw new Error('Harborline demo employees are incomplete');
  const [reliableEmployee, leaveEmployee, recentEmployee] = employees;

  const recentJoinedAt = new Date('2026-09-15T00:00:00.000Z');
  const updatedRecentEmployee = await prisma.employee.update({
    where: { id: recentEmployee.id },
    data: { joinedAt: recentJoinedAt },
    include: { department: { select: { name: true } }, team: { select: { name: true } } },
  });
  const recentStartFact = workforceFactData({
    employee: updatedRecentEmployee,
    eventType: 'EMPLOYMENT_START',
    effectiveAt: recentJoinedAt,
    source: 'DEVELOPMENT_SEED',
    sourceKey: `development-seed:${recentEmployee.id}:start`,
  });
  await prisma.employeeWorkforceFact.upsert({
    where: { sourceKey: recentStartFact.sourceKey },
    update: recentStartFact,
    create: recentStartFact,
  });

  const previousFleetState = {
    ...leaveEmployee,
    teamId: primaryTeam.id,
    team: { name: primaryTeam.name },
  };
  const movedEmployee = await prisma.employee.update({
    where: { id: leaveEmployee.id },
    data: { teamId: fleetTeam.id },
    include: { department: { select: { name: true } }, team: { select: { name: true } } },
  });
  const movementFact = workforceFactData({
    employee: movedEmployee,
    previous: previousFleetState,
    eventType: 'ASSIGNMENT_CHANGE',
    effectiveAt: new Date('2026-07-01T00:00:00.000Z'),
    source: 'DEVELOPMENT_SEED',
    sourceKey: `harborline-demo:${leaveEmployee.id}:fleet-move`,
    recordedByUserId: hr.id,
  });
  await prisma.employeeWorkforceFact.upsert({
    where: { sourceKey: movementFact.sourceKey },
    update: movementFact,
    create: movementFact,
  });

  const attendanceProfiles = [
    { employee: reliableEmployee, completedDays: 10, startHour: 3, durationHours: 9 },
    { employee: leaveEmployee, completedDays: 6, startHour: 4, durationHours: 8 },
    { employee: recentEmployee, completedDays: 4, startHour: 3, durationHours: 8 },
  ];
  for (const profile of attendanceProfiles) {
    for (let day = 1; day <= profile.completedDays; day += 1) {
      const workDate = new Date(Date.UTC(2026, 9, day));
      const checkInAt = new Date(Date.UTC(2026, 9, day, profile.startHour, 30));
      const checkOutAt = new Date(checkInAt.getTime() + profile.durationHours * 60 * 60 * 1000);
      await prisma.attendanceEntry.upsert({
        where: {
          organizationId_employeeId_workDate: {
            organizationId: organization.id,
            employeeId: profile.employee.id,
            workDate,
          },
        },
        update: { checkInAt, checkOutAt, status: 'COMPLETED', note: 'Harborline fictional demo attendance' },
        create: {
          organizationId: organization.id,
          employeeId: profile.employee.id,
          workDate,
          checkInAt,
          checkOutAt,
          status: 'COMPLETED',
          note: 'Harborline fictional demo attendance',
        },
      });
    }
  }

  const annualPolicy = await prisma.leavePolicy.findUniqueOrThrow({
    where: { organizationId_code: { organizationId: organization.id, code: 'ANNUAL' } },
  });
  const leaveFixtures = [
    {
      employee: leaveEmployee,
      startDate: new Date('2026-10-12T00:00:00.000Z'),
      endDate: new Date('2026-10-13T00:00:00.000Z'),
      days: 2,
      reason: 'Family travel',
      status: 'APPROVED' as const,
    },
    {
      employee: recentEmployee,
      startDate: new Date('2026-11-06T00:00:00.000Z'),
      endDate: new Date('2026-11-06T00:00:00.000Z'),
      days: 1,
      reason: 'Personal appointment',
      status: 'PENDING' as const,
    },
  ];
  for (const fixture of leaveFixtures) {
    const existing = await prisma.leaveRequest.findFirst({
      where: {
        organizationId: organization.id,
        employeeId: fixture.employee.id,
        startDate: fixture.startDate,
        reason: fixture.reason,
      },
    });
    const data = {
      policyId: annualPolicy.id,
      startDate: fixture.startDate,
      endDate: fixture.endDate,
      days: fixture.days,
      reason: fixture.reason,
      status: fixture.status,
      reviewerUserId: fixture.status === 'APPROVED' ? hr.id : null,
      decisionNote: fixture.status === 'APPROVED' ? 'Coverage confirmed.' : null,
      decidedAt: fixture.status === 'APPROVED' ? new Date('2026-10-05T00:00:00.000Z') : null,
    };
    if (existing) await prisma.leaveRequest.update({ where: { id: existing.id }, data });
    else
      await prisma.leaveRequest.create({
        data: { organizationId: organization.id, employeeId: fixture.employee.id, ...data },
      });
  }
  for (const employee of employees) {
    const [pending, approved] = await Promise.all([
      prisma.leaveRequest.aggregate({
        where: {
          organizationId: organization.id,
          employeeId: employee.id,
          policyId: annualPolicy.id,
          status: 'PENDING',
          startDate: { gte: new Date('2026-01-01T00:00:00.000Z'), lt: new Date('2027-01-01T00:00:00.000Z') },
        },
        _sum: { days: true },
      }),
      prisma.leaveRequest.aggregate({
        where: {
          organizationId: organization.id,
          employeeId: employee.id,
          policyId: annualPolicy.id,
          status: 'APPROVED',
          startDate: { gte: new Date('2026-01-01T00:00:00.000Z'), lt: new Date('2027-01-01T00:00:00.000Z') },
        },
        _sum: { days: true },
      }),
    ]);
    await prisma.leaveBalance.update({
      where: {
        organizationId_employeeId_policyId_year: {
          organizationId: organization.id,
          employeeId: employee.id,
          policyId: annualPolicy.id,
          year: 2026,
        },
      },
      data: { pending: pending._sum.days ?? 0, used: approved._sum.days ?? 0 },
    });
  }

  const goalFixtures = [
    {
      employee: reliableEmployee,
      title: 'Improve route-plan accuracy',
      description: 'Reduce route-plan corrections through weekly data validation.',
      successCriteria: 'Maintain at least 98% route-plan accuracy for four weeks.',
      progress: 100,
      status: 'COMPLETED' as const,
    },
    {
      employee: leaveEmployee,
      title: 'Reduce delayed fleet handoffs',
      description: 'Improve coordination between dispatch and fleet operations.',
      successCriteria: 'Keep delayed handoffs below five percent.',
      progress: 35,
      status: 'AT_RISK' as const,
    },
    {
      employee: recentEmployee,
      title: 'Complete customer-operations onboarding',
      description: 'Learn Harborline service workflows and escalation standards.',
      successCriteria: 'Complete the onboarding checklist and shadow two customer cases.',
      progress: 25,
      status: 'IN_PROGRESS' as const,
    },
  ];
  for (const fixture of goalFixtures) {
    const existing = await prisma.performanceGoal.findFirst({
      where: { organizationId: organization.id, employeeId: fixture.employee.id, title: fixture.title },
    });
    const data = {
      description: fixture.description,
      successCriteria: fixture.successCriteria,
      source: 'ASSIGNED' as const,
      progress: fixture.progress,
      status: fixture.status,
      targetDate: new Date('2026-12-15T00:00:00.000Z'),
    };
    if (existing) await prisma.performanceGoal.update({ where: { id: existing.id }, data });
    else
      await prisma.performanceGoal.create({
        data: { organizationId: organization.id, employeeId: fixture.employee.id, title: fixture.title, ...data },
      });
  }

  const reviewStates = [
    { employee: reliableEmployee, status: 'COMPLETE' as const, rating: 5 },
    { employee: leaveEmployee, status: 'SELF_REVIEW' as const, rating: null },
    { employee: recentEmployee, status: 'NOT_STARTED' as const, rating: null },
  ];
  for (const review of reviewStates)
    await prisma.performanceReview.upsert({
      where: {
        organizationId_employeeId_cycleName: {
          organizationId: organization.id,
          employeeId: review.employee.id,
          cycleName: '2026 Operations review',
        },
      },
      update: {
        status: review.status,
        rating: review.rating,
        completedAt: review.status === 'COMPLETE' ? new Date('2026-09-30T00:00:00.000Z') : null,
      },
      create: {
        organizationId: organization.id,
        employeeId: review.employee.id,
        cycleName: '2026 Operations review',
        status: review.status,
        rating: review.rating,
        managerSummary: review.status === 'COMPLETE' ? 'Consistently strong operational execution.' : null,
        dueDate: new Date('2026-11-30T00:00:00.000Z'),
        completedAt: review.status === 'COMPLETE' ? new Date('2026-09-30T00:00:00.000Z') : null,
      },
    });

  let course = await prisma.course.findFirst({
    where: { organizationId: organization.id, title: 'Safe logistics operations' },
  });
  course ??= await prisma.course.create({
    data: {
      organizationId: organization.id,
      title: 'Safe logistics operations',
      description: 'Apply Harborline safety, escalation and incident-reporting standards.',
      durationMinutes: 60,
      status: 'PUBLISHED',
    },
  });
  const enrollmentProgress = [100, 60, 20];
  for (const [index, employee] of employees.entries()) {
    const progress = enrollmentProgress[index];
    await prisma.courseEnrollment.upsert({
      where: {
        organizationId_courseId_employeeId: {
          organizationId: organization.id,
          courseId: course.id,
          employeeId: employee.id,
        },
      },
      update: {
        progress,
        status: progress === 100 ? 'COMPLETE' : 'IN_PROGRESS',
        completedAt: progress === 100 ? new Date('2026-09-20T00:00:00.000Z') : null,
      },
      create: {
        organizationId: organization.id,
        courseId: course.id,
        employeeId: employee.id,
        progress,
        status: progress === 100 ? 'COMPLETE' : 'IN_PROGRESS',
        completedAt: progress === 100 ? new Date('2026-09-20T00:00:00.000Z') : null,
      },
    });
  }

  let pulse = await prisma.engagementPulse.findFirst({
    where: { organizationId: organization.id, title: 'Peak-season readiness' },
  });
  pulse ??= await prisma.engagementPulse.create({
    data: {
      organizationId: organization.id,
      createdByUserId: hr.id,
      title: 'Peak-season readiness',
      question: 'How prepared does your team feel for the upcoming peak period?',
      status: 'OPEN',
      minimumResponses: 3,
      opensAt: new Date('2026-10-01T00:00:00.000Z'),
      closesAt: new Date('2026-12-15T00:00:00.000Z'),
    },
  });
  for (const [index, score] of [3, 2, 3].entries())
    await prisma.engagementResponse.upsert({
      where: {
        organizationId_pulseId_respondentHash: {
          organizationId: organization.id,
          pulseId: pulse.id,
          respondentHash: `harborline-demo-${index + 1}`,
        },
      },
      update: { score, departmentId: department.id },
      create: {
        organizationId: organization.id,
        pulseId: pulse.id,
        departmentId: department.id,
        respondentHash: `harborline-demo-${index + 1}`,
        score,
      },
    });

  let payroll = await prisma.payrollRun.findFirst({
    where: {
      organizationId: organization.id,
      periodStart: new Date('2026-09-01T00:00:00.000Z'),
      periodEnd: new Date('2026-09-30T00:00:00.000Z'),
    },
  });
  payroll ??= await prisma.payrollRun.create({
    data: {
      organizationId: organization.id,
      periodStart: new Date('2026-09-01T00:00:00.000Z'),
      periodEnd: new Date('2026-09-30T00:00:00.000Z'),
      payDate: new Date('2026-10-01T00:00:00.000Z'),
      status: 'PAID',
      createdByUserId: hr.id,
      approvedByUserId: hr.id,
      approvedAt: new Date('2026-09-29T00:00:00.000Z'),
      paidAt: new Date('2026-10-01T00:00:00.000Z'),
    },
  });
  for (const [index, employee] of employees.entries()) {
    const basePay = 52000 + index * 4500;
    const allowances = 15000;
    const deductions = 4200;
    await prisma.payrollItem.upsert({
      where: {
        organizationId_payrollRunId_employeeId: {
          organizationId: organization.id,
          payrollRunId: payroll.id,
          employeeId: employee.id,
        },
      },
      update: { basePay, allowances, deductions, netPay: basePay + allowances - deductions, status: 'PAID' },
      create: {
        organizationId: organization.id,
        payrollRunId: payroll.id,
        employeeId: employee.id,
        basePay,
        allowances,
        deductions,
        netPay: basePay + allowances - deductions,
        status: 'PAID',
      },
    });
  }

  const requestUser = reliableEmployee.user!;
  if (
    !(await prisma.serviceRequest.findFirst({
      where: { organizationId: organization.id, requesterUserId: requestUser.id, subject: 'Route planning headset' },
    }))
  )
    await prisma.serviceRequest.create({
      data: {
        organizationId: organization.id,
        requesterUserId: requestUser.id,
        assigneeUserId: hr.id,
        category: 'Equipment',
        subject: 'Route planning headset',
        description: 'Request a noise-cancelling headset for dispatch coordination calls.',
        priority: 'NORMAL',
        status: 'IN_PROGRESS',
      },
    });
  if (
    !(await prisma.notification.findFirst({
      where: { organizationId: organization.id, userId: recentEmployee.user!.id, title: 'Welcome to Harborline' },
    }))
  )
    await prisma.notification.create({
      data: {
        organizationId: organization.id,
        userId: recentEmployee.user!.id,
        title: 'Welcome to Harborline',
        body: 'Your customer-operations onboarding plan is ready.',
        href: '/workspace',
      },
    });
}

async function verifyDemoDataset() {
  const organizations = await prisma.organization.findMany({
    where: { slug: { in: ['northstar-labs', 'harborline-logistics'] } },
    include: {
      employees: { include: { user: { include: { assignments: true } }, department: true, team: true, manager: true } },
      subscriptions: { where: { status: 'ACTIVE' }, orderBy: { createdAt: 'desc' }, take: 1 },
    },
  });
  if (organizations.length !== 2) throw new Error('Both primary demo tenants must exist');

  for (const organization of organizations) {
    const activeSubscription = organization.subscriptions[0];
    if (!activeSubscription) throw new Error(`${organization.name} is missing an active subscription`);
    const countedSeats = organization.employees.filter((employee) =>
      ['PREBOARDING', 'ACTIVE', 'LEAVE_OF_ABSENCE'].includes(employee.status),
    ).length;
    if (activeSubscription.employeeLimit !== null && countedSeats > activeSubscription.employeeLimit)
      throw new Error(`${organization.name} exceeds its configured employee limit`);
    for (const employee of organization.employees) {
      if (
        (employee.department && employee.department.organizationId !== organization.id) ||
        (employee.team && employee.team.organizationId !== organization.id)
      )
        throw new Error(`${organization.name} contains a cross-tenant department or team assignment`);
      if (employee.team && employee.team.departmentId !== employee.departmentId)
        throw new Error(`${organization.name} contains a team outside the employee department`);
      if (employee.manager?.organizationId && employee.manager.organizationId !== organization.id)
        throw new Error(`${organization.name} contains a cross-tenant manager assignment`);
      if (employee.user) {
        if (employee.user.organizationId !== organization.id)
          throw new Error(`${organization.name} contains a cross-tenant user link`);
        if (
          employee.user.assignments.some(
            (assignment) =>
              assignment.organizationId !== organization.id ||
              (assignment.departmentId && assignment.departmentId !== employee.departmentId),
          )
        )
          throw new Error(`${organization.name} contains an invalid role scope`);
      }
    }
  }

  const primaryEmails = [
    'maya@northstar.local',
    'aaron@northstar.local',
    'elena@northstar.local',
    'olivia@northstar.local',
    'priya.nair@harborline.local',
    'marcus.reed@harborline.local',
    'nadia.rahman@harborline.local',
    'aisha.khan@harborline.local',
  ];
  const users = await prisma.user.findMany({
    where: { email: { in: primaryEmails } },
    include: { assignments: true },
  });
  if (users.length !== primaryEmails.length) throw new Error('One or more documented demo accounts are missing');
  for (const user of users) {
    if (!user.assignments.some((assignment) => assignment.role === 'EMPLOYEE' && assignment.scope === 'SELF'))
      throw new Error(`${user.email} is missing personal-workspace access`);
  }

  const balances = await prisma.leaveBalance.findMany({
    where: { organizationId: { in: organizations.map((organization) => organization.id) }, year: 2026 },
  });
  for (const balance of balances) {
    const [pending, approved] = await Promise.all([
      prisma.leaveRequest.aggregate({
        where: {
          organizationId: balance.organizationId,
          employeeId: balance.employeeId,
          policyId: balance.policyId,
          status: 'PENDING',
          startDate: { gte: new Date('2026-01-01T00:00:00.000Z'), lt: new Date('2027-01-01T00:00:00.000Z') },
        },
        _sum: { days: true },
      }),
      prisma.leaveRequest.aggregate({
        where: {
          organizationId: balance.organizationId,
          employeeId: balance.employeeId,
          policyId: balance.policyId,
          status: 'APPROVED',
          startDate: { gte: new Date('2026-01-01T00:00:00.000Z'), lt: new Date('2027-01-01T00:00:00.000Z') },
        },
        _sum: { days: true },
      }),
    ]);
    if (
      Number(balance.pending) !== Number(pending._sum.days ?? 0) ||
      Number(balance.used) !== Number(approved._sum.days ?? 0)
    )
      throw new Error(`Leave balance ${balance.id} does not match persisted requests`);
  }

  const northstar = organizations.find((organization) => organization.slug === 'northstar-labs')!;
  const plan = await prisma.workforcePlan.findFirstOrThrow({
    where: { organizationId: northstar.id, name: 'Approved engineering expansion plan' },
    include: {
      selectedScenario: true,
      recruitmentDemand: { include: { jobOpening: { include: { applications: true } } } },
    },
  });
  const demand = plan.recruitmentDemand;
  const opening = demand?.jobOpening;
  const hiredApplications = opening?.applications.filter((application) => application.stage === 'HIRED') ?? [];
  if (
    plan.status !== 'APPROVED' ||
    plan.approvalState !== 'APPROVED' ||
    !plan.selectedScenario ||
    demand?.status !== 'FULFILLED' ||
    opening?.status !== 'CLOSED' ||
    hiredApplications.length !== demand.requiredHeadcount ||
    hiredApplications.length > opening.headcount
  )
    throw new Error('Northstar golden-chain state is inconsistent');
  const convertedEmployeeId = hiredApplications[0]?.employeeId;
  if (
    !convertedEmployeeId ||
    !(await prisma.employeeWorkforceFact.findFirst({
      where: {
        organizationId: northstar.id,
        employeeId: convertedEmployeeId,
        eventType: 'EMPLOYMENT_START',
        source: 'RECRUITMENT_CONVERSION',
      },
    }))
  )
    throw new Error('Northstar golden hire is missing its workforce start fact');

  return organizations.map((organization) => ({
    slug: organization.slug,
    employees: organization.employees.length,
    countedSeats: organization.employees.filter((employee) =>
      ['PREBOARDING', 'ACTIVE', 'LEAVE_OF_ABSENCE'].includes(employee.status),
    ).length,
    employeeLimit: organization.subscriptions[0].employeeLimit,
  }));
}

async function main() {
  if (process.env.NODE_ENV === 'production') throw new Error('Development seed is disabled in production');
  const passwordHash = await hash('CitiSphere2026!');
  const organization = await prisma.organization.upsert({
    where: { slug: 'northstar-labs' },
    update: {
      name: 'Northstar Labs',
      status: 'ACTIVE',
      legalName: 'Northstar Labs Private Limited',
      registeredState: 'Tamil Nadu',
      corporateIdentityNumber: 'U72900TN2026PTC000003',
      panNumber: 'AAACN1234H',
      tanNumber: 'CHEN12345C',
      providentFundCode: 'TN/MAS/0000003',
      esicEmployerCode: '51000000030000003',
    },
    create: {
      name: 'Northstar Labs',
      slug: 'northstar-labs',
      legalName: 'Northstar Labs Private Limited',
      registeredState: 'Tamil Nadu',
      corporateIdentityNumber: 'U72900TN2026PTC000003',
      panNumber: 'AAACN1234H',
      tanNumber: 'CHEN12345C',
      providentFundCode: 'TN/MAS/0000003',
      esicEmployerCode: '51000000030000003',
    },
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
    create: {
      organizationId: organization.id,
      code: 'CHENNAI',
      name: 'Chennai Hub',
      city: 'Chennai',
      country: 'India',
    },
  });
  const remoteLocation = await prisma.location.upsert({
    where: { organizationId_code: { organizationId: organization.id, code: 'REMOTE' } },
    update: { name: 'Remote', city: 'Distributed', country: 'India', active: true },
    create: { organizationId: organization.id, code: 'REMOTE', name: 'Remote', city: 'Distributed', country: 'India' },
  });
  const peopleTeam = await prisma.team.upsert({
    where: { organizationId_code: { organizationId: organization.id, code: 'PEOPLE-OPS' } },
    update: { name: 'People Operations', departmentId: peopleDepartment.id, active: true },
    create: {
      organizationId: organization.id,
      departmentId: peopleDepartment.id,
      code: 'PEOPLE-OPS',
      name: 'People Operations',
    },
  });
  const platformTeam = await prisma.team.upsert({
    where: { organizationId_code: { organizationId: organization.id, code: 'PLATFORM' } },
    update: { name: 'Platform Experience', departmentId: engineeringDepartment.id, active: true },
    create: {
      organizationId: organization.id,
      departmentId: engineeringDepartment.id,
      code: 'PLATFORM',
      name: 'Platform Experience',
    },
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

  await prisma.employee.update({
    where: { id: employee.employee.id },
    data: {
      managerId: manager.employee.id,
      personalEmail: 'olivia.carter@example.test',
      phone: '+91 90000 00103',
      city: 'Chennai',
      emergencyContactName: 'Daniel Carter',
      emergencyContactPhone: '+91 90000 00903',
      employmentType: 'PERMANENT',
      panNumber: 'ABCDE1234F',
      uanNumber: '100200300400',
      esicNumber: '1002003004',
      taxRegime: 'NEW',
      bankAccountLast4: '4821',
      bankIfsc: 'HDFC0001234',
    },
  });

  const productDepartment = await prisma.department.upsert({
    where: { organizationId_code: { organizationId: organization.id, code: 'PRODUCT' } },
    update: { name: 'Product' },
    create: { organizationId: organization.id, code: 'PRODUCT', name: 'Product' },
  });
  const financeDepartment = await prisma.department.upsert({
    where: { organizationId_code: { organizationId: organization.id, code: 'FINANCE' } },
    update: { name: 'Finance' },
    create: { organizationId: organization.id, code: 'FINANCE', name: 'Finance' },
  });
  const customerDepartment = await prisma.department.upsert({
    where: { organizationId_code: { organizationId: organization.id, code: 'CUSTOMER' } },
    update: { name: 'Customer Success' },
    create: { organizationId: organization.id, code: 'CUSTOMER', name: 'Customer Success' },
  });
  const productTeam = await prisma.team.upsert({
    where: { organizationId_code: { organizationId: organization.id, code: 'PRODUCT-CORE' } },
    update: { name: 'Core Product', departmentId: productDepartment.id, active: true },
    create: {
      organizationId: organization.id,
      departmentId: productDepartment.id,
      code: 'PRODUCT-CORE',
      name: 'Core Product',
    },
  });
  const financeTeam = await prisma.team.upsert({
    where: { organizationId_code: { organizationId: organization.id, code: 'FINANCE-OPS' } },
    update: { name: 'Finance Operations', departmentId: financeDepartment.id, active: true },
    create: {
      organizationId: organization.id,
      departmentId: financeDepartment.id,
      code: 'FINANCE-OPS',
      name: 'Finance Operations',
    },
  });
  const customerTeam = await prisma.team.upsert({
    where: { organizationId_code: { organizationId: organization.id, code: 'CUSTOMER-GROWTH' } },
    update: { name: 'Customer Growth', departmentId: customerDepartment.id, active: true },
    create: {
      organizationId: organization.id,
      departmentId: customerDepartment.id,
      code: 'CUSTOMER-GROWTH',
      name: 'Customer Growth',
    },
  });

  const northstarPeopleDefinitions = [
    {
      key: 'ceo',
      number: 'NS-1004',
      firstName: 'Elena',
      lastName: 'Brooks',
      email: 'elena@northstar.local',
      title: 'Chief Executive Officer',
      departmentId: productDepartment.id,
      teamId: productTeam.id,
      locationId: chennaiLocation.id,
      role: 'EXECUTIVE' as const,
      scope: 'ORGANIZATION' as const,
    },
    {
      key: 'cfo',
      number: 'NS-1005',
      firstName: 'David',
      lastName: 'Miller',
      email: 'david@northstar.local',
      title: 'Chief Financial Officer',
      departmentId: financeDepartment.id,
      teamId: financeTeam.id,
      locationId: chennaiLocation.id,
      role: 'EXECUTIVE' as const,
      scope: 'ORGANIZATION' as const,
    },
    {
      key: 'cto',
      number: 'NS-1006',
      firstName: 'Marcus',
      lastName: 'Reed',
      email: 'marcus@northstar.local',
      title: 'Chief Technology Officer',
      departmentId: engineeringDepartment.id,
      teamId: platformTeam.id,
      locationId: remoteLocation.id,
      role: 'EXECUTIVE' as const,
      scope: 'ORGANIZATION' as const,
    },
    {
      key: 'peoplePartner',
      number: 'NS-1007',
      firstName: 'Priya',
      lastName: 'Nair',
      email: 'priya@northstar.local',
      title: 'People Operations Partner',
      departmentId: peopleDepartment.id,
      teamId: peopleTeam.id,
      locationId: chennaiLocation.id,
      role: 'HR' as const,
      scope: 'ORGANIZATION' as const,
    },
    {
      key: 'engineer1',
      number: 'NS-1008',
      firstName: 'Noah',
      lastName: 'Williams',
      email: 'noah@northstar.local',
      title: 'Senior Product Engineer',
      departmentId: engineeringDepartment.id,
      teamId: platformTeam.id,
      locationId: chennaiLocation.id,
      role: 'EMPLOYEE' as const,
      scope: 'SELF' as const,
    },
    {
      key: 'engineer2',
      number: 'NS-1009',
      firstName: 'Sophia',
      lastName: 'Chen',
      email: 'sophia@northstar.local',
      title: 'Software Engineer',
      departmentId: engineeringDepartment.id,
      teamId: platformTeam.id,
      locationId: remoteLocation.id,
      role: 'EMPLOYEE' as const,
      scope: 'SELF' as const,
    },
    {
      key: 'qa',
      number: 'NS-1010',
      firstName: 'Liam',
      lastName: 'Foster',
      email: 'liam@northstar.local',
      title: 'Quality Engineer',
      departmentId: engineeringDepartment.id,
      teamId: platformTeam.id,
      locationId: chennaiLocation.id,
      role: 'EMPLOYEE' as const,
      scope: 'SELF' as const,
    },
    {
      key: 'data',
      number: 'NS-1011',
      firstName: 'Arjun',
      lastName: 'Mehta',
      email: 'arjun@northstar.local',
      title: 'Data Analyst',
      departmentId: engineeringDepartment.id,
      teamId: platformTeam.id,
      locationId: remoteLocation.id,
      role: 'EMPLOYEE' as const,
      scope: 'SELF' as const,
    },
    {
      key: 'productLead',
      number: 'NS-1012',
      firstName: 'Aisha',
      lastName: 'Khan',
      email: 'aisha@northstar.local',
      title: 'Product Manager',
      departmentId: productDepartment.id,
      teamId: productTeam.id,
      locationId: chennaiLocation.id,
      role: 'EMPLOYEE' as const,
      scope: 'SELF' as const,
    },
    {
      key: 'researcher',
      number: 'NS-1013',
      firstName: 'Meera',
      lastName: 'Iyer',
      email: 'meera@northstar.local',
      title: 'UX Researcher',
      departmentId: productDepartment.id,
      teamId: productTeam.id,
      locationId: remoteLocation.id,
      role: 'EMPLOYEE' as const,
      scope: 'SELF' as const,
    },
    {
      key: 'financeAnalyst',
      number: 'NS-1014',
      firstName: 'Rohan',
      lastName: 'Desai',
      email: 'rohan@northstar.local',
      title: 'Financial Analyst',
      departmentId: financeDepartment.id,
      teamId: financeTeam.id,
      locationId: chennaiLocation.id,
      role: 'EMPLOYEE' as const,
      scope: 'SELF' as const,
    },
    {
      key: 'customerLead',
      number: 'NS-1015',
      firstName: 'Emma',
      lastName: 'Wilson',
      email: 'emma@northstar.local',
      title: 'Customer Success Manager',
      departmentId: customerDepartment.id,
      teamId: customerTeam.id,
      locationId: chennaiLocation.id,
      role: 'EMPLOYEE' as const,
      scope: 'SELF' as const,
    },
    {
      key: 'customerSpecialist',
      number: 'NS-1016',
      firstName: 'Kavya',
      lastName: 'Menon',
      email: 'kavya@northstar.local',
      title: 'Customer Success Specialist',
      departmentId: customerDepartment.id,
      teamId: customerTeam.id,
      locationId: remoteLocation.id,
      role: 'EMPLOYEE' as const,
      scope: 'SELF' as const,
    },
  ];
  const northstarPeople = new Map<string, Awaited<ReturnType<typeof upsertPerson>>>();
  for (const definition of northstarPeopleDefinitions) {
    const record = await upsertPerson({ ...definition, organizationId: organization.id, passwordHash });
    northstarPeople.set(definition.key, record);
    await prisma.roleAssignment.deleteMany({ where: { organizationId: organization.id, userId: record.user.id } });
    await prisma.roleAssignment.create({
      data: { organizationId: organization.id, userId: record.user.id, role: definition.role, scope: definition.scope },
    });
    if (definition.role === 'EXECUTIVE' || definition.role === 'HR')
      await prisma.roleAssignment.create({
        data: { organizationId: organization.id, userId: record.user.id, role: 'EMPLOYEE', scope: 'SELF' },
      });
  }

  const ceo = northstarPeople.get('ceo')!;
  const cfo = northstarPeople.get('cfo')!;
  const cto = northstarPeople.get('cto')!;
  const peoplePartner = northstarPeople.get('peoplePartner')!;
  const productLead = northstarPeople.get('productLead')!;
  const customerLead = northstarPeople.get('customerLead')!;
  await prisma.employee.update({ where: { id: manager.employee.id }, data: { managerId: cto.employee.id } });
  await prisma.employee.update({ where: { id: hr.employee.id }, data: { managerId: ceo.employee.id } });
  for (const key of ['cfo', 'cto', 'productLead', 'customerLead'])
    await prisma.employee.update({
      where: { id: northstarPeople.get(key)!.employee.id },
      data: { managerId: ceo.employee.id },
    });
  await prisma.employee.update({ where: { id: peoplePartner.employee.id }, data: { managerId: hr.employee.id } });
  for (const key of ['engineer1', 'engineer2', 'qa', 'data'])
    await prisma.employee.update({
      where: { id: northstarPeople.get(key)!.employee.id },
      data: { managerId: manager.employee.id },
    });
  await prisma.employee.update({
    where: { id: northstarPeople.get('researcher')!.employee.id },
    data: { managerId: productLead.employee.id },
  });
  await prisma.employee.update({
    where: { id: northstarPeople.get('financeAnalyst')!.employee.id },
    data: { managerId: cfo.employee.id },
  });
  await prisma.employee.update({
    where: { id: northstarPeople.get('customerSpecialist')!.employee.id },
    data: { managerId: customerLead.employee.id },
  });

  const allNorthstarPeople = [hr, manager, employee, ...northstarPeople.values()];

  for (const assignment of [
    { userId: hr.user.id, role: 'HR' as const, scope: 'ORGANIZATION' as const, departmentId: null },
    { userId: hr.user.id, role: 'EMPLOYEE' as const, scope: 'SELF' as const, departmentId: null },
    { userId: manager.user.id, role: 'EMPLOYEE' as const, scope: 'SELF' as const, departmentId: null },
    {
      userId: manager.user.id,
      role: 'EXECUTIVE' as const,
      scope: 'DEPARTMENT' as const,
      departmentId: engineeringDepartment.id,
    },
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
  ])
    await prisma.holiday.upsert({
      where: { organizationId_holidayDate: { organizationId: organization.id, holidayDate: holiday.holidayDate } },
      update: { name: holiday.name },
      create: { organizationId: organization.id, ...holiday },
    });

  for (const person of allNorthstarPeople) {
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
      where: {
        organizationId_employeeId_policyId_year: {
          organizationId: organization.id,
          employeeId: person.employee.id,
          policyId: sickPolicy.id,
          year: 2026,
        },
      },
      update: { entitled: 10 },
      create: {
        organizationId: organization.id,
        employeeId: person.employee.id,
        policyId: sickPolicy.id,
        year: 2026,
        entitled: 10,
      },
    });
  }

  const workDate = new Date('2026-10-24T00:00:00.000Z');
  const onboardingTemplate = await prisma.lifecycleTemplate.upsert({
    where: { organizationId_code: { organizationId: organization.id, code: 'STANDARD_ONBOARDING' } },
    update: { name: 'Standard employee onboarding', type: 'ONBOARDING', active: true },
    create: {
      organizationId: organization.id,
      code: 'STANDARD_ONBOARDING',
      name: 'Standard employee onboarding',
      type: 'ONBOARDING',
    },
  });
  if (!(await prisma.lifecycleTemplateTask.count({ where: { templateId: onboardingTemplate.id } })))
    await prisma.lifecycleTemplateTask.createMany({
      data: [
        {
          organizationId: organization.id,
          templateId: onboardingTemplate.id,
          title: 'Verify identity and employment records',
          description: 'People Operations verifies the signed offer and required identity records.',
          offsetDays: -7,
          sortOrder: 1,
        },
        {
          organizationId: organization.id,
          templateId: onboardingTemplate.id,
          title: 'Prepare equipment and workspace',
          description: 'Manager and IT prepare role-specific access and equipment.',
          offsetDays: -3,
          sortOrder: 2,
        },
        {
          organizationId: organization.id,
          templateId: onboardingTemplate.id,
          title: 'Complete policy acknowledgements',
          description: 'The employee reviews required company policies.',
          offsetDays: 1,
          sortOrder: 3,
        },
        {
          organizationId: organization.id,
          templateId: onboardingTemplate.id,
          title: 'Schedule manager welcome meeting',
          description: 'Manager confirms the first-week plan and expectations.',
          offsetDays: 1,
          sortOrder: 4,
        },
      ],
    });
  const offboardingTemplate = await prisma.lifecycleTemplate.upsert({
    where: { organizationId_code: { organizationId: organization.id, code: 'STANDARD_OFFBOARDING' } },
    update: { name: 'Standard employee offboarding', type: 'OFFBOARDING', active: true },
    create: {
      organizationId: organization.id,
      code: 'STANDARD_OFFBOARDING',
      name: 'Standard employee offboarding',
      type: 'OFFBOARDING',
    },
  });
  if (!(await prisma.lifecycleTemplateTask.count({ where: { templateId: offboardingTemplate.id } })))
    await prisma.lifecycleTemplateTask.createMany({
      data: [
        {
          organizationId: organization.id,
          templateId: offboardingTemplate.id,
          title: 'Confirm final working date',
          offsetDays: -14,
          sortOrder: 1,
        },
        {
          organizationId: organization.id,
          templateId: offboardingTemplate.id,
          title: 'Transfer responsibilities and access',
          offsetDays: -7,
          sortOrder: 2,
        },
        {
          organizationId: organization.id,
          templateId: offboardingTemplate.id,
          title: 'Complete exit interview',
          offsetDays: -2,
          sortOrder: 3,
        },
        {
          organizationId: organization.id,
          templateId: offboardingTemplate.id,
          title: 'Recover equipment and close access',
          offsetDays: 0,
          sortOrder: 4,
        },
      ],
    });
  const dateFromWorkday = (offsetDays: number, hour = 0, minute = 0) => {
    const value = new Date(workDate);
    value.setUTCDate(value.getUTCDate() + offsetDays);
    value.setUTCHours(hour, minute, 0, 0);
    return value;
  };
  await prisma.attendanceEntry.deleteMany({
    where: {
      organizationId: organization.id,
      workDate,
      note: { in: ['Fictional development attendance record', 'Northstar Labs fictional demo attendance'] },
    },
  });
  for (const [personIndex, person] of allNorthstarPeople.entries()) {
    for (let offset = -10; offset <= -1; offset += 1) {
      const day = dateFromWorkday(offset);
      if (day.getUTCDay() === 0 || day.getUTCDay() === 6) continue;
      const checkInHour = 3 + (personIndex % 2);
      const checkInMinute = 25 + ((personIndex * 7) % 30);
      const checkInAt = dateFromWorkday(offset, checkInHour, checkInMinute);
      const checkOutAt = dateFromWorkday(offset, 12 + (personIndex % 2), 5 + ((personIndex * 3) % 25));
      await prisma.attendanceEntry.upsert({
        where: {
          organizationId_employeeId_workDate: {
            organizationId: organization.id,
            employeeId: person.employee.id,
            workDate: day,
          },
        },
        update: { checkInAt, checkOutAt, status: 'COMPLETED', note: 'Northstar Labs fictional demo attendance' },
        create: {
          organizationId: organization.id,
          employeeId: person.employee.id,
          workDate: day,
          checkInAt,
          checkOutAt,
          status: 'COMPLETED',
          note: 'Northstar Labs fictional demo attendance',
        },
      });
    }
  }

  const leaveFixtures = [
    {
      person: employee,
      policyId: leavePolicy.id,
      offset: 7,
      days: 2,
      reason: 'Family event',
      status: 'PENDING' as const,
    },
    {
      person: northstarPeople.get('engineer1')!,
      policyId: leavePolicy.id,
      offset: -18,
      days: 3,
      reason: 'Planned personal travel',
      status: 'APPROVED' as const,
    },
    {
      person: northstarPeople.get('engineer2')!,
      policyId: sickPolicy.id,
      offset: -6,
      days: 1,
      reason: 'Medical rest',
      status: 'APPROVED' as const,
    },
    {
      person: northstarPeople.get('researcher')!,
      policyId: leavePolicy.id,
      offset: 12,
      days: 1,
      reason: 'Personal appointment',
      status: 'REJECTED' as const,
    },
    {
      person: northstarPeople.get('customerSpecialist')!,
      policyId: leavePolicy.id,
      offset: 20,
      days: 2,
      reason: 'Travel plan changed',
      status: 'CANCELED' as const,
    },
  ];
  for (const fixture of leaveFixtures) {
    const startDate = dateFromWorkday(fixture.offset);
    const endDate = dateFromWorkday(fixture.offset + fixture.days - 1);
    const existingRequest = await prisma.leaveRequest.findFirst({
      where: {
        organizationId: organization.id,
        employeeId: fixture.person.employee.id,
        startDate,
        reason: fixture.reason,
      },
    });
    if (existingRequest)
      await prisma.leaveRequest.update({
        where: { id: existingRequest.id },
        data: {
          endDate,
          days: fixture.days,
          status: fixture.status,
          reviewerUserId: fixture.status === 'PENDING' || fixture.status === 'CANCELED' ? null : hr.user.id,
          decisionNote:
            fixture.status === 'REJECTED'
              ? 'Coverage is unavailable for the selected date.'
              : fixture.status === 'APPROVED'
                ? 'Coverage confirmed.'
                : null,
          decidedAt: fixture.status === 'APPROVED' || fixture.status === 'REJECTED' ? new Date() : null,
        },
      });
    else
      await prisma.leaveRequest.create({
        data: {
          organizationId: organization.id,
          employeeId: fixture.person.employee.id,
          policyId: fixture.policyId,
          startDate,
          endDate,
          days: fixture.days,
          reason: fixture.reason,
          status: fixture.status,
          reviewerUserId: fixture.status === 'PENDING' || fixture.status === 'CANCELED' ? null : hr.user.id,
          decisionNote:
            fixture.status === 'REJECTED'
              ? 'Coverage is unavailable for the selected date.'
              : fixture.status === 'APPROVED'
                ? 'Coverage confirmed.'
                : null,
          decidedAt: fixture.status === 'APPROVED' || fixture.status === 'REJECTED' ? new Date() : null,
        },
      });
  }

  const leaveYearStart = new Date('2026-01-01T00:00:00.000Z');
  const leaveYearEnd = new Date('2027-01-01T00:00:00.000Z');
  for (const person of allNorthstarPeople) {
    for (const policy of [leavePolicy, sickPolicy]) {
      const [pending, approved] = await Promise.all([
        prisma.leaveRequest.aggregate({
          where: {
            organizationId: organization.id,
            employeeId: person.employee.id,
            policyId: policy.id,
            status: 'PENDING',
            startDate: { gte: leaveYearStart, lt: leaveYearEnd },
          },
          _sum: { days: true },
        }),
        prisma.leaveRequest.aggregate({
          where: {
            organizationId: organization.id,
            employeeId: person.employee.id,
            policyId: policy.id,
            status: 'APPROVED',
            startDate: { gte: leaveYearStart, lt: leaveYearEnd },
          },
          _sum: { days: true },
        }),
      ]);
      await prisma.leaveBalance.update({
        where: {
          organizationId_employeeId_policyId_year: {
            organizationId: organization.id,
            employeeId: person.employee.id,
            policyId: policy.id,
            year: 2026,
          },
        },
        data: { pending: pending._sum.days ?? 0, used: approved._sum.days ?? 0 },
      });
    }
  }

  if (
    !(await prisma.lifecyclePlan.findFirst({
      where: { organizationId: organization.id, employeeId: employee.employee.id, type: 'ONBOARDING' },
    }))
  ) {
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
            {
              organizationId: organization.id,
              title: 'Verify identity and employment records',
              status: 'COMPLETE',
              completedAt: new Date(),
              assigneeUserId: hr.user.id,
              dueAt: workDate,
            },
            {
              organizationId: organization.id,
              title: 'Prepare equipment and workspace',
              status: 'IN_PROGRESS',
              assigneeUserId: manager.user.id,
              dueAt: workDate,
            },
            {
              organizationId: organization.id,
              title: 'Complete policy acknowledgements',
              assigneeUserId: employee.user.id,
              dueAt: workDate,
            },
          ],
        },
      },
    });
  }

  let job = await prisma.jobOpening.findFirst({
    where: { organizationId: organization.id, title: 'Senior Product Engineer' },
  });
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
    create: {
      organizationId: organization.id,
      firstName: 'Jordan',
      lastName: 'Lee',
      email: 'jordan.lee@example.test',
      source: 'Employee referral',
    },
  });
  await prisma.jobApplication.upsert({
    where: {
      organizationId_jobOpeningId_candidateId: {
        organizationId: organization.id,
        jobOpeningId: job.id,
        candidateId: candidate.id,
      },
    },
    update: {},
    create: {
      organizationId: organization.id,
      jobOpeningId: job.id,
      candidateId: candidate.id,
      stage: 'SCREENING',
      note: 'Fictional development candidate',
    },
  });

  const recruitmentFixtures = [
    {
      title: 'People Operations Specialist',
      departmentId: peopleDepartment.id,
      location: 'Chennai · Hybrid',
      candidate: ['Ananya', 'Singh', 'ananya.singh@example.test'],
      stage: 'INTERVIEW' as const,
      source: 'Careers page',
    },
    {
      title: 'Customer Success Executive',
      departmentId: customerDepartment.id,
      location: 'India · Remote',
      candidate: ['Ishaan', 'Kapoor', 'ishaan.kapoor@example.test'],
      stage: 'OFFER' as const,
      source: 'LinkedIn',
    },
    {
      title: 'Financial Planning Analyst',
      departmentId: financeDepartment.id,
      location: 'Chennai',
      candidate: ['Sara', 'Ahmed', 'sara.ahmed@example.test'],
      stage: 'APPLIED' as const,
      source: 'University hiring',
    },
    {
      title: 'Senior Product Engineer',
      departmentId: engineeringDepartment.id,
      location: 'Chennai · Hybrid',
      candidate: ['Diya', 'Shah', 'diya.shah@example.test'],
      stage: 'INTERVIEW' as const,
      source: 'Employee referral',
    },
  ];
  for (const fixture of recruitmentFixtures) {
    let opening = await prisma.jobOpening.findFirst({
      where: { organizationId: organization.id, title: fixture.title },
    });
    opening ??= await prisma.jobOpening.create({
      data: {
        organizationId: organization.id,
        departmentId: fixture.departmentId,
        title: fixture.title,
        description: `Join Northstar Labs as a ${fixture.title} in this fictional demonstration.`,
        location: fixture.location,
        employmentType: 'FULL_TIME',
        status: 'OPEN',
        createdByUserId: hr.user.id,
      },
    });
    const fixtureCandidate = await prisma.candidate.upsert({
      where: { organizationId_email: { organizationId: organization.id, email: fixture.candidate[2] } },
      update: { firstName: fixture.candidate[0], lastName: fixture.candidate[1], source: fixture.source },
      create: {
        organizationId: organization.id,
        firstName: fixture.candidate[0],
        lastName: fixture.candidate[1],
        email: fixture.candidate[2],
        source: fixture.source,
      },
    });
    await prisma.jobApplication.upsert({
      where: {
        organizationId_jobOpeningId_candidateId: {
          organizationId: organization.id,
          jobOpeningId: opening.id,
          candidateId: fixtureCandidate.id,
        },
      },
      update: { stage: fixture.stage, note: 'Connected Northstar Labs demonstration pipeline' },
      create: {
        organizationId: organization.id,
        jobOpeningId: opening.id,
        candidateId: fixtureCandidate.id,
        stage: fixture.stage,
        note: 'Connected Northstar Labs demonstration pipeline',
      },
    });
  }

  const goldenHire = northstarPeople.get('engineer2')!;
  const goldenJoinDate = new Date('2026-09-15T00:00:00.000Z');
  const goldenEmployee = await prisma.employee.update({
    where: { id: goldenHire.employee.id },
    data: { joinedAt: goldenJoinDate, status: 'ACTIVE' },
    include: { department: { select: { name: true } }, team: { select: { name: true } } },
  });
  const goldenStartFact = workforceFactData({
    employee: goldenEmployee,
    eventType: 'EMPLOYMENT_START',
    effectiveAt: goldenJoinDate,
    source: 'RECRUITMENT_CONVERSION',
    sourceKey: `recruitment-conversion:${goldenEmployee.id}:start`,
    recordedByUserId: hr.user.id,
  });
  await prisma.employeeWorkforceFact.upsert({
    where: { sourceKey: goldenStartFact.sourceKey },
    update: goldenStartFact,
    create: goldenStartFact,
  });
  await prisma.employeeWorkforceFact.deleteMany({
    where: {
      employeeId: goldenEmployee.id,
      eventType: 'EMPLOYMENT_START',
      sourceKey: { not: goldenStartFact.sourceKey },
    },
  });
  if (
    !(await prisma.lifecyclePlan.findFirst({
      where: { organizationId: organization.id, employeeId: goldenEmployee.id, type: 'ONBOARDING' },
    }))
  )
    await prisma.lifecyclePlan.create({
      data: {
        organizationId: organization.id,
        employeeId: goldenEmployee.id,
        templateId: onboardingTemplate.id,
        type: 'ONBOARDING',
        status: 'IN_PROGRESS',
        targetDate: goldenJoinDate,
        tasks: {
          create: [
            {
              organizationId: organization.id,
              title: 'Verify identity and employment records',
              status: 'COMPLETE',
              completedAt: new Date('2026-09-10T00:00:00.000Z'),
              assigneeUserId: hr.user.id,
              dueAt: new Date('2026-09-10T00:00:00.000Z'),
            },
            {
              organizationId: organization.id,
              title: 'Complete first-month engineering orientation',
              status: 'IN_PROGRESS',
              assigneeUserId: manager.user.id,
              dueAt: new Date('2026-10-15T00:00:00.000Z'),
            },
          ],
        },
      },
    });

  const goldenInsight = await prisma.workforceInsight.upsert({
    where: { fingerprint: `${organization.id}:${engineeringDepartment.id}:HIRING_GAP:demo-fulfilled` },
    update: {
      departmentId: engineeringDepartment.id,
      severity: 'MEDIUM',
      status: 'RESOLVED',
      explanation:
        'Engineering needed one additional employee to meet its approved workforce target. The gap was resolved through a governed recruitment cycle.',
      evidence: {
        rule: 'Approved engineering target exceeded the effective workforce baseline by one employee.',
        window: { from: '2026-07-01', to: '2026-09-15' },
        metrics: { baselineHeadcount: 5, targetHeadcount: 6, workforceGap: 1, hiresCompleted: 1 },
        references: [{ type: 'EmployeeWorkforceFact', id: goldenStartFact.sourceKey }],
      },
      detectedAt: new Date('2026-07-01T00:00:00.000Z'),
      resolvedAt: goldenJoinDate,
    },
    create: {
      organizationId: organization.id,
      departmentId: engineeringDepartment.id,
      type: 'HIRING_GAP',
      severity: 'MEDIUM',
      status: 'RESOLVED',
      explanation:
        'Engineering needed one additional employee to meet its approved workforce target. The gap was resolved through a governed recruitment cycle.',
      evidence: {
        rule: 'Approved engineering target exceeded the effective workforce baseline by one employee.',
        window: { from: '2026-07-01', to: '2026-09-15' },
        metrics: { baselineHeadcount: 5, targetHeadcount: 6, workforceGap: 1, hiresCompleted: 1 },
        references: [{ type: 'EmployeeWorkforceFact', id: goldenStartFact.sourceKey }],
      },
      fingerprint: `${organization.id}:${engineeringDepartment.id}:HIRING_GAP:demo-fulfilled`,
      detectedAt: new Date('2026-07-01T00:00:00.000Z'),
      resolvedAt: goldenJoinDate,
    },
  });
  const goldenScenario = await prisma.workforceScenario.upsert({
    where: {
      organizationId_groupId_version: {
        organizationId: organization.id,
        groupId: 'northstar-engineering-expansion',
        version: 1,
      },
    },
    update: {
      departmentId: engineeringDepartment.id,
      name: 'Engineering workforce expansion',
      description: 'Model one governed engineering hire without changing operational employee records.',
      baselineFrom: new Date('2026-06-01T00:00:00.000Z'),
      baselineTo: new Date('2026-06-30T00:00:00.000Z'),
      assumptions: {
        addEmployees: 1,
        removeEmployees: 0,
        hiringTargetAdjustment: 1,
        departmentHeadcountTarget: 6,
        sourceInsightId: goldenInsight.id,
      },
      baselineSnapshot: {
        source: 'EMPLOYEE_WORKFORCE_FACTS',
        coverageFrom: '2025-04-01',
        asOf: '2026-06-30',
        headcount: 5,
      },
      result: {
        baselineHeadcount: 5,
        scenarioHeadcount: 6,
        headcountChange: 1,
        workforceTarget: 6,
        baselineWorkforceGap: 1,
        workforceGap: 0,
        baselineHiringTarget: 0,
        scenarioHiringTarget: 1,
        relatedHiringGap: {
          baseline: 1,
          scenario: 0,
          change: -1,
          coveredOpenings: 1,
          relatedInsightIds: [goldenInsight.id],
        },
        departmentImpact: {
          allocation: 'SCOPED',
          departmentId: engineeringDepartment.id,
          departmentName: engineeringDepartment.name,
          baselineHeadcount: 5,
          scenarioHeadcount: 6,
          change: 1,
          target: 6,
          gap: 0,
        },
      },
      status: 'READY',
      isLatest: true,
      createdByUserId: hr.user.id,
    },
    create: {
      organizationId: organization.id,
      departmentId: engineeringDepartment.id,
      groupId: 'northstar-engineering-expansion',
      name: 'Engineering workforce expansion',
      description: 'Model one governed engineering hire without changing operational employee records.',
      baselineFrom: new Date('2026-06-01T00:00:00.000Z'),
      baselineTo: new Date('2026-06-30T00:00:00.000Z'),
      assumptions: {
        addEmployees: 1,
        removeEmployees: 0,
        hiringTargetAdjustment: 1,
        departmentHeadcountTarget: 6,
        sourceInsightId: goldenInsight.id,
      },
      baselineSnapshot: {
        source: 'EMPLOYEE_WORKFORCE_FACTS',
        coverageFrom: '2025-04-01',
        asOf: '2026-06-30',
        headcount: 5,
      },
      result: {
        baselineHeadcount: 5,
        scenarioHeadcount: 6,
        headcountChange: 1,
        workforceTarget: 6,
        baselineWorkforceGap: 1,
        workforceGap: 0,
        baselineHiringTarget: 0,
        scenarioHiringTarget: 1,
        relatedHiringGap: {
          baseline: 1,
          scenario: 0,
          change: -1,
          coveredOpenings: 1,
          relatedInsightIds: [goldenInsight.id],
        },
        departmentImpact: {
          allocation: 'SCOPED',
          departmentId: engineeringDepartment.id,
          departmentName: engineeringDepartment.name,
          baselineHeadcount: 5,
          scenarioHeadcount: 6,
          change: 1,
          target: 6,
          gap: 0,
        },
      },
      version: 1,
      status: 'READY',
      isLatest: true,
      createdByUserId: hr.user.id,
    },
  });
  let goldenPlan = await prisma.workforcePlan.findFirst({
    where: { organizationId: organization.id, name: 'Approved engineering expansion plan' },
  });
  const goldenPlanData = {
    departmentId: engineeringDepartment.id,
    selectedScenarioId: goldenScenario.id,
    description: 'Approved plan to add one software engineer through the governed recruitment workflow.',
    planningPeriodStart: new Date('2026-07-01T00:00:00.000Z'),
    planningPeriodEnd: new Date('2026-12-31T00:00:00.000Z'),
    baselineDate: new Date('2026-06-30T00:00:00.000Z'),
    currentHeadcount: 5,
    targetHeadcount: 6,
    requiredChange: 1,
    workforceGap: 1,
    baselineSnapshot: {
      source: 'WORKFORCE_SCENARIO',
      scenarioId: goldenScenario.id,
      scenarioName: goldenScenario.name,
      scenarioVersion: goldenScenario.version,
      scenarioBaseline: goldenScenario.baselineSnapshot,
      scenarioResult: goldenScenario.result,
    },
    departmentAllocation: {
      departmentId: engineeringDepartment.id,
      departmentName: engineeringDepartment.name,
      currentHeadcount: 5,
      targetHeadcount: 6,
      gap: 1,
    },
    ownerUserId: hr.user.id,
    status: 'APPROVED' as const,
    approvalState: 'APPROVED' as const,
    decisionByUserId: ceo.user.id,
    decisionAt: new Date('2026-07-05T00:00:00.000Z'),
    decisionReason: 'Approved to support the engineering delivery roadmap.',
    createdByUserId: hr.user.id,
  };
  goldenPlan = goldenPlan
    ? await prisma.workforcePlan.update({ where: { id: goldenPlan.id }, data: goldenPlanData })
    : await prisma.workforcePlan.create({
        data: { organizationId: organization.id, name: 'Approved engineering expansion plan', ...goldenPlanData },
      });
  const goldenDemand = await prisma.recruitmentDemand.upsert({
    where: { workforcePlanId: goldenPlan.id },
    update: {
      departmentId: engineeringDepartment.id,
      requiredHeadcount: 1,
      teamAllocation: [{ teamId: platformTeam.id, teamName: platformTeam.name, headcount: 1 }],
      status: 'FULFILLED',
      createdByUserId: hr.user.id,
    },
    create: {
      organizationId: organization.id,
      departmentId: engineeringDepartment.id,
      workforcePlanId: goldenPlan.id,
      requiredHeadcount: 1,
      teamAllocation: [{ teamId: platformTeam.id, teamName: platformTeam.name, headcount: 1 }],
      status: 'FULFILLED',
      createdByUserId: hr.user.id,
    },
  });
  let goldenOpening = await prisma.jobOpening.findUnique({
    where: { recruitmentDemandId: goldenDemand.id },
  });
  const goldenOpeningData = {
    departmentId: engineeringDepartment.id,
    title: 'Software Engineer — Engineering expansion',
    description: 'Demand-linked opening for the approved Northstar engineering expansion plan.',
    location: 'India · Hybrid',
    employmentType: 'FULL_TIME',
    headcount: 1,
    status: 'CLOSED' as const,
    createdByUserId: hr.user.id,
  };
  goldenOpening = goldenOpening
    ? await prisma.jobOpening.update({ where: { id: goldenOpening.id }, data: goldenOpeningData })
    : await prisma.jobOpening.create({
        data: {
          organizationId: organization.id,
          recruitmentDemandId: goldenDemand.id,
          ...goldenOpeningData,
        },
      });
  const goldenCandidate = await prisma.candidate.upsert({
    where: { organizationId_email: { organizationId: organization.id, email: goldenHire.user.email } },
    update: { firstName: 'Sophia', lastName: 'Chen', source: 'Engineering referral' },
    create: {
      organizationId: organization.id,
      firstName: 'Sophia',
      lastName: 'Chen',
      email: goldenHire.user.email,
      source: 'Engineering referral',
    },
  });
  const goldenApplication = await prisma.jobApplication.upsert({
    where: {
      organizationId_jobOpeningId_candidateId: {
        organizationId: organization.id,
        jobOpeningId: goldenOpening.id,
        candidateId: goldenCandidate.id,
      },
    },
    update: {
      employeeId: goldenEmployee.id,
      stage: 'HIRED',
      note: 'Converted through the approved engineering expansion demand.',
      convertedAt: goldenJoinDate,
    },
    create: {
      organizationId: organization.id,
      jobOpeningId: goldenOpening.id,
      candidateId: goldenCandidate.id,
      employeeId: goldenEmployee.id,
      stage: 'HIRED',
      note: 'Converted through the approved engineering expansion demand.',
      appliedAt: new Date('2026-07-12T00:00:00.000Z'),
      convertedAt: goldenJoinDate,
    },
  });
  for (const audit of [
    { action: 'WORKFORCE_PLAN_APPROVED', resourceType: 'WorkforcePlan', resourceId: goldenPlan.id },
    { action: 'RECRUITMENT_OPENING_CREATED', resourceType: 'JobOpening', resourceId: goldenOpening.id },
    { action: 'CANDIDATE_HIRED', resourceType: 'JobApplication', resourceId: goldenApplication.id },
  ])
    if (!(await prisma.auditLog.findFirst({ where: { organizationId: organization.id, ...audit } })))
      await prisma.auditLog.create({
        data: {
          organizationId: organization.id,
          actorUserId: audit.action === 'WORKFORCE_PLAN_APPROVED' ? ceo.user.id : hr.user.id,
          ...audit,
          reason: 'Northstar fictional golden-chain demonstration',
        },
      });

  if (
    !(await prisma.performanceGoal.findFirst({
      where: {
        organizationId: organization.id,
        employeeId: employee.employee.id,
        title: 'Improve product discovery quality',
      },
    }))
  ) {
    await prisma.performanceGoal.create({
      data: {
        organizationId: organization.id,
        employeeId: employee.employee.id,
        title: 'Improve product discovery quality',
        description: 'Run structured research and ship two validated workflow improvements.',
        progress: 60,
        status: 'IN_PROGRESS',
        targetDate: new Date('2026-12-15T00:00:00.000Z'),
      },
    });
  }
  if (
    !(await prisma.performanceGoal.findFirst({
      where: {
        organizationId: organization.id,
        employeeId: employee.employee.id,
        title: 'Complete annual security learning',
      },
    }))
  ) {
    await prisma.performanceGoal.create({
      data: {
        organizationId: organization.id,
        employeeId: employee.employee.id,
        title: 'Complete annual security learning',
        description: 'Finish the annual secure-data curriculum and apply its handling checklist.',
        successCriteria: 'All required modules completed and the final assessment passed.',
        source: 'PERSONAL',
        progress: 100,
        status: 'COMPLETED',
        targetDate: new Date('2026-08-31T00:00:00.000Z'),
      },
    });
  }
  await prisma.performanceReview.upsert({
    where: {
      organizationId_employeeId_cycleName: {
        organizationId: organization.id,
        employeeId: employee.employee.id,
        cycleName: '2026 Mid-year review',
      },
    },
    update: {},
    create: {
      organizationId: organization.id,
      employeeId: employee.employee.id,
      cycleName: '2026 Mid-year review',
      status: 'SELF_REVIEW',
      dueDate: new Date('2026-09-30T00:00:00.000Z'),
    },
  });
  let course = await prisma.course.findFirst({
    where: { organizationId: organization.id, title: 'Privacy-aware people operations' },
  });
  course ??= await prisma.course.create({
    data: {
      organizationId: organization.id,
      title: 'Privacy-aware people operations',
      description: 'Apply least-privilege and responsible data handling to everyday people workflows.',
      durationMinutes: 45,
      status: 'PUBLISHED',
    },
  });
  await prisma.courseEnrollment.upsert({
    where: {
      organizationId_courseId_employeeId: {
        organizationId: organization.id,
        courseId: course.id,
        employeeId: employee.employee.id,
      },
    },
    update: {
      status: 'COMPLETE',
      progress: 100,
      completedAt: new Date('2026-08-20T00:00:00.000Z'),
    },
    create: {
      organizationId: organization.id,
      courseId: course.id,
      employeeId: employee.employee.id,
      status: 'COMPLETE',
      progress: 100,
      completedAt: new Date('2026-08-20T00:00:00.000Z'),
    },
  });

  const goalFixtures = [
    {
      person: manager,
      title: 'Improve engineering delivery predictability',
      description: 'Increase reliable sprint completion while maintaining quality.',
      progress: 72,
    },
    {
      person: northstarPeople.get('engineer1')!,
      title: 'Reduce platform support incidents',
      description: 'Resolve recurring causes and improve service documentation.',
      progress: 35,
      status: 'AT_RISK' as const,
    },
    {
      person: northstarPeople.get('engineer2')!,
      title: 'Strengthen automated test coverage',
      description: 'Add regression coverage for three critical workflows.',
      progress: 45,
      status: 'IN_PROGRESS' as const,
    },
    {
      person: productLead,
      title: 'Validate the employee mobile journey',
      description: 'Complete discovery and ship the approved mobile workflow improvements.',
      progress: 65,
      status: 'IN_PROGRESS' as const,
    },
    {
      person: northstarPeople.get('researcher')!,
      title: 'Complete quarterly workforce research',
      description: 'Deliver evidence-backed insights for the product roadmap.',
      progress: 55,
      status: 'IN_PROGRESS' as const,
    },
    {
      person: peoplePartner,
      title: 'Improve onboarding completion',
      description: 'Reach 95% on-time completion for new-hire onboarding tasks.',
      progress: 88,
      status: 'IN_PROGRESS' as const,
    },
  ];
  for (const fixture of goalFixtures) {
    const existingGoal = await prisma.performanceGoal.findFirst({
      where: { organizationId: organization.id, employeeId: fixture.person.employee.id, title: fixture.title },
    });
    if (existingGoal)
      await prisma.performanceGoal.update({
        where: { id: existingGoal.id },
        data: {
          description: fixture.description,
          progress: fixture.progress,
          status: fixture.status ?? (fixture.progress === 100 ? 'COMPLETED' : 'IN_PROGRESS'),
          targetDate: new Date('2026-12-15T00:00:00.000Z'),
        },
      });
    else
      await prisma.performanceGoal.create({
        data: {
          organizationId: organization.id,
          employeeId: fixture.person.employee.id,
          title: fixture.title,
          description: fixture.description,
          progress: fixture.progress,
          status: fixture.status ?? (fixture.progress === 100 ? 'COMPLETED' : 'IN_PROGRESS'),
          targetDate: new Date('2026-12-15T00:00:00.000Z'),
        },
      });
  }

  for (const [index, person] of allNorthstarPeople.slice(0, 10).entries()) {
    await prisma.performanceReview.upsert({
      where: {
        organizationId_employeeId_cycleName: {
          organizationId: organization.id,
          employeeId: person.employee.id,
          cycleName: '2026 Mid-year review',
        },
      },
      update: {
        status: index < 3 ? 'COMPLETE' : index < 7 ? 'MANAGER_REVIEW' : 'SELF_REVIEW',
        rating: index < 3 ? 4 : null,
        managerSummary: index < 3 ? 'Strong delivery and collaboration across the review period.' : null,
      },
      create: {
        organizationId: organization.id,
        employeeId: person.employee.id,
        cycleName: '2026 Mid-year review',
        status: index < 3 ? 'COMPLETE' : index < 7 ? 'MANAGER_REVIEW' : 'SELF_REVIEW',
        rating: index < 3 ? 4 : null,
        managerSummary: index < 3 ? 'Strong delivery and collaboration across the review period.' : null,
        dueDate: new Date('2026-09-30T00:00:00.000Z'),
        completedAt: index < 3 ? new Date('2026-08-30T00:00:00.000Z') : null,
      },
    });
  }

  const learningFixtures = [
    {
      title: 'Manager essentials',
      description: 'Practical coaching, feedback and inclusive decision-making.',
      durationMinutes: 90,
    },
    {
      title: 'Secure data handling',
      description: 'Protect employee and customer information in daily workflows.',
      durationMinutes: 60,
    },
  ];
  const demoCourses = [course];
  for (const fixture of learningFixtures) {
    let demoCourse = await prisma.course.findFirst({
      where: { organizationId: organization.id, title: fixture.title },
    });
    demoCourse ??= await prisma.course.create({
      data: { organizationId: organization.id, ...fixture, status: 'PUBLISHED' },
    });
    demoCourses.push(demoCourse);
  }
  for (const [personIndex, person] of allNorthstarPeople.entries()) {
    const selectedCourse = demoCourses[personIndex % demoCourses.length];
    const progress =
      person.employee.id === employee.employee.id
        ? 100
        : person.employee.id === northstarPeople.get('engineer1')!.employee.id
          ? 55
          : [25, 50, 75, 100][personIndex % 4];
    await prisma.courseEnrollment.upsert({
      where: {
        organizationId_courseId_employeeId: {
          organizationId: organization.id,
          courseId: selectedCourse.id,
          employeeId: person.employee.id,
        },
      },
      update: {
        status: progress === 100 ? 'COMPLETE' : 'IN_PROGRESS',
        progress,
        completedAt: progress === 100 ? new Date('2026-08-20T00:00:00.000Z') : null,
      },
      create: {
        organizationId: organization.id,
        courseId: selectedCourse.id,
        employeeId: person.employee.id,
        status: progress === 100 ? 'COMPLETE' : 'IN_PROGRESS',
        progress,
        completedAt: progress === 100 ? new Date('2026-08-20T00:00:00.000Z') : null,
      },
    });
  }

  if ((await prisma.notification.count({ where: { organizationId: organization.id } })) === 0) {
    await prisma.notification.createMany({
      data: [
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
      ],
    });
  }

  const notificationFixtures = [
    {
      userId: employee.user.id,
      title: 'Leave request submitted',
      body: 'Your annual leave request is waiting for People Operations review.',
      href: '/workspace',
    },
    {
      userId: employee.user.id,
      title: 'Learning reminder',
      body: 'Continue Privacy-aware people operations. You are halfway through the course.',
      href: '/workspace',
    },
    {
      userId: hr.user.id,
      title: 'Leave approval required',
      body: 'Olivia Carter submitted a two-day annual leave request.',
      href: '/workspace',
    },
    {
      userId: hr.user.id,
      title: 'Review cycle progress',
      body: 'Seven employee reviews are currently with managers.',
      href: '/workspace',
    },
    {
      userId: manager.user.id,
      title: 'Engineering review queue',
      body: 'Three Engineering reviews are ready for manager input.',
      href: '/workspace',
    },
    {
      userId: manager.user.id,
      title: 'Hiring interview scheduled',
      body: 'A Senior Product Engineer candidate has moved to interview.',
      href: '/workspace',
    },
  ];
  for (const fixture of notificationFixtures) {
    if (
      !(await prisma.notification.findFirst({
        where: { organizationId: organization.id, userId: fixture.userId, title: fixture.title },
      }))
    ) {
      await prisma.notification.create({ data: { organizationId: organization.id, ...fixture } });
    }
  }

  const currentSubscription = await prisma.subscription.findFirst({
    where: { organizationId: organization.id },
    orderBy: { createdAt: 'desc' },
  });
  if (!currentSubscription)
    await prisma.subscription.create({
      data: {
        organizationId: organization.id,
        plan: 'PROFESSIONAL',
        status: 'ACTIVE',
        employeeLimit: 500,
        currentPeriodStart: new Date('2026-01-01T00:00:00.000Z'),
        currentPeriodEnd: new Date('2026-12-31T00:00:00.000Z'),
      },
    });

  if (
    !(await prisma.payrollRun.findFirst({
      where: {
        organizationId: organization.id,
        periodStart: new Date('2026-08-01T00:00:00.000Z'),
        periodEnd: new Date('2026-08-31T00:00:00.000Z'),
      },
    }))
  ) {
    await prisma.payrollRun.create({
      data: {
        organizationId: organization.id,
        periodStart: new Date('2026-08-01T00:00:00.000Z'),
        periodEnd: new Date('2026-08-31T00:00:00.000Z'),
        payDate: new Date('2026-08-31T00:00:00.000Z'),
        status: 'APPROVED',
        currency: 'INR',
        createdByUserId: hr.user.id,
        approvedByUserId: manager.user.id,
        approvedAt: new Date('2026-08-28T00:00:00.000Z'),
        items: {
          create: [
            {
              organizationId: organization.id,
              employeeId: employee.employee.id,
              basePay: 110000,
              hra: 44000,
              specialAllowance: 28000,
              bonus: 8000,
              allowances: 80000,
              lossOfPay: 0,
              providentFund: 1800,
              esic: 0,
              professionalTax: 200,
              tds: 8000,
              deductions: 10000,
              netPay: 180000,
              status: 'VALIDATED',
            },
          ],
        },
      },
    });
  }
  const augustPayroll = await prisma.payrollRun.findFirstOrThrow({
    where: {
      organizationId: organization.id,
      periodStart: new Date('2026-08-01T00:00:00.000Z'),
      periodEnd: new Date('2026-08-31T00:00:00.000Z'),
    },
  });
  for (const [index, person] of allNorthstarPeople.entries()) {
    const basePay = 65000 + index * 8500;
    const hra = Math.round(basePay * 0.4);
    const specialAllowance = 12000 + index * 900;
    const bonus = index % 4 === 0 ? 5000 : 0;
    const providentFund = 1800;
    const professionalTax = 200;
    const tds = Math.round(basePay * 0.06);
    const deductions = providentFund + professionalTax + tds;
    await prisma.payrollItem.upsert({
      where: {
        organizationId_payrollRunId_employeeId: {
          organizationId: organization.id,
          payrollRunId: augustPayroll.id,
          employeeId: person.employee.id,
        },
      },
      update: {
        basePay,
        hra,
        specialAllowance,
        bonus,
        allowances: hra + specialAllowance + bonus,
        deductions,
        providentFund,
        professionalTax,
        tds,
        netPay: basePay + hra + specialAllowance + bonus - deductions,
        status: 'VALIDATED',
      },
      create: {
        organizationId: organization.id,
        payrollRunId: augustPayroll.id,
        employeeId: person.employee.id,
        basePay,
        hra,
        specialAllowance,
        bonus,
        allowances: hra + specialAllowance + bonus,
        deductions,
        providentFund,
        professionalTax,
        tds,
        netPay: basePay + hra + specialAllowance + bonus - deductions,
        status: 'VALIDATED',
      },
    });
  }

  let policy = await prisma.companyPolicy.findFirst({
    where: { organizationId: organization.id, code: 'FLEXIBLE_WORK', version: 1 },
  });
  policy ??= await prisma.companyPolicy.create({
    data: {
      organizationId: organization.id,
      createdByUserId: hr.user.id,
      code: 'FLEXIBLE_WORK',
      version: 1,
      title: 'Flexible work policy',
      summary: 'How Northstar Labs coordinates hybrid work, availability and team coverage.',
      content:
        'Employees may use approved hybrid-working arrangements while maintaining agreed working hours, team availability and information-security controls. Requests for a recurring change should be discussed with the manager and recorded through People Operations.',
      status: 'PUBLISHED',
      requiresAcknowledgement: true,
      publishedAt: new Date('2026-08-25T00:00:00.000Z'),
    },
  });
  await prisma.policyAcknowledgement.upsert({
    where: {
      organizationId_policyId_userId: { organizationId: organization.id, policyId: policy.id, userId: hr.user.id },
    },
    update: {},
    create: { organizationId: organization.id, policyId: policy.id, userId: hr.user.id },
  });

  const policyFixtures = [
    {
      code: 'INFORMATION_SECURITY',
      title: 'Information security policy',
      summary: 'Minimum controls for protecting company, employee and customer information.',
      content:
        'Use approved systems, protect credentials, report suspected incidents immediately and handle personal information only for authorized business purposes.',
    },
    {
      code: 'LEAVE_AND_ATTENDANCE',
      title: 'Leave and attendance policy',
      summary: 'Working-time, attendance, leave and manager-approval expectations.',
      content:
        'Employees should record attendance accurately, submit planned leave in advance and contact their manager promptly when unexpected absence occurs.',
    },
  ];
  for (const fixture of policyFixtures) {
    const demoPolicy = await prisma.companyPolicy.upsert({
      where: { organizationId_code_version: { organizationId: organization.id, code: fixture.code, version: 1 } },
      update: {
        ...fixture,
        status: 'PUBLISHED',
        requiresAcknowledgement: true,
        publishedAt: new Date('2026-08-25T00:00:00.000Z'),
      },
      create: {
        organizationId: organization.id,
        createdByUserId: hr.user.id,
        ...fixture,
        version: 1,
        status: 'PUBLISHED',
        requiresAcknowledgement: true,
        publishedAt: new Date('2026-08-25T00:00:00.000Z'),
      },
    });
    for (const person of allNorthstarPeople.slice(0, 10))
      await prisma.policyAcknowledgement.upsert({
        where: {
          organizationId_policyId_userId: {
            organizationId: organization.id,
            policyId: demoPolicy.id,
            userId: person.user.id,
          },
        },
        update: {},
        create: { organizationId: organization.id, policyId: demoPolicy.id, userId: person.user.id },
      });
  }

  if (
    !(await prisma.serviceRequest.findFirst({
      where: {
        organizationId: organization.id,
        requesterUserId: employee.user.id,
        subject: 'Employment confirmation letter',
      },
    }))
  ) {
    await prisma.serviceRequest.create({
      data: {
        organizationId: organization.id,
        requesterUserId: employee.user.id,
        category: 'Employment letter',
        subject: 'Employment confirmation letter',
        description: 'Please provide a signed employment confirmation letter for a rental application.',
        priority: 'NORMAL',
        status: 'OPEN',
      },
    });
  }

  const requestFixtures = [
    {
      requesterUserId: northstarPeople.get('engineer1')!.user.id,
      assigneeUserId: peoplePartner.user.id,
      category: 'Benefits',
      subject: 'Add dependent to health insurance',
      description: 'Please share the steps and documents required to add a dependent.',
      priority: 'NORMAL' as const,
      status: 'IN_PROGRESS' as const,
    },
    {
      requesterUserId: northstarPeople.get('researcher')!.user.id,
      assigneeUserId: hr.user.id,
      category: 'Employee record',
      subject: 'Update permanent address',
      description: 'My permanent address has changed and supporting documentation is ready.',
      priority: 'LOW' as const,
      status: 'WAITING_ON_EMPLOYEE' as const,
    },
    {
      requesterUserId: northstarPeople.get('customerSpecialist')!.user.id,
      assigneeUserId: peoplePartner.user.id,
      category: 'Payroll',
      subject: 'Clarify professional tax deduction',
      description: 'Please clarify the professional tax entry in the latest payslip.',
      priority: 'NORMAL' as const,
      status: 'RESOLVED' as const,
    },
  ];
  for (const fixture of requestFixtures) {
    const existingRequest = await prisma.serviceRequest.findFirst({
      where: { organizationId: organization.id, requesterUserId: fixture.requesterUserId, subject: fixture.subject },
    });
    if (existingRequest) await prisma.serviceRequest.update({ where: { id: existingRequest.id }, data: fixture });
    else await prisma.serviceRequest.create({ data: { organizationId: organization.id, ...fixture } });
  }

  if (
    !(await prisma.engagementPulse.findFirst({
      where: { organizationId: organization.id, title: 'Weekly team energy' },
    }))
  ) {
    await prisma.engagementPulse.create({
      data: {
        organizationId: organization.id,
        createdByUserId: hr.user.id,
        title: 'Weekly team energy',
        question: 'How supported and sustainable has your workload felt this week?',
        status: 'OPEN',
        minimumResponses: 3,
        opensAt: new Date('2026-08-01T00:00:00.000Z'),
        closesAt: new Date('2026-12-31T23:59:59.000Z'),
      },
    });
  }
  const demoPulse = await prisma.engagementPulse.findFirstOrThrow({
    where: { organizationId: organization.id, title: 'Weekly team energy' },
  });
  const pulseScores = [4, 4, 5, 3, 4, 4, 5, 4, 3, 4, 4, 5];
  for (const [index, score] of pulseScores.entries())
    await prisma.engagementResponse.upsert({
      where: {
        organizationId_pulseId_respondentHash: {
          organizationId: organization.id,
          pulseId: demoPulse.id,
          respondentHash: `northstar-demo-${index + 1}`,
        },
      },
      update: {
        score,
        comment: index === 3 ? 'Workload is manageable, but the release week needs clearer priorities.' : null,
      },
      create: {
        organizationId: organization.id,
        pulseId: demoPulse.id,
        respondentHash: `northstar-demo-${index + 1}`,
        score,
        comment: index === 3 ? 'Workload is manageable, but the release week needs clearer priorities.' : null,
      },
    });

  // A finished pulse, so the engagement trend has real data: open pulses stay hidden until they close.
  // Dates follow the seed run, which keeps it inside the default 30-day analytics range after a reseed.
  const historicalPulseClosesAt = new Date(Date.now() - 7 * 86_400_000);
  const historicalPulseDates = {
    opensAt: new Date(historicalPulseClosesAt.getTime() - 14 * 86_400_000),
    closesAt: historicalPulseClosesAt,
  };
  const existingHistoricalPulse = await prisma.engagementPulse.findFirst({
    where: { organizationId: organization.id, title: 'Release readiness check-in' },
  });
  const historicalPulse = existingHistoricalPulse
    ? await prisma.engagementPulse.update({
        where: { id: existingHistoricalPulse.id },
        data: { status: 'CLOSED', ...historicalPulseDates },
      })
    : await prisma.engagementPulse.create({
        data: {
          organizationId: organization.id,
          createdByUserId: hr.user.id,
          title: 'Release readiness check-in',
          question: 'How ready did your team feel for the last release?',
          status: 'CLOSED',
          minimumResponses: 3,
          ...historicalPulseDates,
        },
      });
  for (const [index, score] of [4, 3, 4, 5, 3, 4].entries()) {
    const comment = index === 2 ? 'Clearer release priorities helped the team plan its week.' : null;
    await prisma.engagementResponse.upsert({
      where: {
        organizationId_pulseId_respondentHash: {
          organizationId: organization.id,
          pulseId: historicalPulse.id,
          respondentHash: `northstar-history-${index + 1}`,
        },
      },
      update: { score, comment, departmentId: engineeringDepartment.id },
      create: {
        organizationId: organization.id,
        pulseId: historicalPulse.id,
        departmentId: engineeringDepartment.id,
        respondentHash: `northstar-history-${index + 1}`,
        score,
        comment,
        createdAt: new Date(historicalPulseClosesAt.getTime() - 86_400_000),
      },
    });
  }

  const assetFixtures = [
    {
      person: employee,
      assetTag: 'NS-LAP-0103',
      name: 'MacBook Pro 14',
      category: 'Laptop',
      serialNumber: 'NSDEMO0103',
    },
    {
      person: manager,
      assetTag: 'NS-LAP-0102',
      name: 'ThinkPad X1 Carbon',
      category: 'Laptop',
      serialNumber: 'NSDEMO0102',
    },
    { person: hr, assetTag: 'NS-LAP-0101', name: 'MacBook Air 13', category: 'Laptop', serialNumber: 'NSDEMO0101' },
    {
      person: northstarPeople.get('engineer1')!,
      assetTag: 'NS-LAP-0108',
      name: 'Dell XPS 15',
      category: 'Laptop',
      serialNumber: 'NSDEMO0108',
    },
  ];
  for (const fixture of assetFixtures)
    await prisma.companyAsset.upsert({
      where: { organizationId_assetTag: { organizationId: organization.id, assetTag: fixture.assetTag } },
      update: {
        employeeId: fixture.person.employee.id,
        name: fixture.name,
        category: fixture.category,
        serialNumber: fixture.serialNumber,
        status: 'ASSIGNED',
        assignedAt: new Date('2026-04-01T00:00:00.000Z'),
      },
      create: {
        organizationId: organization.id,
        employeeId: fixture.person.employee.id,
        assetTag: fixture.assetTag,
        name: fixture.name,
        category: fixture.category,
        serialNumber: fixture.serialNumber,
        status: 'ASSIGNED',
        assignedAt: new Date('2026-04-01T00:00:00.000Z'),
      },
    });

  const expenseFixtures = [
    {
      person: employee,
      category: 'Travel',
      amount: 2450,
      description: 'Customer research travel',
      status: 'APPROVED' as const,
    },
    {
      person: manager,
      category: 'Team event',
      amount: 8600,
      description: 'Engineering planning workshop',
      status: 'SUBMITTED' as const,
    },
    {
      person: peoplePartner,
      category: 'Learning',
      amount: 3200,
      description: 'People analytics certification',
      status: 'PAID' as const,
    },
  ];
  for (const [index, fixture] of expenseFixtures.entries()) {
    const incurredOn = dateFromWorkday(-20 - index);
    const existingExpense = await prisma.expenseClaim.findFirst({
      where: {
        organizationId: organization.id,
        employeeId: fixture.person.employee.id,
        description: fixture.description,
      },
    });
    const data = {
      category: fixture.category,
      amount: fixture.amount,
      currency: 'INR',
      incurredOn,
      description: fixture.description,
      status: fixture.status,
      reviewerUserId: fixture.status === 'SUBMITTED' ? null : hr.user.id,
      decidedAt: fixture.status === 'SUBMITTED' ? null : new Date('2026-08-28T00:00:00.000Z'),
      paidAt: fixture.status === 'PAID' ? new Date('2026-08-31T00:00:00.000Z') : null,
    };
    if (existingExpense) await prisma.expenseClaim.update({ where: { id: existingExpense.id }, data });
    else
      await prisma.expenseClaim.create({
        data: { organizationId: organization.id, employeeId: fixture.person.employee.id, ...data },
      });
  }

  if (
    !(await prisma.auditLog.findFirst({
      where: {
        organizationId: organization.id,
        action: 'DEVELOPMENT_SEED_APPLIED',
        resourceType: 'Organization',
        resourceId: organization.id,
      },
    }))
  )
    await prisma.auditLog.create({
      data: {
        organizationId: organization.id,
        action: 'DEVELOPMENT_SEED_APPLIED',
        resourceType: 'Organization',
        resourceId: organization.id,
        reason: 'Local fictional development environment',
      },
    });

  for (const tenant of loginTenants) await seedLoginTenant(tenant, passwordHash);
  await seedHarborlineDemo();
  const verification = await verifyDemoDataset();

  console.log('Northstar Labs fictional development seed applied.');
  console.log('Harborline Logistics fictional multi-tenant comparison seed applied.');
  console.log('Lumina Health Systems retained as a lightweight workspace template.');
  console.log(`Demo consistency verified: ${JSON.stringify(verification)}`);
  console.log('Local password for seeded accounts: CitiSphere2026!');
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
