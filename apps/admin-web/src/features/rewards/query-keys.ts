import type { LedgerFilters } from '@/features/rewards/api/get-rewards-dashboard'

export const rewardsKeys = {
  all: ['rewards'] as const,
  ledger: (filters: LedgerFilters) =>
    [...rewardsKeys.all, 'ledger', filters] as const,
  kpis: (from: Date, to: Date) =>
    [...rewardsKeys.all, 'kpis', from, to] as const,
  earnRules: () => [...rewardsKeys.all, 'earnRules'] as const,
}
