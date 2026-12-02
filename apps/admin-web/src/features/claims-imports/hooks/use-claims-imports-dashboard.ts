import { useQuery } from '@tanstack/react-query'
import {
  getClaimCounts,
  getClaims,
} from '@/features/claims-imports/api/get-claims-imports-dashboard'
import { claimsImportsKeys } from '@/features/claims-imports/query-keys'
import type { ClaimsTabId } from '@/features/claims-imports/types/claims-imports.types'

export function useClaims(tab: ClaimsTabId) {
  return useQuery({
    queryKey: claimsImportsKeys.claims(tab),
    queryFn: () => getClaims(tab),
  })
}

export function useClaimCounts() {
  return useQuery({
    queryKey: claimsImportsKeys.counts(),
    queryFn: getClaimCounts,
  })
}
