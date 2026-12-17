import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { useSession } from '@/app/providers/session'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { ErrorState } from '@/components/shared/error-state'
import {
  cancelBroadcast,
  createBroadcast,
  scheduleBroadcast,
  sendBroadcastTest,
  updateBroadcast,
} from '@/features/broadcasts/api/broadcasts-api'
import { BroadcastsHeader } from '@/features/broadcasts/components/broadcasts-header'
import { BroadcastsNewBroadcastCard } from '@/features/broadcasts/components/broadcasts-new-broadcast-card'
import { BroadcastsSentScheduledCard } from '@/features/broadcasts/components/broadcasts-sent-scheduled-card'
import {
  useBroadcasts,
  useCities,
  useReachEstimate,
} from '@/features/broadcasts/hooks/use-broadcasts'
import {
  audienceOf,
  draftFromBroadcast,
  emptyDraft,
  missingLanguages,
  titleOf,
  toInput,
} from '@/features/broadcasts/lib/broadcast-draft'
import { broadcastsKeys } from '@/features/broadcasts/query-keys'
import type {
  Broadcast,
  BroadcastDraft,
  BroadcastEditorLocale,
} from '@/features/broadcasts/types/broadcasts.types'
import { apiErrorCode } from '@/lib/api-client'

const EMPTY_ROWS: readonly Broadcast[] = []

export function BroadcastsDashboard() {
  const { t, i18n } = useTranslation()
  const { hasPermission } = useSession()
  const canManage = hasPermission('broadcasts.manage')
  const queryClient = useQueryClient()

  const list = useBroadcasts()
  const cities = useCities(canManage)
  const [draft, setDraft] = useState<BroadcastDraft>(emptyDraft)
  const [missing, setMissing] = useState<BroadcastEditorLocale[]>([])
  const [cancelling, setCancelling] = useState<Broadcast | null>(null)
  /** Remounts the composer (language tab, focus) when a different broadcast is loaded. */
  const [formKey, setFormKey] = useState(0)
  const load = (next: BroadcastDraft) => {
    setDraft(next)
    setMissing([])
    setFormKey((key) => key + 1)
  }
  const reach = useReachEstimate(audienceOf(draft), draft.marketing, canManage)

  const refresh = () => queryClient.invalidateQueries({ queryKey: broadcastsKeys.list() })

  const errorMessage = (error: unknown) => {
    switch (apiErrorCode(error)) {
      case 'TRANSLATION_MISSING':
        return t('broadcasts.errors.translationMissing')
      case 'VALIDATION_FAILED':
        return t('broadcasts.errors.invalid')
      case 'INVALID_TRANSITION':
        return t('broadcasts.errors.changed')
      default:
        return t('broadcasts.errors.generic')
    }
  }

  /** Creates the draft, or saves changes to it; keeps its id so a retry does not duplicate it. */
  const save = async (): Promise<string> => {
    const input = toInput(draft)
    const saved = draft.id
      ? await updateBroadcast(draft.id, input)
      : await createBroadcast(input)
    setDraft((current) => ({ ...current, id: saved.id, status: saved.status }))
    return saved.id
  }

  const test = useMutation({
    mutationFn: async () => sendBroadcastTest(await save()),
    onSuccess: () => {
      toast.success(
        t(
          draft.channels.includes('EMAIL')
            ? 'broadcasts.toasts.testSentEmail'
            : 'broadcasts.toasts.testSent',
        ),
      )
      void refresh()
    },
    onError: (error) => toast.error(errorMessage(error)),
  })

  const submit = useMutation({
    mutationFn: async () => {
      const id = await save()
      return scheduleBroadcast(
        id,
        draft.sendAt === null ? null : new Date(draft.sendAt).toISOString(),
      )
    },
    onSuccess: (broadcast) => {
      toast.success(
        broadcast.status === 'SCHEDULED' && draft.sendAt !== null
          ? t('broadcasts.toasts.scheduled', {
              when: new Date(broadcast.scheduled_at ?? '').toLocaleString(i18n.language, {
                day: 'numeric',
                month: 'short',
                hour: 'numeric',
                minute: '2-digit',
              }),
            })
          : t('broadcasts.toasts.sending'),
      )
      load(emptyDraft())
      void refresh()
    },
    onError: (error) => {
      if (apiErrorCode(error) === 'TRANSLATION_MISSING') setMissing(missingLanguages(draft))
      toast.error(errorMessage(error))
      void refresh()
    },
  })

  const cancel = useMutation({
    mutationFn: (id: string) => cancelBroadcast(id),
    onSuccess: (broadcast) => {
      toast.success(t('broadcasts.toasts.cancelled'))
      if (draft.id === broadcast.id) load(emptyDraft())
      setCancelling(null)
      void refresh()
    },
    onError: (error) => {
      toast.error(errorMessage(error))
      setCancelling(null)
      void refresh()
    },
  })

  const onSubmit = () => {
    const gaps = missingLanguages(draft)
    if (gaps.length > 0) {
      setMissing(gaps)
      toast.error(t('broadcasts.errors.translationMissing'))
      return
    }
    setMissing([])
    submit.mutate()
  }

  const onSendTest = () => {
    if (!(draft.title.en || draft.title.ar) || !(draft.body.en || draft.body.ar)) {
      toast.error(t('broadcasts.errors.testNeedsText'))
      return
    }
    test.mutate()
  }

  const rows = list.data ?? EMPTY_ROWS

  return (
    <div className="flex flex-col gap-4">
      <BroadcastsHeader />

      {!list.isPending && list.isError ? (
        <ErrorState
          title={t('broadcasts.states.errorTitle')}
          description={t('broadcasts.states.errorDescription')}
          onRetry={() => {
            void list.refetch()
          }}
        />
      ) : (
        <div
          className={
            canManage
              ? 'grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]'
              : 'grid grid-cols-1 gap-4'
          }
        >
          {canManage ? (
            <BroadcastsNewBroadcastCard
              key={formKey}
              isLoading={cities.isPending}
              draft={draft}
              onChange={(next) => {
                setDraft(next)
                if (missing.length > 0) setMissing(missingLanguages(next).filter((l) => missing.includes(l)))
              }}
              cities={cities.data ?? []}
              reach={reach.data}
              reachLoading={reach.isFetching}
              missing={missing}
              busy={test.isPending ? 'test' : submit.isPending ? 'submit' : null}
              onSendTest={onSendTest}
              onSubmit={onSubmit}
              onReset={() => load(emptyDraft())}
            />
          ) : null}
          <BroadcastsSentScheduledCard
            rows={rows}
            isLoading={list.isPending}
            canManage={canManage}
            selectedId={draft.id}
            onEdit={(broadcast) => load(draftFromBroadcast(broadcast))}
            onCancel={setCancelling}
          />
        </div>
      )}

      <ConfirmDialog
        open={cancelling !== null}
        onOpenChange={(open) => {
          if (!open) setCancelling(null)
        }}
        title={t('broadcasts.cancelDialog.title')}
        description={t('broadcasts.cancelDialog.description', {
          title: cancelling ? titleOf(cancelling, i18n.language.startsWith('ar')) : '',
        })}
        confirmLabel={t('broadcasts.cancelDialog.confirm')}
        destructive
        isLoading={cancel.isPending}
        onConfirm={() => {
          if (cancelling) cancel.mutate(cancelling.id)
        }}
      />
    </div>
  )
}
