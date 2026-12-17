import { keepPreviousData, useQuery } from '@tanstack/react-query'
import {
  getAnalyticsBreakdown,
  getAnalyticsKpis,
  getAnalyticsSeries,
  getTopListings,
} from '@/features/analytics/api/analytics-api'
import { analyticsKeys } from '@/features/analytics/query-keys'
import type { AnalyticsDateRangeKey, AnalyticsTabId } from '@/features/analytics/types/analytics.types'

export function useAnalyticsKpis(range: AnalyticsDateRangeKey, tab: AnalyticsTabId) {
  return useQuery({
    queryKey: analyticsKeys.kpis(range, tab),
    queryFn: () => getAnalyticsKpis(range, tab),
    placeholderData: keepPreviousData,
  })
}

export function useAnalyticsSeries(key: string, range: AnalyticsDateRangeKey, enabled: boolean) {
  return useQuery({
    queryKey: analyticsKeys.series(key, range),
    queryFn: () => getAnalyticsSeries(key, range),
    enabled,
  })
}

export function useAnalyticsBreakdown(key: string, range: AnalyticsDateRangeKey, enabled: boolean) {
  return useQuery({
    queryKey: analyticsKeys.breakdown(key, range),
    queryFn: () => getAnalyticsBreakdown(key, range),
    enabled,
  })
}

export function useTopListings(range: AnalyticsDateRangeKey, enabled: boolean) {
  return useQuery({
    queryKey: analyticsKeys.top(range),
    queryFn: () => getTopListings(range),
    enabled,
  })
}
