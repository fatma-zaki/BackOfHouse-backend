import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { useSession } from '@/app/providers/session'
import { ListSkeleton } from '@/components/shared/list-skeleton'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { initialsOf } from '@/features/auth/lib/roles'
import { addUserNote, getUserNotes } from '@/features/users/api/get-user-detail'
import { usersKeys } from '@/features/users/query-keys'
import { useDateFormat } from '@/lib/format'

/** Staff-only notes on a member (`/users/{id}/notes`): notes.view to read, notes.write to add. */
export function UserDetailNotes({ userId }: { userId: string }) {
  const { t } = useTranslation()
  const format = useDateFormat()
  const queryClient = useQueryClient()
  const { hasPermission } = useSession()
  const canRead = hasPermission('notes.view')
  const canWrite = hasPermission('notes.write')
  const [draft, setDraft] = useState('')

  const notes = useQuery({
    queryKey: usersKeys.notes(userId),
    queryFn: () => getUserNotes(userId),
    enabled: canRead,
  })

  const add = useMutation({
    mutationFn: (body: string) => addUserNote(userId, body),
    onSuccess: async () => {
      setDraft('')
      await queryClient.invalidateQueries({ queryKey: usersKeys.notes(userId) })
    },
    onError: () => toast.error(t('users.detail.noteFailed')),
  })

  if (!canRead) return null

  const submit = () => {
    const body = draft.trim()
    if (body && !add.isPending) add.mutate(body)
  }

  return (
    <Card className="shadow-sm">
      <CardHeader className="px-4 pt-4 pb-2 sm:px-5">
        <CardTitle className="text-xs font-bold tracking-wide text-muted-foreground uppercase">
          {t('users.detail.internalNotesTitle')}
        </CardTitle>
        <p className="text-xs text-muted-foreground">
          {t('users.detail.internalNotesHint')}
        </p>
      </CardHeader>

      <CardContent className="flex flex-col gap-3 px-4 pb-4 sm:px-5">
        {notes.isPending ? (
          <ListSkeleton rows={2} label={t('users.states.loadingDetail')} />
        ) : notes.isError ? (
          <p className="text-sm text-destructive">
            {t('users.states.errorDescription')}
          </p>
        ) : notes.data.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t('users.detail.noNotes')}
          </p>
        ) : (
          notes.data.map((note) => (
            <article key={note.id} className="flex gap-2.5">
              <span
                className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-[10px] font-bold text-muted-foreground"
                aria-hidden="true"
              >
                {initialsOf(note.author?.name ?? '?')}
              </span>
              <div className="min-w-0 flex-1 space-y-1">
                <p className="text-xs font-bold text-foreground">
                  {note.author?.name}{' '}
                  <span className="font-normal text-muted-foreground">
                    · {format.fullDate(note.created_at)}
                  </span>
                </p>
                <p className="text-sm leading-relaxed break-words whitespace-pre-line text-foreground">
                  {note.body}
                </p>
              </div>
            </article>
          ))
        )}

        {canWrite ? (
          <div className="flex gap-2 pt-1">
            <Input
              value={draft}
              maxLength={2000}
              onChange={(event) => setDraft(event.target.value)}
              placeholder={t('users.detail.addNotePlaceholder')}
              aria-label={t('users.detail.addNotePlaceholder')}
              className="h-9 flex-1"
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  submit()
                }
              }}
            />
            <Button
              type="button"
              size="sm"
              className="h-9 shrink-0"
              disabled={!draft.trim() || add.isPending}
              onClick={submit}
            >
              {t('users.detail.addNote')}
            </Button>
          </div>
        ) : null}
      </CardContent>
    </Card>
  )
}
