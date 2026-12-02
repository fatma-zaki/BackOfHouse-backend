import { useState } from 'react'
import { useTranslation } from 'react-i18next'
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
import { ClaimsImportsEvidenceBadge } from '@/features/claims-imports/components/claims-imports-evidence-badge'
import type {
  ClaimAvatarTone,
  ClaimRow,
} from '@/features/claims-imports/types/claims-imports.types'
import { useDateFormat } from '@/lib/format'
import { cn } from '@/lib/utils'

const avatarToneClassNames: Record<ClaimAvatarTone, string> = {
  violet: 'bg-primary/15 text-primary',
  sky: 'bg-info/15 text-info',
  mint: 'bg-success/15 text-success',
  amber: 'bg-warning/15 text-warning',
  rose: 'bg-destructive/10 text-destructive',
  slate: 'bg-muted text-muted-foreground',
}

type ClaimsImportsClaimDetailDialogProps = {
  claim: ClaimRow | null
  onOpenChange: (open: boolean) => void
  /** Passed only with claims.decide. */
  onApprove?: () => void
  onReject?: (message: string) => void
  pending?: boolean
}

export function ClaimsImportsClaimDetailDialog({
  claim,
  onOpenChange,
  onApprove,
  onReject,
  pending = false,
}: ClaimsImportsClaimDetailDialogProps) {
  const { t } = useTranslation()
  const format = useDateFormat()
  const [rejecting, setRejecting] = useState(false)
  const [message, setMessage] = useState('')
  const isOpenClaim = claim?.status === 'OPEN'
  const canDecide = isOpenClaim && onApprove && onReject

  const close = (open: boolean) => {
    if (!open) {
      setRejecting(false)
      setMessage('')
    }
    onOpenChange(open)
  }

  return (
    <Dialog open={claim !== null} onOpenChange={close}>
      <DialogContent
        className="sm:max-w-md"
        closeLabel={t('claimsImports.dialogs.close')}
      >
        <DialogHeader>
          <DialogTitle>
            {t(
              isOpenClaim
                ? 'claimsImports.dialogs.review.title'
                : 'claimsImports.dialogs.view.title',
            )}
          </DialogTitle>
          <DialogDescription>
            {t(
              isOpenClaim
                ? 'claimsImports.dialogs.review.description'
                : 'claimsImports.dialogs.view.description',
            )}
          </DialogDescription>
        </DialogHeader>

        {claim ? (
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <span
                className={cn(
                  'inline-flex size-11 shrink-0 items-center justify-center rounded-full text-sm font-bold',
                  avatarToneClassNames[claim.avatarTone],
                )}
                aria-hidden="true"
              >
                {claim.initials}
              </span>
              <div className="min-w-0">
                <p className="truncate text-base font-bold text-foreground">
                  {claim.companyName}
                </p>
                <p className="text-sm text-muted-foreground">
                  {claim.companyCity ?? '—'}
                </p>
              </div>
            </div>

            <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl bg-muted/70 px-3 py-2.5">
                <dt className="text-[11px] font-bold text-muted-foreground">
                  {t('claimsImports.columns.claimedBy')}
                </dt>
                <dd className="text-sm font-bold text-foreground">
                  {claim.claimantName}
                </dd>
                <dd
                  className="truncate text-xs text-muted-foreground"
                  dir="ltr"
                >
                  {claim.email}
                </dd>
              </div>
              <div className="rounded-xl bg-muted/70 px-3 py-2.5">
                <dt className="text-[11px] font-bold text-muted-foreground">
                  {t('claimsImports.columns.submitted')}
                </dt>
                <dd className="text-sm font-bold text-foreground">
                  {claim.createdAt ? format.fullDate(claim.createdAt) : '—'}
                </dd>
              </div>
              <div className="rounded-xl bg-muted/70 px-3 py-2.5 sm:col-span-2">
                <dt className="mb-1.5 text-[11px] font-bold text-muted-foreground">
                  {t('claimsImports.columns.evidence')}
                </dt>
                <dd>
                  <ClaimsImportsEvidenceBadge evidenceId={claim.evidenceId}>
                    {t(`claimsImports.evidence.${claim.evidenceId}`)}
                  </ClaimsImportsEvidenceBadge>
                </dd>
              </div>
            </dl>

            {rejecting ? (
              <div className="space-y-1.5">
                <Label htmlFor="claim-reject-message">
                  {t('claimsImports.dialogs.rejectMessage')}
                </Label>
                <Textarea
                  id="claim-reject-message"
                  rows={3}
                  maxLength={2000}
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                />
                <p className="text-xs text-muted-foreground">
                  {t('claimsImports.dialogs.rejectHint')}
                </p>
              </div>
            ) : null}
          </div>
        ) : null}

        <DialogFooter className="gap-2 sm:justify-between">
          {canDecide ? (
            rejecting ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setRejecting(false)}
                >
                  {t('actions.cancel')}
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  disabled={!message.trim() || pending}
                  onClick={() => onReject(message.trim())}
                >
                  {t('claimsImports.actions.reject')}
                </Button>
              </>
            ) : (
              <>
                <Button
                  type="button"
                  variant="outline"
                  className="text-destructive"
                  disabled={pending}
                  onClick={() => setRejecting(true)}
                >
                  {t('claimsImports.actions.reject')}
                </Button>
                <Button type="button" disabled={pending} onClick={onApprove}>
                  {t('claimsImports.actions.approve')}
                </Button>
              </>
            )
          ) : (
            <Button
              type="button"
              variant="outline"
              onClick={() => close(false)}
            >
              {t('claimsImports.dialogs.close')}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
