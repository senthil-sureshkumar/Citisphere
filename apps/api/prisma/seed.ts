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
        await prisma.roleAssignment.create({
          data: { organizationId: organization.id, userId: record.user.id, role: 'EXECUTIVE', scope: 'ORGANIZATION' },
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
        await prisma.roleAssignment.create({
          data: { organizationId: organization.id, userId: record.user.id, role: 'HR', scope: 'ORGANIZATION' },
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
      data: { plan: definition.plan, status: 'ACTIVE', employeeLimit: 100 },
    });
  else
    await prisma.subscription.create({
      data: {
        organizationId: organization.id,
        plan: definition.plan,
        status: 'ACTIVE',
        employeeLimit: 100,
        currentPeriodStart: new Date('2026-01-01T00:00:00.000Z'),
        currentPeriodEnd: new Date('2026-12-31T00:00:00.000Z'),
      },
    });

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
    if (definition.role === 'EXECUTIVE')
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

  const today = new Date();
  const workDate = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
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
  await prisma.attendanceEntry.upsert({
    where: {
      organizationId_employeeId_workDate: {
        organizationId: organization.id,
        employeeId: employee.employee.id,
        workDate,
      },
    },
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

  const dateFromWorkday = (offsetDays: number, hour = 0, minute = 0) => {
    const value = new Date(workDate);
    value.setUTCDate(value.getUTCDate() + offsetDays);
    value.setUTCHours(hour, minute, 0, 0);
    return value;
  };
  for (const [personIndex, person] of allNorthstarPeople.entries()) {
    for (let offset = -10; offset <= 0; offset += 1) {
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
        targetDate: new Date('2026-12-15T00:00:00.000Z'),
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
    update: {},
    create: {
      organizationId: organization.id,
      courseId: course.id,
      employeeId: employee.employee.id,
      status: 'IN_PROGRESS',
      progress: 50,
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
      progress: 80,
    },
    {
      person: northstarPeople.get('engineer2')!,
      title: 'Strengthen automated test coverage',
      description: 'Add regression coverage for three critical workflows.',
      progress: 45,
    },
    {
      person: productLead,
      title: 'Validate the employee mobile journey',
      description: 'Complete discovery and ship the approved mobile workflow improvements.',
      progress: 65,
    },
    {
      person: northstarPeople.get('researcher')!,
      title: 'Complete quarterly workforce research',
      description: 'Deliver evidence-backed insights for the product roadmap.',
      progress: 55,
    },
    {
      person: peoplePartner,
      title: 'Improve onboarding completion',
      description: 'Reach 95% on-time completion for new-hire onboarding tasks.',
      progress: 88,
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
          status: 'ACTIVE',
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
          status: 'ACTIVE',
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
    const progress = [25, 50, 75, 100][personIndex % 4];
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

  console.log('Northstar Labs fictional development seed applied.');
  console.log('Harborline Logistics and Lumina Health Systems database login tenants applied.');
  console.log('Local password for seeded accounts: CitiSphere2026!');
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
