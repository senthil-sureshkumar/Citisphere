import { estimateIncomeTax, estimateMonthlyTds, slabTax } from './statutory';

describe('income tax estimate (new regime, FY 2026-27)', () => {
  it('charges nothing up to 12.75 lakh of gross salary', () => {
    expect(estimateIncomeTax(1_000_000)).toMatchObject({ taxableIncome: 925_000, annualTax: 0, monthlyTds: 0 });
    expect(estimateIncomeTax(1_275_000)).toMatchObject({ taxableIncome: 1_200_000, annualTax: 0 });
  });

  it('applies the slabs, standard deduction and cess at 15 lakh', () => {
    // Taxable 14,25,000: 20,000 + 40,000 + 15% of 2,25,000 = 93,750, then 4% cess.
    expect(slabTax(1_425_000)).toBe(93_750);
    expect(estimateIncomeTax(1_500_000)).toMatchObject({
      taxableIncome: 1_425_000,
      taxBeforeRebate: 93_750,
      rebate: 0,
      cess: 3_750,
      annualTax: 97_500,
      monthlyTds: 8_125,
    });
  });

  it('gives marginal relief just above the rebate limit', () => {
    // Taxable 12,10,000 would be 61,500 before relief, but only 10,000 is earned above 12 lakh.
    const estimate = estimateIncomeTax(1_285_000);
    expect(estimate.taxableIncome).toBe(1_210_000);
    expect(estimate.annualTax).toBe(10_400);
  });

  it('uses the top slab above 24 lakh', () => {
    expect(slabTax(3_000_000)).toBe(20_000 + 40_000 + 60_000 + 80_000 + 100_000 + 180_000);
  });

  it('never returns a negative or non-finite amount', () => {
    expect(estimateIncomeTax(0).annualTax).toBe(0);
    expect(estimateIncomeTax(-5).annualTax).toBe(0);
  });

  it('projects a month into a year, counting a bonus once and loss of pay as lower pay', () => {
    const plain = estimateMonthlyTds({ basePay: 100_000, hra: 20_000, specialAllowance: 30_000 });
    expect(plain.annualGross).toBe(1_800_000);
    const withBonus = estimateMonthlyTds({ basePay: 100_000, hra: 20_000, specialAllowance: 30_000, bonus: 100_000 });
    expect(withBonus.annualGross).toBe(1_900_000);
    const lossOfPay = estimateMonthlyTds({
      basePay: 100_000,
      hra: 20_000,
      specialAllowance: 30_000,
      lossOfPay: 10_000,
    });
    expect(lossOfPay.annualGross).toBe(1_680_000);
    expect(withBonus.monthlyTds).toBeGreaterThan(plain.monthlyTds);
  });
});
