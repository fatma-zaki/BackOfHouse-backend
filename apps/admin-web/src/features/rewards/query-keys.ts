import type { LedgerFilters } from '@/features/rewards/api/get-rewards-dashboard'
import type { RedemptionFilters } from '@/features/rewards/api/rewards-catalog'

export const rewardsKeys = {
  all: ['rewards'] as const,
  ledger: (filters: LedgerFilters) =>
    [...rewardsKeys.all, 'ledger', filters] as const,
  kpis: (from: Date, to: Date) =>
    [...rewardsKeys.all, 'kpis', from, to] as const,
  earnRules: () => [...rewardsKeys.all, 'earnRules'] as const,
  catalog: () => [...rewardsKeys.all, 'catalog'] as const,
  redemptions: (filters: RedemptionFilters) =>
    [...rewardsKeys.all, 'redemptions', filters] as const,
}
