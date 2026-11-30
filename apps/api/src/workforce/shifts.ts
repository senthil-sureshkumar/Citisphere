/**
 * Working-time rules for a shift. Times are minutes after local midnight in the organization's time zone, and a shift
 * does not cross midnight. Late, early-leave and overtime are derived when attendance is read, so changing a shift
 * never rewrites history and old entries need no backfill.
 */
export type ShiftWindow = { startMinute: number; endMinute: number; graceMinutes: number };

export type AttendanceMetrics = {
  /** Minutes after the shift start, counted only once the grace period has passed. */
  lateMinutes: number;
  /** Minutes the person left before the shift end. */
  earlyLeaveMinutes: number;
  /** Minutes worked after the shift end. */
  overtimeMinutes: number;
  /** Minutes between check-in and check-out; null while still checked in. */
  workedMinutes: number | null;
};

const MINUTES_PER_DAY = 24 * 60;

export function parseClock(value: string): number | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

export function formatClock(minute: number) {
  const hours = Math.floor(minute / 60);
  return `${String(hours).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
}

export function shiftProblem(window: ShiftWindow): string | null {
  const whole = (value: number) => Number.isInteger(value);
  if (!whole(window.startMinute) || window.startMinute < 0 || window.startMinute >= MINUTES_PER_DAY)
    return 'The shift start must be a time of day';
  if (!whole(window.endMinute) || window.endMinute <= 0 || window.endMinute >= MINUTES_PER_DAY)
    return 'The shift end must be a time of day';
  if (window.endMinute <= window.startMinute) return 'The shift must end later than it starts on the same day';
  if (!whole(window.graceMinutes) || window.graceMinutes < 0 || window.graceMinutes > 120)
    return 'The grace period must be between 0 and 120 minutes';
  return null;
}

/** Minutes after midnight on the local calendar day of `instant` in `timeZone`. */
export function localMinuteOfDay(instant: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(instant);
  const read = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0);
  return read('hour') * 60 + read('minute');
}

export function attendanceMetrics(
  entry: { checkInAt: Date; checkOutAt: Date | null },
  shift: ShiftWindow | null,
  timeZone: string,
): AttendanceMetrics | null {
  if (!shift) return null;
  const checkInMinute = localMinuteOfDay(entry.checkInAt, timeZone);
  const lateMinutes = checkInMinute > shift.startMinute + shift.graceMinutes ? checkInMinute - shift.startMinute : 0;
  if (!entry.checkOutAt) return { lateMinutes, earlyLeaveMinutes: 0, overtimeMinutes: 0, workedMinutes: null };
  const workedMinutes = Math.max(0, Math.round((entry.checkOutAt.getTime() - entry.checkInAt.getTime()) / 60_000));
  // Measured from the check-in's local day so a check-out after midnight still counts as overtime.
  const checkOutMinute = checkInMinute + workedMinutes;
  return {
    lateMinutes,
    earlyLeaveMinutes: Math.max(0, shift.endMinute - checkOutMinute),
    overtimeMinutes: Math.max(0, checkOutMinute - shift.endMinute),
    workedMinutes,
  };
}

/** Rounds a coordinate to about 100 m so a stored location shows the area, not the exact desk. */
export function roundCoordinate(value: number) {
  return Math.round(value * 1000) / 1000;
}
