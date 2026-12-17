import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { getCatalog, listExports, listScheduled } from '@/features/reports/api/reports-api'
import { reportsKeys } from '@/features/reports/query-keys'
import type { ReportsDateRangeKey } from '@/features/reports/types/reports.types'

export function useCatalog(range: ReportsDateRangeKey) {
  return useQuery({
    queryKey: reportsKeys.catalog(range),
    queryFn: () => getCatalog(range),
    placeholderData: keepPreviousData,
  })
}

/** Refreshes every few seconds while a file is being built. */
export function useExports() {
  return useQuery({
    queryKey: reportsKeys.exports(),
    queryFn: listExports,
    refetchInterval: (query) =>
      query.state.data?.some((e) => e.status === 'QUEUED' || e.status === 'PROCESSING') ? 4_000 : 60_000,
  })
}

export function useScheduledExports(enabled: boolean) {
  return useQuery({ queryKey: reportsKeys.scheduled(), queryFn: listScheduled, enabled })
}
