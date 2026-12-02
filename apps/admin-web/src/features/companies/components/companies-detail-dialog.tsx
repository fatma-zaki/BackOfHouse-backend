import { useMutation, useQueryClient } from '@tanstack/react-query'
import { BadgeCheck } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { DetailPanelSkeleton } from '@/components/shared/detail-panel-skeleton'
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
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import {
  removeCompanyVerification,
  setFeatured,
  suspendCompany,
} from '@/features/companies/api/get-companies-dashboard'
import { CompaniesStatusBadge } from '@/features/companies/components/companies-status-badge'
import { useCompanyDetail } from '@/features/companies/hooks/use-companies-dashboard'
import { companiesKeys } from '@/features/companies/query-keys'
import { useDateFormat } from '@/lib/format'

type CompaniesDetailDialogProps = {
  companyId: string | null
  onOpenChange: (open: boolean) => void
}

type ReasonAction = 'suspend' | 'removeVerification'

/** A company with its numbers and the actions the API allows this staff member. */
export function CompaniesDetailDialog({
  companyId,
  onOpenChange,
}: CompaniesDetailDialogProps) {
  const { t, i18n } = useTranslation()
  const format = useDateFormat()
  const queryClient = useQueryClient()
  const detail = useCompanyDetail(companyId)
  const [reasonAction, setReasonAction] = useState<ReasonAction | null>(null)
  const [reason, setReason] = useState('')

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: companiesKeys.all })

  const feature = useMutation({
    mutationFn: (featured: boolean) => setFeatured(companyId ?? '', featured),
    onSuccess: refresh,
    onError: () => toast.error(t('companies.errors.generic')),
  })

  const act = useMutation({
    mutationFn: ({ action, text }: { action: ReasonAction; text: string }) =>
      action === 'suspend'
        ? suspendCompany(companyId ?? '', text)
        : removeCompanyVerification(companyId ?? '', text),
    onSuccess: async (_data, { action }) => {
      toast.success(t(`companies.toasts.${action}`))
      setReasonAction(null)
      setReason('')
      await refresh()
    },
    onError: () => toast.error(t('companies.errors.generic')),
  })

  const data = detail.data
  const allowed = new Set(data?.allowedActions ?? [])
  const company = data?.company

  return (
    <Dialog
      open={companyId !== null}
      onOpenChange={(open) => {
        if (!open) {
          setReasonAction(null)
          setReason('')
        }
        onOpenChange(open)
      }}
    >
      <DialogContent
        className="sm:max-w-md"
        closeLabel={t('companies.dialogs.close')}
      >
        {reasonAction && company ? (
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault()
              if (reason.trim())
                act.mutate({ action: reasonAction, text: reason.trim() })
            }}
          >
            <DialogHeader>
              <DialogTitle>
                {t(`companies.dialogs.${reasonAction}.title`, {
                  name: company.name,
                })}
              </DialogTitle>
              <DialogDescription>
                {t(`companies.dialogs.${reasonAction}.description`)}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-1.5">
              <Label htmlFor="company-reason">
                {t('companies.dialogs.reason')}
              </Label>
              <Textarea
                id="company-reason"
                rows={3}
                maxLength={2000}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setReasonAction(null)}
              >
                {t('actions.cancel')}
              </Button>
              <Button
                type="submit"
                variant="destructive"
                disabled={!reason.trim() || act.isPending}
              >
                {t(`companies.actions.${reasonAction}`)}
              </Button>
            </DialogFooter>
          </form>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>{t('companies.dialogs.view.title')}</DialogTitle>
              <DialogDescription>
                {t('companies.dialogs.view.description')}
              </DialogDescription>
            </DialogHeader>

            {detail.isPending ? (
              <DetailPanelSkeleton label={t('companies.states.loading')} />
            ) : detail.isError || !company ? (
              <p className="text-sm text-destructive">
                {t('companies.states.errorDescription')}
              </p>
            ) : (
              <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between gap-3">
                  <p className="flex min-w-0 items-center gap-1.5 text-lg font-bold text-foreground">
                    <span className="truncate">{company.name}</span>
                    {company.verified ? (
                      <BadgeCheck
                        className="size-4 shrink-0 text-primary"
                        aria-label={t('companies.verifiedBadge')}
                      />
                    ) : null}
                  </p>
                  <CompaniesStatusBadge
                    verificationStatusId={company.verificationStatusId}
                    className="shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                  >
                    {t(
                      `companies.verification.${company.verificationStatusId}`,
                    )}
                  </CompaniesStatusBadge>
                </div>

                <dl className="grid grid-cols-2 gap-2">
                  {[
                    {
                      label: t('companies.columns.category'),
                      value: company.category
                        ? t(`companies.categories.${company.category}`)
                        : '—',
                    },
                    {
                      label: t('companies.columns.city'),
                      value: company.city ?? '—',
                    },
                    {
                      label: t('companies.columns.joined'),
                      value: company.createdAt
                        ? format.fullDate(company.createdAt)
                        : '—',
                    },
                    company.verifiedAt
                      ? {
                          label: t('companies.columns.verifiedOn'),
                          value: company.verifiedBy
                            ? t('companies.verifiedOnBy', {
                                date: format.fullDate(company.verifiedAt),
                                name: company.verifiedBy,
                              })
                            : format.fullDate(company.verifiedAt),
                        }
                      : null,
                    ...data.kpis.map((kpi) => ({
                      label: t(`companies.kpis.keys.${kpi.key}`, {
                        defaultValue: kpi.key,
                      }),
                      value: kpi.value.toLocaleString(i18n.resolvedLanguage),
                    })),
                  ]
                    .filter(
                      (row): row is { label: string; value: string } =>
                        row !== null,
                    )
                    .map((row) => (
                      <div
                        key={row.label}
                        className="rounded-lg bg-muted/60 px-3 py-2"
                      >
                        <dt className="text-[11px] font-bold text-muted-foreground">
                          {row.label}
                        </dt>
                        <dd className="text-sm font-bold text-foreground">
                          {row.value}
                        </dd>
                      </div>
                    ))}
                </dl>

                {allowed.has('FEATURE') ? (
                  <div className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2.5">
                    <div>
                      <p className="text-sm font-bold text-foreground">
                        {t('companies.featuredToWatch')}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {t('companies.featuredHint')}
                      </p>
                    </div>
                    <Switch
                      checked={company.featuredToWatch}
                      disabled={feature.isPending}
                      aria-label={t('companies.featuredToWatch')}
                      onCheckedChange={(checked) => feature.mutate(checked)}
                    />
                  </div>
                ) : null}
              </div>
            )}

            <DialogFooter className="gap-2 sm:justify-between">
              <div className="flex flex-wrap gap-2">
                {allowed.has('REMOVE_VERIFICATION') ? (
                  <Button
                    type="button"
                    variant="outline"
                    className="text-destructive"
                    onClick={() => setReasonAction('removeVerification')}
                  >
                    {t('companies.actions.removeVerification')}
                  </Button>
                ) : null}
                {allowed.has('SUSPEND') ? (
                  <Button
                    type="button"
                    variant="outline"
                    className="text-destructive"
                    onClick={() => setReasonAction('suspend')}
                  >
                    {t('companies.actions.suspend')}
                  </Button>
                ) : null}
              </div>
              <Button type="button" onClick={() => onOpenChange(false)}>
                {t('companies.dialogs.close')}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
