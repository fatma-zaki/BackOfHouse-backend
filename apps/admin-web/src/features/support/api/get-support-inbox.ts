import type {
  ApiTicket,
  ApiTicketDetail,
  ApiTicketMessage,
  SupportAssignee,
  SupportMacro,
  SupportTabCounts,
  SupportTicketStatus,
  SupportTicketTab,
} from '@/features/support/types/support.types'
import type { AdminSchema } from '@/lib/admin-api'
import { adminApi } from '@/lib/api-client'

/** `GET /support/tickets` (support.view): one inbox view, with counts per view. */
export async function getTickets(
  view: SupportTicketTab,
): Promise<{ tickets: ApiTicket[]; total: number; counts: SupportTabCounts }> {
  const { data } = await adminApi.get<{
    data: ApiTicket[]
    meta: AdminSchema<'PageMeta'>
    counts?: Partial<SupportTabCounts>
  }>('/support/tickets', { params: { view, page_size: 100 } })
  return {
    tickets: data.data,
    total: data.meta.total,
    counts: {
      OPEN: data.counts?.OPEN ?? 0,
      MINE: data.counts?.MINE ?? 0,
      SHARED: data.counts?.SHARED ?? 0,
      WAITING: data.counts?.WAITING ?? 0,
      CLOSED: data.counts?.CLOSED ?? 0,
    },
  }
}

/** `GET /support/tickets/{id}`: messages (internal notes included) and the requester's context. */
export async function getTicket(id: string): Promise<ApiTicketDetail> {
  const { data } = await adminApi.get<{ data: ApiTicketDetail }>(
    `/support/tickets/${id}`,
  )
  return data.data
}

/** `POST /support/tickets/{id}/messages` (support.reply). */
export async function sendMessage(
  id: string,
  body: { body: string; internal?: boolean; solve?: boolean },
): Promise<ApiTicketMessage> {
  const { data } = await adminApi.post<{ data: ApiTicketMessage }>(
    `/support/tickets/${id}/messages`,
    body,
  )
  return data.data
}

/** `PATCH /support/tickets/{id}` (support.reply): assign, or change status. */
export async function updateTicket(
  id: string,
  body: { assignee_id?: string | null; status?: SupportTicketStatus },
): Promise<ApiTicket> {
  const { data } = await adminApi.patch<{ data: ApiTicket }>(
    `/support/tickets/${id}`,
    body,
  )
  return data.data
}

/** `GET /support/macros` (support.reply): saved replies. */
export async function getMacros(): Promise<SupportMacro[]> {
  const { data } = await adminApi.get<{ data: SupportMacro[] }>('/support/macros')
  return data.data
}

/** Who a ticket can go to: active staff who can read the inbox (`GET /team`, team.view). */
export async function getAssignees(): Promise<SupportAssignee[]> {
  const { data } = await adminApi.get<{ data: AdminSchema<'AdminUser'>[] }>('/team')
  return data.data
    .filter(
      (u) =>
        u.status === 'ACTIVE' &&
        ['SUPER_ADMIN', 'REVIEWER', 'SUPPORT'].includes(u.role),
    )
    .map((u) => ({ id: u.id, name: u.name }))
    .sort((a, b) => a.name.localeCompare(b.name))
}
