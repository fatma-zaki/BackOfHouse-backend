import { z } from 'zod';

export const DAY_MS = 86_400_000;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export type Tone = 'OK' | 'WARN' | 'BAD' | 'NEUTRAL';
export type Granularity = 'DAY' | 'WEEK' | 'MONTH';

/** contracts/admin `Kpi`. */
export interface KpiView {
  key: string;
  value: number;
  display: string;
  delta: { value: number; display: string; tone: Tone } | null;
}

/** contracts/admin `Series`. */
export interface SeriesView {
  key: string;
  granularity: Granularity;
  points: { t: string; v: number }[];
  summary: string;
}

/** contracts/admin `Breakdown`. Labels are stable keys or names; the client words keys. */
export interface BreakdownView {
  key: string;
  items: { label: string; value: number }[];
  summary: string;
}

/** `from` / `to` query (Riyadh days, inclusive, at most a year). */
export const rangeSchema = z
  .object({
    from: z.string().regex(DAY, 'must be YYYY-MM-DD').optional(),
    to: z.string().regex(DAY, 'must be YYYY-MM-DD').optional(),
  })
  .refine((q) => !q.from || !q.to || q.from <= q.to, { message: 'must not be after to', path: ['from'] })
  .refine((q) => !q.from || !q.to || Date.parse(q.to) - Date.parse(q.from) <= 366 * DAY_MS, {
    message: 'the range is at most a year',
    path: ['from'],
  });

export interface Period {
  from: string;
  to: string;
  /** Start of `from` in Riyadh, as an instant. */
  start: Date;
  /** Start of the day after `to`. */
  end: Date;
  /** The previous period of the same length ends at `start`. */
  prevStart: Date;
}

/** The period asked for; by default the 30 days ending today (Riyadh). */
export function resolvePeriod(query: { from?: string; to?: string }, today: string): Period {
  const to = query.to ?? (query.from && query.from > today ? query.from : today);
  const from = query.from ?? daysBefore(to, 29);
  const start = new Date(`${from}T00:00:00+03:00`);
  const end = new Date(new Date(`${to}T00:00:00+03:00`).getTime() + DAY_MS);
  const prevStart = new Date(start.getTime() - (end.getTime() - start.getTime()));
  return { from, to, start, end, prevStart };
}

export function daysBefore(day: string, days: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) - days * DAY_MS).toISOString().slice(0, 10);
}

/** Every day from `from` to `to`, inclusive. */
export function dayList(from: string, to: string): string[] {
  const days: string[] = [];
  for (let d = from; d <= to; d = daysBefore(d, -1)) days.push(d);
  return days;
}

/** The Sunday that starts `day`'s Saudi week. */
export function weekStartOf(day: string): string {
  return daysBefore(day, new Date(`${day}T00:00:00Z`).getUTCDay());
}

/** The bucket a day belongs to. */
export function bucketOf(day: string, granularity: Granularity): string {
  if (granularity === 'WEEK') return weekStartOf(day);
  if (granularity === 'MONTH') return `${day.slice(0, 7)}-01`;
  return day;
}

/** Every bucket start in the period, in order (empty buckets included). */
export function buckets(from: string, to: string, granularity: Granularity): string[] {
  return [...new Set(dayList(from, to).map((day) => bucketOf(day, granularity)))];
}

export function kpi(key: string, value: number, delta: KpiView['delta'], display = formatNumber(value)): KpiView {
  return { key, value, display, delta };
}

/** Change against the previous period of the same length, in percent. */
export function change(current: number, previous: number, lowerIsBetter = false): KpiView['delta'] {
  if (previous === 0) {
    return { value: current === 0 ? 0 : 100, display: current === 0 ? '0%' : 'new', tone: 'NEUTRAL' };
  }
  const pct = Math.round(((current - previous) / previous) * 100);
  const better = lowerIsBetter ? pct < 0 : pct > 0;
  const tone: Tone = pct === 0 ? 'NEUTRAL' : better ? 'OK' : 'WARN';
  return { value: pct, display: `${pct > 0 ? '+' : ''}${pct}%`, tone };
}

/** Change of a ratio or rate in points (e.g. 71% → 68% is −3 pts; 12.4 → 14.2 is +1.8). */
export function changeInPoints(current: number, previous: number | null, unit: 'pts' | '' = ''): KpiView['delta'] {
  if (previous === null) return null;
  const diff = Math.round((current - previous) * 10) / 10;
  const tone: Tone = diff === 0 ? 'NEUTRAL' : diff > 0 ? 'OK' : 'WARN';
  return { value: diff, display: `${diff > 0 ? '+' : ''}${diff}${unit ? ` ${unit}` : ''}`, tone };
}

export function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function formatNumber(value: number): string {
  return Number.isInteger(value)
    ? value.toLocaleString('en-US')
    : value.toLocaleString('en-US', { maximumFractionDigits: 1 });
}

/** Top `n` items by value, the rest summed as `OTHER`. */
export function topWithOther(items: { label: string; value: number }[], n: number): { label: string; value: number }[] {
  const sorted = [...items].sort((a, b) => b.value - a.value || a.label.localeCompare(b.label));
  const top = sorted.slice(0, n);
  const rest = sorted.slice(n).reduce((sum, item) => sum + item.value, 0);
  return rest > 0 ? [...top, { label: 'OTHER', value: rest }] : top;
}

/** "Up from 6,940 to 9,812 over 12 weeks." style summary of a series. */
export function seriesSummary(points: { v: number }[], granularity: Granularity, noun: string): string {
  if (points.length === 0) return `No ${noun} in this range.`;
  const first = points[0].v;
  const last = points[points.length - 1].v;
  const unit = { DAY: 'day', WEEK: 'week', MONTH: 'month' }[granularity];
  const span = `${points.length} ${unit}${points.length === 1 ? '' : 's'}`;
  if (points.length === 1) return `${formatNumber(last)} ${noun} in 1 ${unit}.`;
  if (last === first) return `Steady at ${formatNumber(last)} ${noun} over ${span}.`;
  return `${last > first ? 'Up' : 'Down'} from ${formatNumber(first)} to ${formatNumber(last)} ${noun} over ${span}.`;
}
