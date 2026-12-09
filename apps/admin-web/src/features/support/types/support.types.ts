import type { AdminSchema } from '@/lib/admin-api'

export type ApiTicket = AdminSchema<'Ticket'>
export type ApiTicketDetail = AdminSchema<'TicketDetail'>
export type ApiTicketMessage = AdminSchema<'TicketMessage'>

export type SupportTicketCategory = NonNullable<ApiTicket['category']>
export type SupportTicketStatus = ApiTicket['status']

/** Inbox views (`GET /support/tickets?view=`). */
export type SupportTicketTab = 'OPEN' | 'MINE' | 'SHARED' | 'WAITING' | 'CLOSED'

export const SUPPORT_TABS: readonly SupportTicketTab[] = [
  'OPEN',
  'MINE',
  'SHARED',
  'WAITING',
  'CLOSED',
]

export type SupportTabCounts = Record<SupportTicketTab, number>

export type SupportMacro = {
  id: string
  title: string
  body: { en: string; ar: string }
}

export type SupportAssignee = { id: string; name: string }
