import type { TFunction } from 'i18next'
import type {
  AnalyticsKpiMetric,
  AnalyticsKpiTone,
  ApiKpi,
} from '@/features/analytics/types/analytics.types'

const TONES: Record<NonNullable<NonNullable<ApiKpi['delta']>['tone']>, AnalyticsKpiTone> = {
  OK: 'up',
  WARN: 'warning',
  BAD: 'down',
  NEUTRAL: 'neutral',
}

/** KPIs whose change is a percentage of the previous period. */
const PERCENT_CHANGE = new Set([
  'active_users',
  'new_users',
  'applications',
  'events_held',
  'points_awarded',
  'points_redeemed',
  'redemptions',
])

/**
 * Words an API KPI in the UI language. The server sends numbers and an English
 * `display`; the value and the change line are rebuilt here from the numbers.
 */
export function formatKpi(kpi: ApiKpi, t: TFunction, locale: string): AnalyticsKpiMetric {
  const number = (value: number, digits = 0) =>
    new Intl.NumberFormat(locale, { maximumFractionDigits: digits, minimumFractionDigits: 0 }).format(value)
  const empty = kpi.display === '—'

  let value: string
  switch (kpi.key) {
    case 'event_attendance':
      value = empty ? '—' : t('analytics.kpis.percentValue', { value: number(kpi.value) })
      break
    case 'median_review_time':
      value = empty ? '—' : t('analytics.kpis.hoursValue', { value: number(kpi.value, 1) })
      break
    case 'applications_per_listing':
      value = number(kpi.value, 1)
      break
    default:
      value = number(kpi.value)
  }

  const delta = kpi.delta
  if (!delta || delta.value === undefined || delta.tone === undefined) return { key: kpi.key, value }
  const signed = (v: number, digits = 0) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${number(Math.abs(v), digits)}`

  let label: string
  if (PERCENT_CHANGE.has(kpi.key)) {
    label = delta.display === 'new' ? t('analytics.kpis.deltas.new') : t('analytics.kpis.deltas.percent', { value: signed(delta.value) })
  } else if (kpi.key === 'applications_per_listing') {
    label = t('analytics.kpis.deltas.points', { value: signed(delta.value, 1) })
  } else if (kpi.key === 'event_attendance') {
    label = t('analytics.kpis.deltas.pts', { value: signed(delta.value) })
  } else if (kpi.key === 'median_review_time') {
    label = t('analytics.kpis.deltas.targetUnderHours', { hours: number(delta.value) })
  } else if (kpi.key === 'waiting_fulfillment') {
    label = t('analytics.kpis.deltas.oldestDays', { count: delta.value, days: number(delta.value) })
  } else {
    label = delta.display ?? ''
  }
  return { key: kpi.key, value, delta: { label, tone: TONES[delta.tone] } }
}
