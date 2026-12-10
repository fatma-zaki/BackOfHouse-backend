import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { useSession } from '@/app/providers/session'
import { ErrorState } from '@/components/shared/error-state'
import { ListSkeleton } from '@/components/shared/list-skeleton'
import { PageHeader } from '@/components/shared/page-header'
import { StatusBadge, type StatusBadgeStatus } from '@/components/shared/status-badge'
import { TableSkeleton } from '@/components/shared/table-skeleton'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { MyWorkKpiGrid } from '@/features/my-work/components/my-work-kpi-grid'
import { MyWorkSectionCard } from '@/features/my-work/components/my-work-section-card'
import { useMyQueue } from '@/features/my-work/hooks/use-my-work'
import { useKpiCards } from '@/features/my-work/lib/use-kpi-cards'
import { QUEUE_KINDS, type ApiQueueItem, type QueueKind } from '@/features/my-work/types/my-work.types'
import { useDateFormat } from '@/lib/format'

const KIND_TONE: Record<ApiQueueItem['kind'], StatusBadgeStatus> = {
  OPPORTUNITY: 'info',
  SUPPLIER_REQUEST: 'info',
  VERIFICATION: 'warning',
  REPORT: 'destructive',
  CLAIM: 'neutral',
}

const SLA_TONE: Record<NonNullable<ApiQueueItem['sla_state']>, StatusBadgeStatus> = {
  OK: 'neutral',
  DUE_SOON: 'warning',
  OVERDUE: 'destructive',
}

const COUNT_KEY: Record<QueueKind, 'all' | 'opportunity' | 'verification' | 'report' | 'claim'> = {
  ALL: 'all',
  OPPORTUNITY: 'opportunity',
  VERIFICATION: 'verification',
  REPORT: 'report',
  CLAIM: 'claim',
}

/** Static review guidelines (docs/admin reviewer home). */
const GUIDELINES = [
  { title: 'checkCompany', body: 'checkCompanyBody' },
  { title: 'noFees', body: 'noFeesBody' },
  { title: 'contactInApp', body: 'contactInAppBody' },
  { title: 'beSpecific', body: 'beSpecificBody' },
] as const

function decisionTone(decision: string): StatusBadgeStatus {
  if (/REJECT|REMOVE|SUSPEND/.test(decision)) return 'destructive'
  if (/APPROV|VERIF|DISMISS/.test(decision)) return 'success'
  if (/INFO|CHANGE|WARN/.test(decision)) return 'warning'
  return 'neutral'
}

function humanize(text: string): string {
  const words = text.replace(/_/g, ' ').toLowerCase()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

export function MyQueueDashboard() {
  const { t } = useTranslation()
  const format = useDateFormat()
  const { user } = useSession()
  const [kind, setKind] = useState<QueueKind>('ALL')
  const { data, isPending, isError, refetch, dataUpdatedAt } = useMyQueue(kind)
  const kpiCards = useKpiCards('myWork.queue.kpis')
  const rows = data?.queue ?? []
  const first = rows[0]

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={t('myWork.queue.title', { name: user.name })}
        description={t('myWork.queue.description')}
        actions={
          <Button asChild className="h-9 rounded-full px-4">
            <Link to={first?.route ?? '/admin/listings'}>{t('myWork.queue.actions.startReviewing')}</Link>
          </Button>
        }
      />

      {!isPending && isError ? (
        <ErrorState
          title={t('myWork.states.errorTitle')}
          description={t('myWork.states.errorDescription')}
          onRetry={() => {
            void refetch()
          }}
        />
      ) : (
        <>
          <MyWorkKpiGrid kpis={kpiCards(data?.kpis)} isLoading={isPending} />

          <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <MyWorkSectionCard
              title={t('myWork.queue.upNext.title')}
              description={t('myWork.queue.upNext.description')}
              action={
                <Tabs value={kind} onValueChange={(value) => setKind(value as QueueKind)}>
                  <TabsList variant="line" className="h-8">
                    {QUEUE_KINDS.map((k) => (
                      <TabsTrigger key={k} value={k}>
                        {t(`myWork.queue.tabs.${k}`)}
                        {data?.counts ? (
                          <span className="ms-1 text-muted-foreground tabular-nums">
                            {data.counts[COUNT_KEY[k]] ?? 0}
                          </span>
                        ) : null}
                      </TabsTrigger>
                    ))}
                  </TabsList>
                </Tabs>
              }
              flush
            >
              {isPending ? (
                <div className="px-2 pb-4">
                  <TableSkeleton rows={5} columns={4} dense label={t('states.loading')} />
                </div>
              ) : (
                <Table aria-label={t('myWork.queue.upNext.title')}>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t('myWork.queue.columns.item')}</TableHead>
                      <TableHead>{t('myWork.queue.columns.queue')}</TableHead>
                      <TableHead>{t('myWork.queue.columns.deadline')}</TableHead>
                      <TableHead className="w-[88px] text-end">
                        <span className="sr-only">{t('myWork.queue.columns.open')}</span>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={4} className="text-muted-foreground">
                          {t('myWork.queue.upNext.empty')}
                        </TableCell>
                      </TableRow>
                    ) : (
                      rows.map((row) => (
                        <TableRow key={`${row.kind}-${row.id}`}>
                          <TableCell>
                            <div className="flex min-w-0 flex-col">
                              <span className="truncate font-medium text-foreground" dir="auto">
                                {row.title}
                              </span>
                              <span className="truncate text-xs text-muted-foreground" dir="auto">
                                {row.subtitle}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell>
                            <StatusBadge status={KIND_TONE[row.kind]}>{t(`myWork.queue.queues.${row.kind}`)}</StatusBadge>
                          </TableCell>
                          <TableCell>
                            <StatusBadge status={SLA_TONE[row.sla_state ?? 'OK']}>
                              {row.sla_state === 'OVERDUE'
                                ? t('myWork.queue.sla.overdue', { when: format.relative(row.due_at, dataUpdatedAt) })
                                : t('myWork.queue.sla.due', { when: format.relative(row.due_at, dataUpdatedAt) })}
                            </StatusBadge>
                          </TableCell>
                          <TableCell className="text-end">
                            <Button asChild variant="link" className="h-auto px-0 text-[13px] font-bold">
                              <Link to={row.route ?? '/admin'}>{t('myWork.queue.actions.review')}</Link>
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              )}
            </MyWorkSectionCard>

            <div className="flex flex-col gap-4">
              <MyWorkSectionCard title={t('myWork.queue.guidelines.title')}>
                <ol className="flex flex-col gap-3">
                  {GUIDELINES.map((step, index) => (
                    <li key={step.title} className="flex gap-3 text-[13px]">
                      <span className="num flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-[11px] font-bold text-muted-foreground">
                        {index + 1}
                      </span>
                      <span className="min-w-0">
                        <span className="block font-bold text-foreground">
                          {t(`myWork.queue.guidelines.${step.title}`)}
                        </span>
                        <span className="text-muted-foreground">{t(`myWork.queue.guidelines.${step.body}`)}</span>
                      </span>
                    </li>
                  ))}
                </ol>
              </MyWorkSectionCard>

              <MyWorkSectionCard title={t('myWork.queue.decisions.title')}>
                {isPending ? (
                  <ListSkeleton rows={4} showAvatar={false} />
                ) : !data?.recent_decisions?.length ? (
                  <p className="py-4 text-center text-sm text-muted-foreground">{t('myWork.queue.decisions.empty')}</p>
                ) : (
                  <ul className="flex flex-col">
                    {data.recent_decisions.map((decision, index, all) => (
                      <li
                        key={`${decision.at}-${index}`}
                        className={index < all.length - 1 ? 'border-b border-border py-3' : 'py-3'}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="truncate text-[13px] font-medium text-foreground" dir="auto">
                              {decision.title}
                            </p>
                            <p className="truncate text-xs text-muted-foreground" dir="auto">
                              {decision.subtitle}
                              {decision.at ? ` · ${format.relative(decision.at, dataUpdatedAt)}` : ''}
                            </p>
                          </div>
                          <StatusBadge status={decisionTone(decision.decision ?? '')}>
                            {t(`myWork.queue.decisions.outcomes.${decision.decision}`, {
                              defaultValue: humanize(decision.decision ?? ''),
                            })}
                          </StatusBadge>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </MyWorkSectionCard>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
