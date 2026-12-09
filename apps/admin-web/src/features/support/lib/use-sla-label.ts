import { useTranslation } from 'react-i18next'
import type { ApiTicket } from '@/features/support/types/support.types'

/** Time left before a ticket's first-reply deadline, or how late it is; null while on track. */
export function useSlaLabel() {
  const { t } = useTranslation()
  return (ticket: Pick<ApiTicket, 'first_reply_due_at' | 'sla_state'>, now: number): string | null => {
    if (!ticket.first_reply_due_at || ticket.sla_state === 'OK') return null
    const minutes = Math.round(Math.abs(new Date(ticket.first_reply_due_at).getTime() - now) / 60_000)
    const span =
      minutes < 60
        ? t('support.sla.minutes', { count: minutes })
        : t('support.sla.hours', { count: Math.round(minutes / 60) })
    return ticket.sla_state === 'OVERDUE' ? t('support.sla.overdueBy', { span }) : t('support.sla.left', { span })
  }
}
