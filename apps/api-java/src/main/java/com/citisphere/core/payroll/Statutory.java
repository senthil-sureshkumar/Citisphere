package com.citisphere.core.payroll;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Indian new-regime income tax estimate (FY 2026-27 slabs as in the original).
 * Estimates for HR to review, never filings. Professional tax is deliberately not calculated.
 */
public final class Statutory {

    public static final double STANDARD_DEDUCTION = 75_000;
    public static final double REBATE_LIMIT = 1_200_000;
    public static final double REBATE_MAX = 60_000;
    public static final double CESS_RATE = 0.04;

    private static final double[][] SLABS = {
            {400_000, 0}, {800_000, 0.05}, {1_200_000, 0.10}, {1_600_000, 0.15},
            {2_000_000, 0.20}, {2_400_000, 0.25}, {Double.POSITIVE_INFINITY, 0.30}};

    private Statutory() {
    }

    public static double round2(double value) {
        return Math.round((value + Math.ulp(1.0)) * 100) / 100.0;
    }

    public static double slabTax(double taxableIncome) {
        double tax = 0;
        double lower = 0;
        for (double[] slab : SLABS) {
            double upper = slab[0];
            if (taxableIncome > lower) tax += (Math.min(taxableIncome, upper) - lower) * slab[1];
            lower = upper;
            if (taxableIncome <= upper) break;
        }
        return round2(tax);
    }

    public static Map<String, Object> estimateIncomeTax(double annualGross) {
        double gross = Math.max(0, round2(annualGross));
        double taxable = Math.max(0, gross - STANDARD_DEDUCTION);
        double tax = slabTax(taxable);
        double rebate = 0;
        if (taxable <= REBATE_LIMIT) {
            rebate = Math.min(tax, REBATE_MAX);
        } else if (tax > taxable - REBATE_LIMIT) {
            rebate = round2(tax - (taxable - REBATE_LIMIT));
        }
        double beforeRebate = tax;
        tax = round2(tax - rebate);
        double cess = round2(tax * CESS_RATE);
        double annualTax = round2(tax + cess);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("annualGross", gross);
        out.put("standardDeduction", STANDARD_DEDUCTION);
        out.put("taxableIncome", taxable);
        out.put("taxBeforeRebate", beforeRebate);
        out.put("rebate", rebate);
        out.put("cess", cess);
        out.put("annualTax", annualTax);
        out.put("monthlyTds", round2(annualTax / 12));
        return out;
    }

    public static Map<String, Object> estimateMonthlyTds(double basePay, double hra, double specialAllowance, double bonus,
            double lossOfPay) {
        double recurring = Math.max(0, basePay + hra + specialAllowance - lossOfPay);
        return estimateIncomeTax(recurring * 12 + bonus);
    }

    public static double monthlyTds(double basePay, double hra, double specialAllowance, double bonus, double lossOfPay) {
        return (double) estimateMonthlyTds(basePay, hra, specialAllowance, bonus, lossOfPay).get("monthlyTds");
    }
}
