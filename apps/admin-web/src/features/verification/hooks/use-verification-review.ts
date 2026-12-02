import { useQuery } from '@tanstack/react-query'
import {
  getVerificationCounts,
  getVerificationDetail,
  getVerificationList,
} from '@/features/verification/api/get-verification-review'
import { verificationKeys } from '@/features/verification/query-keys'
import type { VerificationTabId } from '@/features/verification/types/verification.types'

export function useVerificationList(tab: VerificationTabId) {
  return useQuery({
    queryKey: verificationKeys.list(tab),
    queryFn: () => getVerificationList(tab),
  })
}

export function useVerificationCounts() {
  return useQuery({
    queryKey: verificationKeys.counts(),
    queryFn: getVerificationCounts,
  })
}

/**
 * One request with its documents. Signed URLs last 5 minutes, so refetch after 4
 * and never keep a stale one around.
 */
export function useVerificationDetail(id: string | null) {
  return useQuery({
    queryKey: verificationKeys.detail(id ?? ''),
    queryFn: () => getVerificationDetail(id ?? ''),
    enabled: Boolean(id),
    staleTime: 4 * 60_000,
    gcTime: 4 * 60_000,
    refetchInterval: 4 * 60_000,
  })
}
