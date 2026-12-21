import { z } from 'zod';

/** contracts/admin `AudienceRules.rules[].field`. */
export const AUDIENCE_FIELDS = [
  'CITY',
  'ACCOUNT_TYPE',
  'INTERESTS',
  'IS_STUDENT',
  'VERIFIED',
  'POINTS_GTE',
  'JOINED_AFTER',
  'COMPANY_VERIFIED',
  'FOLLOWS_COMPANY',
] as const;
export type AudienceField = (typeof AUDIENCE_FIELDS)[number];

export const AUDIENCE_OPS = ['IS', 'IS_NOT', 'ANY_OF', 'GTE', 'LTE'] as const;
export type AudienceOp = (typeof AUDIENCE_OPS)[number];

export const PROFILE_INTERESTS = [
  'TECH_INNOVATION',
  'MARKETING',
  'DESIGN',
  'BUSINESS',
  'NETWORKING',
  'PRODUCTION',
] as const;

/** A rule after checking: the value has the shape its field needs. */
export type AudienceRule =
  | { field: 'CITY'; op: 'IS' | 'IS_NOT' | 'ANY_OF'; value: string[] }
  | { field: 'ACCOUNT_TYPE'; op: 'IS' | 'IS_NOT'; value: 'INDIVIDUAL' | 'COMPANY' }
  | { field: 'INTERESTS'; op: 'IS' | 'IS_NOT' | 'ANY_OF'; value: (typeof PROFILE_INTERESTS)[number][] }
  | { field: 'IS_STUDENT' | 'VERIFIED' | 'COMPANY_VERIFIED'; op: 'IS'; value: boolean }
  | { field: 'POINTS_GTE'; op: 'GTE' | 'LTE'; value: number }
  | { field: 'JOINED_AFTER'; op: 'GTE' | 'LTE'; value: string }
  | { field: 'FOLLOWS_COMPANY'; op: 'IS' | 'IS_NOT' | 'ANY_OF'; value: string[] };

export interface Audience {
  match: 'ALL' | 'ANY';
  rules: AudienceRule[];
}

export const MAX_AUDIENCE_RULES = 10;

/** Which operators each field accepts. */
export const FIELD_OPS: Record<AudienceField, readonly AudienceOp[]> = {
  CITY: ['IS', 'IS_NOT', 'ANY_OF'],
  ACCOUNT_TYPE: ['IS', 'IS_NOT'],
  INTERESTS: ['IS', 'IS_NOT', 'ANY_OF'],
  IS_STUDENT: ['IS'],
  VERIFIED: ['IS'],
  POINTS_GTE: ['GTE', 'LTE'],
  JOINED_AFTER: ['GTE', 'LTE'],
  COMPANY_VERIFIED: ['IS'],
  FOLLOWS_COMPANY: ['IS', 'IS_NOT', 'ANY_OF'],
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** A single value or a list, as a list (IS takes one, ANY_OF several). */
function listOf(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [value];
}

/** Why the value does not fit the field, or null. Returns the normalised value through `out`. */
function checkValue(field: AudienceField, op: AudienceOp, value: unknown): { error: string } | { value: unknown } {
  switch (field) {
    case 'CITY': {
      const cities = listOf(value);
      if (op !== 'ANY_OF' && cities.length !== 1) return { error: 'must be one city' };
      if (cities.length === 0 || cities.length > 50) return { error: 'must list 1 to 50 cities' };
      if (!cities.every((c) => typeof c === 'string' && c.trim().length > 0 && c.trim().length <= 100)) {
        return { error: 'must be city names' };
      }
      return { value: cities.map((c) => (c as string).trim()) };
    }
    case 'ACCOUNT_TYPE':
      return value === 'INDIVIDUAL' || value === 'COMPANY' ? { value } : { error: 'must be INDIVIDUAL or COMPANY' };
    case 'INTERESTS': {
      const interests = listOf(value);
      if (op !== 'ANY_OF' && interests.length !== 1) return { error: 'must be one interest' };
      if (interests.length === 0 || !interests.every((i) => (PROFILE_INTERESTS as readonly unknown[]).includes(i))) {
        return { error: `must be among ${PROFILE_INTERESTS.join(', ')}` };
      }
      return { value: [...new Set(interests)] };
    }
    case 'IS_STUDENT':
    case 'VERIFIED':
    case 'COMPANY_VERIFIED':
      return typeof value === 'boolean' ? { value } : { error: 'must be true or false' };
    case 'POINTS_GTE':
      return Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 10_000_000
        ? { value }
        : { error: 'must be a whole number of points' };
    case 'JOINED_AFTER':
      return typeof value === 'string' && DAY.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`))
        ? { value }
        : { error: 'must be a date (YYYY-MM-DD)' };
    case 'FOLLOWS_COMPANY': {
      const ids = listOf(value);
      if (op !== 'ANY_OF' && ids.length !== 1) return { error: 'must be one company id' };
      if (ids.length === 0 || ids.length > 50 || !ids.every((id) => typeof id === 'string' && UUID.test(id))) {
        return { error: 'must be 1 to 50 company ids' };
      }
      return { value: [...new Set(ids as string[])] };
    }
  }
}

const rawRule = z.object({
  field: z.enum(AUDIENCE_FIELDS, { error: `must be one of ${AUDIENCE_FIELDS.join(', ')}` }),
  op: z.enum(AUDIENCE_OPS, { error: `must be one of ${AUDIENCE_OPS.join(', ')}` }),
  value: z.unknown(),
});

/**
 * contracts/admin `AudienceRules`, checked field by field: each field takes only some
 * operators and a value of its own shape. No rules means every active member.
 */
export const audienceSchema = z
  .object({
    match: z.enum(['ALL', 'ANY']).default('ALL'),
    rules: z.array(rawRule).max(MAX_AUDIENCE_RULES, `must have at most ${MAX_AUDIENCE_RULES} rules`),
  })
  .strict()
  .transform((input, ctx): Audience => {
    const rules: AudienceRule[] = [];
    input.rules.forEach((rule, index) => {
      if (!FIELD_OPS[rule.field].includes(rule.op)) {
        ctx.addIssue({
          code: 'custom',
          path: ['rules', index, 'op'],
          message: `must be one of ${FIELD_OPS[rule.field].join(', ')} for ${rule.field}`,
        });
        return;
      }
      const checked = checkValue(rule.field, rule.op, rule.value);
      if ('error' in checked) {
        ctx.addIssue({ code: 'custom', path: ['rules', index, 'value'], message: checked.error });
        return;
      }
      rules.push({ field: rule.field, op: rule.op, value: checked.value } as AudienceRule);
    });
    return { match: input.match, rules };
  });
