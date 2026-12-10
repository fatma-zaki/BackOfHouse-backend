import { differenceInHours, differenceInMinutes, parseISO } from 'date-fns'
import { useTranslation } from 'react-i18next'
import { EmptyState } from '@/components/shared/empty-state'
import { ListSkeleton } from '@/components/shared/list-skeleton'
import { Link } from 'react-router-dom'
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import type {
  OverviewActivityItem,
  OverviewActivityTone,
} from '@/features/overview/types/overview.types'
import { cn } from '@/lib/utils'

const TONE_DOT_CLASS: Record<OverviewActivityTone, string> = {
  primary: 'bg-primary',
  info: 'bg-info',
  success: 'bg-success',
  warning: 'bg-warning',
  destructive: 'bg-destructive',
}

type OverviewRecentActivityProps = {
  items: readonly OverviewActivityItem[] | undefined
  /** When the data was fetched (relative times are measured from it). */
  activityAsOf: string | undefined
  /** audit.view: the "View all" link goes to the audit log. */
  canViewAll: boolean
  isLoading?: boolean
  className?: string
}

function formatCompactRelative(
  occurredAt: string,
  asOfIso: string | undefined,
  t: (key: string, options?: Record<string, string | number>) => string,
): string {
  const occurred = parseISO(occurredAt)
  if (Number.isNaN(occurred.getTime())) {
    return t('overview.activity.relative.unknown')
  }

  const asOf = asOfIso ? parseISO(asOfIso) : new Date()
  const reference = Number.isNaN(asOf.getTime()) ? new Date() : asOf
  const minutes = Math.max(0, differenceInMinutes(reference, occurred))

  if (minutes < 60) {
    return t('overview.activity.relative.minutes', { count: minutes || 1 })
  }

  const hours = Math.max(1, differenceInHours(reference, occurred))
  if (hours < 24) {
    return t('overview.activity.relative.hours', { count: hours })
  }

  const days = Math.max(1, Math.floor(hours / 24))
  return t('overview.activity.relative.days', { count: days })
}

function humanize(text: string): string {
  const words = text.replace(/[._]/g, ' ')
  return words.charAt(0).toUpperCase() + words.slice(1)
}

/** "Sami Admin · Verified company · Saudi Events Group", with the audit log's labels. */
function formatActivityMessage(
  item: OverviewActivityItem,
  t: (key: string, options?: Record<string, string | number>) => string,
): string {
  const action = t(`audit.actionLabels.${item.action.replace(/\./g, '_')}`, {
    defaultValue: humanize(item.action),
  })
  const actor = item.actorName === 'System' ? t('audit.system') : item.actorName
  return [actor, action, item.targetLabel].filter(Boolean).join(' · ')
}

export function OverviewRecentActivity({
  items,
  activityAsOf,
  canViewAll,
  isLoading = false,
  className,
}: OverviewRecentActivityProps) {
  const { t } = useTranslation()

  return (
    <Card className={cn('min-w-0 overflow-visible shadow-sm', className)}>
      <CardHeader className="gap-1">
        <CardTitle className="min-w-0 pe-2 text-base font-bold text-foreground">
          {t('overview.activity.title')}
        </CardTitle>

        <CardAction className="max-w-none justify-self-end">
          {canViewAll ? (
            <Link
              to="/admin/audit"
              className="text-sm leading-5 font-medium text-primary hover:underline"
            >
              {t('overview.activity.viewAll')}
            </Link>
          ) : null}
        </CardAction>
      </CardHeader>

      <CardContent>
        {isLoading ? (
          <ListSkeleton rows={5} label={t('overview.states.loading')} />
        ) : !items?.length ? (
          <EmptyState
            title={t('overview.activity.emptyTitle')}
            description={t('overview.activity.emptyDescription')}
            className="py-6"
          />
        ) : (
          <ul
            className="divide-y divide-border"
            aria-label={t('overview.activity.title')}
          >
            {items.map((item) => {
              const description = formatActivityMessage(item, t)
              const timeLabel = formatCompactRelative(
                item.occurredAt,
                activityAsOf,
                t,
              )

              return (
                <li
                  key={item.id}
                  className="flex items-start gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <span
                    className={cn(
                      'mt-1.5 size-2 shrink-0 rounded-full',
                      TONE_DOT_CLASS[item.tone],
                    )}
                    aria-hidden="true"
                  />

                  <p className="min-w-0 flex-1 text-sm leading-snug text-foreground">
                    <span className="sr-only">
                      {t('overview.activity.toneLabel', {
                        tone: t(`overview.activity.tones.${item.tone}`),
                      })}
                    </span>
                    {description}
                  </p>

                  <time
                    dateTime={item.occurredAt}
                    className="shrink-0 text-xs tabular-nums text-muted-foreground"
                  >
                    {timeLabel}
                  </time>
                </li>
              )
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
