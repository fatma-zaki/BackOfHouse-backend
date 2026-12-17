import { Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ListSkeleton } from '@/components/shared/list-skeleton'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Switch } from '@/components/ui/switch'
import { ReportsFileTile } from '@/features/reports/components/reports-file-tile'
import type { ScheduledExport } from '@/features/reports/types/reports.types'
import { cn } from '@/lib/utils'

type ReportsScheduledProps = {
  items: readonly ScheduledExport[]
  isLoading?: boolean
  busyId: string | null
  onToggle: (item: ScheduledExport, enabled: boolean) => void
  onRemove: (item: ScheduledExport) => void
}

/** Recurring exports: what runs when, for whom; pause or remove. */
export function ReportsScheduled({ items, isLoading = false, busyId, onToggle, onRemove }: ReportsScheduledProps) {
  const { t, i18n } = useTranslation()
  const when = (iso: string) =>
    new Date(iso).toLocaleString(i18n.language, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
  const weekday = (day: number) =>
    new Date(Date.UTC(2026, 10, 1 + day)).toLocaleDateString(i18n.language, { weekday: 'long', timeZone: 'UTC' })

  const cadence = (item: ScheduledExport) => {
    const s = item.schedule
    switch (s.frequency) {
      case 'DAILY':
        return t('reports.cadence.DAILY', { time: s.time })
      case 'WEEKLY':
        return t('reports.cadence.WEEKLY', { day: weekday(s.day_of_week ?? 0), time: s.time })
      case 'MONTHLY':
        return t('reports.cadence.MONTHLY', { day: s.day_of_month ?? 1, time: s.time })
      default:
        return t('reports.cadence.AFTER_EACH_EVENT')
    }
  }

  return (
    <Card className="min-w-0 shadow-sm">
      <CardHeader>
        <CardTitle className="text-[15px] font-bold">{t('reports.scheduled.title')}</CardTitle>
      </CardHeader>
      <CardContent className="pt-0">
        {isLoading ? (
          <ListSkeleton rows={2} label={t('reports.states.loading')} />
        ) : items.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">{t('reports.scheduled.empty')}</p>
        ) : (
          <ul className="flex flex-col">
            {items.map((item, index) => (
              <li key={item.id} className={cn(index < items.length - 1 && 'border-b border-border/70')}>
                <div className="flex items-center gap-3 py-3">
                  <ReportsFileTile type={item.export.format} tone="info" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-foreground" dir="auto">
                      {item.name}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {t(`reports.datasets.${item.export.dataset}.title`)} · {cadence(item)}
                      {item.enabled && item.next_run_at ? ` · ${t('reports.scheduled.next', { when: when(item.next_run_at) })}` : ''}
                      {!item.enabled ? ` · ${t('reports.scheduled.paused')}` : ''}
                    </p>
                    {item.recipients && item.recipients.length > 0 ? (
                      <p className="truncate text-xs text-muted-foreground" dir="ltr">
                        {item.recipients.join(', ')}
                      </p>
                    ) : null}
                  </div>
                  <Switch
                    checked={item.enabled === true}
                    disabled={busyId === item.id}
                    aria-label={t('reports.scheduled.enabled')}
                    onCheckedChange={(enabled) => onToggle(item, enabled)}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-7 text-muted-foreground hover:text-destructive"
                    disabled={busyId === item.id}
                    aria-label={t('reports.scheduled.remove')}
                    onClick={() => onRemove(item)}
                  >
                    <Trash2 className="size-3.5" aria-hidden="true" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
