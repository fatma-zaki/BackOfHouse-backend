import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { useSession } from '@/app/providers/session'
import { ErrorState } from '@/components/shared/error-state'
import { ListSkeleton } from '@/components/shared/list-skeleton'
import { PageHeader } from '@/components/shared/page-header'
import { StatusBadge } from '@/components/shared/status-badge'
import { TableSkeleton } from '@/components/shared/table-skeleton'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { MyWorkCapabilityList } from '@/features/my-work/components/my-work-capability-list'
import { MyWorkKpiGrid } from '@/features/my-work/components/my-work-kpi-grid'
import { MyWorkMeterList } from '@/features/my-work/components/my-work-meter-list'
import { MyWorkSectionCard } from '@/features/my-work/components/my-work-section-card'
import { useMyTickets } from '@/features/my-work/hooks/use-my-work'
import { useKpiCards } from '@/features/my-work/lib/use-kpi-cards'
import { SUPPORT_HOME_VIEWS, type SupportHomeView } from '@/features/my-work/types/my-work.types'
import { SupportCategoryBadge } from '@/features/support/components/support-category-badge'
import { useSlaLabel } from '@/features/support/lib/use-sla-label'

export function MyTicketsDashboard() {
  const { t } = useTranslation()
  const { hasPermission } = useSession()
  const [view, setView] = useState<SupportHomeView>('MINE')
  const { data, isPending, isError, refetch, dataUpdatedAt } = useMyTickets(view)
  const kpiCards = useKpiCards('myWork.tickets.kpis', ['satisfaction_30d'])
  const slaLabel = useSlaLabel()
  const tickets = data?.tickets ?? []
  const next = tickets[0]

  const capabilities = [
    { id: 'reply', text: t('myWork.tickets.capabilities.items.reply'), allowed: hasPermission('support.reply') },
    {
      id: 'points',
      text: t('myWork.tickets.capabilities.items.adjustPoints'),
      allowed: hasPermission('points.adjust'),
    },
    {
      id: 'resend',
      text: t('myWork.tickets.capabilities.items.resendEmails'),
      allowed: hasPermission('users.support_actions'),
    },
    {
      id: 'suspend',
      text: t('myWork.tickets.capabilities.items.suspend'),
      allowed: hasPermission('accounts.suspend'),
    },
    {
      id: 'export',
      text: t('myWork.tickets.capabilities.items.exportPii'),
      allowed: hasPermission('exports.personal_data'),
    },
  ]

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={t('myWork.tickets.title')}
        description={t('myWork.tickets.description')}
        actions={
          <Button asChild className="h-9 rounded-full px-4">
            <Link to={next ? `/admin/support?ticket=${next.id}` : '/admin/support'}>
              {t('myWork.tickets.actions.openNext')}
            </Link>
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

          <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
            <MyWorkSectionCard
              title={t('myWork.tickets.list.title')}
              action={<span className="text-xs text-muted-foreground">{t('myWork.tickets.list.sorted')}</span>}
              flush
            >
              <div className="border-b border-border px-4 pb-2">
                <Tabs value={view} onValueChange={(value) => setView(value as SupportHomeView)}>
                  <TabsList variant="line" className="h-8">
                    {SUPPORT_HOME_VIEWS.map((v) => (
                      <TabsTrigger key={v} value={v}>
                        {t(`myWork.tickets.tabs.${v}`)}
                      </TabsTrigger>
                    ))}
                  </TabsList>
                </Tabs>
              </div>
              {isPending ? (
                <div className="px-2 pb-4">
                  <TableSkeleton rows={5} columns={4} dense label={t('states.loading')} />
                </div>
              ) : (
                <Table aria-label={t('myWork.tickets.list.title')}>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t('myWork.tickets.columns.from')}</TableHead>
                      <TableHead>{t('myWork.tickets.columns.topic')}</TableHead>
                      <TableHead>{t('myWork.tickets.columns.deadline')}</TableHead>
                      <TableHead className="w-[72px] text-end">
                        <span className="sr-only">{t('myWork.tickets.columns.open')}</span>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {tickets.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={4} className="text-muted-foreground">
                          {t('myWork.tickets.list.empty')}
                        </TableCell>
                      </TableRow>
                    ) : (
                      tickets.map((ticket) => {
                        const sla = slaLabel(ticket, dataUpdatedAt)
                        return (
                          <TableRow key={ticket.id}>
                            <TableCell>
                              <div className="flex min-w-0 flex-col">
                                <span className="truncate font-medium text-foreground" dir="auto">
                                  #{ticket.number} · {ticket.subject}
                                </span>
                                <span className="truncate text-xs text-muted-foreground" dir="auto">
                                  {ticket.requester?.name ?? '—'}
                                </span>
                              </div>
                            </TableCell>
                            <TableCell>
                              {ticket.category ? (
                                <SupportCategoryBadge
                                  category={ticket.category}
                                  label={t(`support.categories.${ticket.category}`)}
                                />
                              ) : null}
                            </TableCell>
                            <TableCell>
                              <StatusBadge
                                status={
                                  ticket.sla_state === 'OVERDUE'
                                    ? 'destructive'
                                    : ticket.sla_state === 'DUE_SOON'
                                      ? 'warning'
                                      : 'neutral'
                                }
                              >
                                {sla ?? t(`support.statuses.${ticket.status}`)}
                              </StatusBadge>
                            </TableCell>
                            <TableCell className="text-end">
                              <Button asChild variant="link" className="h-auto px-0 text-[13px] font-bold">
                                <Link to={`/admin/support?ticket=${ticket.id}`}>
                                  {t('myWork.tickets.actions.open')}
                                </Link>
                              </Button>
                            </TableCell>
                          </TableRow>
                        )
                      })
                    )}
                  </TableBody>
                </Table>
              )}
            </MyWorkSectionCard>

            <div className="flex flex-col gap-4">
              <MyWorkSectionCard title={t('myWork.tickets.capabilities.title')}>
                <MyWorkCapabilityList items={capabilities} />
              </MyWorkSectionCard>

              <MyWorkSectionCard
                title={t('myWork.tickets.byTopic.title')}
                description={t('myWork.tickets.byTopic.description')}
              >
                {isPending ? (
                  <ListSkeleton rows={4} showAvatar={false} showMeta={false} />
                ) : (
                  <MyWorkMeterList
                    items={(data?.by_topic?.items ?? []).map((item) => ({
                      id: item.label ?? '',
                      label: t(`support.categories.${item.label}`, { defaultValue: item.label ?? '' }),
                      value: item.value ?? 0,
                    }))}
                    emptyLabel={t('myWork.tickets.byTopic.empty')}
                  />
                )}
              </MyWorkSectionCard>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
