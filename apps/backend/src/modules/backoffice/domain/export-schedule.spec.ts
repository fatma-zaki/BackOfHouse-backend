import { nextRunAfter, runPeriod, scheduleSchema } from './export-schedule';

const at = (iso: string) => new Date(iso);

describe('export schedules', () => {
  it('runs daily at the Riyadh time, the same day when it is still ahead', () => {
    const daily = scheduleSchema.parse({ frequency: 'DAILY', time: '08:00' });
    // 07:00 Riyadh on Oct 29 → 08:00 the same day (05:00Z).
    expect(nextRunAfter(daily, at('2026-10-29T04:00:00Z'))?.toISOString()).toBe('2026-10-29T05:00:00.000Z');
    expect(nextRunAfter(daily, at('2026-10-29T05:00:00Z'))?.toISOString()).toBe('2026-10-30T05:00:00.000Z');
  });

  it('runs weekly on the chosen day and monthly on the chosen date', () => {
    const weekly = scheduleSchema.parse({ frequency: 'WEEKLY', day_of_week: 0, time: '09:30' });
    // Thursday Oct 29 → Sunday Nov 1, 09:30 Riyadh.
    expect(nextRunAfter(weekly, at('2026-10-29T08:00:00Z'))?.toISOString()).toBe('2026-11-01T06:30:00.000Z');
    const monthly = scheduleSchema.parse({ frequency: 'MONTHLY', day_of_month: 1, time: '00:15' });
    // 00:15 Riyadh on Nov 1 is still Oct 31 in UTC.
    expect(nextRunAfter(monthly, at('2026-10-29T08:00:00Z'))?.toISOString()).toBe('2026-10-31T21:15:00.000Z');
    expect(
      nextRunAfter(scheduleSchema.parse({ frequency: 'AFTER_EACH_EVENT' }), at('2026-10-29T08:00:00Z')),
    ).toBeNull();
  });

  it('needs the day for weekly and monthly schedules', () => {
    expect(scheduleSchema.safeParse({ frequency: 'WEEKLY', time: '08:00' }).success).toBe(false);
    expect(scheduleSchema.safeParse({ frequency: 'MONTHLY', day_of_month: 31 }).success).toBe(false);
    expect(scheduleSchema.safeParse({ frequency: 'DAILY', time: '24:00' }).success).toBe(false);
    // A day given for another frequency is dropped.
    expect(scheduleSchema.parse({ frequency: 'DAILY', day_of_week: 3 }).dayOfWeek).toBeNull();
  });

  it('covers yesterday, the last 7 days, or last month', () => {
    const run = at('2026-11-01T05:00:00Z');
    expect(runPeriod('DAILY', run)).toEqual({ from: '2026-10-31', to: '2026-10-31' });
    expect(runPeriod('WEEKLY', run)).toEqual({ from: '2026-10-25', to: '2026-10-31' });
    expect(runPeriod('MONTHLY', run)).toEqual({ from: '2026-10-01', to: '2026-10-31' });
    expect(runPeriod('AFTER_EACH_EVENT', run)).toBeNull();
  });
});
