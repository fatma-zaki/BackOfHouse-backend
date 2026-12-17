import { audienceSchema } from './audience';
import { batches, missingForSchedule, nextBroadcastStatus } from './broadcast-state';

const parse = (input: unknown) => audienceSchema.safeParse(input);

describe('audience rules', () => {
  it('accepts no rules (every active member) and defaults to ALL', () => {
    expect(parse({ rules: [] })).toEqual({ success: true, data: { match: 'ALL', rules: [] } });
  });

  it('normalises single values to lists where the field takes several', () => {
    const result = parse({
      match: 'ANY',
      rules: [
        { field: 'CITY', op: 'IS', value: ' Riyadh ' },
        { field: 'INTERESTS', op: 'ANY_OF', value: ['DESIGN', 'DESIGN', 'PRODUCTION'] },
        { field: 'POINTS_GTE', op: 'GTE', value: 500 },
        { field: 'JOINED_AFTER', op: 'GTE', value: '2026-11-01' },
        { field: 'COMPANY_VERIFIED', op: 'IS', value: false },
      ],
    });
    expect(result.success && result.data.rules).toEqual([
      { field: 'CITY', op: 'IS', value: ['Riyadh'] },
      { field: 'INTERESTS', op: 'ANY_OF', value: ['DESIGN', 'PRODUCTION'] },
      { field: 'POINTS_GTE', op: 'GTE', value: 500 },
      { field: 'JOINED_AFTER', op: 'GTE', value: '2026-11-01' },
      { field: 'COMPANY_VERIFIED', op: 'IS', value: false },
    ]);
  });

  it.each([
    [{ field: 'IS_STUDENT', op: 'GTE', value: true }, 'op'],
    [{ field: 'ACCOUNT_TYPE', op: 'IS', value: 'STAFF' }, 'value'],
    [{ field: 'CITY', op: 'IS', value: ['Riyadh', 'Jeddah'] }, 'value'],
    [{ field: 'POINTS_GTE', op: 'GTE', value: -1 }, 'value'],
    [{ field: 'JOINED_AFTER', op: 'GTE', value: 'yesterday' }, 'value'],
    [{ field: 'FOLLOWS_COMPANY', op: 'IS', value: 'not-a-uuid' }, 'value'],
    [{ field: 'INTERESTS', op: 'ANY_OF', value: ['COOKING'] }, 'value'],
  ])('refuses %j at %s', (rule, part) => {
    const result = parse({ rules: [rule] });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].path).toEqual(['rules', 0, part]);
  });

  it('refuses more than 10 rules', () => {
    const rules = Array.from({ length: 11 }, () => ({ field: 'VERIFIED', op: 'IS', value: true }));
    expect(parse({ rules }).success).toBe(false);
  });
});

describe('broadcast states', () => {
  it.each([
    ['DRAFT', 'schedule', 'SCHEDULED'],
    ['SCHEDULED', 'schedule', 'SCHEDULED'],
    ['SCHEDULED', 'cancel', 'CANCELLED'],
    ['SCHEDULED', 'dispatch', 'SENDING'],
    ['SENDING', 'finish', 'SENT'],
  ] as const)('%s + %s → %s', (from, action, to) => {
    expect(nextBroadcastStatus(from, action)).toBe(to);
  });

  it.each([
    ['DRAFT', 'cancel'],
    ['SENT', 'schedule'],
    ['SENDING', 'cancel'],
    ['CANCELLED', 'schedule'],
  ] as const)('refuses %s + %s', (from, action) => {
    expect(nextBroadcastStatus(from, action)).toBeNull();
  });

  it('needs both languages and a channel before scheduling', () => {
    expect(
      missingForSchedule({ title: { en: 'Hi', ar: '' }, body: { en: 'Body', ar: ' ' } }, []),
    ).toEqual({
      'title.ar': ['is required before scheduling'],
      'body.ar': ['is required before scheduling'],
      channels: ['must have at least one channel'],
    });
    expect(missingForSchedule({ title: { en: 'a', ar: 'ب' }, body: { en: 'c', ar: 'د' } }, ['PUSH'])).toEqual({});
  });

  it('splits recipients into batches', () => {
    expect(batches([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(batches([], 2)).toEqual([]);
  });
});
