import type { AdminSchema } from '@/lib/admin-api'

export type AuditDateRange = {
  from: Date
  to: Date
}

/** The screen's tabs; all but `all` map to the API's `category`. */
export type AuditTabId = 'all' | 'decisions' | 'points' | 'exports' | 'access'

export const AUDIT_TAB_IDS: readonly AuditTabId[] = [
  'all',
  'decisions',
  'points',
  'exports',
  'access',
] as const

export const AUDIT_CATEGORY: Record<
  Exclude<AuditTabId, 'all'>,
  NonNullable<AuditFilters['category']>
> = {
  decisions: 'DECISIONS',
  points: 'POINTS',
  exports: 'EXPORTS',
  access: 'ACCESS',
}

export type AuditEntry = AdminSchema<'AuditEntry'>

export type AuditFilters = {
  from: Date
  to: Date
  category?: 'DECISIONS' | 'POINTS' | 'EXPORTS' | 'ACCESS'
  /** Staff account id, or `all`. */
  actorId: string
  /** An action family (`opportunity`) or a full action, or `all`. */
  action: string
  page: number
  pageSize: number
}

/** Action families offered in the filter (prefixes of the API's dotted actions). */
export const AUDIT_ACTION_FAMILIES = [
  'opportunity',
  'verification',
  'claim',
  'moderation',
  'article',
  'user',
  'company',
  'event',
  'points',
  'reward',
  'redemption',
  'support',
  'team',
  'settings',
  'admin',
] as const
