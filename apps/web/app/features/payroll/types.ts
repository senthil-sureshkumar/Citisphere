export type PayrollRole = 'HR' | 'Executive';

export type PayrollLine = {
  id: string;
  status?: string;
  basePay: string;
  allowances: string;
  deductions: string;
  hra: string;
  specialAllowance: string;
  bonus: string;
  lossOfPay: string;
  providentFund: string;
  esic: string;
  professionalTax: string;
  tds: string;
  netPay: string;
  employee?: { id: string; employeeNumber: string; firstName: string; lastName: string; jobTitle: string | null };
};

export type PayrollRun = {
  id: string;
  periodStart: string;
  periodEnd: string;
  payDate: string;
  currency: string;
  status: string;
  createdAt: string;
  approvedAt: string | null;
  paidAt: string | null;
  preparedBy?: { name: string };
  approvedBy?: { name: string } | null;
  items: PayrollLine[];
  totals?: { gross: number; deductions: number; net: number };
  _count?: { items: number };
};

export type Person = { id: string; employeeNumber: string; firstName: string; lastName: string; status: string };

export type DeductionPreview = {
  grossPay: number;
  providentFund: number;
  esic: number;
  tds: number;
  estimatedNetPay: number;
  incomeTax: { annualGross: number; taxableIncome: number; annualTax: number };
  notes: string[];
};

export type RunInput = {
  employeeId: string;
  periodStart: string;
  periodEnd: string;
  payDate: string;
  basePay: number;
  hra: number;
  specialAllowance: number;
  bonus: number;
  lossOfPay: number;
  professionalTax: number;
  tds?: number;
};
