import { ChevronDown, Lock } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { FormSkeleton } from '@/components/shared/form-skeleton'
import { SkeletonRegion } from '@/components/shared/skeleton-region'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardFooter } from '@/components/ui/card'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import type {
  ApiTicketDetail,
  ApiTicketMessage,
  SupportAssignee,
  SupportMacro,
} from '@/features/support/types/support.types'
import { useDateFormat } from '@/lib/format'
import { cn } from '@/lib/utils'

type SupportConversationProps = {
  ticket: ApiTicketDetail | null
  isLoading?: boolean
  /** support.reply: reply, note, assign and change status. */
  canReply: boolean
  busy: boolean
  assignees: readonly SupportAssignee[]
  macros: readonly SupportMacro[]
  reply: string
  onReplyChange: (value: string) => void
  internal: boolean
  onInternalChange: (internal: boolean) => void
  now: number
  onAssigneeChange: (assigneeId: string | null) => void
  onSend: () => void
  onSendAndSolve: () => void
  onClose: () => void
}

function MessageBubble({ message, now }: { message: ApiTicketMessage; now: number }) {
  const { t } = useTranslation()
  const format = useDateFormat()

  if (message.author.type === 'SYSTEM') {
    return (
      <div className="flex justify-center py-2">
        <p className="max-w-md rounded-full bg-primary/10 px-4 py-1.5 text-center text-[11px] font-medium text-primary">
          {message.body}
        </p>
      </div>
    )
  }

  const isAgent = message.author.type === 'ADMIN'
  const isNote = Boolean(message.internal)

  return (
    <div className={cn('flex max-w-[85%] flex-col gap-1', isAgent ? 'ms-auto items-end' : 'items-start')}>
      <div
        dir="auto"
        className={cn(
          'rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed whitespace-pre-wrap shadow-sm',
          isNote
            ? 'rounded-ee-md border border-dashed border-warning/60 bg-warning/10 text-foreground'
            : isAgent
              ? 'rounded-ee-md bg-primary text-primary-foreground'
              : 'rounded-es-md border border-border bg-card text-foreground',
        )}
      >
        {message.body}
      </div>
      <span className="flex items-center gap-1 px-1 text-[10px] text-muted-foreground">
        {isNote ? (
          <>
            <Lock className="size-3" aria-hidden="true" />
            {t('support.reply.internalLabel')} ·{' '}
          </>
        ) : null}
        {message.author.name} · {format.relative(message.created_at, now)}
      </span>
    </div>
  )
}

export function SupportConversation({
  ticket,
  isLoading = false,
  canReply,
  busy,
  assignees,
  macros,
  reply,
  onReplyChange,
  internal,
  onInternalChange,
  now,
  onAssigneeChange,
  onSend,
  onSendAndSolve,
  onClose,
}: SupportConversationProps) {
  const { t, i18n } = useTranslation()
  const format = useDateFormat()
  const arabic = i18n.resolvedLanguage?.startsWith('ar') ?? false

  if (isLoading) {
    return (
      <Card className="flex min-h-[32rem] min-w-0 flex-col overflow-hidden shadow-sm">
        <CardContent className="flex flex-col gap-3 border-b border-border p-4">
          <SkeletonRegion label={t('support.states.loading')}>
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-7 w-4/5 max-w-md" />
              <Skeleton className="h-3 w-2/3 max-w-sm" />
            </div>
          </SkeletonRegion>
        </CardContent>
        <CardContent className="flex flex-1 flex-col gap-3 p-4">
          <Skeleton className="h-16 w-[72%] max-w-md rounded-2xl" />
          <Skeleton className="ms-auto h-14 w-[58%] max-w-sm rounded-2xl" />
        </CardContent>
        <CardFooter className="border-t border-border p-4">
          <FormSkeleton fields={1} showActions lastFieldTall={false} />
        </CardFooter>
      </Card>
    )
  }

  if (!ticket) {
    return (
      <Card className="flex min-h-[32rem] min-w-0 items-center justify-center shadow-sm">
        <p className="px-6 text-center text-sm text-muted-foreground">{t('support.states.pickTicket')}</p>
      </Card>
    )
  }

  const isClosed = ticket.status === 'CLOSED'
  const assignLabel = ticket.assignee
    ? t('support.actions.assignTo', { name: ticket.assignee.name })
    : t('support.actions.assign')
  const messages = ticket.messages ?? []

  return (
    <Card className="flex min-h-[32rem] min-w-0 flex-col overflow-hidden shadow-sm ring-1 ring-primary/10">
      <CardContent className="flex flex-col gap-3 border-b border-border p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <h2 className="font-heading text-lg font-bold tracking-tight text-foreground sm:text-xl" dir="auto">
              {ticket.subject}
            </h2>
            <p className="text-xs text-muted-foreground">
              {t('support.meta.opened', {
                sender: ticket.requester?.name ?? '—',
                when: ticket.created_at ? format.relative(ticket.created_at, now) : '',
                number: ticket.number,
              })}{' '}
              · {t(`support.statuses.${ticket.status}`)}
            </p>
          </div>
          {canReply ? (
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 rounded-full px-3 text-xs font-bold"
                    disabled={isClosed || busy}
                  >
                    {assignLabel}
                    <ChevronDown data-icon="inline-end" className="size-3" aria-hidden="true" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="min-w-[10rem]">
                  {assignees.map((option) => (
                    <DropdownMenuItem
                      key={option.id}
                      className="text-[13px] font-bold"
                      onClick={() => onAssigneeChange(option.id)}
                    >
                      {option.name}
                    </DropdownMenuItem>
                  ))}
                  {ticket.assignee ? (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem className="text-[13px]" onClick={() => onAssigneeChange(null)}>
                        {t('support.actions.unassign')}
                      </DropdownMenuItem>
                    </>
                  ) : null}
                </DropdownMenuContent>
              </DropdownMenu>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 rounded-full px-4 text-xs font-bold"
                disabled={isClosed || busy}
                onClick={onClose}
              >
                {t('support.actions.close')}
              </Button>
            </div>
          ) : null}
        </div>
      </CardContent>

      <CardContent className="flex flex-1 flex-col gap-3 overflow-y-auto p-4">
        {messages.length === 0 ? (
          <p className="text-center text-sm text-muted-foreground">{t('support.states.noMessages')}</p>
        ) : (
          messages.map((message) => <MessageBubble key={message.id} message={message} now={now} />)
        )}
      </CardContent>

      {isClosed ? (
        <CardFooter className="border-t border-border p-4">
          <p className="w-full text-center text-sm text-muted-foreground">{t('support.states.closedTicket')}</p>
        </CardFooter>
      ) : canReply ? (
        <CardFooter className="flex flex-col gap-3 border-t border-border p-4">
          {macros.length > 0 ? (
            <div className="flex w-full flex-wrap gap-1.5">
              {macros.map((macro) => (
                <Button
                  key={macro.id}
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 rounded-full px-2.5 text-[11px] font-bold"
                  onClick={() => onReplyChange((arabic && macro.body.ar) || macro.body.en)}
                >
                  {macro.title}
                </Button>
              ))}
            </div>
          ) : null}
          <Textarea
            value={reply}
            onChange={(event) => onReplyChange(event.target.value)}
            placeholder={t(internal ? 'support.reply.notePlaceholder' : 'support.reply.placeholder')}
            aria-label={t('support.reply.placeholder')}
            rows={3}
            maxLength={5000}
            dir="auto"
            className={cn('w-full rounded-xl', internal && 'border-warning/60 bg-warning/5')}
          />
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <label className="flex items-center gap-2 text-xs font-bold text-muted-foreground">
              <Switch checked={internal} onCheckedChange={onInternalChange} />
              {t('support.reply.internalToggle')}
            </label>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                className="h-9 rounded-full px-4"
                disabled={busy || !reply.trim()}
                onClick={onSend}
              >
                {t(internal ? 'support.actions.addNote' : 'support.actions.send')}
              </Button>
              {!internal ? (
                <Button
                  type="button"
                  className="h-9 rounded-full px-4"
                  disabled={busy || !reply.trim()}
                  onClick={onSendAndSolve}
                >
                  {t('support.actions.sendAndSolve')}
                </Button>
              ) : null}
            </div>
          </div>
        </CardFooter>
      ) : null}
    </Card>
  )
}
