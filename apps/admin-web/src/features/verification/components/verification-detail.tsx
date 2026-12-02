import { AlertTriangle, Check, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { DetailPanelSkeleton } from '@/components/shared/detail-panel-skeleton'
import { ErrorState } from '@/components/shared/error-state'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardFooter } from '@/components/ui/card'
import { VerificationDocumentPanel } from '@/features/verification/components/verification-document-panel'
import type {
  VerificationCheck,
  VerificationRequestDetail,
} from '@/features/verification/types/verification.types'
import { useDateFormat } from '@/lib/format'

function CheckIcon({ result }: { result: VerificationCheck['result'] }) {
  if (result === 'PASS') {
    return (
      <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-success/15 text-success">
        <Check className="size-3" aria-hidden="true" />
      </span>
    )
  }
  if (result === 'WARN') {
    return (
      <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-warning/15 text-warning">
        <AlertTriangle className="size-3" aria-hidden="true" />
      </span>
    )
  }
  return (
    <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-destructive/10 text-destructive">
      <X className="size-3" aria-hidden="true" />
    </span>
  )
}

type VerificationDetailProps = {
  request: VerificationRequestDetail | null
  isLoading?: boolean
  isError?: boolean
  onRetry?: () => void
  /** Passed only with verification.decide. */
  onDecide?: (decision: 'approve' | 'reject' | 'moreInfo') => void
}

export function VerificationDetail({
  request,
  isLoading = false,
  isError = false,
  onRetry,
  onDecide,
}: VerificationDetailProps) {
  const { t } = useTranslation()
  const format = useDateFormat()

  if (isLoading) {
    return (
      <DetailPanelSkeleton
        label={t('verification.states.loading')}
        showActions
      />
    )
  }

  if (isError) {
    return (
      <Card className="flex min-h-[24rem] min-w-0 items-center justify-center shadow-sm">
        <ErrorState
          title={t('verification.states.errorTitle')}
          description={t('verification.states.errorDescription')}
          onRetry={onRetry}
        />
      </Card>
    )
  }

  if (!request) {
    return (
      <Card className="flex min-h-[24rem] min-w-0 items-center justify-center shadow-sm">
        <p className="px-6 text-center text-sm text-muted-foreground">
          {t('verification.states.pickRequest')}
        </p>
      </Card>
    )
  }

  const open = request.status === 'PENDING' || request.status === 'MORE_INFO'
  // Decisions only on PENDING; MORE_INFO waits for the member to resubmit.
  const decidable = request.status === 'PENDING'
  const facts = [
    {
      label: t('verification.facts.type'),
      value: t(`verification.types.${request.applicantTypeId}`),
    },
    request.requestedBy
      ? {
          label: t('verification.facts.requestedBy'),
          value: request.requestedBy,
        }
      : null,
    request.createdAt
      ? {
          label: t('verification.facts.submitted'),
          value: format.fullDate(request.createdAt),
        }
      : null,
    request.city
      ? { label: t('verification.facts.city'), value: request.city }
      : null,
    request.dueAt && open
      ? {
          label: t('verification.facts.due'),
          value: format.fullDate(request.dueAt),
        }
      : null,
  ].filter((fact): fact is { label: string; value: string } => fact !== null)

  return (
    <Card className="flex min-w-0 flex-col overflow-hidden shadow-sm ring-1 ring-primary/15">
      <CardContent className="flex flex-1 flex-col gap-5 p-4 sm:p-5">
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(11rem,15rem)]">
          <div className="flex min-w-0 flex-col gap-4">
            <h2 className="font-heading text-xl font-bold tracking-tight text-foreground">
              {request.name}
            </h2>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {facts.map((fact) => (
                <div
                  key={fact.label}
                  className="rounded-xl bg-muted/70 px-3 py-2.5"
                >
                  <p className="text-[11px] font-bold text-muted-foreground">
                    {fact.label}
                  </p>
                  <p className="truncate text-sm font-bold text-foreground">
                    {fact.value}
                  </p>
                </div>
              ))}
            </div>

            {request.checks.length > 0 ? (
              <div className="space-y-2">
                <p className="text-[11px] font-bold tracking-wide text-muted-foreground uppercase">
                  {t('verification.checks.title')}
                </p>
                <ul className="flex flex-col gap-2">
                  {request.checks.map((check) => (
                    <li
                      key={check.key}
                      className="flex items-start gap-2 text-[13px] text-foreground"
                    >
                      <CheckIcon result={check.result} />
                      <span>
                        {t(`verification.checks.keys.${check.key}`, {
                          defaultValue: check.message,
                        })}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {request.decisionNote ? (
              <div className="rounded-xl border border-border px-3 py-2.5 text-sm">
                <p className="text-[11px] font-bold text-muted-foreground">
                  {request.decidedBy
                    ? t('verification.detail.noteBy', {
                        name: request.decidedBy,
                      })
                    : t('verification.detail.note')}
                </p>
                <p className="whitespace-pre-line text-foreground">
                  {request.decisionNote}
                </p>
              </div>
            ) : null}
          </div>

          <VerificationDocumentPanel
            key={request.id}
            documents={request.documents}
          />
        </div>
      </CardContent>

      {decidable && onDecide ? (
        <CardFooter className="flex flex-wrap items-center gap-2 border-t bg-muted/20 px-4 py-3 sm:px-5">
          <Button
            type="button"
            variant="ghost"
            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
            onClick={() => onDecide('reject')}
          >
            {t('verification.actions.reject')}
          </Button>
          <div className="ms-auto flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onDecide('moreInfo')}
            >
              {t('verification.actions.askMoreInfo')}
            </Button>
            <Button type="button" onClick={() => onDecide('approve')}>
              {t('verification.actions.approve')}
            </Button>
          </div>
        </CardFooter>
      ) : decidable ? null : (
        <CardFooter className="border-t bg-muted/20 px-4 py-3 sm:px-5">
          <p className="text-sm text-muted-foreground">
            {t(
              `verification.decided.${
                request.status === 'APPROVED'
                  ? 'approved'
                  : request.status === 'REJECTED'
                    ? 'rejected'
                    : 'moreInfo'
              }`,
            )}
          </p>
        </CardFooter>
      )}
    </Card>
  )
}
