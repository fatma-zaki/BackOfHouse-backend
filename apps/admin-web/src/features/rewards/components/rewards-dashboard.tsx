import { Plus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSession } from '@/app/providers/session'
import { ErrorState } from '@/components/shared/error-state'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import type { LedgerFilters } from '@/features/rewards/api/get-rewards-dashboard'
import type { RedemptionFilters } from '@/features/rewards/api/rewards-catalog'
import { RewardFormDialog } from '@/features/rewards/components/reward-form-dialog'
import { RewardsCatalogTable } from '@/features/rewards/components/rewards-catalog-table'
import { RewardsEarnRulesCard } from '@/features/rewards/components/rewards-earn-rules-card'
import { RewardsHeader } from '@/features/rewards/components/rewards-header'
import { RewardsKpiGrid } from '@/features/rewards/components/rewards-kpi-grid'
import { RewardsLedgerTable } from '@/features/rewards/components/rewards-ledger-table'
import { RewardsMainPanel } from '@/features/rewards/components/rewards-main-panel'
import { RewardsManualAdjustmentCard } from '@/features/rewards/components/rewards-manual-adjustment-card'
import { RewardsRedemptionsTable } from '@/features/rewards/components/rewards-redemptions-table'
import { rewardsDefaultRange } from '@/features/rewards/constants'
import {
  useCatalog,
  useEarnRules,
  useLedger,
  useRedemptions,
  useRewardsKpis,
} from '@/features/rewards/hooks/use-rewards-dashboard'
import {
  POINTS_TYPES,
  REDEMPTION_STATUSES,
  type PointsType,
  type RedemptionStatus,
  type RewardRow,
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

  const [redemptionFilters, setRedemptionFilters] = useState<RedemptionFilters>(
    { status: 'PENDING_FULFILMENT', page: 1, pageSize: PAGE_SIZE },
  )
  /** Undefined: closed; null: a new reward. */
  const [editing, setEditing] = useState<RewardRow | null | undefined>()

  const canViewRewards = hasPermission('rewards.view')
  const ledger = useLedger(filters)
  const kpis = useRewardsKpis(filters.from, filters.to)
  const earnRules = useEarnRules(canViewRewards)
  const catalog = useCatalog(canViewRewards && tab !== 'ledger')
  const redemptions = useRedemptions(
    redemptionFilters,
    canViewRewards && tab === 'redemptions',
  )

  const update = (patch: Partial<LedgerFilters>) =>
    setFilters((current) => ({ ...current, ...patch, page: 1 }))

  const active = tab === 'ledger' ? ledger : tab === 'catalog' ? catalog : redemptions
  const kpiCards =
    tab === 'ledger'
      ? { data: kpis.data ?? [], isPending: kpis.isPending }
      : { data: catalog.data?.kpis ?? [], isPending: catalog.isPending }

  const toolbar =
    tab === 'ledger' ? (
      <Select
        value={filters.type}
        onValueChange={(type) => update({ type: type as PointsType | 'all' })}
      >
        <SelectTrigger
          className="h-8 w-48 rounded-full text-xs font-bold"
          aria-label={t('rewards.ledger.typeFilter')}
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">{t('rewards.ledger.allTypes')}</SelectItem>
          {POINTS_TYPES.map((type) => (
            <SelectItem key={type} value={type}>
              {t(`rewards.ledger.types.${type}`)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    ) : tab === 'catalog' ? (
      hasPermission('rewards.manage') ? (
        <Button
          type="button"
          size="sm"
          className="rounded-full"
          onClick={() => setEditing(null)}
        >
          <Plus aria-hidden="true" />
          {t('rewards.catalog.add')}
        </Button>
      ) : null
    ) : (
      <Select
        value={redemptionFilters.status}
        onValueChange={(status) =>
          setRedemptionFilters((current) => ({
            ...current,
            status: status as RedemptionStatus | 'all',
            page: 1,
          }))
        }
      >
        <SelectTrigger
          className="h-8 w-48 rounded-full text-xs font-bold"
          aria-label={t('rewards.redemptions.statusFilter')}
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">{t('rewards.redemptions.allStatuses')}</SelectItem>
          {REDEMPTION_STATUSES.map((status) => (
            <SelectItem key={status} value={status}>
              {t(`rewards.redemptions.statuses.${status}`)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    )

  return (
    <div className="flex flex-col gap-4">
      <RewardsHeader
        range={{ from: filters.from, to: filters.to }}
        onRangeChange={(range) => update({ from: range.from, to: range.to })}
      />

      {!active.isPending && active.isError ? (
        <ErrorState
          title={t('rewards.states.errorTitle')}
          description={t('rewards.states.errorDescription')}
          onRetry={() => {
            void active.refetch()
          }}
        />
      ) : (
        <>
          <RewardsKpiGrid
            kpis={kpiCards.data}
            isLoading={kpiCards.isPending && (tab === 'ledger' || canViewRewards)}
            columns={tab === 'ledger' ? 3 : 4}
          />

          <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_22.5rem]">
            <RewardsMainPanel tab={tab} onTabChange={setTab} toolbar={toolbar}>
              {tab === 'ledger' ? (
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
              ) : !canViewRewards ? (
                <p className="px-4 py-12 text-center text-sm text-muted-foreground">
                  {t('rewards.states.noAccess')}
                </p>
              ) : tab === 'catalog' ? (
                <RewardsCatalogTable
                  rewards={catalog.data?.rewards ?? []}
                  isLoading={catalog.isPending}
                  canManage={hasPermission('rewards.manage')}
                  onEdit={setEditing}
                />
              ) : (
                <RewardsRedemptionsTable
                  rows={redemptions.data?.rows ?? []}
                  isLoading={redemptions.isPending}
                  isRefreshing={redemptions.isFetching && !redemptions.isPending}
                  canFulfil={hasPermission('rewards.fulfil')}
                  page={redemptionFilters.page}
                  pageSize={redemptionFilters.pageSize}
                  total={redemptions.data?.total ?? 0}
                  onPageChange={(page) =>
                    setRedemptionFilters((current) => ({ ...current, page }))
                  }
                />
              )}
            </RewardsMainPanel>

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

      <RewardFormDialog
        open={editing !== undefined}
        reward={editing ?? null}
        onOpenChange={(open) => {
          if (!open) setEditing(undefined)
        }}
      />
    </div>
  )
}
