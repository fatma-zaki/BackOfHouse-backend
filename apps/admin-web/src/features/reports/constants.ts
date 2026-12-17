import { startOfDay, subDays } from 'date-fns'
import type { Dataset } from '@/features/reports/types/reports.types'

/** The default range: the last 30 days, today included (the API default). */
export function reportsDefaultRange(now = new Date()): { from: Date; to: Date } {
  const to = startOfDay(now)
  return { from: subDays(to, 29), to }
}

export type ReportModuleId = 'people' | 'marketplace' | 'content' | 'trustSupport' | 'system'

/** Catalog groups for the module filter. */
export const DATASET_MODULE: Record<Dataset, ReportModuleId> = {
  USERS: 'people',
  COMPANIES: 'people',
  VERIFICATION_DECISIONS: 'people',
  OPPORTUNITIES: 'marketplace',
  APPLICATIONS: 'marketplace',
  SUPPLIER_REQUESTS: 'marketplace',
  EVENTS_ATTENDANCE: 'content',
  POINTS_LEDGER: 'content',
  MODERATION: 'trustSupport',
  SUPPORT_TICKETS: 'trustSupport',
  AUDIT_LOG: 'system',
  OVERVIEW: 'system',
}

/** Datasets with a city filter (contracts/admin POST /exports). */
export const CITY_FILTER_DATASETS: readonly Dataset[] = ['USERS', 'COMPANIES', 'OPPORTUNITIES', 'APPLICATIONS']
