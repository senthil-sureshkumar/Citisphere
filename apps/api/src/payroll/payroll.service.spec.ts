import { BadRequestException, ForbiddenException } from '@nestjs/common';
import type { AuthContext } from '../auth/auth.types';
import { PayrollService } from './payroll.service';

const employeeAuth: AuthContext = { sessionId:'s',userId:'u',organizationId:'o',organizationSlug:'org',employeeId:'e',departmentId:null,displayName:'Employee',email:'e@example.test',roles:[{role:'EMPLOYEE',scope:'SELF',departmentId:null}] };
const hrAuth: AuthContext = { ...employeeAuth, roles:[{role:'HR',scope:'ORGANIZATION',departmentId:null}] };

describe('PayrollService controls', () => {
  it('keeps organization payroll runs outside employee access', () => {
    const service = new PayrollService({} as never);
    expect(() => service.runs(employeeAuth)).toThrow(ForbiddenException);
  });

  it('rejects skipped payroll states', async () => {
    const prisma = { payrollRun:{findFirst:jest.fn().mockResolvedValue({id:'run',organizationId:'o',status:'DRAFT'})} };
    const service = new PayrollService(prisma as never);
    await expect(service.updateStatus(hrAuth,'run',{status:'READY'})).rejects.toBeInstanceOf(BadRequestException);
  });
});
