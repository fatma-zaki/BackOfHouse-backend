import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Pagination } from '@/components/shared/pagination'
import { TableSkeleton } from '@/components/shared/table-skeleton'
import { Card, CardContent, CardFooter } from '@/components/ui/card'
import { AuditActionBadge } from '@/features/audit/components/audit-action-badge'
import type { AuditEntry } from '@/features/audit/types/audit.types'
import { cn } from '@/lib/utils'

const GRID =
  'grid min-w-[760px] grid-cols-[minmax(6.5rem,0.75fr)_minmax(0,1.2fr)_minmax(0,1.1fr)_minmax(0,1.35fr)_minmax(0,1.2fr)] items-center'

const TONES = [
  'bg-primary/15 text-primary',
  'bg-info/15 text-info',
  'bg-success/15 text-success',
  'bg-warning/15 text-warning',
  'bg-destructive/10 text-destructive',
]

function toneFor(id: string | undefined): string {
  if (!id) return 'bg-muted text-muted-foreground'
  let hash = 0
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) | 0
  return TONES[Math.abs(hash) % TONES.length]
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || '·'
}

/** "opportunity.request_changes" → "Opportunity request changes" when no label exists. */
function humanize(action: string): string {
  const text = action.replace(/[._]/g, ' ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** Where a target lives in the back office, if it has a page. */
function targetLink(target: NonNullable<AuditEntry['target']>): string | null {
  if (!target.id) return null
  if (target.type === 'user') return `/admin/users/${target.id}`
  if (target.type === 'support_ticket') return `/admin/support?ticket=${target.id}`
  return null
}

type AuditTableProps = {
  entries: readonly AuditEntry[]
  isLoading?: boolean
  isRefreshing?: boolean
  page: number
  pageSize: number
  totalItems: number
  onPageChange: (page: number) => void
}

export function AuditTable({
  entries,
  isLoading = false,
  isRefreshing = false,
  page,
  pageSize,
  totalItems,
  onPageChange,
}: AuditTableProps) {
  const { t, i18n } = useTranslation()
  const language = i18n.resolvedLanguage ?? 'en'
  const when = (iso: string) =>
    new Date(iso).toLocaleString(language, {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    })

  return (
    <Card className="min-w-0 gap-0 overflow-hidden py-0 shadow-sm">
      <CardContent className="px-0 py-0">
        {isLoading ? (
          <div className="px-0 py-2">
            <TableSkeleton rows={8} columns={5} dense label={t('audit.states.loading')} />
          </div>
        ) : entries.length === 0 ? (
          <p className="px-4 py-12 text-center text-sm text-muted-foreground">
            {t('audit.states.emptyList')}
          </p>
        ) : (
          <div
            className={cn('overflow-x-auto transition-opacity', isRefreshing && 'opacity-60')}
            role="table"
            aria-label={t('audit.title')}
            aria-busy={isRefreshing}
          >
            <div role="row" className={cn(GRID, 'border-b border-border bg-muted/40')}>
              {(['when', 'admin', 'action', 'target', 'details'] as const).map((col) => (
                <div
                  key={col}
                  role="columnheader"
                  className="px-3 py-2.5 text-[11px] font-bold text-muted-foreground first:ps-4 last:pe-4"
                >
                  {t(`audit.columns.${col}`)}
                </div>
              ))}
            </div>

            <div role="rowgroup">
              {entries.map((entry) => {
                const system = !entry.actor.id
                const name = system ? t('audit.system') : (entry.actor.name ?? '—')
                const target = entry.target
                const link = target ? targetLink(target) : null
                const targetText = target
                  ? `${t(`audit.targetTypes.${target.type}`, { defaultValue: humanize(target.type ?? '') })} · ${target.label ?? target.id?.slice(0, 8) ?? ''}`
                  : '—'
                return (
                  <div
                    key={entry.id}
                    role="row"
                    className={cn(GRID, 'min-h-[56px] border-b border-border last:border-b-0')}
                  >
                    <div role="cell" className="px-3 py-2.5 ps-4 text-[13px] text-muted-foreground">
                      {when(entry.at)}
                    </div>

                    <div role="cell" className="min-w-0 px-3 py-2.5">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className={cn(
                            'inline-flex size-9 shrink-0 items-center justify-center rounded-full text-[11px] font-bold',
                            toneFor(entry.actor.id),
                          )}
                          aria-hidden="true"
                        >
                          {system ? '⚙' : initials(name)}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-bold text-foreground">{name}</p>
                          {entry.actor.role ? (
                            <p className="truncate text-[11px] text-muted-foreground">
                              {t(`audit.roles.${entry.actor.role}`)}
                            </p>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    <div role="cell" className="px-3 py-2.5">
                      <AuditActionBadge action={entry.action}>
                        {t(`audit.actionLabels.${entry.action.replace(/\./g, '_')}`, {
                          defaultValue: humanize(entry.action),
                        })}
                      </AuditActionBadge>
                    </div>

                    <div role="cell" className="min-w-0 px-3 py-2.5 text-[13px] font-bold text-foreground">
                      {link ? (
                        <Link to={link} className="line-clamp-2 text-primary hover:underline">
                          {targetText}
                        </Link>
                      ) : (
                        <span className="line-clamp-2">{targetText}</span>
                      )}
                    </div>

                    <div
                      role="cell"
                      className="min-w-0 px-3 py-2.5 pe-4 text-[13px] text-muted-foreground"
                      title={[entry.ip, entry.user_agent].filter(Boolean).join(' · ') || undefined}
                    >
                      <span className="line-clamp-2" dir="auto">
                        {entry.details ?? ''}
                      </span>
                    </div>
                  </div>
                )
              })}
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
