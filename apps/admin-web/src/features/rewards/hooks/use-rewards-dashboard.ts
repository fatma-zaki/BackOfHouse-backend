import { keepPreviousData, useQuery } from '@tanstack/react-query'
import {
  getEarnRules,
  getLedger,
  getRewardsKpis,
  type LedgerFilters,
} from '@/features/rewards/api/get-rewards-dashboard'
import {
  getCatalog,
  getRedemptions,
  type RedemptionFilters,
} from '@/features/rewards/api/rewards-catalog'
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

/** The catalog and its KPIs (rewards.view). */
export function useCatalog(enabled: boolean) {
  return useQuery({
    queryKey: rewardsKeys.catalog(),
    queryFn: getCatalog,
    enabled,
  })
}

export function useRedemptions(filters: RedemptionFilters, enabled: boolean) {
  return useQuery({
    queryKey: rewardsKeys.redemptions(filters),
    queryFn: () => getRedemptions(filters),
    placeholderData: keepPreviousData,
    enabled,
  })
}
