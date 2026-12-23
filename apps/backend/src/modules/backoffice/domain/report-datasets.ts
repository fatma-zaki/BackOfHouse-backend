import { z } from 'zod';

/** contracts/admin `ExportRequest.dataset`. */
export const REPORT_DATASETS = [
  'USERS',
  'COMPANIES',
  'OPPORTUNITIES',
  'APPLICATIONS',
  'SUPPLIER_REQUESTS',
  'EVENTS_ATTENDANCE',
  'POINTS_LEDGER',
  'VERIFICATION_DECISIONS',
  'MODERATION',
  'SUPPORT_TICKETS',
  'AUDIT_LOG',
  'OVERVIEW',
] as const;
export type ReportDataset = (typeof REPORT_DATASETS)[number];

export const EXPORT_FORMATS = ['CSV', 'XLSX', 'PDF'] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

export interface ReportColumn {
  key: string;
  label: string;
  /** Email, phone, IP: Super admin only (`exports.personal_data`, docs/admin 01). */
  personalData?: boolean;
}

export interface ReportDefinition {
  dataset: ReportDataset;
  title: string;
  description: string;
  formats: readonly ExportFormat[];
  columns: readonly ReportColumn[];
}

const TABLE: readonly ExportFormat[] = ['CSV', 'XLSX'];

/** The export datasets (docs/admin 06 "Export datasets"), in catalog order. */
export const REPORT_DEFINITIONS: readonly ReportDefinition[] = [
  {
    dataset: 'USERS',
    title: 'Users',
    description: 'Sign-ups with account type, city, student status, verification, points, joined and last active.',
    formats: TABLE,
    columns: [
      { key: 'id', label: 'ID' },
      { key: 'full_name', label: 'Name' },
      { key: 'account_type', label: 'Account type' },
      { key: 'city', label: 'City' },
      { key: 'student', label: 'Student' },
      { key: 'verified', label: 'Verified' },
      { key: 'points', label: 'Points' },
      { key: 'status', label: 'Status' },
      { key: 'joined_at', label: 'Joined' },
      { key: 'last_active_at', label: 'Last active' },
      { key: 'email', label: 'Email', personalData: true },
      { key: 'phone', label: 'Phone', personalData: true },
    ],
  },
  {
    dataset: 'COMPANIES',
    title: 'Companies',
    description: 'Company pages with category, city, verification, source, live listings, applications and reply rate.',
    formats: TABLE,
    columns: [
      { key: 'id', label: 'ID' },
      { key: 'name', label: 'Name' },
      { key: 'category', label: 'Category' },
      { key: 'city', label: 'City' },
      { key: 'verified', label: 'Verified' },
      { key: 'claimed', label: 'Claimed' },
      { key: 'source', label: 'Source' },
      { key: 'live_listings', label: 'Live listings' },
      { key: 'applications', label: 'Applications' },
      { key: 'reply_rate', label: 'Reply rate' },
      { key: 'created_at', label: 'Created' },
      { key: 'owner_email', label: 'Owner email', personalData: true },
    ],
  },
  {
    dataset: 'OPPORTUNITIES',
    title: 'Listings',
    description: 'Every listing with its type, company, status, review outcome and times.',
    formats: TABLE,
    columns: [
      { key: 'id', label: 'ID' },
      { key: 'title', label: 'Title' },
      { key: 'type', label: 'Type' },
      { key: 'company', label: 'Company' },
      { key: 'city', label: 'City' },
      { key: 'status', label: 'Status' },
      { key: 'review_outcome', label: 'Review outcome' },
      { key: 'submitted_at', label: 'Submitted' },
      { key: 'published_at', label: 'Published' },
      { key: 'closed_at', label: 'Closed' },
      { key: 'views', label: 'Views' },
      { key: 'applications', label: 'Applications' },
    ],
  },
  {
    dataset: 'APPLICATIONS',
    title: 'Applications',
    description: 'Applicants, the listing and company, status, applied on and city.',
    formats: TABLE,
    columns: [
      { key: 'id', label: 'ID' },
      { key: 'applicant', label: 'Applicant' },
      { key: 'listing', label: 'Listing' },
      { key: 'company', label: 'Company' },
      { key: 'status', label: 'Status' },
      { key: 'applied_on', label: 'Applied on' },
      { key: 'city', label: 'City' },
      { key: 'applicant_email', label: 'Applicant email', personalData: true },
      { key: 'applicant_phone', label: 'Applicant phone', personalData: true },
    ],
  },
  {
    dataset: 'SUPPLIER_REQUESTS',
    title: 'Supplier requests',
    description: 'Requests, how many suppliers responded, and the supplier awarded.',
    formats: TABLE,
    columns: [
      { key: 'id', label: 'ID' },
      { key: 'title', label: 'Title' },
      { key: 'company', label: 'Company' },
      { key: 'status', label: 'Status' },
      { key: 'responses', label: 'Responses' },
      { key: 'awarded_supplier', label: 'Awarded supplier' },
      { key: 'published_at', label: 'Published' },
      { key: 'closes_at', label: 'Closes' },
    ],
  },
  {
    dataset: 'EVENTS_ATTENDANCE',
    title: 'Events attendance',
    description: 'One row per registration: the event, the member, attendance and points awarded.',
    formats: TABLE,
    columns: [
      { key: 'event', label: 'Event' },
      { key: 'starts_at', label: 'Starts' },
      { key: 'attendee', label: 'Attendee' },
      { key: 'status', label: 'Status' },
      { key: 'verified_at', label: 'Verified at' },
      { key: 'points_awarded', label: 'Points awarded' },
      { key: 'attendee_email', label: 'Attendee email', personalData: true },
    ],
  },
  {
    dataset: 'POINTS_LEDGER',
    title: 'Points ledger',
    description: 'Every ledger row with its type, amount, reason and the admin for adjustments.',
    formats: TABLE,
    columns: [
      { key: 'id', label: 'ID' },
      { key: 'member', label: 'Member' },
      { key: 'type', label: 'Type' },
      { key: 'amount', label: 'Amount' },
      { key: 'title', label: 'Title' },
      { key: 'reason', label: 'Reason' },
      { key: 'admin', label: 'Admin' },
      { key: 'created_at', label: 'Date' },
    ],
  },
  {
    dataset: 'VERIFICATION_DECISIONS',
    title: 'Verification decisions',
    description: 'Decisions on verification requests, the reviewer and the time to decide.',
    formats: TABLE,
    columns: [
      { key: 'request_id', label: 'Request' },
      { key: 'member', label: 'Member' },
      { key: 'decision', label: 'Decision' },
      { key: 'reviewer', label: 'Reviewer' },
      { key: 'submitted_at', label: 'Submitted' },
      { key: 'decided_at', label: 'Decided' },
      { key: 'hours_to_decide', label: 'Hours to decide' },
    ],
  },
  {
    dataset: 'MODERATION',
    title: 'Moderation',
    description: 'Cases with their reasons, action and outcome.',
    formats: TABLE,
    columns: [
      { key: 'id', label: 'Case' },
      { key: 'target_type', label: 'Target type' },
      { key: 'target', label: 'Target' },
      { key: 'source', label: 'Source' },
      { key: 'reasons', label: 'Reasons' },
      { key: 'status', label: 'Status' },
      { key: 'opened_at', label: 'Opened' },
      { key: 'resolved_at', label: 'Resolved' },
    ],
  },
  {
    dataset: 'SUPPORT_TICKETS',
    title: 'Support tickets',
    description: 'Tickets with category, status, first reply time and satisfaction.',
    formats: TABLE,
    columns: [
      { key: 'number', label: 'Ticket' },
      { key: 'subject', label: 'Subject' },
      { key: 'category', label: 'Category' },
      { key: 'status', label: 'Status' },
      { key: 'assignee', label: 'Assignee' },
      { key: 'opened_at', label: 'Opened' },
      { key: 'first_reply_hours', label: 'First reply (hours)' },
      { key: 'rating', label: 'Rating' },
      { key: 'requester_email', label: 'Requester email', personalData: true },
    ],
  },
  {
    dataset: 'AUDIT_LOG',
    title: 'Audit log',
    description: 'Every admin action, with who, what and when.',
    formats: TABLE,
    columns: [
      { key: 'occurred_at', label: 'When' },
      { key: 'actor', label: 'Who' },
      { key: 'role', label: 'Role' },
      { key: 'action', label: 'Action' },
      { key: 'target', label: 'Target' },
      { key: 'summary', label: 'Change' },
      { key: 'ip_address', label: 'IP address', personalData: true },
    ],
  },
  {
    dataset: 'OVERVIEW',
    title: 'Overview',
    // The PDF of the dashboard (docs/admin 06) waits for a PDF engine with Arabic shaping;
    // until then the overview exports its KPIs as a table.
    description: 'The overview KPIs for a period, each with its change against the previous period.',
    formats: TABLE,
    columns: [
      { key: 'metric', label: 'Metric' },
      { key: 'value', label: 'Value' },
      { key: 'change', label: 'Change' },
    ],
  },
];

const BY_DATASET = new Map(REPORT_DEFINITIONS.map((definition) => [definition.dataset, definition]));

export function reportDefinition(dataset: ReportDataset): ReportDefinition {
  return BY_DATASET.get(dataset) as ReportDefinition;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** contracts/admin `ExportRequest`, checked against the dataset's formats and columns. */
export const exportRequestSchema = z
  .object({
    dataset: z.enum(REPORT_DATASETS, { error: `must be one of ${REPORT_DATASETS.join(', ')}` }),
    format: z.enum(EXPORT_FORMATS, { error: `must be one of ${EXPORT_FORMATS.join(', ')}` }),
    from: z.string().regex(DAY, 'must be YYYY-MM-DD').optional(),
    to: z.string().regex(DAY, 'must be YYYY-MM-DD').optional(),
    filters: z.record(z.string(), z.unknown()).optional(),
    columns: z.array(z.string().max(64)).max(40).optional(),
  })
  .strict()
  .superRefine((request, ctx) => {
    const definition = reportDefinition(request.dataset);
    if (!definition.formats.includes(request.format)) {
      ctx.addIssue({
        code: 'custom',
        path: ['format'],
        message: `must be one of ${definition.formats.join(', ')} for ${request.dataset}`,
      });
    }
    const known = new Set(definition.columns.map((column) => column.key));
    request.columns?.forEach((key, index) => {
      if (!known.has(key))
        ctx.addIssue({ code: 'custom', path: ['columns', index], message: `is not a ${request.dataset} column` });
    });
    if (request.from && request.to && request.from > request.to) {
      ctx.addIssue({ code: 'custom', path: ['from'], message: 'must not be after to' });
    }
  });
export type ExportRequestInput = z.infer<typeof exportRequestSchema>;

/** Personal-data columns the request names explicitly. */
export function personalColumnsAsked(request: ExportRequestInput): string[] {
  const asked = request.columns ?? [];
  return reportDefinition(request.dataset)
    .columns.filter((column) => column.personalData && asked.includes(column.key))
    .map((column) => column.key);
}

/** The columns an export writes: those named, or else every column the caller may see. */
export function resolveColumns(request: ExportRequestInput, canSeePersonalData: boolean): string[] {
  const definition = reportDefinition(request.dataset);
  return (
    request.columns ??
    definition.columns.filter((column) => canSeePersonalData || !column.personalData).map((column) => column.key)
  );
}
