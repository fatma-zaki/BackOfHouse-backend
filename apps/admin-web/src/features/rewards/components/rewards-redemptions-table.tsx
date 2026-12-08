import { useMutation, useQueryClient } from '@tanstack/react-query'
import { BadgeCheck } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { Pagination } from '@/components/shared/pagination'
import {
  StatusBadge,
  type StatusBadgeStatus,
} from '@/components/shared/status-badge'
import { TableSkeleton } from '@/components/shared/table-skeleton'
import { Button } from '@/components/ui/button'
import { fulfilRedemption } from '@/features/rewards/api/rewards-catalog'
import { rewardsKeys } from '@/features/rewards/query-keys'
import type {
  RedemptionRow,
  RedemptionStatus,
} from '@/features/rewards/types/rewards.types'
import { apiErrorCode } from '@/lib/api-client'
import { useDateFormat } from '@/lib/format'
import { cn } from '@/lib/utils'

const GRID =
  'grid min-w-[760px] grid-cols-[minmax(5rem,0.6fr)_minmax(0,1.2fr)_minmax(0,1.4fr)_minmax(4rem,0.5fr)_minmax(7rem,0.8fr)_minmax(5.5rem,0.6fr)] items-center gap-2'

const STATUS_TONE: Record<RedemptionStatus, StatusBadgeStatus> = {
  PENDING_FULFILMENT: 'warning',
  FULFILLED: 'success',
  CANCELLED: 'neutral',
}

type RewardsRedemptionsTableProps = {
  rows: readonly RedemptionRow[]
  isLoading?: boolean
  isRefreshing?: boolean
  /** rewards.fulfil: mark pending redemptions as fulfilled. */
  canFulfil: boolean
  page: number
  pageSize: number
  total: number
  onPageChange: (page: number) => void
}

/** Redemptions (`GET /redemptions`), newest first. */
export function RewardsRedemptionsTable({
  rows,
  isLoading = false,
  isRefreshing = false,
  canFulfil,
  page,
  pageSize,
  total,
  onPageChange,
}: RewardsRedemptionsTableProps) {
  const { t, i18n } = useTranslation()
  const format = useDateFormat()
  const queryClient = useQueryClient()
  const [pending, setPending] = useState<RedemptionRow | null>(null)

  const fulfil = useMutation({
    mutationFn: (id: string) => fulfilRedemption(id),
    onSuccess: async () => {
      toast.success(t('rewards.redemptions.fulfilled'))
      setPending(null)
      await queryClient.invalidateQueries({ queryKey: rewardsKeys.all })
    },
    onError: async (error) => {
      if (apiErrorCode(error) === 'INVALID_TRANSITION') {
        toast.error(t('rewards.redemptions.notPending'))
        setPending(null)
        await queryClient.invalidateQueries({ queryKey: rewardsKeys.all })
      } else {
        toast.error(t('rewards.redemptions.fulfilFailed'))
      }
    },
  })

  if (isLoading) {
    return (
      <div className="py-2">
        <TableSkeleton
          rows={8}
          columns={5}
          dense
          label={t('rewards.states.loading')}
        />
      </div>
    )
  }
  if (rows.length === 0) {
    return (
      <p className="px-4 py-12 text-center text-sm text-muted-foreground">
        {t('rewards.redemptions.empty')}
      </p>
    )
  }

  return (
    <div className="flex flex-col">
      <div
        role="table"
        aria-label={t('rewards.tabs.redemptions')}
        aria-busy={isRefreshing}
        className={cn('overflow-x-auto transition-opacity', isRefreshing && 'opacity-60')}
      >
        <div
          role="row"
          className={cn(GRID, 'border-b border-border bg-muted/40 px-4 py-2.5')}
        >
          {(['date', 'member', 'reward', 'points', 'status'] as const).map(
            (col) => (
              <div
                key={col}
                role="columnheader"
                className="text-[11px] font-bold text-muted-foreground"
              >
                {t(`rewards.redemptions.columns.${col}`)}
              </div>
            ),
          )}
          <div role="columnheader" className="sr-only">
            {t('rewards.redemptions.fulfil')}
          </div>
        </div>
        <div role="rowgroup">
          {rows.map((row) => (
            <div
              key={row.id}
              role="row"
              className={cn(GRID, 'border-b border-border px-4 py-3 last:border-b-0')}
            >
              <div role="cell" className="text-[13px] text-muted-foreground">
                {row.createdAt ? format.shortDate(row.createdAt) : '—'}
              </div>
              <div role="cell" className="flex min-w-0 items-center gap-1 text-[13px] font-bold">
                {row.memberId ? (
                  <Link
                    to={`/admin/users/${row.memberId}`}
                    className="truncate text-primary hover:underline"
                  >
                    {row.memberName ?? '—'}
                  </Link>
                ) : (
                  '—'
                )}
                {row.memberVerified ? (
                  <BadgeCheck
                    className="size-3.5 shrink-0 text-primary"
                    aria-label={t('rewards.redemptions.verified')}
                  />
                ) : null}
              </div>
              <div role="cell" className="min-w-0">
                <p className="truncate text-[13px] text-foreground">
                  {row.rewardTitle}
                </p>
                {row.code ? (
                  <p className="truncate font-mono text-xs text-muted-foreground" dir="ltr">
                    {row.code}
                  </p>
                ) : null}
              </div>
              <div role="cell" className="text-[13px] font-bold tabular-nums">
                {row.pointsSpent.toLocaleString(i18n.resolvedLanguage)}
              </div>
              <div role="cell">
                <StatusBadge
                  status={STATUS_TONE[row.status]}
                  className="rounded-full px-2 py-0.5 text-[11px]"
                >
                  {t(`rewards.redemptions.statuses.${row.status}`)}
                </StatusBadge>
                {row.fulfilledAt ? (
                  <span className="mt-0.5 block text-[11px] text-muted-foreground">
                    {format.shortDate(row.fulfilledAt)}
                  </span>
                ) : null}
              </div>
              <div role="cell" className="text-end">
                {canFulfil && row.status === 'PENDING_FULFILMENT' ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setPending(row)}
                  >
                    {t('rewards.redemptions.fulfil')}
                  </Button>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="border-t px-4 py-3">
        <Pagination
          page={page}
          pageSize={pageSize}
          totalItems={total}
          onPageChange={onPageChange}
          className="w-full"
        />
      </div>

      <ConfirmDialog
        open={pending !== null}
        onOpenChange={(open) => {
          if (!open && !fulfil.isPending) setPending(null)
        }}
        title={t('rewards.redemptions.confirmTitle')}
        description={t('rewards.redemptions.confirmDescription', {
          reward: pending?.rewardTitle ?? '',
          member: pending?.memberName ?? '—',
        })}
        confirmLabel={t('rewards.redemptions.fulfil')}
        isLoading={fulfil.isPending}
        onConfirm={() => {
          if (pending) fulfil.mutate(pending.id)
        }}
      />
    </div>
  )
}
