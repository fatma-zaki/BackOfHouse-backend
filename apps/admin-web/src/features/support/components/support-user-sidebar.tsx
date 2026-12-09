import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { ListSkeleton } from '@/components/shared/list-skeleton'
import { SkeletonRegion } from '@/components/shared/skeleton-region'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import type { ApiTicketDetail } from '@/features/support/types/support.types'

type SupportUserSidebarProps = {
  ticket: ApiTicketDetail | null
  isLoading?: boolean
  canAdjustPoints: boolean
  onAdjustPoints: () => void
  onOpenTicket: (id: string) => void
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || '·'
}

/** "ATTENDED · 150 points" and statuses from the API, in the UI language. */
function useSubtitle() {
  const { t } = useTranslation()
  return (subtitle: string | undefined) => {
    if (!subtitle) return ''
    const attended = /^ATTENDED · (\d+) points$/.exec(subtitle)
    if (attended) return t('support.related.attended', { points: Number(attended[1]) })
    return t(`support.related.statuses.${subtitle}`, { defaultValue: subtitle })
  }
}

export function SupportUserSidebar({
  ticket,
  isLoading = false,
  canAdjustPoints,
  onAdjustPoints,
  onOpenTicket,
}: SupportUserSidebarProps) {
  const { t, i18n } = useTranslation()
  const subtitle = useSubtitle()

  if (isLoading) {
    return (
      <Card className="flex min-h-[32rem] min-w-0 flex-col shadow-sm">
        <CardContent className="flex flex-col gap-4 p-4">
          <SkeletonRegion label={t('support.states.loading')} className="flex flex-col items-center gap-2 text-center">
            <Skeleton className="size-14 rounded-full" />
            <Skeleton className="h-5 w-32" />
          </SkeletonRegion>
          <ListSkeleton rows={3} showAvatar={false} showMeta />
        </CardContent>
      </Card>
    )
  }

  if (!ticket?.requester) {
    return (
      <Card className="min-h-[32rem] shadow-sm">
        <CardContent className="flex h-full items-center justify-center p-4">
          <p className="text-center text-sm text-muted-foreground">{t('support.states.pickTicket')}</p>
        </CardContent>
      </Card>
    )
  }

  const requester = ticket.requester
  const summary = ticket.requester_summary
  const number = (n: number | undefined) => (n ?? 0).toLocaleString(i18n.resolvedLanguage)
  const isUser = requester.type === 'USER'

  return (
    <Card className="flex min-h-[32rem] min-w-0 flex-col shadow-sm">
      <CardContent className="flex flex-col gap-4 p-4">
        <div className="flex flex-col items-center gap-2 text-center">
          <Avatar size="lg" className="size-14 bg-info/15">
            <AvatarFallback className="bg-info/15 text-base font-bold text-info">
              {initials(requester.name ?? '')}
            </AvatarFallback>
          </Avatar>
          <div>
            <p className="font-heading text-base font-bold text-foreground">{requester.name}</p>
            <p className="text-xs text-muted-foreground">{t(`support.requesterTypes.${requester.type}`)}</p>
          </div>
        </div>

        <dl className="divide-y divide-border rounded-xl border border-border bg-muted/20 text-sm">
          <div className="flex items-center justify-between px-3 py-2.5">
            <dt className="text-muted-foreground">{t('support.sidebar.points')}</dt>
            <dd className="font-bold text-foreground">{number(summary?.points)}</dd>
          </div>
          <div className="flex items-center justify-between px-3 py-2.5">
            <dt className="text-muted-foreground">{t('support.sidebar.eventsAttended')}</dt>
            <dd className="font-bold text-foreground">{number(summary?.events_attended)}</dd>
          </div>
          <div className="flex items-center justify-between px-3 py-2.5">
            <dt className="text-muted-foreground">{t('support.sidebar.pastTickets')}</dt>
            <dd className="font-bold text-foreground">{number(summary?.past_tickets)}</dd>
          </div>
        </dl>

        {isUser ? (
          <div className="flex flex-col gap-2">
            <Button asChild type="button" variant="outline" className="h-9 w-full rounded-full">
              <Link to={`/admin/users/${requester.id}`}>{t('support.actions.openProfile')}</Link>
            </Button>
            {canAdjustPoints ? (
              <Button type="button" className="h-9 w-full rounded-full" onClick={onAdjustPoints}>
                {t('support.actions.adjustPoints')}
              </Button>
            ) : null}
          </div>
        ) : null}

        {ticket.related && ticket.related.length > 0 ? (
          <div className="space-y-2 pt-1">
            <p className="text-[10px] font-bold tracking-wider text-muted-foreground uppercase">
              {t('support.sidebar.related')}
            </p>
            <ul className="space-y-2">
              {ticket.related.map((item) => {
                const body = (
                  <>
                    <p className="text-[13px] font-bold text-foreground" dir="auto">
                      {item.title}
                    </p>
                    <p className="text-xs text-muted-foreground">{subtitle(item.subtitle)}</p>
                  </>
                )
                return (
                  <li key={`${item.type}-${item.id}`}>
                    {item.type === 'TICKET' && item.id ? (
                      <button
                        type="button"
                        onClick={() => onOpenTicket(item.id!)}
                        className="w-full rounded-xl border border-border bg-card px-3 py-2.5 text-start hover:bg-muted/40"
                      >
                        {body}
                      </button>
                    ) : (
                      <div className="rounded-xl border border-border bg-card px-3 py-2.5">{body}</div>
                    )}
                  </li>
                )
              })}
            </ul>
          </div>
        ) : null}
      </CardContent>
    </Card>
  )
}
