import { Pencil, XCircle } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { TableSkeleton } from '@/components/shared/table-skeleton'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { BroadcastsOpenedCell } from '@/features/broadcasts/components/broadcasts-opened-cell'
import { BroadcastsStatusBadge } from '@/features/broadcasts/components/broadcasts-status-badge'
import { titleOf } from '@/features/broadcasts/lib/broadcast-draft'
import type { Broadcast } from '@/features/broadcasts/types/broadcasts.types'
import { cn } from '@/lib/utils'

const GRID =
  'grid min-w-[620px] grid-cols-[minmax(0,1.7fr)_0.8fr_1.1fr_0.9fr_4.5rem] items-center'

type BroadcastsSentScheduledCardProps = {
  rows: readonly Broadcast[]
  isLoading?: boolean
  canManage: boolean
  selectedId: string | null
  onEdit: (broadcast: Broadcast) => void
  onCancel: (broadcast: Broadcast) => void
}

function csvCell(value: string | number): string {
  const text = String(value)
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export function BroadcastsSentScheduledCard({
  rows,
  isLoading = false,
  canManage,
  selectedId,
  onEdit,
  onCancel,
}: BroadcastsSentScheduledCardProps) {
  const { t, i18n } = useTranslation()
  const arabic = i18n.language.startsWith('ar')
  const dateTime = (iso: string) =>
    new Date(iso).toLocaleString(i18n.language, {
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
    })

  const meta = (b: Broadcast) => {
    const channels = b.channels
      .map((channel) => t(`broadcasts.channels.${channel}`))
      .join(' · ')
    const when =
      b.status === 'SENT' && b.sent_at
        ? t('broadcasts.rowMeta.sentAt', { when: dateTime(b.sent_at) })
        : b.status === 'SCHEDULED' && b.scheduled_at
          ? t('broadcasts.rowMeta.scheduledFor', { when: dateTime(b.scheduled_at) })
          : t('broadcasts.rowMeta.createdBy', { name: b.created_by.name })
    const rules = b.audience.rules.length
    const audience =
      rules === 0
        ? t('broadcasts.rowMeta.everyone')
        : t('broadcasts.rowMeta.rules', { count: rules })
    return [channels || t('broadcasts.rowMeta.noChannels'), audience, when]
      .filter(Boolean)
      .join(' · ')
  }

  const downloadCsv = () => {
    const header = ['title_en', 'title_ar', 'status', 'channels', 'scheduled_at', 'sent_at', 'sent_to', 'open_rate']
    const lines = rows.map((b) =>
      [
        b.title.en ?? '',
        b.title.ar ?? '',
        b.status,
        b.channels.join(' '),
        b.scheduled_at ?? '',
        b.sent_at ?? '',
        b.status === 'SENT' ? b.sent_count : '',
        b.open_rate ?? '',
      ]
        .map(csvCell)
        .join(','),
    )
    // BOM so spreadsheet apps read the Arabic correctly.
    const blob = new Blob([`﻿${[header.join(','), ...lines].join('\n')}`], {
      type: 'text/csv;charset=utf-8',
    })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'broadcasts.csv'
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <Card className="min-w-0 gap-0 overflow-hidden py-0 shadow-sm">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 px-[18px] py-3.5">
        <CardTitle className="text-[15px] font-bold tracking-tight">
          {t('broadcasts.sentScheduled.title')}
        </CardTitle>
        <Button
          type="button"
          variant="link"
          className="h-auto p-0 text-[13px] font-bold text-primary"
          disabled={rows.length === 0}
          onClick={downloadCsv}
        >
          {t('broadcasts.sentScheduled.downloadCsv')}
        </Button>
      </CardHeader>

      <CardContent className="px-0 py-0">
        {isLoading ? (
          <div className="px-0 py-2">
            <TableSkeleton rows={6} columns={4} dense label={t('broadcasts.states.loading')} />
          </div>
        ) : rows.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-muted-foreground">
            {t('broadcasts.states.emptyList')}
          </p>
        ) : (
          <div className="overflow-x-auto" role="table" aria-label={t('broadcasts.sentScheduled.title')}>
            <div role="row" className={cn(GRID, 'border-y border-border')}>
              {(['broadcast', 'sentTo', 'opened', 'status'] as const).map((col) => (
                <div
                  key={col}
                  role="columnheader"
                  className={cn(
                    'px-4 py-2.5 text-[12px] font-bold text-muted-foreground',
                    (col === 'sentTo' || col === 'opened') && 'text-end',
                  )}
                >
                  {t(`broadcasts.columns.${col}`)}
                </div>
              ))}
              <div role="columnheader" className="sr-only">
                {t('broadcasts.columns.actions')}
              </div>
            </div>

            {rows.map((row) => {
              const editable = canManage && (row.status === 'DRAFT' || row.status === 'SCHEDULED')
              return (
                <div
                  key={row.id}
                  role="row"
                  className={cn(
                    GRID,
                    'h-[58px] border-b border-border last:border-b-0',
                    selectedId === row.id && 'bg-primary/5',
                  )}
                >
                  <div role="cell" className="min-w-0 px-4 py-2">
                    <p className="truncate text-[13px] leading-snug font-bold text-foreground">
                      {titleOf(row, arabic)}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-muted-foreground">{meta(row)}</p>
                  </div>
                  <div
                    role="cell"
                    className={cn(
                      'px-4 py-2 text-end text-[13px] font-bold tabular-nums',
                      row.status === 'SENT' ? 'text-foreground' : 'text-muted-foreground',
                    )}
                    title={row.status === 'SENT' ? undefined : t('broadcasts.table.estimatedHint')}
                  >
                    {row.status === 'SENT'
                      ? row.sent_count.toLocaleString(i18n.language)
                      : row.status === 'CANCELLED'
                        ? t('broadcasts.table.sentToEmpty')
                        : `~${row.estimated_reach.toLocaleString(i18n.language)}`}
                  </div>
                  <div role="cell" className="flex justify-end px-4 py-2">
                    <BroadcastsOpenedCell openRate={row.open_rate} />
                  </div>
                  <div role="cell" className="px-4 py-2">
                    <BroadcastsStatusBadge status={row.status} />
                  </div>
                  <div role="cell" className="flex items-center justify-end gap-0.5 pe-3">
                    {editable ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-7"
                        aria-label={t('broadcasts.actions.edit')}
                        title={t('broadcasts.actions.edit')}
                        onClick={() => onEdit(row)}
                      >
                        <Pencil className="size-3.5" aria-hidden="true" />
                      </Button>
                    ) : null}
                    {canManage && row.status === 'SCHEDULED' ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-7 text-destructive hover:text-destructive"
                        aria-label={t('broadcasts.actions.cancel')}
                        title={t('broadcasts.actions.cancel')}
                        onClick={() => onCancel(row)}
                      >
                        <XCircle className="size-3.5" aria-hidden="true" />
                      </Button>
                    ) : null}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
