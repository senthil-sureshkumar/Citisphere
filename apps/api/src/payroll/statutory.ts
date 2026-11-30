/**
 * Indian statutory estimates used to pre-fill a payroll line. They are estimates for HR to review, not tax filings:
 * the server never claims a figure is final, and HR can override any amount on the line.
 *
 * Income tax follows the new regime (section 115BAC) as retained for FY 2026-27: slabs from 4 lakh at 5% up to 30%
 * above 24 lakh, a 75,000 standard deduction for salaried people, a section 87A rebate of up to 60,000 when taxable
 * income is 12 lakh or less, marginal relief just above 12 lakh, and 4% health and education cess.
 * Professional tax is deliberately not calculated here: it is set by each state or local body and the published slabs
 * differ between sources, so HR enters it.
 */

export const NEW_REGIME_STANDARD_DEDUCTION = 75_000;
export const NEW_REGIME_REBATE_LIMIT = 1_200_000;
export const NEW_REGIME_REBATE_MAX = 60_000;
export const CESS_RATE = 0.04;

/** Upper bound of each slab (null = no upper bound) and the rate that applies inside it. */
const NEW_REGIME_SLABS: ReadonlyArray<{ upTo: number | null; rate: number }> = [
  { upTo: 400_000, rate: 0 },
  { upTo: 800_000, rate: 0.05 },
  { upTo: 1_200_000, rate: 0.1 },
  { upTo: 1_600_000, rate: 0.15 },
  { upTo: 2_000_000, rate: 0.2 },
  { upTo: 2_400_000, rate: 0.25 },
  { upTo: null, rate: 0.3 },
];

const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

export type IncomeTaxEstimate = {
  annualGross: number;
  standardDeduction: number;
  taxableIncome: number;
  taxBeforeRebate: number;
  rebate: number;
  cess: number;
  annualTax: number;
  monthlyTds: number;
};

/** Annual tax on a taxable income under the new-regime slabs, before rebate and cess. */
export function slabTax(taxableIncome: number) {
  let tax = 0;
  let lower = 0;
  for (const slab of NEW_REGIME_SLABS) {
    const upper = slab.upTo ?? Number.POSITIVE_INFINITY;
    if (taxableIncome > lower) tax += (Math.min(taxableIncome, upper) - lower) * slab.rate;
    lower = upper;
    if (taxableIncome <= upper) break;
  }
  return round2(tax);
}

/** Estimates annual income tax for a salaried resident and the monthly TDS that spreads it over 12 months. */
export function estimateIncomeTax(annualGross: number): IncomeTaxEstimate {
  const gross = Math.max(0, round2(annualGross));
  const taxableIncome = Math.max(0, gross - NEW_REGIME_STANDARD_DEDUCTION);
  let tax = slabTax(taxableIncome);
  let rebate = 0;
  if (taxableIncome <= NEW_REGIME_REBATE_LIMIT) {
    rebate = Math.min(tax, NEW_REGIME_REBATE_MAX);
  } else if (tax > taxableIncome - NEW_REGIME_REBATE_LIMIT) {
    // Marginal relief: just above 12 lakh the tax cannot exceed the income earned above 12 lakh.
    rebate = round2(tax - (taxableIncome - NEW_REGIME_REBATE_LIMIT));
  }
  const taxBeforeRebate = tax;
  tax = round2(tax - rebate);
  const cess = round2(tax * CESS_RATE);
  const annualTax = round2(tax + cess);
  return {
    annualGross: gross,
    standardDeduction: NEW_REGIME_STANDARD_DEDUCTION,
    taxableIncome,
    taxBeforeRebate,
    rebate,
    cess,
    annualTax,
    monthlyTds: round2(annualTax / 12),
  };
}

export type PayLineInput = {
  basePay: number;
  hra?: number;
  specialAllowance?: number;
  bonus?: number;
  lossOfPay?: number;
};

/**
 * Projects a year from one month's line: recurring pay (after loss of pay) repeats for twelve months and a bonus is
 * counted once. Real TDS also depends on declarations and earlier months, which is why HR can override the result.
 */
export function estimateMonthlyTds(line: PayLineInput) {
  const recurring = Math.max(0, line.basePay + (line.hra ?? 0) + (line.specialAllowance ?? 0) - (line.lossOfPay ?? 0));
  return estimateIncomeTax(recurring * 12 + (line.bonus ?? 0));
}
