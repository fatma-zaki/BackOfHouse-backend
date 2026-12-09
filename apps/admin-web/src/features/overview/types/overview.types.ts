import type { AdminSchema } from '@/lib/admin-api'

/** `GET /overview` (dashboard.overview). */
export type ApiOverview = AdminSchema<'Overview'>

/** Inclusive calendar date range used for Overview queries (local UI state). */
export type OverviewDateRange = {
  from: Date
  to: Date
}

/** Stable YYYY-MM-DD keys for query caches and the API (Riyadh days). */
export type OverviewDateRangeKey = {
  from: string
  to: string
}

export type OverviewKpiId =
  | 'totalUsers'
  | 'companies'
  | 'liveListings'
  | 'applications'
  | 'supplierRequests'

export type DeltaTone = 'OK' | 'WARN' | 'BAD' | 'NEUTRAL'

export type OverviewKpiSecondary =
  /** Change against the previous period of the same length. */
  | { kind: 'percentVsPrevious'; value: number; display: string; tone: DeltaTone }
  | { kind: 'verifiedCount'; value: number }
  /** Added during the range. */
  | { kind: 'newInRange'; value: number }

export type OverviewKpiMetric = {
  id: OverviewKpiId
  value: number
  secondary: OverviewKpiSecondary | null
}

export type OverviewSignupPoint = {
  /** Calendar date (YYYY-MM-DD). */
  date: string
  count: number
}

export type OverviewSignupsSeries = {
  points: OverviewSignupPoint[]
  /** Sum of `points` counts for the active range. */
  totalInRange: number
  peak: OverviewSignupPoint | null
}

export type OverviewAttentionId =
  | 'listingsAwaitingReview'
  | 'verificationRequests'
  | 'reportedContent'
  | 'openSupportTickets'
  | 'pageClaims'

export type OverviewAttentionTone = 'warning' | 'info' | 'destructive' | 'neutral'

export type OverviewAttentionItem = {
  id: OverviewAttentionId
  count: number
  /** Past their deadline (0 where the queue has none). */
  overdue: number
  tone: OverviewAttentionTone
  href: string
}

export type OverviewFunnelStageId =
  | 'listingViews'
  | 'submitted'
  | 'reviewed'
  | 'shortlisted'
  | 'accepted'

export type OverviewFunnelStage = {
  id: OverviewFunnelStageId
  value: number
}

export type OverviewFunnel = {
  /** accepted ÷ submitted × 100; `null` without submitted applications. */
  conversionRatePercent: number | null
  stages: OverviewFunnelStage[]
}

export type OverviewActivityTone = 'primary' | 'info' | 'success' | 'warning' | 'destructive'

export type OverviewActivityItem = {
  id: string
  tone: OverviewActivityTone
  /** ISO-8601 timestamp. */
  occurredAt: string
  /** The audit action, e.g. `company.verify`. */
  action: string
  actorName: string
  targetType: string | null
  targetLabel: string | null
}

export type OverviewDashboardData = {
  range: OverviewDateRangeKey
  kpis: OverviewKpiMetric[]
  signups: OverviewSignupsSeries
  attention: OverviewAttentionItem[]
  funnel: OverviewFunnel
  activity: OverviewActivityItem[]
}

export type GetOverviewDashboardParams = {
  range: OverviewDateRange
}
