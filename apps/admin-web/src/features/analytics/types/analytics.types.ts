import type { AdminSchema } from '@/lib/admin-api'

/** Inclusive calendar date range used for Analytics queries (local UI state). */
export type AnalyticsDateRange = {
  from: Date
  to: Date
}

/** `YYYY-MM-DD` keys, as the API takes them. */
export type AnalyticsDateRangeKey = {
  from: string
  to: string
}

export type AnalyticsTabId = 'overview' | 'users' | 'marketplace' | 'events' | 'rewards'

export const ANALYTICS_TAB_IDS: readonly AnalyticsTabId[] = [
  'overview',
  'users',
  'marketplace',
  'events',
  'rewards',
] as const

export type ApiKpi = AdminSchema<'Kpi'>
export type ApiSeries = AdminSchema<'Series'>
export type ApiBreakdown = AdminSchema<'Breakdown'>

export type AnalyticsKpiTone = 'up' | 'down' | 'warning' | 'neutral'

/** A KPI tile, worded for the UI language. */
export type AnalyticsKpiMetric = {
  key: string
  value: string
  delta?: { label: string; tone: AnalyticsKpiTone }
}

export type AnalyticsWeeklyPoint = {
  /** Bucket start, `YYYY-MM-DD`. */
  t: string
  value: number
}

export type AnalyticsMeterItem = {
  id: string
  /** A name from the data (a city, an event); otherwise the label is looked up by `id`. */
  label?: string
  value: number
  /** Optional preformatted display (e.g. "71%"); falls back to formatted value. */
  display?: string
}

export type AnalyticsTopListing = {
  id: string
  title: string
  company: string
  views: number
  applications: number
  /** Conversion percent (e.g. 6.5). */
  conversion: number
}
