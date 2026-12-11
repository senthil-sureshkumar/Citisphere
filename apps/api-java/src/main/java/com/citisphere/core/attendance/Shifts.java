package com.citisphere.core.attendance;

import java.time.Instant;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Working-time rules. Late/early/overtime are derived on read so changing a shift never rewrites history. */
public final class Shifts {

    public record Window(int startMinute, int endMinute, int graceMinutes) {
    }

    private static final int MINUTES_PER_DAY = 24 * 60;
    private static final Pattern CLOCK = Pattern.compile("^([01]\\d|2[0-3]):([0-5]\\d)$");

    private Shifts() {
    }

    public static Integer parseClock(String value) {
        Matcher m = value == null ? null : CLOCK.matcher(value);
        return m != null && m.matches() ? Integer.parseInt(m.group(1)) * 60 + Integer.parseInt(m.group(2)) : null;
    }

    public static String formatClock(int minute) {
        return String.format("%02d:%02d", minute / 60, minute % 60);
    }

    public static String problem(Window w) {
        if (w.startMinute < 0 || w.startMinute >= MINUTES_PER_DAY) return "The shift start must be a time of day";
        if (w.endMinute <= 0 || w.endMinute >= MINUTES_PER_DAY) return "The shift end must be a time of day";
        if (w.endMinute <= w.startMinute) return "The shift must end later than it starts on the same day";
        if (w.graceMinutes < 0 || w.graceMinutes > 120) return "The grace period must be between 0 and 120 minutes";
        return null;
    }

    public static int localMinuteOfDay(Instant instant, String timeZone) {
        ZonedDateTime z = instant.atZone(ZoneId.of(timeZone));
        return z.getHour() * 60 + z.getMinute();
    }

    /** Returns null when there is no shift. */
    public static Map<String, Object> metrics(Instant checkIn, Instant checkOut, Window shift, String timeZone) {
        if (shift == null) return null;
        int checkInMinute = localMinuteOfDay(checkIn, timeZone);
        int late = checkInMinute > shift.startMinute + shift.graceMinutes ? checkInMinute - shift.startMinute : 0;
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("lateMinutes", late);
        if (checkOut == null) {
            m.put("earlyLeaveMinutes", 0);
            m.put("overtimeMinutes", 0);
            m.put("workedMinutes", null);
            return m;
        }
        int worked = (int) Math.max(0, Math.round((checkOut.toEpochMilli() - checkIn.toEpochMilli()) / 60000.0));
        int checkOutMinute = checkInMinute + worked;
        m.put("earlyLeaveMinutes", Math.max(0, shift.endMinute - checkOutMinute));
        m.put("overtimeMinutes", Math.max(0, checkOutMinute - shift.endMinute));
        m.put("workedMinutes", worked);
        return m;
    }

    /** Rounds to about 100 m. */
    public static double roundCoordinate(double value) {
        return Math.round(value * 1000) / 1000.0;
    }
}
