import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { getAuditActors, getAuditLog } from '@/features/audit/api/get-audit-dashboard'
import { auditKeys } from '@/features/audit/query-keys'
import type { AuditFilters } from '@/features/audit/types/audit.types'

export function useAuditLog(filters: AuditFilters) {
  return useQuery({
    queryKey: auditKeys.list(filters),
    queryFn: () => getAuditLog(filters),
    placeholderData: keepPreviousData,
  })
}

export function useAuditActors(enabled: boolean) {
  return useQuery({
    queryKey: [...auditKeys.all, 'actors'] as const,
    queryFn: getAuditActors,
    enabled,
    staleTime: 5 * 60_000,
  })
}
