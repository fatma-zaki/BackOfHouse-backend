import { useQuery } from '@tanstack/react-query'
import {
  getImport,
  getImportEvents,
  listImports,
} from '@/features/claims-imports/api/imports-api'
import { claimsImportsKeys } from '@/features/claims-imports/query-keys'

/** Refreshes every few seconds while an import is being written. */
export function useImports(enabled: boolean) {
  return useQuery({
    queryKey: claimsImportsKeys.imports(),
    queryFn: listImports,
    enabled,
    refetchInterval: (query) =>
      query.state.data?.some((job) => job.status === 'PROCESSING' || job.status === 'VALIDATING')
        ? 5_000
        : 60_000,
  })
}

export function useImport(id: string | null) {
  return useQuery({
    queryKey: claimsImportsKeys.importJob(id ?? ''),
    queryFn: () => getImport(id ?? ''),
    enabled: Boolean(id),
    refetchInterval: (query) =>
      query.state.data?.status === 'PROCESSING' ? 3_000 : false,
  })
}

export function useImportEvents(enabled: boolean) {
  return useQuery({
    queryKey: claimsImportsKeys.importEvents(),
    queryFn: getImportEvents,
    enabled,
    staleTime: 5 * 60_000,
  })
}
