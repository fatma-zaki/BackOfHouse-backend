import { format } from 'date-fns'
import type {
  ApiOverview,
  DeltaTone,
  GetOverviewDashboardParams,
  OverviewActivityTone,
  OverviewAttentionId,
  OverviewAttentionItem,
  OverviewDashboardData,
  OverviewDateRangeKey,
  OverviewFunnelStageId,
  OverviewKpiId,
  OverviewKpiMetric,
  OverviewSignupPoint,
} from '@/features/overview/types/overview.types'
import { adminApi } from '@/lib/api-client'

export function toOverviewDateRangeKey(range: { from: Date; to: Date }): OverviewDateRangeKey {
  return {
    from: format(range.from, 'yyyy-MM-dd'),
    to: format(range.to, 'yyyy-MM-dd'),
  }
}

const KPI_IDS: Record<string, OverviewKpiId> = {
  total_users: 'totalUsers',
  companies: 'companies',
  live_listings: 'liveListings',
  applications: 'applications',
  supplier_requests: 'supplierRequests',
}

const ATTENTION_IDS: Record<string, OverviewAttentionId> = {
  OPPORTUNITIES_PENDING: 'listingsAwaitingReview',
  VERIFICATION_PENDING: 'verificationRequests',
  REPORTS_OPEN: 'reportedContent',
  SUPPORT_OPEN: 'openSupportTickets',
  CLAIMS_OPEN: 'pageClaims',
}

const FUNNEL_IDS: Record<string, OverviewFunnelStageId> = {
  LISTING_VIEWS: 'listingViews',
  SUBMITTED: 'submitted',
  REVIEWED: 'reviewed',
  SHORTLISTED: 'shortlisted',
  ACCEPTED: 'accepted',
}

const ACTIVITY_TONES: Record<string, OverviewActivityTone> = {
  OK: 'success',
  WARN: 'warning',
  BAD: 'destructive',
  NEUTRAL: 'primary',
}

function toKpi(kpi: NonNullable<ApiOverview['kpis']>[number]): OverviewKpiMetric | null {
  const id = KPI_IDS[kpi.key]
  if (!id) return null
  const delta = kpi.delta ?? null
  let secondary: OverviewKpiMetric['secondary'] = null
  if (delta) {
    if (id === 'companies') secondary = { kind: 'verifiedCount', value: delta.value ?? 0 }
    else if (id === 'liveListings') secondary = { kind: 'newInRange', value: delta.value ?? 0 }
    else
      secondary = {
        kind: 'percentVsPrevious',
        value: delta.value ?? 0,
        display: delta.display ?? '',
        tone: (delta.tone ?? 'NEUTRAL') as DeltaTone,
      }
  }
  return { id, value: kpi.value, secondary }
}

function toAttention(item: NonNullable<ApiOverview['attention']>[number]): OverviewAttentionItem | null {
  const id = item.key ? ATTENTION_IDS[item.key] : undefined
  if (!id) return null
  const count = item.count ?? 0
  const overdue = item.overdue ?? 0
  return {
    id,
    count,
    overdue,
    tone: overdue > 0 ? 'destructive' : count > 0 ? 'warning' : 'neutral',
    href: item.route ?? '/admin',
  }
}

function peakOf(points: OverviewSignupPoint[]): OverviewSignupPoint | null {
  return points.reduce<OverviewSignupPoint | null>(
    (best, point) => (point.count > 0 && (!best || point.count > best.count) ? point : best),
    null,
  )
}

/** `GET /overview?from&to`: Riyadh days, inclusive. */
export async function getOverviewDashboard(
  params: GetOverviewDashboardParams,
): Promise<OverviewDashboardData> {
  const rangeKey = toOverviewDateRangeKey(params.range)
  const { data } = await adminApi.get<{ data: ApiOverview }>('/overview', { params: rangeKey })
  const o = data.data

  const points = (o.daily_signups?.points ?? []).map((p) => ({ date: p.t ?? '', count: p.v ?? 0 }))
  const stages = (o.funnel?.items ?? []).flatMap((item) => {
    const id = item.label ? FUNNEL_IDS[item.label] : undefined
    return id ? [{ id, value: item.value ?? 0 }] : []
  })
  const submitted = stages.find((s) => s.id === 'submitted')?.value ?? 0
  const accepted = stages.find((s) => s.id === 'accepted')?.value ?? 0

  return {
    range: {
      from: o.range?.from ?? rangeKey.from,
      to: o.range?.to ?? rangeKey.to,
    },
    kpis: (o.kpis ?? []).flatMap((k) => toKpi(k) ?? []),
    signups: {
      points,
      totalInRange: points.reduce((sum, p) => sum + p.count, 0),
      peak: peakOf(points),
    },
    attention: (o.attention ?? []).flatMap((a) => toAttention(a) ?? []),
    funnel: {
      conversionRatePercent: submitted > 0 ? Math.round((accepted / submitted) * 1000) / 10 : null,
      stages,
    },
    activity: (o.activity ?? []).map((a, index) => ({
      id: `${a.at ?? ''}-${index}`,
      tone: ACTIVITY_TONES[a.tone ?? 'NEUTRAL'] ?? 'primary',
      occurredAt: a.at ?? '',
      action: a.action ?? '',
      actorName: a.actor?.name ?? '',
      targetType: a.target?.type ?? null,
      targetLabel: a.target?.label ?? null,
    })),
  }
}
