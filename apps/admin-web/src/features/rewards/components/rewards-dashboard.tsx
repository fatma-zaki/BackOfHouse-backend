import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSession } from '@/app/providers/session'
import { ErrorState } from '@/components/shared/error-state'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import type { LedgerFilters } from '@/features/rewards/api/get-rewards-dashboard'
import { RewardsEarnRulesCard } from '@/features/rewards/components/rewards-earn-rules-card'
import { RewardsHeader } from '@/features/rewards/components/rewards-header'
import { RewardsKpiGrid } from '@/features/rewards/components/rewards-kpi-grid'
import { RewardsLedgerTable } from '@/features/rewards/components/rewards-ledger-table'
import { RewardsMainPanel } from '@/features/rewards/components/rewards-main-panel'
import { RewardsManualAdjustmentCard } from '@/features/rewards/components/rewards-manual-adjustment-card'
import { rewardsDefaultRange } from '@/features/rewards/constants'
import {
  useEarnRules,
  useLedger,
  useRewardsKpis,
} from '@/features/rewards/hooks/use-rewards-dashboard'
import {
  POINTS_TYPES,
  type PointsType,
  type RewardsTabId,
} from '@/features/rewards/types/rewards.types'

const PAGE_SIZE = 20

export function RewardsDashboard() {
  const { t } = useTranslation()
  const { hasPermission } = useSession()
  const [tab, setTab] = useState<RewardsTabId>('ledger')
  const [filters, setFilters] = useState<LedgerFilters>(() => ({
    ...rewardsDefaultRange(),
    type: 'all',
    page: 1,
    pageSize: PAGE_SIZE,
  }))

  const ledger = useLedger(filters)
  const kpis = useRewardsKpis(filters.from, filters.to)
  const earnRules = useEarnRules(hasPermission('rewards.view'))

  const update = (patch: Partial<LedgerFilters>) =>
    setFilters((current) => ({ ...current, ...patch, page: 1 }))

  return (
    <div className="flex flex-col gap-4">
      <RewardsHeader
        range={{ from: filters.from, to: filters.to }}
        onRangeChange={(range) => update({ from: range.from, to: range.to })}
      />

      {!ledger.isPending && ledger.isError ? (
        <ErrorState
          title={t('rewards.states.errorTitle')}
          description={t('rewards.states.errorDescription')}
          onRetry={() => {
            void ledger.refetch()
          }}
        />
      ) : (
        <>
          <RewardsKpiGrid kpis={kpis.data ?? []} isLoading={kpis.isPending} />

          <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_22.5rem]">
            <RewardsMainPanel
              tab={tab}
              onTabChange={setTab}
              toolbar={
                <Select
                  value={filters.type}
                  onValueChange={(type) =>
                    update({ type: type as PointsType | 'all' })
                  }
                >
                  <SelectTrigger
                    className="h-8 w-48 rounded-full text-xs font-bold"
                    aria-label={t('rewards.ledger.typeFilter')}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">
                      {t('rewards.ledger.allTypes')}
                    </SelectItem>
                    {POINTS_TYPES.map((type) => (
                      <SelectItem key={type} value={type}>
                        {t(`rewards.ledger.types.${type}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              }
              ledger={
                <RewardsLedgerTable
                  rows={ledger.data?.rows ?? []}
                  isLoading={ledger.isPending}
                  isRefreshing={ledger.isFetching && !ledger.isPending}
                  page={filters.page}
                  pageSize={filters.pageSize}
                  total={ledger.data?.total ?? 0}
                  onPageChange={(page) =>
                    setFilters((current) => ({ ...current, page }))
                  }
                />
              }
            />

            <aside className="flex min-w-0 flex-col gap-4">
              {hasPermission('rewards.view') ? (
                <RewardsEarnRulesCard
                  rules={earnRules.data ?? []}
                  isLoading={earnRules.isPending}
                />
              ) : null}
              {hasPermission('points.adjust') ? (
                <RewardsManualAdjustmentCard />
              ) : null}
            </aside>
          </div>
        </>
      )}
    </div>
  )
}
