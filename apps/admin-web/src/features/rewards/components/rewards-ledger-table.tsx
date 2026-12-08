import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Pagination } from '@/components/shared/pagination'
import { TableSkeleton } from '@/components/shared/table-skeleton'
import type { LedgerRow } from '@/features/rewards/types/rewards.types'
import { useDateFormat } from '@/lib/format'
import { cn } from '@/lib/utils'

const GRID =
  'grid min-w-[680px] grid-cols-[minmax(5rem,0.6fr)_minmax(0,1.2fr)_minmax(0,1.5fr)_minmax(4rem,0.5fr)] items-center gap-2'

type RewardsLedgerTableProps = {
  rows: readonly LedgerRow[]
  isLoading?: boolean
  isRefreshing?: boolean
  page: number
  pageSize: number
  total: number
  onPageChange: (page: number) => void
}

/** Every member's points (`GET /points/ledger`), newest first. */
export function RewardsLedgerTable({
  rows,
  isLoading = false,
  isRefreshing = false,
  page,
  pageSize,
  total,
  onPageChange,
}: RewardsLedgerTableProps) {
  const { t, i18n } = useTranslation()
  const format = useDateFormat()

  if (isLoading) {
    return (
      <div className="py-2">
        <TableSkeleton
          rows={8}
          columns={4}
          dense
          label={t('rewards.states.loading')}
        />
      </div>
    )
  }
  if (rows.length === 0) {
    return (
      <p className="px-4 py-12 text-center text-sm text-muted-foreground">
        {t('rewards.ledger.empty')}
      </p>
    )
  }

  return (
    <div className="flex flex-col">
      <div
        role="table"
        aria-label={t('rewards.tabs.ledger')}
        aria-busy={isRefreshing}
        className={cn(
          'overflow-x-auto transition-opacity',
          isRefreshing && 'opacity-60',
        )}
      >
        <div
          role="row"
          className={cn(GRID, 'border-b border-border bg-muted/40 px-4 py-2.5')}
        >
          {(['date', 'member', 'activity', 'points'] as const).map((col) => (
            <div
              key={col}
              role="columnheader"
              className="text-[11px] font-bold text-muted-foreground last:text-end"
            >
              {t(`rewards.ledger.columns.${col}`)}
            </div>
          ))}
        </div>
        <div role="rowgroup">
          {rows.map((row) => (
            <div
              key={row.id}
              role="row"
              className={cn(
                GRID,
                'border-b border-border px-4 py-3 last:border-b-0',
              )}
            >
              <div role="cell" className="text-[13px] text-muted-foreground">
                {format.shortDate(row.createdAt)}
              </div>
              <div
                role="cell"
                className="min-w-0 truncate text-[13px] font-bold"
              >
                {row.memberId ? (
                  <Link
                    to={`/admin/users/${row.memberId}`}
                    className="text-primary hover:underline"
                  >
                    {row.memberName ?? '—'}
                  </Link>
                ) : (
                  '—'
                )}
              </div>
              <div role="cell" className="min-w-0">
                <p className="truncate text-[13px] text-foreground">
                  {row.title ?? t(`rewards.ledger.types.${row.type}`)}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {[
                    t(`rewards.ledger.types.${row.type}`),
                    row.createdBy
                      ? t('rewards.ledger.by', { name: row.createdBy })
                      : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
              <div
                role="cell"
                className={cn(
                  'text-end text-[13px] font-bold tabular-nums',
                  row.amount >= 0 ? 'text-success' : 'text-destructive',
                )}
              >
                {row.amount >= 0 ? '+' : ''}
                {row.amount.toLocaleString(i18n.resolvedLanguage)}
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
    </div>
  )
}
