package com.citisphere.core.payroll;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.Map;
import org.junit.jupiter.api.Test;

class StatutoryTest {

    private static double num(Map<String, Object> m, String key) {
        return ((Number) m.get(key)).doubleValue();
    }

    @Test
    void chargesNothingUpTo12LakhTaxable() {
        Map<String, Object> a = Statutory.estimateIncomeTax(1_000_000);
        assertEquals(925_000, num(a, "taxableIncome"), 0.01);
        assertEquals(0, num(a, "annualTax"), 0.01);
        assertEquals(0, num(a, "monthlyTds"), 0.01);
        assertEquals(0, num(Statutory.estimateIncomeTax(1_275_000), "annualTax"), 0.01);
    }

    @Test
    void appliesSlabsStandardDeductionAndCessAt15Lakh() {
        assertEquals(93_750, Statutory.slabTax(1_425_000), 0.01);
        Map<String, Object> e = Statutory.estimateIncomeTax(1_500_000);
        assertEquals(1_425_000, num(e, "taxableIncome"), 0.01);
        assertEquals(93_750, num(e, "taxBeforeRebate"), 0.01);
        assertEquals(0, num(e, "rebate"), 0.01);
        assertEquals(3_750, num(e, "cess"), 0.01);
        assertEquals(97_500, num(e, "annualTax"), 0.01);
        assertEquals(8_125, num(e, "monthlyTds"), 0.01);
    }

    @Test
    void givesMarginalReliefJustAboveTheRebateLimit() {
        Map<String, Object> e = Statutory.estimateIncomeTax(1_285_000);
        assertEquals(1_210_000, num(e, "taxableIncome"), 0.01);
        assertEquals(10_400, num(e, "annualTax"), 0.01);
    }

    @Test
    void usesTheTopSlabAbove24Lakh() {
        assertEquals(20_000 + 40_000 + 60_000 + 80_000 + 100_000 + 180_000, Statutory.slabTax(3_000_000), 0.01);
    }

    @Test
    void neverReturnsNegativeAmounts() {
        assertEquals(0, num(Statutory.estimateIncomeTax(0), "annualTax"), 0.01);
        assertEquals(0, num(Statutory.estimateIncomeTax(-5), "annualTax"), 0.01);
    }

    @Test
    void projectsAMonthIntoAYearCountingBonusOnceAndLossOfPayAsLowerPay() {
        Map<String, Object> plain = Statutory.estimateMonthlyTds(100_000, 20_000, 30_000, 0, 0);
        assertEquals(1_800_000, num(plain, "annualGross"), 0.01);
        Map<String, Object> withBonus = Statutory.estimateMonthlyTds(100_000, 20_000, 30_000, 100_000, 0);
        assertEquals(1_900_000, num(withBonus, "annualGross"), 0.01);
        Map<String, Object> lossOfPay = Statutory.estimateMonthlyTds(100_000, 20_000, 30_000, 0, 10_000);
        assertEquals(1_680_000, num(lossOfPay, "annualGross"), 0.01);
        assertTrue(num(withBonus, "monthlyTds") > num(plain, "monthlyTds"));
    }
}
