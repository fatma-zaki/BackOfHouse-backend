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

export type SupportMacro = AdminSchema<'SupportMacro'>

export type SupportUpload = AdminSchema<'Upload'>

/** Files accepted by `POST /support/attachments`. */
export const SUPPORT_ATTACHMENT_TYPES = ['application/pdf', 'image/jpeg', 'image/png']
export const SUPPORT_ATTACHMENT_MAX_BYTES = 10 * 1024 * 1024
export const SUPPORT_ATTACHMENTS_PER_MESSAGE = 3

export type SupportAssignee = { id: string; name: string }
