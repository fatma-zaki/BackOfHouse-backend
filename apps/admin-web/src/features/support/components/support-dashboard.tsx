import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { useSession } from '@/app/providers/session'
import { ErrorState } from '@/components/shared/error-state'
import {
  sendMessage,
  updateTicket,
} from '@/features/support/api/get-support-inbox'
import { SupportConversation } from '@/features/support/components/support-conversation'
import { SupportHeader } from '@/features/support/components/support-header'
import { SupportTicketList } from '@/features/support/components/support-ticket-list'
import { SupportUserSidebar } from '@/features/support/components/support-user-sidebar'
import {
  useSupportAssignees,
  useSupportMacros,
  useSupportTicket,
  useSupportTickets,
} from '@/features/support/hooks/use-support-inbox'
import { supportKeys } from '@/features/support/query-keys'
import type {
  SupportTicketStatus,
  SupportTicketTab,
} from '@/features/support/types/support.types'
import { AdjustPointsDialog } from '@/features/users/components/adjust-points-dialog'
import { apiErrorCode } from '@/lib/api-client'

const EMPTY_COUNTS = { OPEN: 0, MINE: 0, SHARED: 0, WAITING: 0, CLOSED: 0 }

export function SupportDashboard() {
  const { t } = useTranslation()
  const { hasPermission, role } = useSession()
  const queryClient = useQueryClient()
  const [params, setParams] = useSearchParams()
  const [tab, setTab] = useState<SupportTicketTab>('OPEN')
  const [reply, setReply] = useState('')
  const [internal, setInternal] = useState(false)
  const [adjusting, setAdjusting] = useState(false)

  const canReply = hasPermission('support.reply')
  const list = useSupportTickets(tab)
  const tickets = list.data?.tickets ?? []
  // A ticket from the URL (bell, audit log) wins; otherwise the first in the list.
  const selectedId = params.get('ticket') ?? tickets[0]?.id ?? null
  const detail = useSupportTicket(selectedId)
  const macros = useSupportMacros(canReply)
  const assignees = useSupportAssignees(canReply && hasPermission('team.view'))
  // Relative times are measured from the last refresh.
  const now = list.dataUpdatedAt || detail.dataUpdatedAt

  const select = (id: string | null) => {
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        if (id) next.set('ticket', id)
        else next.delete('ticket')
        return next
      },
      { replace: true },
    )
    setReply('')
    setInternal(false)
  }

  const refresh = () => queryClient.invalidateQueries({ queryKey: supportKeys.all })

  const onError = (error: unknown) => {
    if (apiErrorCode(error) === 'INVALID_TRANSITION') {
      toast.error(t('support.toasts.closedAlready'))
      void refresh()
    } else {
      toast.error(t('support.toasts.failed'))
    }
  }

  const send = useMutation({
    mutationFn: ({ solve }: { solve: boolean }) =>
      sendMessage(selectedId ?? '', { body: reply.trim(), internal, solve }),
    onSuccess: async (_, { solve }) => {
      toast.success(
        t(
          internal
            ? 'support.toasts.noted'
            : solve
              ? 'support.toasts.sentAndSolved'
              : 'support.toasts.sent',
        ),
      )
      setReply('')
      setInternal(false)
      await refresh()
    },
    onError,
  })

  const update = useMutation({
    mutationFn: (body: { assignee_id?: string | null; status?: SupportTicketStatus }) =>
      updateTicket(selectedId ?? '', body),
    onSuccess: async (_, body) => {
      toast.success(
        t(body.status === 'CLOSED' ? 'support.toasts.closed' : 'support.toasts.assigned'),
      )
      await refresh()
    },
    onError,
  })

  const busy = send.isPending || update.isPending
  const requester = detail.data?.requester

  return (
    <div className="flex flex-col gap-4">
      <SupportHeader />

      {!list.isPending && list.isError ? (
        <ErrorState
          title={t('support.states.errorTitle')}
          description={t('support.states.errorDescription')}
          onRetry={() => {
            void list.refetch()
          }}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,18rem)_minmax(0,1fr)_minmax(0,15rem)]">
          <SupportTicketList
            tab={tab}
            onTabChange={(next) => {
              setTab(next)
              select(null)
            }}
            tabCounts={list.data?.counts ?? EMPTY_COUNTS}
            tickets={tickets}
            selectedId={selectedId}
            isLoading={list.isPending}
            now={now}
            onSelect={select}
          />

          <SupportConversation
            ticket={detail.data ?? null}
            isLoading={Boolean(selectedId) && detail.isPending}
            canReply={canReply}
            busy={busy}
            assignees={assignees.data ?? []}
            macros={macros.data ?? []}
            reply={reply}
            onReplyChange={setReply}
            internal={internal}
            onInternalChange={setInternal}
            now={now}
            onAssigneeChange={(assignee_id) => update.mutate({ assignee_id })}
            onSend={() => send.mutate({ solve: false })}
            onSendAndSolve={() => send.mutate({ solve: true })}
            onClose={() => update.mutate({ status: 'CLOSED' })}
          />

          <SupportUserSidebar
            ticket={detail.data ?? null}
            isLoading={Boolean(selectedId) && detail.isPending}
            canAdjustPoints={hasPermission('points.adjust')}
            onAdjustPoints={() => setAdjusting(true)}
            onOpenTicket={select}
          />
        </div>
      )}

      {adjusting && requester?.type === 'USER' && requester.id ? (
        <AdjustPointsDialog
          open
          onOpenChange={(open) => {
            if (!open) setAdjusting(false)
          }}
          userId={requester.id}
          userName={requester.name ?? ''}
          addOnly={role === 'support'}
          onDone={() => {
            void refresh()
          }}
        />
      ) : null}
    </div>
  )
}
