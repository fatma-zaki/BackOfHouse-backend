import { format } from 'date-fns'
import type {
  AnalyticsDateRange,
  AnalyticsDateRangeKey,
  AnalyticsTabId,
  AnalyticsTopListing,
  ApiBreakdown,
  ApiKpi,
  ApiSeries,
} from '@/features/analytics/types/analytics.types'
import type { AdminSchema } from '@/lib/admin-api'
import { adminApi } from '@/lib/api-client'

export function toAnalyticsDateRangeKey(range: AnalyticsDateRange): AnalyticsDateRangeKey {
  return { from: format(range.from, 'yyyy-MM-dd'), to: format(range.to, 'yyyy-MM-dd') }
}

/** `GET /analytics/kpis` (analytics.view): the tab's KPIs against the previous period. */
export async function getAnalyticsKpis(range: AnalyticsDateRangeKey, tab: AnalyticsTabId): Promise<ApiKpi[]> {
  const { data } = await adminApi.get<{ data: ApiKpi[] }>('/analytics/kpis', {
    params: { ...range, tab: tab.toUpperCase() },
  })
  return data.data
}

/** `GET /analytics/series/{key}`. */
export async function getAnalyticsSeries(
  key: string,
  range: AnalyticsDateRangeKey,
  granularity: 'DAY' | 'WEEK' | 'MONTH' = 'WEEK',
): Promise<ApiSeries> {
  const { data } = await adminApi.get<{ data: ApiSeries }>(`/analytics/series/${key}`, {
    params: { ...range, granularity },
  })
  return data.data
}

/** `GET /analytics/breakdowns/{key}`. */
export async function getAnalyticsBreakdown(key: string, range: AnalyticsDateRangeKey): Promise<ApiBreakdown> {
  const { data } = await adminApi.get<{ data: ApiBreakdown }>(`/analytics/breakdowns/${key}`, { params: range })
  return data.data
}

type TopRow = {
  opportunity?: AdminSchema<'OpportunityAdmin'>
  views?: number
  applications?: number
  conversion?: number
}

/** `GET /analytics/top-opportunities`: listings by applications in the range. */
export async function getTopListings(range: AnalyticsDateRangeKey): Promise<AnalyticsTopListing[]> {
  const { data } = await adminApi.get<{ data: TopRow[] }>('/analytics/top-opportunities', {
    params: { ...range, limit: 5 },
  })
  return data.data.flatMap((row) =>
    row.opportunity
      ? [
          {
            id: row.opportunity.id,
            title: row.opportunity.title,
            company: row.opportunity.company?.name ?? '',
            views: row.views ?? 0,
            applications: row.applications ?? 0,
            conversion: Math.round((row.conversion ?? 0) * 1000) / 10,
          },
        ]
      : [],
  )
}
