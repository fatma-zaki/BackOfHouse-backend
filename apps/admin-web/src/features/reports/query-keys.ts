import type { ReportsDateRangeKey } from '@/features/reports/types/reports.types'

export const reportsKeys = {
  all: ['reports'] as const,
  catalog: (range: ReportsDateRangeKey) => [...reportsKeys.all, 'catalog', range.from, range.to] as const,
  exports: () => [...reportsKeys.all, 'exports'] as const,
  scheduled: () => [...reportsKeys.all, 'scheduled'] as const,
}
