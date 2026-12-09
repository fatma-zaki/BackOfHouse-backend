import { keepPreviousData, useQuery } from '@tanstack/react-query'
import {
  getAssignees,
  getMacros,
  getTicket,
  getTickets,
} from '@/features/support/api/get-support-inbox'
import { supportKeys } from '@/features/support/query-keys'
import type { SupportTicketTab } from '@/features/support/types/support.types'

const REFRESH_MS = 60_000

export function useSupportTickets(view: SupportTicketTab) {
  return useQuery({
    queryKey: supportKeys.list(view),
    queryFn: () => getTickets(view),
    placeholderData: keepPreviousData,
    refetchInterval: REFRESH_MS,
  })
}

export function useSupportTicket(id: string | null) {
  return useQuery({
    queryKey: supportKeys.ticket(id ?? ''),
    queryFn: () => getTicket(id ?? ''),
    enabled: Boolean(id),
  })
}

export function useSupportMacros(enabled: boolean) {
  return useQuery({
    queryKey: supportKeys.macros(),
    queryFn: getMacros,
    enabled,
    staleTime: 10 * 60_000,
  })
}

export function useSupportAssignees(enabled: boolean) {
  return useQuery({
    queryKey: supportKeys.assignees(),
    queryFn: getAssignees,
    enabled,
    staleTime: 5 * 60_000,
  })
}
