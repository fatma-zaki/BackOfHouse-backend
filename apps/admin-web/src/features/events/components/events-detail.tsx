import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Info } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { useSession } from '@/app/providers/session'
import { DetailPanelSkeleton } from '@/components/shared/detail-panel-skeleton'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardFooter } from '@/components/ui/card'
import { awardPoints } from '@/features/events/api/get-events-dashboard'
import { EventsEventThumb } from '@/features/events/components/events-event-thumb'
import { useAttendance } from '@/features/events/hooks/use-events-dashboard'
import { eventsKeys } from '@/features/events/query-keys'
import type { EventRow } from '@/features/events/types/events.types'
import { useDateFormat } from '@/lib/format'

type EventsDetailProps = {
  event: EventRow | null
  isLoading?: boolean
  /** Passed only with events.manage. */
  onEdit?: () => void
}

export function EventsDetail({
  event,
  isLoading = false,
  onEdit,
}: EventsDetailProps) {
  const { t, i18n } = useTranslation()
  const format = useDateFormat()
  const queryClient = useQueryClient()
  const canAward = useSession().hasPermission('points.award_events')
  const attendance = useAttendance(event?.id ?? null)

  const award = useMutation({
    mutationFn: (id: string) => awardPoints(id),
    onSuccess: async (result) => {
      toast.success(t('events.toasts.awarded', { count: result.awarded }))
      await queryClient.invalidateQueries({ queryKey: eventsKeys.all })
    },
    onError: () => toast.error(t('events.errors.award')),
  })

  if (isLoading) {
    return (
      <DetailPanelSkeleton label={t('events.states.loading')} showActions />
    )
  }

  if (!event) {
    return (
      <Card className="flex min-h-[24rem] min-w-0 items-center justify-center shadow-sm">
        <p className="px-6 text-center text-sm text-muted-foreground">
          {t('events.states.pickEvent')}
        </p>
      </Card>
    )
  }

  const n = (value: number | undefined) =>
    (value ?? 0).toLocaleString(i18n.resolvedLanguage)
  const summary = attendance.data
  const verified = summary?.verified ?? event.verifiedAttendance
  const registered = summary?.registered ?? event.registered
  const ratio = registered > 0 ? Math.min(verified / registered, 1) : 0
  const pending = summary?.pending_award ?? 0
  const pointsEach = summary?.points_per_attendee ?? event.pointsPerAttendee
  // The API refuses edits to cancelled and completed events (NOT_EDITABLE).
  const editable = event.status !== 'CANCELLED' && event.status !== 'COMPLETED'

  return (
    <Card className="flex min-w-0 flex-col overflow-hidden shadow-sm ring-1 ring-primary/15">
      {event.coverUrl ? (
        <img src={event.coverUrl} alt="" className="h-36 w-full object-cover" />
      ) : (
        <EventsEventThumb
          gradient={event.thumbGradient}
          className="h-36 w-full rounded-none"
          decorative
        />
      )}

      <CardContent className="flex flex-1 flex-col gap-4 p-4 sm:p-5">
        <div className="space-y-1">
          <h2 className="font-heading text-xl font-bold tracking-tight text-foreground">
            {event.title}
          </h2>
          <p className="text-sm text-muted-foreground">
            {[
              event.startsAt ? format.fullDate(event.startsAt) : null,
              event.venue,
              event.city,
              t(`events.statuses.${event.status}`),
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>

        <div className="space-y-3">
          <p className="text-[11px] font-bold tracking-wide text-muted-foreground uppercase">
            {t('events.detail.attendanceSection')}
          </p>

          <div className="space-y-2">
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-sm font-bold text-foreground">
                {t('events.detail.verifiedAttendance')}
              </p>
              <p className="text-sm font-bold tabular-nums text-foreground">
                {t('events.detail.verifiedOfRegistered', {
                  verified: n(verified),
                  registered: n(registered),
                })}
              </p>
            </div>
            <div
              className="h-2 w-full overflow-hidden rounded-full bg-muted"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={registered}
              aria-valuenow={verified}
              aria-label={t('events.detail.verifiedAttendance')}
            >
              <div
                className="h-full rounded-full bg-primary transition-[width]"
                style={{ width: `${ratio * 100}%` }}
              />
            </div>
          </div>

          <dl className="space-y-2 text-sm">
            {[
              {
                label: t('events.detail.registeredLabel'),
                value: n(registered),
              },
              event.checkInMethod
                ? {
                    label: t('events.detail.checkInMethodLabel'),
                    value: t(`events.checkInMethods.${event.checkInMethod}`),
                  }
                : null,
              {
                label: t('events.detail.awardedLabel'),
                value: n(summary?.awarded),
              },
              { label: t('events.detail.pendingLabel'), value: n(pending) },
              (summary?.unmatched_scans ?? event.unmatchedScans) > 0
                ? {
                    label: t('events.detail.notYetMatchedLabel'),
                    value: t('events.detail.unmatchedScans', {
                      count: summary?.unmatched_scans ?? event.unmatchedScans,
                    }),
                  }
                : null,
            ]
              .filter(
                (row): row is { label: string; value: string } => row !== null,
              )
              .map((row) => (
                <div
                  key={row.label}
                  className="flex items-center justify-between gap-2"
                >
                  <dt className="text-muted-foreground">{row.label}</dt>
                  <dd className="font-bold tabular-nums text-foreground">
                    {row.value}
                  </dd>
                </div>
              ))}
          </dl>
        </div>

        <div className="flex gap-2.5 rounded-xl border border-warning/25 bg-warning/10 px-3 py-2.5 text-sm text-foreground">
          <Info
            className="mt-0.5 size-4 shrink-0 text-warning"
            aria-hidden="true"
          />
          <p className="leading-snug">{t('events.detail.pointsCallout')}</p>
        </div>
      </CardContent>

      {onEdit || canAward ? (
        <CardFooter className="flex flex-wrap items-center gap-2 border-t bg-muted/20">
          {onEdit && editable ? (
            <Button type="button" variant="outline" onClick={onEdit}>
              {t('events.actions.edit')}
            </Button>
          ) : null}
          {onEdit && !editable ? (
            <p className="text-xs text-muted-foreground">
              {t('events.detail.notEditable')}
            </p>
          ) : null}
          {canAward ? (
            <Button
              type="button"
              className="ms-auto"
              disabled={
                pending === 0 || award.isPending || attendance.isPending
              }
              onClick={() => award.mutate(event.id)}
            >
              {t('events.actions.awardPoints', {
                count: n(pending),
                points: pointsEach,
              })}
            </Button>
          ) : null}
        </CardFooter>
      ) : null}
    </Card>
  )
}
