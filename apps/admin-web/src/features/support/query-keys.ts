import type { SupportTicketTab } from '@/features/support/types/support.types'

export const supportKeys = {
  all: ['support'] as const,
  list: (view: SupportTicketTab) => [...supportKeys.all, 'list', view] as const,
  ticket: (id: string) => [...supportKeys.all, 'ticket', id] as const,
  macros: () => [...supportKeys.all, 'macros'] as const,
  assignees: () => [...supportKeys.all, 'assignees'] as const,
}
