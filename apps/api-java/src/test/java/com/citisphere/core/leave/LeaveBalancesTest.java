package com.citisphere.core.leave;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.List;
import org.junit.jupiter.api.Test;

class LeaveBalancesTest {
    @Test
    void opensOnlyThisYearAndNextYear() {
        assertEquals(List.of(2026, 2027), LeaveBalances.openYears(List.of(2025, 2026, 2027, 2028), 2026));
    }
}
