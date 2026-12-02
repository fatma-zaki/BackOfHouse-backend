import { BadgeCheck } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { TableSkeleton } from '@/components/shared/table-skeleton'
import { Pagination } from '@/components/shared/pagination'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardFooter } from '@/components/ui/card'
import { CompaniesStatusBadge } from '@/features/companies/components/companies-status-badge'
import { useDateFormat } from '@/lib/format'
import { cn } from '@/lib/utils'
import type {
  CompanyAvatarTone,
  CompanyRow,
} from '@/features/companies/types/companies.types'

const GRID =
  'grid min-w-[760px] grid-cols-[minmax(0,1.7fr)_minmax(5rem,0.8fr)_minmax(4.5rem,0.6fr)_minmax(5.5rem,0.7fr)_minmax(6.5rem,0.85fr)_minmax(3.5rem,0.5fr)] items-center'

const avatarToneClassNames: Record<CompanyAvatarTone, string> = {
  violet: 'bg-primary/15 text-primary',
  sky: 'bg-info/15 text-info',
  mint: 'bg-success/15 text-success',
  amber: 'bg-warning/15 text-warning',
  rose: 'bg-destructive/10 text-destructive',
  slate: 'bg-muted text-muted-foreground',
}

type CompaniesTableProps = {
  rows: readonly CompanyRow[]
  isLoading?: boolean
  /** A new page or filter is loading; the current rows stay, dimmed. */
  isRefreshing?: boolean
  page: number
  pageSize: number
  totalItems: number
  onPageChange: (page: number) => void
  onView: (id: string) => void
}

export function CompaniesTable({
  rows,
  isLoading = false,
  isRefreshing = false,
  page,
  pageSize,
  totalItems,
  onPageChange,
  onView,
}: CompaniesTableProps) {
  const { t, i18n } = useTranslation()
  const format = useDateFormat()

  return (
    <Card className="min-w-0 gap-0 overflow-hidden py-0 shadow-sm">
      <CardContent className="px-0 py-0">
        {isLoading ? (
          <div className="px-0 py-2">
            <TableSkeleton
              rows={7}
              columns={6}
              dense
              label={t('companies.states.loading')}
            />
          </div>
        ) : rows.length === 0 ? (
          <p className="px-4 py-12 text-center text-sm text-muted-foreground">
            {t('companies.states.emptyList')}
          </p>
        ) : (
          <div
            className={cn(
              'overflow-x-auto transition-opacity',
              isRefreshing && 'opacity-60',
            )}
            aria-busy={isRefreshing}
            role="table"
            aria-label={t('companies.title')}
          >
            <div
              role="row"
              className={cn(GRID, 'border-b border-border bg-muted/40')}
            >
              {(
                [
                  'company',
                  'city',
                  'followers',
                  'joined',
                  'verification',
                  'actions',
                ] as const
              ).map((col) => (
                <div
                  key={col}
                  role="columnheader"
                  className={cn(
                    'px-3 py-2.5 text-[11px] font-bold text-muted-foreground first:ps-4 last:pe-4',
                    col === 'actions' && 'sr-only',
                  )}
                >
                  {t(`companies.columns.${col}`)}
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
                    'min-h-[64px] border-b border-border last:border-b-0',
                  )}
                >
                  <div role="cell" className="min-w-0 px-3 py-2.5 ps-4">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={cn(
                          'inline-flex size-9 shrink-0 items-center justify-center rounded-full text-[11px] font-bold',
                          avatarToneClassNames[row.avatarTone],
                        )}
                        aria-hidden="true"
                      >
                        {row.initials}
                      </span>
                      <div className="min-w-0">
                        <p className="flex min-w-0 items-center gap-1 truncate text-[13px] font-bold text-foreground">
                          <span className="truncate">{row.name}</span>
                          {row.verified ? (
                            <BadgeCheck
                              className="size-3.5 shrink-0 text-primary"
                              aria-label={t('companies.verifiedBadge')}
                            />
                          ) : null}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {[
                            row.category
                              ? t(`companies.categories.${row.category}`)
                              : null,
                            row.featuredToWatch
                              ? t('companies.featuredToWatch')
                              : null,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div
                    role="cell"
                    className="px-3 py-2.5 text-[13px] text-muted-foreground"
                  >
                    {row.city ?? '—'}
                  </div>

                  <div
                    role="cell"
                    className="px-3 py-2.5 text-[13px] font-bold tabular-nums text-foreground"
                  >
                    {row.followers.toLocaleString(i18n.resolvedLanguage)}
                  </div>

                  <div
                    role="cell"
                    className="px-3 py-2.5 text-[13px] text-muted-foreground"
                  >
                    {row.createdAt ? format.monthYear(row.createdAt) : '—'}
                  </div>

                  <div role="cell" className="px-3 py-2.5">
                    <CompaniesStatusBadge
                      verificationStatusId={row.verificationStatusId}
                      className="rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                    >
                      {t(`companies.verification.${row.verificationStatusId}`)}
                    </CompaniesStatusBadge>
                  </div>

                  <div role="cell" className="px-3 py-2.5 pe-4 text-end">
                    <Button
                      type="button"
                      variant="link"
                      className="h-auto px-0 text-[13px] font-bold text-primary"
                      onClick={() => onView(row.id)}
                    >
                      {t('companies.actions.view')}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </CardContent>

      {!isLoading && totalItems > 0 ? (
        <CardFooter className="border-t bg-card px-4 py-3">
          <Pagination
            page={page}
            pageSize={pageSize}
            totalItems={totalItems}
            onPageChange={onPageChange}
            className="w-full"
          />
        </CardFooter>
      ) : null}
    </Card>
  )
}
