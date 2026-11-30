import { attendanceMetrics, formatClock, parseClock, roundCoordinate, shiftProblem } from './shifts';

const IST = 'Asia/Kolkata';
const shift = { startMinute: 9 * 60 + 30, endMinute: 18 * 60, graceMinutes: 10 };
// 2026-11-30 is a Monday. 03:30 UTC is 09:00 in Kolkata.
const at = (hhmmUtc: string) => new Date(`2026-11-30T${hhmmUtc}:00.000Z`);

describe('shift working-time rules', () => {
  it('parses and prints clock times', () => {
    expect(parseClock('09:30')).toBe(570);
    expect(parseClock('24:00')).toBeNull();
    expect(parseClock('9:30')).toBeNull();
    expect(formatClock(1080)).toBe('18:00');
  });

  it('rejects impossible shifts', () => {
    expect(shiftProblem(shift)).toBeNull();
    expect(shiftProblem({ ...shift, endMinute: shift.startMinute })).toMatch(/later/);
    expect(shiftProblem({ ...shift, startMinute: -1 })).toMatch(/start/);
    expect(shiftProblem({ ...shift, graceMinutes: 500 })).toMatch(/grace/);
  });

  it('is on time within the grace period and late after it', () => {
    // 04:05 UTC is 09:35 IST, five minutes after the 09:30 start and inside the 10 minute grace.
    expect(attendanceMetrics({ checkInAt: at('04:05'), checkOutAt: null }, shift, IST)?.lateMinutes).toBe(0);
    // 04:25 UTC is 09:55 IST: 25 minutes after the start, counted from the start.
    expect(attendanceMetrics({ checkInAt: at('04:25'), checkOutAt: null }, shift, IST)?.lateMinutes).toBe(25);
  });

  it('measures early leave and overtime against the shift end', () => {
    // In 09:30 IST (04:00 UTC), out 17:00 IST (11:30 UTC): one hour early.
    expect(attendanceMetrics({ checkInAt: at('04:00'), checkOutAt: at('11:30') }, shift, IST)).toMatchObject({
      earlyLeaveMinutes: 60,
      overtimeMinutes: 0,
      workedMinutes: 450,
    });
    // Out 19:15 IST (13:45 UTC): 75 minutes of overtime.
    expect(attendanceMetrics({ checkInAt: at('04:00'), checkOutAt: at('13:45') }, shift, IST)).toMatchObject({
      earlyLeaveMinutes: 0,
      overtimeMinutes: 75,
    });
  });

  it('counts a check-out after local midnight as overtime', () => {
    const lateNight = new Date('2026-12-01T19:00:00.000Z'); // 00:30 IST the next day
    const result = attendanceMetrics({ checkInAt: at('04:00'), checkOutAt: lateNight }, shift, IST);
    expect(result?.overtimeMinutes).toBeGreaterThan(300);
  });

  it('returns nothing without a shift and rounds locations to about 100 m', () => {
    expect(attendanceMetrics({ checkInAt: at('04:00'), checkOutAt: null }, null, IST)).toBeNull();
    expect(roundCoordinate(13.082680123)).toBe(13.083);
  });
});
