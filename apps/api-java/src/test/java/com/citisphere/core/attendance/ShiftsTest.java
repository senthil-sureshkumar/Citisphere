package com.citisphere.core.attendance;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Instant;
import java.util.Map;
import org.junit.jupiter.api.Test;

class ShiftsTest {

    private static final String IST = "Asia/Kolkata";
    private static final Shifts.Window SHIFT = new Shifts.Window(9 * 60 + 30, 18 * 60, 10);

    // 2026-11-30 is a Monday. 04:00 UTC is 09:30 in Kolkata.
    private static Instant at(String hhmmUtc) {
        return Instant.parse("2026-11-30T" + hhmmUtc + ":00.000Z");
    }

    @Test
    void parsesAndPrintsClockTimes() {
        assertEquals(570, Shifts.parseClock("09:30"));
        assertNull(Shifts.parseClock("24:00"));
        assertNull(Shifts.parseClock("9:30"));
        assertEquals("18:00", Shifts.formatClock(1080));
    }

    @Test
    void rejectsImpossibleShifts() {
        assertNull(Shifts.problem(SHIFT));
        assertTrue(Shifts.problem(new Shifts.Window(SHIFT.startMinute(), SHIFT.startMinute(), 10)).contains("later"));
        assertTrue(Shifts.problem(new Shifts.Window(-1, SHIFT.endMinute(), 10)).contains("start"));
        assertTrue(Shifts.problem(new Shifts.Window(SHIFT.startMinute(), SHIFT.endMinute(), 500)).contains("grace"));
    }

    @Test
    void isOnTimeWithinGraceAndLateAfterIt() {
        // 04:05 UTC = 09:35 IST: inside the 10 minute grace.
        assertEquals(0, Shifts.metrics(at("04:05"), null, SHIFT, IST).get("lateMinutes"));
        // 04:25 UTC = 09:55 IST: 25 minutes after the start, counted from the start.
        assertEquals(25, Shifts.metrics(at("04:25"), null, SHIFT, IST).get("lateMinutes"));
    }

    @Test
    void measuresEarlyLeaveAndOvertimeAgainstShiftEnd() {
        Map<String, Object> early = Shifts.metrics(at("04:00"), at("11:30"), SHIFT, IST);
        assertEquals(60, early.get("earlyLeaveMinutes"));
        assertEquals(0, early.get("overtimeMinutes"));
        assertEquals(450, early.get("workedMinutes"));
        Map<String, Object> overtime = Shifts.metrics(at("04:00"), at("13:45"), SHIFT, IST);
        assertEquals(0, overtime.get("earlyLeaveMinutes"));
        assertEquals(75, overtime.get("overtimeMinutes"));
    }

    @Test
    void countsCheckOutAfterLocalMidnightAsOvertime() {
        Instant lateNight = Instant.parse("2026-12-01T19:00:00.000Z"); // 00:30 IST the next day
        int overtime = (int) Shifts.metrics(at("04:00"), lateNight, SHIFT, IST).get("overtimeMinutes");
        assertTrue(overtime > 300);
    }

    @Test
    void returnsNothingWithoutAShiftAndRoundsLocations() {
        assertNull(Shifts.metrics(at("04:00"), null, null, IST));
        assertEquals(13.083, Shifts.roundCoordinate(13.082680123));
    }
}
