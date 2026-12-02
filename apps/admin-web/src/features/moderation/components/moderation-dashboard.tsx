import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { useSession } from '@/app/providers/session'
import { ErrorState } from '@/components/shared/error-state'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  actOnCase,
  type ModerationFilters,
} from '@/features/moderation/api/get-moderation-dashboard'
import { ModerationDetail } from '@/features/moderation/components/moderation-detail'
import { ModerationHeader } from '@/features/moderation/components/moderation-header'
import { ModerationTable } from '@/features/moderation/components/moderation-table'
import { ModerationToolbar } from '@/features/moderation/components/moderation-toolbar'
import {
  useModerationCases,
  useModerationCounts,
} from '@/features/moderation/hooks/use-moderation-dashboard'
import { moderationKeys } from '@/features/moderation/query-keys'
import {
  REPORT_REASONS,
  type ModerationAction,
} from '@/features/moderation/types/moderation.types'
import { apiErrorCode } from '@/lib/api-client'

const TARGET_TYPES = [
  'OPPORTUNITY',
  'USER',
  'COMPANY',
  'COMPANY_PROJECT',
  'PROFILE_PROJECT',
] as const

const ACTION_KEY: Record<ModerationAction, string> = {
  DISMISS: 'dismiss',
  WARN: 'warn',
  REMOVE_CONTENT: 'remove',
  SUSPEND_ACCOUNT: 'suspend',
}

export function ModerationDashboard() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const canAct = useSession().hasPermission('moderation.act')
  const [filters, setFilters] = useState<ModerationFilters>({
    tab: 'open',
    targetType: 'all',
    reason: 'all',
  })
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [pendingAction, setPendingAction] = useState<ModerationAction | null>(
    null,
  )
  const [message, setMessage] = useState('')

  const cases = useModerationCases(filters)
  const counts = useModerationCounts()
  const rows = cases.data ?? []
  const selected = rows.find((row) => row.id === selectedId) ?? rows[0] ?? null

  const update = (patch: Partial<ModerationFilters>) => {
    setFilters((current) => ({ ...current, ...patch }))
    setSelectedId(null)
  }

  const act = useMutation({
    mutationFn: (args: {
      id: string
      action: ModerationAction
      message: string
    }) => actOnCase(args.id, args.action, args.message || undefined),
    onSuccess: async (_data, { action }) => {
      toast.success(t(`moderation.toasts.${ACTION_KEY[action]}`))
      setPendingAction(null)
      setMessage('')
      await queryClient.invalidateQueries({ queryKey: moderationKeys.all })
    },
    onError: (error) => {
      const code = apiErrorCode(error)
      toast.error(
        code === 'INVALID_TRANSITION' || code === 'CONFLICT'
          ? t('moderation.errors.alreadyResolved')
          : t('moderation.errors.generic'),
      )
      void queryClient.invalidateQueries({ queryKey: moderationKeys.all })
    },
  })

  // Warn needs a message for the owner; remove and suspend take an optional one.
  const needsMessage = pendingAction === 'WARN'

  return (
    <div className="flex flex-col gap-4">
      <ModerationHeader />

      {!cases.isPending && cases.isError ? (
        <ErrorState
          title={t('moderation.states.errorTitle')}
          description={t('moderation.states.errorDescription')}
          onRetry={() => {
            void cases.refetch()
          }}
        />
      ) : (
        <>
          <ModerationToolbar
            tab={filters.tab}
            onTabChange={(tab) => update({ tab })}
            tabCounts={counts.data}
            contentTypeId={filters.targetType}
            onContentTypeChange={(targetType) => update({ targetType })}
            contentTypeOptions={[
              { value: 'all', label: t('moderation.filters.allContentTypes') },
              ...TARGET_TYPES.map((value) => ({
                value,
                label: t(`moderation.targetTypes.${value}`),
              })),
            ]}
            reasonKey={filters.reason}
            onReasonChange={(reason) => update({ reason })}
            reasonOptions={[
              { value: 'all', label: t('moderation.filters.allReasons') },
              ...REPORT_REASONS.map((value) => ({
                value,
                label: t(`moderation.reasons.${value}`),
              })),
            ]}
          />

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(20rem,1fr)]">
            <ModerationTable
              rows={rows}
              selectedId={selected?.id ?? null}
              isLoading={cases.isPending}
              onSelect={setSelectedId}
            />
            <ModerationDetail
              report={selected}
              isLoading={cases.isPending}
              pending={act.isPending}
              onAction={
                canAct
                  ? (action) => {
                      if (!selected) return
                      if (action === 'DISMISS') {
                        act.mutate({ id: selected.id, action, message: '' })
                      } else {
                        setPendingAction(action)
                      }
                    }
                  : undefined
              }
            />
          </div>
        </>
      )}

      <Dialog
        open={pendingAction !== null}
        onOpenChange={(open) => {
          if (!open) {
            setPendingAction(null)
            setMessage('')
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          {pendingAction ? (
            <form
              className="flex flex-col gap-4"
              onSubmit={(event) => {
                event.preventDefault()
                if (!selected || (needsMessage && !message.trim())) return
                act.mutate({
                  id: selected.id,
                  action: pendingAction,
                  message: message.trim(),
                })
              }}
            >
              <DialogHeader>
                <DialogTitle>
                  {t(`moderation.dialogs.${ACTION_KEY[pendingAction]}.title`, {
                    title: selected?.title ?? '',
                  })}
                </DialogTitle>
                <DialogDescription>
                  {t(
                    `moderation.dialogs.${ACTION_KEY[pendingAction]}.description`,
                  )}
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-1.5">
                <Label htmlFor="moderation-message">
                  {needsMessage
                    ? t('moderation.dialogs.messageRequired')
                    : t('moderation.dialogs.messageOptional')}
                </Label>
                <Textarea
                  id="moderation-message"
                  rows={3}
                  maxLength={2000}
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                />
                <p className="text-xs text-muted-foreground">
                  {t('moderation.dialogs.messageHint')}
                </p>
              </div>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setPendingAction(null)}
                >
                  {t('actions.cancel')}
                </Button>
                <Button
                  type="submit"
                  variant={
                    pendingAction === 'SUSPEND_ACCOUNT'
                      ? 'destructive'
                      : 'default'
                  }
                  disabled={act.isPending || (needsMessage && !message.trim())}
                >
                  {t(`moderation.actions.${ACTION_KEY[pendingAction]}`)}
                </Button>
              </DialogFooter>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  )
}
