export type SupplierRequestsDateRange = {
  from: Date
  to: Date
}

export type SupplierRequestsTabId = 'open' | 'awarded' | 'closed'

export const SUPPLIER_REQUESTS_TAB_IDS: readonly SupplierRequestsTabId[] = [
  'open',
  'awarded',
  'closed',
] as const

export type SupplierRequestLifecycleTab = SupplierRequestsTabId

export type SupplierRequestRowStatusId =
  'open' | 'noResponses' | 'awarded' | 'closed'

export type SupplierRequestCategoryTone =
  'amber' | 'violet' | 'info' | 'success' | 'warning' | 'neutral'

export type SupplierResponseStatusId =
  'shortlisted' | 'new' | 'declined' | 'awarded' | 'hidden'

export type SupplierResponseAvatarTone =
  'violet' | 'sky' | 'mint' | 'amber' | 'rose' | 'slate'

/** A KPI from the API: `key` picks the label. */
export type SupplierRequestsKpiMetric = {
  key: string
  value: number
}

export type SupplierRequestFact = {
  labelKey: string
  value: string
}

/** A supplier response (`GET /supplier-requests/{id}/responses`). Prices are never shown to staff. */
export type SupplierRequestResponse = {
  id: string
  supplierName: string
  initials: string
  avatarTone: SupplierResponseAvatarTone
  statusId: SupplierResponseStatusId
  verified: boolean
  createdAt: string | null
  repliedInHours: number | null
}

/** A supplier request from `GET /supplier-requests`. */
export type SupplierRequestRow = {
  id: string
  title: string
  companyName: string
  /** Company types invited to respond (the API's `category` filter values). */
  supplierTypes: string[]
  categoryTone: SupplierRequestCategoryTone
  city: string | null
  lifecycleTab: SupplierRequestLifecycleTab
  respondBy: string | null
  postedAt: string | null
  responseCount: number
  /** The largest response count on this page, for the mini-bar scale. */
  responseBarMax: number
  statusId: SupplierRequestRowStatusId
  description: string
  facts: readonly SupplierRequestFact[]
}

export type SupplierRequestsDashboardData = {
  kpis: readonly SupplierRequestsKpiMetric[]
  requests: readonly SupplierRequestRow[]
  total: number
}
