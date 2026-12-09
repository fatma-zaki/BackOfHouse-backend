import { useTranslation } from 'react-i18next'
import { ListSkeleton } from '@/components/shared/list-skeleton'
import { Card, CardContent } from '@/components/ui/card'
import { SupportCategoryBadge } from '@/features/support/components/support-category-badge'
import {
  SUPPORT_TABS,
  type ApiTicket,
  type SupportTabCounts,
  type SupportTicketTab,
} from '@/features/support/types/support.types'
import { useDateFormat } from '@/lib/format'
import { cn } from '@/lib/utils'

type SupportTicketListProps = {
  tab: SupportTicketTab
  onTabChange: (tab: SupportTicketTab) => void
  tabCounts: SupportTabCounts
  tickets: readonly ApiTicket[]
  selectedId: string | null
  isLoading?: boolean
  now: number
  onSelect: (id: string) => void
}

/** Time left before the first-reply deadline, or how late it is. */
function useSlaLabel() {
  const { t } = useTranslation()
  return (ticket: ApiTicket, now: number): string | null => {
    if (!ticket.first_reply_due_at || ticket.sla_state === 'OK') return null
    const minutes = Math.round(
      Math.abs(new Date(ticket.first_reply_due_at).getTime() - now) / 60_000,
    )
    const span =
      minutes < 60
        ? t('support.sla.minutes', { count: minutes })
        : t('support.sla.hours', { count: Math.round(minutes / 60) })
    return ticket.sla_state === 'OVERDUE'
      ? t('support.sla.overdueBy', { span })
      : t('support.sla.left', { span })
  }
}

export function SupportTicketList({
  tab,
  onTabChange,
  tabCounts,
  tickets,
  selectedId,
  isLoading = false,
  now,
  onSelect,
}: SupportTicketListProps) {
  const { t } = useTranslation()
  const format = useDateFormat()
  const slaLabel = useSlaLabel()

  return (
    <Card className="flex min-h-[32rem] min-w-0 flex-col gap-0 overflow-hidden py-0 shadow-sm">
      <div className="border-b border-border p-3">
        <div
          role="tablist"
          aria-label={t('support.tabs.label')}
          className="flex max-w-full flex-wrap items-center gap-1 rounded-[22px] bg-primary/10 p-1"
        >
          {SUPPORT_TABS.map((tabId) => {
            const selected = tab === tabId
            return (
              <button
                key={tabId}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => onTabChange(tabId)}
                className={cn(
                  'h-8 shrink-0 rounded-2xl px-2.5 text-xs font-bold whitespace-nowrap transition-colors',
                  selected
                    ? 'bg-card text-primary shadow-sm'
                    : 'bg-transparent text-muted-foreground hover:text-foreground',
                )}
              >
                {t(`support.tabs.${tabId}`, { count: tabCounts[tabId] })}
              </button>
            )
          })}
        </div>
      </div>

      <CardContent className="flex-1 overflow-y-auto px-0 py-0">
        {isLoading ? (
          <ListSkeleton rows={8} showAvatar={false} label={t('support.states.loading')} />
        ) : tickets.length === 0 ? (
          <p className="px-4 py-12 text-center text-sm text-muted-foreground">
            {t('support.states.emptyList')}
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {tickets.map((ticket) => {
              const active = ticket.id === selectedId
              const sla = slaLabel(ticket, now)
              return (
                <li key={ticket.id}>
                  <button
                    type="button"
                    onClick={() => onSelect(ticket.id)}
                    className={cn(
                      'flex w-full gap-2 border-s-[3px] border-s-transparent px-3 py-3 text-start transition-colors hover:bg-muted/40',
                      active && 'border-s-primary bg-primary/8 hover:bg-primary/8',
                    )}
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="truncate text-[13px] font-bold text-foreground">
                        {ticket.requester?.name ?? '—'}
                      </p>
                      <p className="line-clamp-2 text-xs leading-snug text-muted-foreground" dir="auto">
                        {ticket.subject}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        {ticket.category ? (
                          <SupportCategoryBadge
                            category={ticket.category}
                            label={t(`support.categories.${ticket.category}`)}
                          />
                        ) : null}
                        {sla ? (
                          <span
                            className={cn(
                              'text-[11px] font-bold',
                              ticket.sla_state === 'OVERDUE' ? 'text-destructive' : 'text-warning',
                            )}
                          >
                            {sla}
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <span className="shrink-0 text-end text-[11px] font-medium text-muted-foreground">
                      #{ticket.number}
                      <span className="block">
                        {ticket.last_message_at ? format.relative(ticket.last_message_at, now) : ''}
                      </span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
