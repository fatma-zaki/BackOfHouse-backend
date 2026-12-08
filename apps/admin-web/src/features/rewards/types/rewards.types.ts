import type { AdminSchema } from '@/lib/admin-api'

export type RewardsDateRange = {
  from: Date
  to: Date
}

/** The ledger is live; the catalog and redemptions arrive with backend Phase 6C. */
export type RewardsTabId = 'ledger' | 'catalog' | 'redemptions'

export const REWARDS_TAB_IDS: readonly RewardsTabId[] = [
  'ledger',
  'catalog',
  'redemptions',
] as const

export type PointsType = AdminSchema<'PointsTransaction'>['type']

export const POINTS_TYPES: readonly PointsType[] = [
  'EVENT_ATTENDANCE',
  'VOLUNTEER_SHIFT',
  'PROFILE_COMPLETED',
  'REFERRAL',
  'WORKSHOP_ATTENDANCE',
  'REWARD_REDEMPTION',
  'MANUAL_ADJUSTMENT',
  'REVERSAL',
]

/** A row of `GET /points/ledger`. */
export type LedgerRow = {
  id: string
  memberId: string | null
  memberName: string | null
  amount: number
  type: PointsType
  title: string | null
  reason: string | null
  createdBy: string | null
  createdAt: string
}

export type EarnRuleRow = {
  key: string
  activityKey: string
  points: number
  enabled: boolean
  limitNote: string | null
}

/** Counts of ledger entries in the range (the API sends no KPIs here). */
export type RewardsKpiMetric = {
  id: 'entries' | 'eventAttendance' | 'adjustments'
  value: number
}
