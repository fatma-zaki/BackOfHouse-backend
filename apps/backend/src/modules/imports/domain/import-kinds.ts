import { z } from 'zod';

export const IMPORT_KINDS = ['COMPANIES', 'EVENTS', 'USERS', 'ATTENDANCE'] as const;
export type ImportKind = (typeof IMPORT_KINDS)[number];

export const IMPORT_STATUSES = [
  'VALIDATING',
  'PREVIEW_READY',
  'PROCESSING',
  'DONE',
  'DONE_WITH_ERRORS',
  'FAILED',
  'CANCELLED',
] as const;
export type ImportStatus = (typeof IMPORT_STATUSES)[number];

export const COMPANY_TYPES = [
  'EVENT_ORGANIZER',
  'SUPPLIER',
  'VENUE',
  'PRODUCTION',
  'AGENCY',
  'SERVICE_PROVIDER',
  'OTHER',
] as const;
export const EVENT_TYPES = ['CONFERENCE', 'WORKSHOP', 'NETWORKING', 'EXPO', 'CONCERT', 'FESTIVAL', 'MEETUP'] as const;

/** Riyadh is UTC+3 all year. */
const RIYADH_OFFSET = '+03:00';

/** The columns of each kind's CSV: required first, then optional, as in the template. */
export const IMPORT_COLUMNS: Record<ImportKind, { required: readonly string[]; optional: readonly string[] }> = {
  COMPANIES: {
    required: ['name', 'company_type'],
    optional: ['city', 'specialization', 'description', 'website', 'contact_email', 'contact_phone', 'services'],
  },
  EVENTS: {
    required: ['title_en', 'starts_at', 'ends_at', 'venue', 'city'],
    optional: ['title_ar', 'description_en', 'description_ar', 'type', 'capacity', 'points_for_attendance'],
  },
  USERS: {
    required: ['full_name', 'email'],
    optional: ['phone', 'profile_status'],
  },
  ATTENDANCE: {
    required: [],
    optional: ['email', 'phone', 'attended_at'],
  },
};

/** One example row per kind, for the downloadable template. */
export const TEMPLATE_EXAMPLES: Record<ImportKind, Record<string, string>> = {
  COMPANIES: {
    name: 'Riyadh Stage Works',
    company_type: 'PRODUCTION',
    city: 'Riyadh',
    specialization: 'Stage and rigging',
    description: 'Stage building and rigging for concerts and conferences.',
    website: 'https://example.com',
    contact_email: 'hello@example.com',
    contact_phone: '+966500000000',
    services: 'Rigging; Stage building',
  },
  EVENTS: {
    title_en: 'Crew Meetup Riyadh',
    starts_at: '2027-01-20 18:00',
    ends_at: '2027-01-20 21:00',
    venue: 'Riyadh Front',
    city: 'Riyadh',
    title_ar: 'لقاء الطواقم في الرياض',
    description_en: 'An evening for stage, AV and hospitality crews.',
    description_ar: 'أمسية لطواقم المسرح والصوت والضيافة.',
    type: 'MEETUP',
    capacity: '200',
    points_for_attendance: '50',
  },
  USERS: {
    full_name: 'Sara Alqahtani',
    email: 'sara@example.com',
    phone: '+966500000001',
    profile_status: 'PROFESSIONAL',
  },
  ATTENDANCE: {
    email: 'sara@example.com',
    phone: '',
    attended_at: '2027-01-20 18:30',
  },
};

const optional = (max: number) => z.string().max(max, `must be at most ${max} characters`).optional();
const enumOf = <T extends readonly [string, ...string[]]>(values: T) =>
  z
    .string()
    .transform((value) =>
      value
        .trim()
        .toUpperCase()
        .replace(/[\s-]+/g, '_'),
    )
    .pipe(z.enum(values, { error: `must be one of ${values.join(', ')}` }));
const email = z
  .string()
  .transform((value) => value.trim().toLowerCase())
  .pipe(z.email('must be an email address').max(254));

/** Saudi mobiles may be written 05XXXXXXXX or 5XXXXXXXX; anything else must be E.164. */
export function normalizePhone(value: string): string | null {
  const compact = value.replace(/[\s()-]/g, '');
  if (/^05\d{8}$/.test(compact)) return `+966${compact.slice(1)}`;
  if (/^5\d{8}$/.test(compact)) return `+966${compact}`;
  if (/^00[1-9]\d{7,14}$/.test(compact)) return `+${compact.slice(2)}`;
  if (/^\+[1-9]\d{7,14}$/.test(compact)) return compact;
  return null;
}
const phone = z.string().transform((value, ctx) => {
  const normalized = normalizePhone(value);
  if (!normalized) {
    ctx.addIssue({ code: 'custom', message: 'must be a phone number like +966500000000' });
    return z.NEVER;
  }
  return normalized;
});

/** An ISO instant, or `YYYY-MM-DD HH:mm` (or a date alone) read as Riyadh time. */
export function parseInstant(value: string): Date | null {
  const text = value.trim();
  const local = /^(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}:\d{2})(?::(\d{2}))?)?$/.exec(text);
  const iso = local ? `${local[1]}T${local[2] ?? '00:00'}:${local[3] ?? '00'}${RIYADH_OFFSET}` : text;
  if (!local && !/[zZ]|[+-]\d{2}:?\d{2}$/.test(text)) return null;
  const at = new Date(iso);
  return Number.isNaN(at.getTime()) ? null : at;
}
const instant = z.string().transform((value, ctx) => {
  const at = parseInstant(value);
  if (!at) {
    ctx.addIssue({ code: 'custom', message: 'must be a date and time like 2027-01-20 18:00 (Riyadh)' });
    return z.NEVER;
  }
  return at.toISOString();
});
const wholeNumber = (min: number, max: number) =>
  z
    .string()
    .regex(/^\d+$/, 'must be a whole number')
    .transform(Number)
    .pipe(z.number().min(min, `must be at least ${min}`).max(max, `must be at most ${max}`));

/** Empty cells are left out, so optional columns may be blank. */
function present(values: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(values).filter(([, value]) => value !== ''));
}

const companyRow = z.object({
  name: z.string({ error: 'is required' }).min(1, 'is required').max(200, 'must be at most 200 characters'),
  company_type: enumOf(COMPANY_TYPES),
  city: optional(100),
  specialization: optional(200),
  description: optional(2000),
  website: z.url('must be a link starting with https://').max(500).optional(),
  contact_email: email.optional(),
  contact_phone: phone.optional(),
  services: z
    .string()
    .transform((value) =>
      value
        .split(/[;؛|]/)
        .map((item) => item.trim())
        .filter(Boolean),
    )
    .pipe(z.array(z.string().max(80, 'each service must be at most 80 characters')).max(20, 'at most 20 services'))
    .optional(),
});

const eventRow = z.object({
  title_en: z.string({ error: 'is required' }).min(1, 'is required').max(200),
  title_ar: optional(200),
  description_en: optional(5000),
  description_ar: optional(5000),
  type: enumOf(EVENT_TYPES).optional(),
  starts_at: instant,
  ends_at: instant,
  venue: z.string({ error: 'is required' }).min(1, 'is required').max(200),
  city: z.string({ error: 'is required' }).min(1, 'is required').max(100),
  capacity: wholeNumber(1, 1_000_000).optional(),
  points_for_attendance: wholeNumber(0, 10_000).optional(),
});

const userRow = z.object({
  full_name: z.string({ error: 'is required' }).min(2, 'must be at least 2 characters').max(120),
  email: z.string({ error: 'is required' }).pipe(email),
  phone: phone.optional(),
  profile_status: enumOf(['PROFESSIONAL', 'STUDENT'] as const).optional(),
});

const attendanceRow = z
  .object({ email: email.optional(), phone: phone.optional(), attended_at: instant.optional() })
  .refine((row) => row.email !== undefined || row.phone !== undefined, {
    message: 'needs an email or a phone',
    path: ['email'],
  });

export type CompanyImportRow = z.infer<typeof companyRow>;
export type EventImportRow = z.infer<typeof eventRow>;
export type UserImportRow = z.infer<typeof userRow>;
export type AttendanceImportRow = z.infer<typeof attendanceRow>;
export type ImportRowData = CompanyImportRow | EventImportRow | UserImportRow | AttendanceImportRow;

const ROW_SCHEMAS: Record<ImportKind, z.ZodType<ImportRowData>> = {
  COMPANIES: companyRow,
  EVENTS: eventRow,
  USERS: userRow,
  ATTENDANCE: attendanceRow,
};

/** Columns the kind needs that the header lacks, and columns it does not know. */
export function checkHeader(kind: ImportKind, header: readonly string[]): { missing: string[]; unknown: string[] } {
  const { required, optional: extra } = IMPORT_COLUMNS[kind];
  const known = new Set([...required, ...extra]);
  const missing = required.filter((name) => !header.includes(name));
  if (kind === 'ATTENDANCE' && !header.includes('email') && !header.includes('phone')) missing.push('email or phone');
  return { missing, unknown: header.filter((name) => !known.has(name)) };
}

/** One row checked on its own: its normalised data, or messages like "email: must be an email address". */
export function checkRow(
  kind: ImportKind,
  values: Record<string, string>,
): { data: ImportRowData; errors?: undefined } | { data?: undefined; errors: string[] } {
  const parsed = ROW_SCHEMAS[kind].safeParse(present(values));
  if (parsed.success) {
    if (kind === 'EVENTS') {
      const row = parsed.data as EventImportRow;
      if (Date.parse(row.ends_at) <= Date.parse(row.starts_at)) return { errors: ['ends_at: must be after starts_at'] };
    }
    return { data: parsed.data };
  }
  return { errors: parsed.error.issues.map((issue) => `${issue.path.join('.') || 'row'}: ${issue.message}`) };
}

/** The CSV header and example row of a kind's template. */
export function templateLines(kind: ImportKind): [string[], string[]] {
  const { required, optional: extra } = IMPORT_COLUMNS[kind];
  const header = [...required, ...extra];
  return [header, header.map((name) => TEMPLATE_EXAMPLES[kind][name] ?? '')];
}
