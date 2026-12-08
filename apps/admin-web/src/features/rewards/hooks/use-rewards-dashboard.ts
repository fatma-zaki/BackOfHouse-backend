import { keepPreviousData, useQuery } from '@tanstack/react-query'
import {
  getEarnRules,
  getLedger,
  getRewardsKpis,
  type LedgerFilters,
} from '@/features/rewards/api/get-rewards-dashboard'
import { rewardsKeys } from '@/features/rewards/query-keys'

export function useLedger(filters: LedgerFilters) {
  return useQuery({
    queryKey: rewardsKeys.ledger(filters),
    queryFn: () => getLedger(filters),
    placeholderData: keepPreviousData,
  })
}

export function useRewardsKpis(from: Date, to: Date) {
  return useQuery({
    queryKey: rewardsKeys.kpis(from, to),
    queryFn: () => getRewardsKpis({ from, to }),
    placeholderData: keepPreviousData,
  })
}

/** Earning rules need rewards.view; skip the call without it. */
export function useEarnRules(enabled: boolean) {
  return useQuery({
    queryKey: rewardsKeys.earnRules(),
    queryFn: getEarnRules,
    enabled,
  })
}
