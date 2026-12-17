import type { AnalyticsDateRangeKey } from '@/features/analytics/types/analytics.types'

export const analyticsKeys = {
  all: ['analytics'] as const,
  kpis: (range: AnalyticsDateRangeKey, tab: string) =>
    [...analyticsKeys.all, 'kpis', range.from, range.to, tab] as const,
  series: (key: string, range: AnalyticsDateRangeKey) =>
    [...analyticsKeys.all, 'series', key, range.from, range.to] as const,
  breakdown: (key: string, range: AnalyticsDateRangeKey) =>
    [...analyticsKeys.all, 'breakdown', key, range.from, range.to] as const,
  top: (range: AnalyticsDateRangeKey) =>
    [...analyticsKeys.all, 'top', range.from, range.to] as const,
}
