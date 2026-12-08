import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Pencil } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { TableSkeleton } from '@/components/shared/table-skeleton'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { saveReward } from '@/features/rewards/api/rewards-catalog'
import { rewardsKeys } from '@/features/rewards/query-keys'
import type { RewardRow } from '@/features/rewards/types/rewards.types'
import { cn } from '@/lib/utils'

const GRID =
  'grid min-w-[720px] grid-cols-[minmax(0,1.8fr)_minmax(5rem,0.7fr)_minmax(4rem,0.5fr)_minmax(5rem,0.6fr)_minmax(4.5rem,0.5fr)_2.5rem] items-center gap-2'

type RewardsCatalogTableProps = {
  rewards: readonly RewardRow[]
  isLoading?: boolean
  /** rewards.manage: switch rewards on/off and edit them. */
  canManage: boolean
  onEdit: (reward: RewardRow) => void
}

/** The rewards catalog (`GET /rewards`). */
export function RewardsCatalogTable({
  rewards,
  isLoading = false,
  canManage,
  onEdit,
}: RewardsCatalogTableProps) {
  const { t, i18n } = useTranslation()
  const queryClient = useQueryClient()
  const number = (n: number) => n.toLocaleString(i18n.resolvedLanguage)

  const toggle = useMutation({
    mutationFn: ({ id, live }: { id: string; live: boolean }) =>
      saveReward(id, { live }),
    onSuccess: async (_, { live }) => {
      toast.success(
        t(live ? 'rewards.catalog.switchedOn' : 'rewards.catalog.switchedOff'),
      )
      await queryClient.invalidateQueries({ queryKey: rewardsKeys.catalog() })
    },
    onError: () => toast.error(t('rewards.catalog.saveFailed')),
  })

  if (isLoading) {
    return (
      <div className="py-2">
        <TableSkeleton
          rows={6}
          columns={5}
          dense
          label={t('rewards.states.loading')}
        />
      </div>
    )
  }
  if (rewards.length === 0) {
    return (
      <p className="px-4 py-12 text-center text-sm text-muted-foreground">
        {t('rewards.states.emptyCatalog')}
      </p>
    )
  }

  return (
    <div role="table" aria-label={t('rewards.tabs.catalog')} className="overflow-x-auto">
      <div
        role="row"
        className={cn(GRID, 'border-b border-border bg-muted/40 px-4 py-2.5')}
      >
        {(['reward', 'kind', 'cost', 'stock', 'live'] as const).map((col) => (
          <div
            key={col}
            role="columnheader"
            className="text-[11px] font-bold text-muted-foreground"
          >
            {t(`rewards.catalog.columns.${col}`)}
          </div>
        ))}
        <div role="columnheader" className="sr-only">
          {t('actions.edit')}
        </div>
      </div>
      <div role="rowgroup">
        {rewards.map((reward) => {
          const title =
            (i18n.resolvedLanguage?.startsWith('ar') && reward.titleAr) ||
            reward.titleEn
          return (
            <div
              key={reward.id}
              role="row"
              className={cn(GRID, 'border-b border-border px-4 py-3 last:border-b-0')}
            >
              <div role="cell" className="min-w-0">
                <p className="truncate text-[13px] font-bold text-foreground">
                  {title}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {[
                    t(`rewards.catalog.categories.${reward.category}`),
                    reward.partner,
                    reward.requiredLevel
                      ? t('rewards.catalog.level', { level: reward.requiredLevel })
                      : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
              <div role="cell" className="text-[13px] text-muted-foreground">
                {t(`rewards.catalog.kinds.${reward.kind}`)}
              </div>
              <div role="cell" className="text-[13px] font-bold tabular-nums">
                {number(reward.cost)}
              </div>
              <div role="cell" className="text-[13px] tabular-nums text-muted-foreground">
                {reward.stock === null
                  ? t('rewards.catalog.unlimited')
                  : number(reward.stock)}
                <span className="block text-[11px]">
                  {t('rewards.catalog.redeemed', {
                    value: number(reward.redeemedCount),
                  })}
                </span>
              </div>
              <div role="cell">
                <Switch
                  checked={reward.live}
                  disabled={!canManage || toggle.isPending}
                  aria-label={t('rewards.catalog.liveToggle', { title })}
                  onCheckedChange={(live) => toggle.mutate({ id: reward.id, live })}
                />
              </div>
              <div role="cell" className="text-end">
                {canManage ? (
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="size-8"
                    aria-label={t('rewards.catalog.editReward', { title })}
                    onClick={() => onEdit(reward)}
                  >
                    <Pencil className="size-4" aria-hidden="true" />
                  </Button>
                ) : null}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
