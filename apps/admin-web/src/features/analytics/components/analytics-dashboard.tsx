import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ErrorState } from '@/components/shared/error-state'
import { toAnalyticsDateRangeKey } from '@/features/analytics/api/analytics-api'
import { AnalyticsApplicationsByType } from '@/features/analytics/components/analytics-applications-by-type'
import { AnalyticsEventAttendance } from '@/features/analytics/components/analytics-event-attendance'
import { AnalyticsHeader } from '@/features/analytics/components/analytics-header'
import { AnalyticsKpiGrid } from '@/features/analytics/components/analytics-kpi-grid'
import { AnalyticsMembersByCity } from '@/features/analytics/components/analytics-members-by-city'
import { AnalyticsRedemptionsByReward } from '@/features/analytics/components/analytics-redemptions-by-reward'
import { AnalyticsTabs } from '@/features/analytics/components/analytics-tabs'
import { AnalyticsTopListingsTable } from '@/features/analytics/components/analytics-top-listings-table'
import { AnalyticsWeeklyActiveChart } from '@/features/analytics/components/analytics-weekly-active-chart'
import { analyticsDefaultRange } from '@/features/analytics/constants'
import {
  useAnalyticsBreakdown,
  useAnalyticsKpis,
  useAnalyticsSeries,
  useTopListings,
} from '@/features/analytics/hooks/use-analytics'
import { formatKpi } from '@/features/analytics/lib/kpi-format'
import type {
  AnalyticsDateRange,
  AnalyticsMeterItem,
  AnalyticsTabId,
  ApiBreakdown,
} from '@/features/analytics/types/analytics.types'

/** Breakdown items as meters. `keys` are labels the client words (OTHER, UNKNOWN, listing types). */
function meters(
  breakdown: ApiBreakdown | undefined,
  word: (label: string) => string | undefined,
  display?: (value: number) => string,
): AnalyticsMeterItem[] | undefined {
  return breakdown?.items.map((item, index) => {
    const label = item.label ?? ''
    return {
      id: `${index}-${label}`,
      label: word(label) ?? label,
      value: item.value ?? 0,
      display: display?.(item.value ?? 0),
    }
  })
}

/** Analytics: range + tab, each section loaded on its own (contracts/admin /analytics/*). */
export function AnalyticsDashboard() {
  const { t, i18n } = useTranslation()
  const locale = i18n.resolvedLanguage?.startsWith('ar') ? 'ar' : 'en'

  const [range, setRange] = useState<AnalyticsDateRange>(() => analyticsDefaultRange())
  const [tab, setTab] = useState<AnalyticsTabId>('overview')
  const rangeKey = toAnalyticsDateRangeKey(range)

  const showUsers = tab === 'overview' || tab === 'users'
  const showMarketplace = tab === 'overview' || tab === 'marketplace'

  const kpis = useAnalyticsKpis(rangeKey, tab)
  const weekly = useAnalyticsSeries('active_users', rangeKey, showUsers)
  const cities = useAnalyticsBreakdown('members_by_city', rangeKey, showUsers)
  const types = useAnalyticsBreakdown('applications_by_type', rangeKey, showMarketplace)
  const top = useTopListings(rangeKey, showMarketplace)
  const attendance = useAnalyticsBreakdown('event_attendance', rangeKey, tab === 'events')
  const rewards = useAnalyticsBreakdown('redemptions_by_reward', rangeKey, tab === 'rewards')

  const kpiTiles = useMemo(() => (kpis.data ?? []).map((kpi) => formatKpi(kpi, t, locale)), [kpis.data, t, locale])
  const percent = (value: number) => t('analytics.kpis.percentValue', { value: new Intl.NumberFormat(locale).format(value) })
  const otherOrUnknown = (label: string) =>
    label === 'OTHER' ? t('analytics.cities.other') : label === 'UNKNOWN' ? t('analytics.cities.unknown') : undefined

  return (
    <div className="flex flex-col gap-4">
      <AnalyticsHeader range={range} onRangeChange={setRange} />
      <AnalyticsTabs value={tab} onChange={setTab} />

      {!kpis.isPending && kpis.isError ? (
        <ErrorState
          title={t('analytics.states.errorTitle')}
          description={t('analytics.states.errorDescription')}
          onRetry={() => {
            void kpis.refetch()
          }}
        />
      ) : (
        <>
          <AnalyticsKpiGrid kpis={kpiTiles} isLoading={kpis.isPending} />

          {showUsers ? (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
              <AnalyticsWeeklyActiveChart
                weeklyActive={weekly.data?.points.map((point) => ({ t: point.t ?? '', value: point.v ?? 0 }))}
                summary={locale === 'en' ? weekly.data?.summary : undefined}
                isLoading={weekly.isPending}
              />
              <AnalyticsMembersByCity items={meters(cities.data, otherOrUnknown)} isLoading={cities.isPending} />
            </div>
          ) : null}

          {showMarketplace ? (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
              <AnalyticsApplicationsByType
                items={meters(types.data, (label) => t(`analytics.listingTypes.${label}`))}
                isLoading={types.isPending}
              />
              <AnalyticsTopListingsTable listings={top.data} isLoading={top.isPending} />
            </div>
          ) : null}

          {tab === 'events' ? (
            <AnalyticsEventAttendance
              items={meters(attendance.data, () => undefined, percent)}
              isLoading={attendance.isPending}
            />
          ) : null}

          {tab === 'rewards' ? (
            <AnalyticsRedemptionsByReward
              items={meters(rewards.data, otherOrUnknown)}
              isLoading={rewards.isPending}
            />
          ) : null}
        </>
      )}
    </div>
  )
}
