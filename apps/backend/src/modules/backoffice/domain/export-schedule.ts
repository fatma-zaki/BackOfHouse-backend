import { z } from 'zod';
import { daysBefore } from './metrics';

export const EXPORT_FREQUENCIES = ['DAILY', 'WEEKLY', 'MONTHLY', 'AFTER_EACH_EVENT'] as const;
export type ExportFrequency = (typeof EXPORT_FREQUENCIES)[number];

export interface ExportSchedule {
  frequency: ExportFrequency;
  /** 0 = Sunday … 6 = Saturday (WEEKLY only). */
  dayOfWeek: number | null;
  /** 1–28 (MONTHLY only), so every month has the day. */
  dayOfMonth: number | null;
  /** HH:mm, Asia/Riyadh. */
  time: string;
}

const RIYADH_OFFSET_MS = 3 * 3600_000;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** contracts/admin `ScheduledExport.schedule`, with the day each frequency needs. */
export const scheduleSchema = z
  .object({
    frequency: z.enum(EXPORT_FREQUENCIES, { error: `must be one of ${EXPORT_FREQUENCIES.join(', ')}` }),
    day_of_week: z.number().int().min(0).max(6).nullable().optional(),
    day_of_month: z.number().int().min(1).max(28, 'must be 1 to 28, so every month has it').nullable().optional(),
    time: z.string().regex(TIME, 'must be HH:mm (Asia/Riyadh)').default('08:00'),
  })
  .strict()
  .superRefine((s, ctx) => {
    if (s.frequency === 'WEEKLY' && (s.day_of_week === undefined || s.day_of_week === null)) {
      ctx.addIssue({ code: 'custom', path: ['day_of_week'], message: 'is required for WEEKLY' });
    }
    if (s.frequency === 'MONTHLY' && (s.day_of_month === undefined || s.day_of_month === null)) {
      ctx.addIssue({ code: 'custom', path: ['day_of_month'], message: 'is required for MONTHLY' });
    }
  })
  .transform(
    (s): ExportSchedule => ({
      frequency: s.frequency,
      dayOfWeek: s.frequency === 'WEEKLY' ? (s.day_of_week ?? null) : null,
      dayOfMonth: s.frequency === 'MONTHLY' ? (s.day_of_month ?? null) : null,
      time: s.time,
    }),
  );

/** `YYYY-MM-DD` + `HH:mm` in Riyadh as an instant. */
function riyadhInstant(day: string, time: string): Date {
  return new Date(Date.parse(`${day}T${time}:00Z`) - RIYADH_OFFSET_MS);
}

function riyadhDayOf(at: Date): string {
  return new Date(at.getTime() + RIYADH_OFFSET_MS).toISOString().slice(0, 10);
}

/**
 * The first run strictly after `after`. AFTER_EACH_EVENT has no clock time: it runs when an
 * event completes, so it returns null.
 */
export function nextRunAfter(schedule: ExportSchedule, after: Date): Date | null {
  if (schedule.frequency === 'AFTER_EACH_EVENT') return null;
  // Look at most a little over a month ahead, day by day: simple and exact.
  let day = riyadhDayOf(after);
  for (let i = 0; i < 40; i += 1, day = daysBefore(day, -1)) {
    const date = new Date(`${day}T00:00:00Z`);
    if (schedule.frequency === 'WEEKLY' && date.getUTCDay() !== schedule.dayOfWeek) continue;
    if (schedule.frequency === 'MONTHLY' && date.getUTCDate() !== schedule.dayOfMonth) continue;
    const at = riyadhInstant(day, schedule.time);
    if (at.getTime() > after.getTime()) return at;
  }
  throw new Error('No run found within 40 days');
}

/**
 * The Riyadh days a run at `runAt` covers: yesterday (DAILY), the 7 days before the run day
 * (WEEKLY), or the previous calendar month (MONTHLY).
 */
export function runPeriod(frequency: ExportFrequency, runAt: Date): { from: string; to: string } | null {
  const today = riyadhDayOf(runAt);
  const yesterday = daysBefore(today, 1);
  switch (frequency) {
    case 'DAILY':
      return { from: yesterday, to: yesterday };
    case 'WEEKLY':
      return { from: daysBefore(today, 7), to: yesterday };
    case 'MONTHLY': {
      const firstOfThisMonth = `${today.slice(0, 7)}-01`;
      const lastOfPrevious = daysBefore(firstOfThisMonth, 1);
      return { from: `${lastOfPrevious.slice(0, 7)}-01`, to: lastOfPrevious };
    }
    case 'AFTER_EACH_EVENT':
      return null;
  }
}
