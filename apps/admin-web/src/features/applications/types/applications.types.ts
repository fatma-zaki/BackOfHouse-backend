export type ApplicationsDateRange = {
  from: Date
  to: Date
}

export type ApplicationsDateRangeKey = {
  from: string
  to: string
}

export type ApplicationsTabId =
  'all' | 'applied' | 'inReview' | 'shortlisted' | 'selected' | 'notSelected'

export const APPLICATIONS_TAB_IDS: readonly ApplicationsTabId[] = [
  'all',
  'applied',
  'inReview',
  'shortlisted',
  'selected',
  'notSelected',
] as const

export type ApplicationStatusId =
  | 'applied'
  | 'inReview'
  | 'shortlisted'
  | 'selected'
  | 'notSelected'
  | 'withdrawn'

export type ApplicationListingTypeId =
  'job' | 'coop' | 'volunteer' | 'project' | 'supplier'

export type ApplicationAvatarTone =
  'violet' | 'sky' | 'mint' | 'amber' | 'rose' | 'slate'

export type ApplicationsKpiId =
  'applications' | 'inReview' | 'shortlisted' | 'selected'

export type ApplicationsKpiMetric = {
  id: ApplicationsKpiId
  value: number
}

/** A row of `GET /applications`. Read-only: companies decide, not the back office. */
export type ApplicationRow = {
  id: string
  reference: string
  applicantId: string | null
  applicantName: string
  initials: string
  avatarTone: ApplicationAvatarTone
  applicantCity: string | null
  isStudent: boolean
  headline: string | null
  listingTitle: string
  companyId: string | null
  companyName: string
  listingTypeId: ApplicationListingTypeId
  appliedAt: string | null
  statusId: ApplicationStatusId
  /** Whole days in the current stage; null once final. */
  daysInStage: number | null
}

export type ApplicationsDashboardData = {
  /** The current page. */
  applications: readonly ApplicationRow[]
  total: number
}
