import { format } from 'date-fns'
import type {
  EarnRuleRow,
  LedgerRow,
  PointsType,
  RewardsKpiMetric,
} from '@/features/rewards/types/rewards.types'
import type { AdminSchema } from '@/lib/admin-api'
import { adminApi } from '@/lib/api-client'

type LedgerEntry = AdminSchema<'PointsTransaction'>
type EarningRule = AdminSchema<'EarningRule'>

export type LedgerFilters = {
  from: Date
  to: Date
  type: PointsType | 'all'
  page: number
  pageSize: number
}

const day = (date: Date) => format(date, 'yyyy-MM-dd')

const ACTIVITY_KEY: Record<EarningRule['key'], string> = {
  EVENT_REGISTRATION: 'registerEvent',
  EVENT_ATTENDANCE: 'verifiedAttendance',
  VOLUNTEER_SHIFT: 'volunteerShift',
  PROFILE_COMPLETED: 'completeProfile',
  REFERRAL_ATTENDED: 'friendJoins',
}

/** `GET /points/ledger` (points.view): every member's points, newest first. */
export async function getLedger(
  filters: LedgerFilters,
): Promise<{ rows: LedgerRow[]; total: number }> {
  const { data } = await adminApi.get<{
    data: LedgerEntry[]
    meta: AdminSchema<'PageMeta'>
  }>('/points/ledger', {
    params: {
      from: day(filters.from),
      to: day(filters.to),
      page: filters.page,
      page_size: filters.pageSize,
      sort: '-created_at',
      ...(filters.type !== 'all' ? { type: filters.type } : {}),
    },
  })
  return {
    total: data.meta.total,
    rows: data.data.map((e) => ({
      id: e.id,
      memberId: e.member?.id ?? null,
      memberName: e.member?.full_name ?? null,
      amount: e.amount,
      type: e.type,
      title: e.title ?? null,
      reason: e.reason ?? null,
      createdBy: e.created_by?.name ?? null,
      createdAt: e.created_at,
    })),
  }
}

/** Entry counts in the range, from each query's page meta. */
export async function getRewardsKpis(range: {
  from: Date
  to: Date
}): Promise<RewardsKpiMetric[]> {
  const total = (type?: PointsType) =>
    adminApi
      .get<{ meta: AdminSchema<'PageMeta'> }>('/points/ledger', {
        params: {
          from: day(range.from),
          to: day(range.to),
          page_size: 1,
          ...(type ? { type } : {}),
        },
      })
      .then((response) => response.data.meta.total)
  const [entries, eventAttendance, adjustments] = await Promise.all([
    total(),
    total('EVENT_ATTENDANCE'),
    total('MANUAL_ADJUSTMENT'),
  ])
  return [
    { id: 'entries', value: entries },
    { id: 'eventAttendance', value: eventAttendance },
    { id: 'adjustments', value: adjustments },
  ]
}

/** `GET /earning-rules` (rewards.view). Edited in Settings. */
export async function getEarnRules(): Promise<EarnRuleRow[]> {
  const { data } = await adminApi.get<{ data: EarningRule[] }>('/earning-rules')
  return data.data.map((rule) => ({
    key: rule.key,
    activityKey: ACTIVITY_KEY[rule.key],
    points: rule.points,
    enabled: rule.enabled,
    limitNote: rule.limit_note ?? null,
  }))
}
