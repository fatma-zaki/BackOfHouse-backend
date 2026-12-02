import type { AdminSchema } from '@/lib/admin-api'

export type CompaniesTabId = 'all' | 'verified' | 'notVerified' | 'suspended'

export const COMPANIES_TAB_IDS: readonly CompaniesTabId[] = [
  'all',
  'verified',
  'notVerified',
  'suspended',
] as const

export type CompanyVerificationStatusId =
  'verified' | 'pending' | 'notVerified' | 'suspended'

export type CompanyAvatarTone =
  'violet' | 'sky' | 'mint' | 'amber' | 'rose' | 'slate'

/** API sorts: newest, most followers, name. */
export type CompaniesSortId = 'newest' | 'mostFollowers' | 'name'

export type CompanyCategory = NonNullable<
  AdminSchema<'CompanySummary'>['category']
>

export const COMPANY_CATEGORIES: readonly CompanyCategory[] = [
  'ORGANIZER',
  'VENUE',
  'SUPPLIER',
  'AGENCY',
  'PRODUCTION',
]

/** A Kpi from the API: `key` picks the label, `value` is the number. */
export type CompaniesKpiMetric = {
  key: string
  value: number
}

/** A row of `GET /companies`. */
export type CompanyRow = {
  id: string
  name: string
  initials: string
  avatarTone: CompanyAvatarTone
  category: CompanyCategory | null
  industry: string | null
  city: string | null
  followers: number
  createdAt: string | null
  verified: boolean
  verifiedAt: string | null
  verifiedBy: string | null
  suspended: boolean
  featuredToWatch: boolean
  verificationStatusId: CompanyVerificationStatusId
}

export type CompaniesDashboardData = {
  kpis: readonly CompaniesKpiMetric[]
  /** The current page. */
  companies: readonly CompanyRow[]
  total: number
}

/** `GET /companies/{id}`. */
export type CompanyDetail = {
  company: CompanyRow
  kpis: readonly CompaniesKpiMetric[]
  /** EDIT, FEATURE, SUSPEND, REMOVE_VERIFICATION. */
  allowedActions: readonly string[]
}
