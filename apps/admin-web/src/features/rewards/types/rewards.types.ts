import type { AdminSchema } from '@/lib/admin-api'

export type RewardsDateRange = {
  from: Date
  to: Date
}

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

/**
 * A KPI: ledger counts for the range (`entries`, `eventAttendance`, `adjustments`) or
 * the catalog's own from `GET /rewards` (`available_rewards`, `redemptions`, ...).
 */
export type RewardsKpiMetric = {
  id: string
  value: number
}

export type RewardInput = AdminSchema<'RewardAdmin'>
export type RewardCategory = NonNullable<RewardInput['category']>
export type RewardKind = RewardInput['kind']
export type RedemptionStatus = AdminSchema<'Redemption'>['status']

export const REWARD_CATEGORIES: readonly RewardCategory[] = [
  'LEARN',
  'ATTEND',
  'CAREER',
  'COMMUNITY',
]

export const REWARD_KINDS: readonly RewardKind[] = [
  'COURSE',
  'TICKET',
  'HIGHLIGHT',
  'REPORT',
  'COMMUNITY',
]

export const REDEMPTION_STATUSES: readonly RedemptionStatus[] = [
  'PENDING_FULFILMENT',
  'FULFILLED',
  'CANCELLED',
]

/** A reward from `GET /rewards`. */
export type RewardRow = {
  id: string
  title: string
  titleEn: string
  titleAr: string
  descriptionEn: string
  descriptionAr: string
  category: RewardCategory
  kind: RewardKind
  cost: number
  requiredLevel: number | null
  /** Null = unlimited. */
  stock: number | null
  redeemedCount: number
  live: boolean
  partner: string | null
  highlightDays: number | null
  imageUrl: string | null
  benefitsEn: string[]
  benefitsAr: string[]
  stepsEn: string[]
  stepsAr: string[]
  noteEn: string
  noteAr: string
}

/** A row of `GET /redemptions`. */
export type RedemptionRow = {
  id: string
  rewardTitle: string
  rewardKind: RewardKind | null
  memberId: string | null
  memberName: string | null
  memberVerified: boolean
  pointsSpent: number
  code: string | null
  status: RedemptionStatus
  createdAt: string | null
  fulfilledAt: string | null
}
