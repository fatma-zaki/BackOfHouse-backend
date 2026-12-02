import type { AdminSchema } from '@/lib/admin-api'

export type ListingTypeId =
  'job' | 'coop' | 'supplier' | 'volunteer' | 'project'

export type ListingStatusId =
  | 'pending'
  | 'resubmitted'
  | 'autoFlagged'
  | 'revision'
  | 'changesRequested'
  | 'live'
  | 'rejected'
  | 'closed'

export type ListingTone =
  'violet' | 'info' | 'warning' | 'success' | 'danger' | 'neutral' | 'muted'

export type ListingSlaTone = 'danger' | 'warning' | 'success' | 'muted'

export type ApiOpportunity = AdminSchema<'OpportunityAdmin'>
export type ApiOpportunityType = ApiOpportunity['type']
export type ReviewReason = NonNullable<
  AdminSchema<'ReviewRequest'>['reasons']
>[number]

export const REVIEW_REASONS: readonly ReviewReason[] = [
  'PAY_UNCLEAR',
  'SCHEDULE_INCONSISTENT',
  'CONTACT_DETAILS_IN_TEXT',
  'WRONG_CATEGORY',
  'MISSING_WORKING_HOURS',
  'FEE_REQUESTED',
  'MISLEADING',
  'OTHER',
]

export type ListingCheck = {
  key: string
  result: 'PASS' | 'WARN' | 'FAIL'
  /** Written by the API, in English. */
  message: string
}

export type ListingFact = {
  labelKey: string
  value: string
}

export type ListingChange = {
  field: string
  before: string
  after: string
}

export type ListingHistoryEntry = {
  id: string
  decision: 'APPROVED' | 'CHANGES_REQUESTED' | 'REJECTED'
  reviewer: string | null
  message: string | null
  createdAt: string | null
}

/** An opportunity from `GET /opportunities`, ready for the review screen. */
export type ListingSubmission = {
  id: string
  title: string
  companyId: string | null
  companyName: string
  companyVerified: boolean
  typeId: ListingTypeId
  apiType: ApiOpportunityType
  typeTone: ListingTone
  city: string | null
  submittedAt: string | null
  reviewDueAt: string | null
  slaState: 'OK' | 'DUE_SOON' | 'OVERDUE' | null
  statusId: ListingStatusId
  statusTone: ListingTone
  /** Reviewable now (in review, or a revision waiting). */
  open: boolean
  summary: string | null
  description: string
  requirements: string[]
  facts: ListingFact[]
  checks: ListingCheck[]
  history: ListingHistoryEntry[]
  changes: ListingChange[]
}

export type ListingsTabId =
  'pending' | 'changesRequested' | 'live' | 'rejected' | 'closed'

export type ListingsSortId = 'oldest' | 'newest'
