import {
  buckets,
  change,
  changeInPoints,
  median,
  resolvePeriod,
  seriesSummary,
  topWithOther,
  weekStartOf,
} from './metrics';
import { exportRequestSchema, personalColumnsAsked, resolveColumns } from './report-datasets';

describe('metrics helpers', () => {
  it('resolves the default 30-day period and the previous one', () => {
    const p = resolvePeriod({}, '2026-10-29');
    expect([p.from, p.to]).toEqual(['2026-09-30', '2026-10-29']);
    expect(p.start.toISOString()).toBe('2026-09-29T21:00:00.000Z');
    expect(p.end.getTime() - p.start.getTime()).toBe(p.start.getTime() - p.prevStart.getTime());
  });

  it('buckets days into Sunday weeks and months', () => {
    expect(weekStartOf('2026-10-01')).toBe('2026-09-27');
    expect(buckets('2026-10-01', '2026-10-12', 'WEEK')).toEqual(['2026-09-27', '2026-10-04', '2026-10-11']);
    expect(buckets('2026-09-30', '2026-10-01', 'MONTH')).toEqual(['2026-09-01', '2026-10-01']);
  });

  it('compares with the previous period', () => {
    expect(change(12, 10)).toEqual({ value: 20, display: '+20%', tone: 'OK' });
    expect(change(8, 10, true)).toEqual({ value: -20, display: '-20%', tone: 'OK' });
    expect(change(5, 0)).toEqual({ value: 100, display: 'new', tone: 'NEUTRAL' });
    expect(changeInPoints(68, 71, 'pts')).toEqual({ value: -3, display: '-3 pts', tone: 'WARN' });
    expect(changeInPoints(1, null)).toBeNull();
  });

  it('takes medians, tops and summaries', () => {
    expect(median([30, 10])).toBe(20);
    expect(median([5, 1, 3])).toBe(3);
    expect(median([])).toBeNull();
    expect(
      topWithOther(
        [
          { label: 'b', value: 2 },
          { label: 'a', value: 5 },
          { label: 'c', value: 1 },
          { label: 'd', value: 1 },
        ],
        2,
      ),
    ).toEqual([
      { label: 'a', value: 5 },
      { label: 'b', value: 2 },
      { label: 'OTHER', value: 2 },
    ]);
    expect(seriesSummary([{ v: 6940 }, { v: 9812 }], 'WEEK', 'active members')).toBe(
      'Up from 6,940 to 9,812 active members over 2 weeks.',
    );
  });
});

describe('export requests', () => {
  it('checks formats and columns per dataset', () => {
    expect(exportRequestSchema.safeParse({ dataset: 'USERS', format: 'PDF' }).success).toBe(false);
    expect(exportRequestSchema.safeParse({ dataset: 'USERS', format: 'CSV', columns: ['nope'] }).success).toBe(false);
    // The overview PDF waits for a PDF engine; its KPIs export as a table.
    expect(exportRequestSchema.safeParse({ dataset: 'OVERVIEW', format: 'PDF' }).success).toBe(false);
    expect(exportRequestSchema.safeParse({ dataset: 'OVERVIEW', format: 'CSV' }).success).toBe(true);
  });

  it('defaults to the columns the caller may see, and names asked personal data', () => {
    const request = exportRequestSchema.parse({ dataset: 'APPLICATIONS', format: 'CSV' });
    expect(resolveColumns(request, false)).not.toContain('applicant_email');
    expect(resolveColumns(request, true)).toContain('applicant_email');
    expect(personalColumnsAsked(request)).toEqual([]);
    const named = exportRequestSchema.parse({ dataset: 'USERS', format: 'CSV', columns: ['email', 'city', 'phone'] });
    expect(personalColumnsAsked(named)).toEqual(['email', 'phone']);
  });
});
