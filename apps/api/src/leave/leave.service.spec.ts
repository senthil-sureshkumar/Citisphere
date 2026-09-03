import { weekdays } from './leave.service';

describe('leave workday calculation', () => {
  it('counts weekdays inclusively', () => {
    expect(weekdays(new Date('2026-08-31T00:00:00.000Z'), new Date('2026-09-04T00:00:00.000Z'))).toBe(5);
  });

  it('excludes Saturday and Sunday', () => {
    expect(weekdays(new Date('2026-09-04T00:00:00.000Z'), new Date('2026-09-07T00:00:00.000Z'))).toBe(2);
  });

  it('excludes configured company holidays', () => {
    const holidays = new Set(['2026-09-02']);
    expect(weekdays(new Date('2026-08-31T00:00:00.000Z'), new Date('2026-09-04T00:00:00.000Z'), holidays)).toBe(4);
  });
});
