import { Loader2, Lock } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ListSkeleton } from '@/components/shared/list-skeleton'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ReportsFileTile } from '@/features/reports/components/reports-file-tile'
import type { DataExport, RecentExportTone } from '@/features/reports/types/reports.types'
import { cn } from '@/lib/utils'

const TONES: Record<string, RecentExportTone> = { CSV: 'success', XLSX: 'info', PDF: 'danger' }

type ReportsRecentProps = {
  items: readonly DataExport[]
  isLoading?: boolean
  canExportContacts: boolean
  /** Opened from an email or the bell (`?export=`): shown highlighted. */
  highlightId: string | null
  downloadingId: string | null
  onDownload: (item: DataExport) => void
}

function formatBytes(bytes: number, locale: string): string {
  const units = ['B', 'KB', 'MB']
  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit += 1
  }
  return `${value.toLocaleString(locale, { maximumFractionDigits: unit === 0 ? 0 : 1 })} ${units[unit]}`
}

/** The latest exports: status while they are built, then a download for 24 hours. */
export function ReportsRecent({
  items,
  isLoading = false,
  canExportContacts,
  highlightId,
  downloadingId,
  onDownload,
}: ReportsRecentProps) {
  const { t, i18n } = useTranslation()
  const when = (iso: string) =>
    new Date(iso).toLocaleString(i18n.language, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

  const meta = (item: DataExport) => {
    switch (item.status) {
      case 'QUEUED':
      case 'PROCESSING':
        return t('reports.recent.building')
      case 'READY':
        return t('reports.recent.ready', {
          rows: (item.row_count ?? 0).toLocaleString(i18n.language),
          size: formatBytes(item.size_bytes ?? 0, i18n.language),
          until: item.expires_at ? when(item.expires_at) : '—',
        })
      case 'FAILED':
        return t('reports.recent.failed')
      case 'EXPIRED':
        return t('reports.recent.expired')
    }
  }

  return (
    <Card className="min-w-0 shadow-sm">
      <CardHeader>
        <CardTitle className="text-[15px] font-bold">{t('reports.recent.title')}</CardTitle>
      </CardHeader>
      <CardContent className="pt-0">
        {isLoading ? (
          <ListSkeleton rows={4} label={t('reports.states.loading')} />
        ) : items.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">{t('reports.states.emptyRecent')}</p>
        ) : (
          <ul className="flex flex-col">
            {items.map((item, index) => {
              const locked = item.personal_data_included === true && !canExportContacts
              return (
                <li
                  key={item.id}
                  className={cn(
                    index < items.length - 1 && 'border-b border-border/70',
                    highlightId === item.id && 'rounded-lg bg-primary/5',
                  )}
                >
                  <div className="flex items-center gap-3 px-1 py-3">
                    <ReportsFileTile type={item.format} tone={TONES[item.format] ?? 'info'} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-foreground">
                        {t(`reports.datasets.${item.dataset}.title`)}
                        {item.from && item.to ? (
                          <span className="font-medium text-muted-foreground"> · {item.from} → {item.to}</span>
                        ) : null}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {meta(item)} · {item.requested_by}
                        {item.created_at ? ` · ${when(item.created_at)}` : ''}
                      </p>
                    </div>
                    {item.status === 'READY' ? (
                      locked ? (
                        <span className="inline-flex shrink-0 items-center gap-1 text-xs text-muted-foreground" title={t('reports.recent.lockedHint')}>
                          <Lock className="size-3.5" aria-hidden="true" />
                          {t('reports.builder.locked')}
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={downloadingId !== null}
                          className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-primary hover:text-primary/80 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                          onClick={() => onDownload(item)}
                        >
                          {downloadingId === item.id ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : null}
                          {t('reports.recent.actions.download')}
                        </button>
                      )
                    ) : item.status === 'QUEUED' || item.status === 'PROCESSING' ? (
                      <Loader2 className="size-4 shrink-0 animate-spin text-muted-foreground" aria-label={t('reports.recent.building')} />
                    ) : null}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
