import { AlertTriangle, BadgeCheck, Check, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { DetailPanelSkeleton } from '@/components/shared/detail-panel-skeleton'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardFooter } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { initialsOf } from '@/features/auth/lib/roles'
import { ListingsToneBadge } from '@/features/listings/components/listings-tone-badge'
import type {
  ListingCheck,
  ListingSubmission,
} from '@/features/listings/types/listings.types'
import { useDateFormat } from '@/lib/format'

function CheckIcon({ result }: { result: ListingCheck['result'] }) {
  const className =
    'flex size-5 shrink-0 items-center justify-center rounded-full'
  if (result === 'PASS') {
    return (
      <span className={`${className} bg-success/15 text-success`}>
        <Check className="size-3" aria-hidden="true" />
      </span>
    )
  }
  if (result === 'WARN') {
    return (
      <span className={`${className} bg-warning/15 text-warning`}>
        <AlertTriangle className="size-3" aria-hidden="true" />
      </span>
    )
  }
  return (
    <span className={`${className} bg-destructive/10 text-destructive`}>
      <X className="size-3" aria-hidden="true" />
    </span>
  )
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[11px] font-bold tracking-wide text-muted-foreground uppercase">
      {children}
    </p>
  )
}

type ListingsDetailProps = {
  listing: ListingSubmission | null
  isLoading?: boolean
  note: string
  onNoteChange: (value: string) => void
  /** Passed only with opportunities.review. */
  onReject?: () => void
  onRequestChanges?: () => void
  onApprove?: () => void
  onClose?: () => void
  pending?: boolean
}

export function ListingsDetail({
  listing,
  isLoading = false,
  note,
  onNoteChange,
  onReject,
  onRequestChanges,
  onApprove,
  onClose,
  pending = false,
}: ListingsDetailProps) {
  const { t } = useTranslation()
  const format = useDateFormat()

  if (isLoading) {
    return (
      <DetailPanelSkeleton label={t('listings.states.loading')} showActions />
    )
  }

  if (!listing) {
    return (
      <Card className="flex min-h-[24rem] min-w-0 items-center justify-center shadow-sm">
        <p className="px-6 text-center text-sm text-muted-foreground">
          {t('listings.states.pickListing')}
        </p>
      </Card>
    )
  }

  const canReview = listing.open && onApprove && onReject && onRequestChanges
  const canClose = listing.statusId === 'live' && onClose

  return (
    <Card className="flex min-w-0 flex-col overflow-hidden shadow-sm ring-1 ring-primary/15">
      <CardContent className="flex flex-1 flex-col gap-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-1.5">
          <ListingsToneBadge tone={listing.typeTone} tag>
            {t(`listings.types.${listing.typeId}`)}
          </ListingsToneBadge>
          <ListingsToneBadge tone={listing.statusTone} className="uppercase">
            {t(`listings.statusDetail.${listing.statusId}`)}
          </ListingsToneBadge>
        </div>

        <div className="space-y-2">
          <h2 className="font-heading text-xl font-bold tracking-tight text-foreground">
            {listing.title}
          </h2>
          <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <span className="inline-flex size-7 items-center justify-center rounded-full bg-primary/10 text-[10px] font-bold text-primary">
              {initialsOf(listing.companyName)}
            </span>
            <span className="inline-flex items-center gap-1 font-bold text-foreground">
              {listing.companyName}
              {listing.companyVerified ? (
                <BadgeCheck
                  className="size-4 text-primary"
                  aria-label={t('listings.verified')}
                />
              ) : null}
            </span>
            {listing.submittedAt ? (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  {t('listings.submittedMeta', {
                    when: format.fullDate(listing.submittedAt),
                  })}
                </span>
              </>
            ) : null}
            {listing.city ? (
              <>
                <span aria-hidden="true">·</span>
                <span>{listing.city}</span>
              </>
            ) : null}
          </div>
        </div>

        {listing.facts.length > 0 ? (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {listing.facts.map((fact) => (
              <div
                key={fact.labelKey}
                className="rounded-xl bg-muted/70 px-3 py-2.5"
              >
                <p className="text-[11px] font-bold text-muted-foreground">
                  {t(`listings.facts.${fact.labelKey}`)}
                </p>
                <p className="text-sm font-bold break-words text-foreground">
                  {t(`listings.factValues.${fact.value}`, {
                    defaultValue: fact.value,
                  })}
                </p>
              </div>
            ))}
          </div>
        ) : null}

        {listing.changes.length > 0 ? (
          <div className="space-y-2">
            <SectionTitle>{t('listings.revision.title')}</SectionTitle>
            <ul className="flex flex-col gap-1.5 text-[13px]">
              {listing.changes.map((change) => (
                <li
                  key={change.field}
                  className="rounded-lg border border-border px-3 py-2"
                >
                  <p className="font-bold text-foreground">
                    {t(`listings.fields.${change.field}`, {
                      defaultValue: change.field,
                    })}
                  </p>
                  <p className="text-muted-foreground line-through">
                    {change.before}
                  </p>
                  <p className="text-foreground">{change.after}</p>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {listing.summary ? (
          <p className="text-[13px] font-bold text-foreground">
            {listing.summary}
          </p>
        ) : null}
        <p className="text-[13px] leading-relaxed whitespace-pre-line text-foreground">
          {listing.description}
        </p>
        {listing.requirements.length > 0 ? (
          <ul className="list-disc space-y-1 ps-5 text-[13px] text-foreground">
            {listing.requirements.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        ) : null}

        {listing.checks.length > 0 ? (
          <div className="space-y-2">
            <SectionTitle>{t('listings.checks.title')}</SectionTitle>
            <ul className="flex flex-col gap-2">
              {listing.checks.map((check) => (
                <li
                  key={check.key}
                  className="flex items-start gap-2 text-[13px] text-foreground"
                >
                  <CheckIcon result={check.result} />
                  <span>
                    {t(`listings.checks.keys.${check.key}`, {
                      defaultValue: check.message,
                    })}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {listing.history.length > 0 ? (
          <div className="space-y-2">
            <SectionTitle>{t('listings.history.title')}</SectionTitle>
            <ul className="flex flex-col gap-1.5 text-[13px]">
              {listing.history.map((entry) => (
                <li key={entry.id} className="text-muted-foreground">
                  <span className="font-bold text-foreground">
                    {t(`listings.history.decisions.${entry.decision}`)}
                  </span>
                  {entry.reviewer ? ` · ${entry.reviewer}` : ''}
                  {entry.createdAt
                    ? ` · ${format.fullDate(entry.createdAt)}`
                    : ''}
                  {entry.message ? (
                    <span className="block whitespace-pre-line">
                      {entry.message}
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {canReview ? (
          <div className="space-y-1.5">
            <Label htmlFor="listing-note">{t('listings.note.label')}</Label>
            <Textarea
              id="listing-note"
              rows={3}
              maxLength={2000}
              value={note}
              placeholder={t('listings.note.placeholder')}
              onChange={(event) => onNoteChange(event.target.value)}
            />
          </div>
        ) : null}
      </CardContent>

      {canReview ? (
        <CardFooter className="flex flex-wrap items-center gap-2 border-t bg-muted/20 px-4 py-3 sm:px-5">
          <Button
            type="button"
            variant="ghost"
            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
            disabled={pending}
            onClick={onReject}
          >
            {t('listings.actions.reject')}
          </Button>
          <div className="ms-auto flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={onRequestChanges}
            >
              {t('listings.actions.requestChanges')}
            </Button>
            <Button type="button" disabled={pending} onClick={onApprove}>
              {t('listings.actions.approve')}
            </Button>
          </div>
        </CardFooter>
      ) : canClose ? (
        <CardFooter className="flex justify-end border-t bg-muted/20 px-4 py-3 sm:px-5">
          <Button
            type="button"
            variant="outline"
            className="text-destructive"
            disabled={pending}
            onClick={onClose}
          >
            {t('listings.actions.close')}
          </Button>
        </CardFooter>
      ) : null}
    </Card>
  )
}
