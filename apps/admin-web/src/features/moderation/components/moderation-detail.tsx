import { useTranslation } from 'react-i18next'
import { DetailPanelSkeleton } from '@/components/shared/detail-panel-skeleton'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardFooter } from '@/components/ui/card'
import { ModerationTypeBadge } from '@/features/moderation/components/moderation-type-badge'
import type {
  ModerationAction,
  ModerationReport,
} from '@/features/moderation/types/moderation.types'
import { useDateFormat } from '@/lib/format'

type ModerationDetailProps = {
  report: ModerationReport | null
  isLoading?: boolean
  /** Passed only with moderation.act. */
  onAction?: (action: ModerationAction) => void
  pending?: boolean
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[11px] font-bold tracking-wide text-muted-foreground uppercase">
      {children}
    </p>
  )
}

export function ModerationDetail({
  report,
  isLoading = false,
  onAction,
  pending = false,
}: ModerationDetailProps) {
  const { t } = useTranslation()
  const format = useDateFormat()

  if (isLoading) {
    return (
      <DetailPanelSkeleton label={t('moderation.states.loading')} showActions />
    )
  }

  if (!report) {
    return (
      <Card className="flex min-h-[24rem] min-w-0 items-center justify-center shadow-sm">
        <p className="px-6 text-center text-sm text-muted-foreground">
          {t('moderation.states.pickReport')}
        </p>
      </Card>
    )
  }

  const actionable =
    report.statusId === 'open' || report.statusId === 'autoFlagged'
  const maxReasonCount = Math.max(
    1,
    ...report.reportReasons.map((r) => r.count),
  )

  return (
    <Card className="flex min-w-0 flex-col overflow-hidden shadow-sm ring-1 ring-primary/15">
      <CardContent className="flex flex-1 flex-col gap-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-1.5">
          <ModerationTypeBadge contentTypeId={report.contentTypeId}>
            {t(`moderation.contentTypes.${report.contentTypeId}`)}
          </ModerationTypeBadge>
          {report.reportCount > 0 ? (
            <span className="text-xs font-bold text-muted-foreground">
              {t('moderation.detail.reportCount', {
                count: report.reportCount,
              })}
            </span>
          ) : null}
          {report.autoFlagged ? (
            <span className="text-xs font-bold text-warning">
              {t('moderation.detail.autoFlagged')}
            </span>
          ) : null}
        </div>

        <div className="space-y-1">
          <h2 className="font-heading text-xl font-bold tracking-tight text-foreground">
            {report.title}
          </h2>
          <p className="text-sm text-muted-foreground">
            {[
              report.owner,
              report.createdAt ? format.fullDate(report.createdAt) : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>

        {report.preview ? (
          <blockquote className="rounded-xl border-s-4 border-primary/40 bg-muted/60 px-3 py-2.5 text-[13px] leading-relaxed whitespace-pre-line text-foreground">
            {report.preview}
          </blockquote>
        ) : null}

        {report.reportReasons.length > 0 ? (
          <div className="space-y-2">
            <SectionTitle>{t('moderation.detail.reasonsTitle')}</SectionTitle>
            <ul className="flex flex-col gap-2">
              {report.reportReasons.map((reason) => (
                <li key={reason.reason} className="space-y-1">
                  <div className="flex items-center justify-between text-[13px]">
                    <span className="font-bold text-foreground">
                      {t(`moderation.reasons.${reason.reason}`, {
                        defaultValue: reason.reason,
                      })}
                    </span>
                    <span className="text-muted-foreground tabular-nums">
                      {reason.count}
                    </span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{
                        width: `${(reason.count / maxReasonCount) * 100}%`,
                      }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {report.notes.length > 0 ? (
          <div className="space-y-2">
            <SectionTitle>{t('moderation.detail.notesTitle')}</SectionTitle>
            <ul className="flex flex-col gap-2">
              {report.notes.map((note, index) => (
                <li key={index} className="text-[13px]">
                  <p className="whitespace-pre-line text-foreground">
                    &ldquo;{note.text}&rdquo;
                  </p>
                  {note.by ? (
                    <p className="text-xs text-muted-foreground">— {note.by}</p>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {report.accountHistory ? (
          <p className="rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
            {report.accountHistory}
          </p>
        ) : null}
      </CardContent>

      {actionable && onAction ? (
        <CardFooter className="flex flex-wrap items-center gap-2 border-t bg-muted/20 px-4 py-3 sm:px-5">
          <Button
            type="button"
            variant="ghost"
            disabled={pending}
            onClick={() => onAction('DISMISS')}
          >
            {t('moderation.actions.dismiss')}
          </Button>
          <div className="ms-auto flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={() => onAction('WARN')}
            >
              {t('moderation.actions.warn')}
            </Button>
            <Button
              type="button"
              disabled={pending}
              onClick={() => onAction('REMOVE_CONTENT')}
            >
              {t('moderation.actions.remove')}
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={pending}
              onClick={() => onAction('SUSPEND_ACCOUNT')}
            >
              {t('moderation.actions.suspend')}
            </Button>
          </div>
        </CardFooter>
      ) : !actionable ? (
        <CardFooter className="border-t bg-muted/20 px-4 py-3 sm:px-5">
          <p className="text-sm text-muted-foreground">
            {t(`moderation.statuses.${report.statusId}`)}
          </p>
        </CardFooter>
      ) : null}
    </Card>
  )
}
