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
  decideVerification,
  type VerificationDecision,
} from '@/features/verification/api/get-verification-review'
import { VerificationDetail } from '@/features/verification/components/verification-detail'
import { VerificationHeader } from '@/features/verification/components/verification-header'
import { VerificationInfoBanner } from '@/features/verification/components/verification-info-banner'
import { VerificationMasterList } from '@/features/verification/components/verification-master-list'
import {
  useVerificationCounts,
  useVerificationDetail,
  useVerificationList,
} from '@/features/verification/hooks/use-verification-review'
import { verificationKeys } from '@/features/verification/query-keys'
import type { VerificationTabId } from '@/features/verification/types/verification.types'
import { apiErrorCode } from '@/lib/api-client'

/** Where a request lands after each decision. */
const NEXT_TAB: Record<VerificationDecision, VerificationTabId> = {
  approve: 'decided',
  reject: 'decided',
  moreInfo: 'moreInfo',
}

export function VerificationDashboard() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const canDecide = useSession().hasPermission('verification.decide')

  const [tab, setTab] = useState<VerificationTabId>('waiting')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [decision, setDecision] = useState<VerificationDecision | null>(null)
  const [text, setText] = useState('')

  const list = useVerificationList(tab)
  const counts = useVerificationCounts()
  const rows = list.data ?? []
  const effectiveId =
    rows.find((row) => row.id === selectedId)?.id ?? rows[0]?.id ?? null
  const detail = useVerificationDetail(effectiveId)

  const decide = useMutation({
    mutationFn: ({
      id,
      kind,
      body,
    }: {
      id: string
      kind: VerificationDecision
      body: string
    }) => decideVerification(id, kind, body),
    onSuccess: async (_data, { id, kind }) => {
      toast.success(
        t(
          `verification.toasts.${kind === 'moreInfo' ? 'moreInfoRequested' : kind === 'approve' ? 'approved' : 'rejected'}`,
        ),
      )
      setDecision(null)
      setText('')
      setTab(NEXT_TAB[kind])
      setSelectedId(id)
      await queryClient.invalidateQueries({ queryKey: verificationKeys.all })
    },
    onError: (error) => {
      const code = apiErrorCode(error)
      toast.error(
        code === 'INVALID_TRANSITION' || code === 'CONFLICT'
          ? t('verification.errors.alreadyDecided')
          : t('verification.errors.generic'),
      )
      void queryClient.invalidateQueries({ queryKey: verificationKeys.all })
    },
  })

  const name = detail.data?.name ?? ''
  // Reject and more info need a message the member reads; approve takes an optional note.
  const needsText = decision === 'reject' || decision === 'moreInfo'

  return (
    <div className="flex flex-col gap-4">
      <VerificationHeader />
      <VerificationInfoBanner />

      {!list.isPending && list.isError ? (
        <ErrorState
          title={t('verification.states.errorTitle')}
          description={t('verification.states.errorDescription')}
          onRetry={() => {
            void list.refetch()
          }}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
          <VerificationMasterList
            rows={rows}
            selectedId={effectiveId}
            isLoading={list.isPending}
            tab={tab}
            onTabChange={(next) => {
              setTab(next)
              setSelectedId(null)
            }}
            tabCounts={counts.data}
            onSelect={setSelectedId}
          />
          <VerificationDetail
            request={detail.data ?? null}
            isLoading={
              list.isPending || (Boolean(effectiveId) && detail.isPending)
            }
            isError={detail.isError}
            onRetry={() => void detail.refetch()}
            onDecide={canDecide ? setDecision : undefined}
          />
        </div>
      )}

      <Dialog
        open={decision !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDecision(null)
            setText('')
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          {decision ? (
            <form
              className="flex flex-col gap-4"
              onSubmit={(event) => {
                event.preventDefault()
                if (!effectiveId || (needsText && !text.trim())) return
                decide.mutate({
                  id: effectiveId,
                  kind: decision,
                  body: text.trim(),
                })
              }}
            >
              <DialogHeader>
                <DialogTitle>
                  {t(`verification.dialogs.${decision}.title`, { name })}
                </DialogTitle>
                <DialogDescription>
                  {t(`verification.dialogs.${decision}.description`)}
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-1.5">
                <Label htmlFor="verification-text">
                  {needsText
                    ? t('verification.dialogs.messageLabel')
                    : t('verification.dialogs.noteLabel')}
                </Label>
                <Textarea
                  id="verification-text"
                  rows={4}
                  maxLength={2000}
                  value={text}
                  onChange={(event) => setText(event.target.value)}
                />
                <p className="text-xs text-muted-foreground">
                  {needsText
                    ? t('verification.dialogs.messageHint')
                    : t('verification.dialogs.noteHint')}
                </p>
              </div>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setDecision(null)}
                >
                  {t('actions.cancel')}
                </Button>
                <Button
                  type="submit"
                  variant={decision === 'reject' ? 'destructive' : 'default'}
                  disabled={decide.isPending || (needsText && !text.trim())}
                >
                  {t(
                    decision === 'reject'
                      ? 'verification.actions.reject'
                      : decision === 'moreInfo'
                        ? 'verification.actions.askMoreInfo'
                        : 'verification.actions.approve',
                  )}
                </Button>
              </DialogFooter>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  )
}
