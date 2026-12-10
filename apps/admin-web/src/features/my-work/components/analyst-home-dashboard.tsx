import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { useSession } from '@/app/providers/session'
import { ChartSkeleton } from '@/components/shared/chart-skeleton'
import { ErrorState } from '@/components/shared/error-state'
import { PageHeader } from '@/components/shared/page-header'
import { TableSkeleton } from '@/components/shared/table-skeleton'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { MyWorkCapabilityList } from '@/features/my-work/components/my-work-capability-list'
import { MyWorkKpiGrid } from '@/features/my-work/components/my-work-kpi-grid'
import { MyWorkSectionCard } from '@/features/my-work/components/my-work-section-card'
import { useAnalystHome } from '@/features/my-work/hooks/use-my-work'
import { useKpiCards } from '@/features/my-work/lib/use-kpi-cards'

export function AnalystHomeDashboard() {
  const { t, i18n } = useTranslation()
  const { user, hasPermission } = useSession()
  const { data, isPending, isError, refetch } = useAnalystHome()
  const kpiCards = useKpiCards('myWork.analyst.kpis')
  const number = new Intl.NumberFormat(i18n.language)
  const weekLabel = new Intl.DateTimeFormat(i18n.language, { month: 'short', day: 'numeric', timeZone: 'UTC' })
  const points = data?.applications_per_week?.points ?? []
  const maxBar = Math.max(...points.map((point) => point.v ?? 0), 1)
  const reports = data?.saved_reports ?? []

  const access = [
    { id: 'dashboards', text: t('myWork.analyst.access.items.allDashboards'), allowed: hasPermission('analytics.view') },
    { id: 'exports', text: t('myWork.analyst.access.items.exportsNoContact'), allowed: hasPermission('exports.create') },
    {
      id: 'pii',
      text: t('myWork.analyst.access.items.piiWithSuperAdmin'),
      allowed: hasPermission('exports.personal_data'),
    },
  ]

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={t('myWork.analyst.title', { name: user.name })}
        description={t('myWork.analyst.description')}
        actions={
          <Button asChild className="h-9 rounded-full px-4">
            <Link to="/admin/reports">{t('myWork.analyst.actions.newReport')}</Link>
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

          <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
            <MyWorkSectionCard
              title={t('myWork.analyst.reports.title')}
              action={
                <Button asChild variant="link" className="h-auto px-0 text-[13px] font-bold">
                  <Link to="/admin/reports">{t('myWork.analyst.reports.all')}</Link>
                </Button>
              }
              flush
            >
              {isPending ? (
                <div className="px-2 pb-4">
                  <TableSkeleton rows={4} columns={4} dense label={t('states.loading')} />
                </div>
              ) : (
                <Table aria-label={t('myWork.analyst.reports.title')}>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t('myWork.analyst.columns.report')}</TableHead>
                      <TableHead>{t('myWork.analyst.columns.schedule')}</TableHead>
                      <TableHead>{t('myWork.analyst.columns.lastRun')}</TableHead>
                      <TableHead>{t('myWork.analyst.columns.formats')}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {reports.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={4} className="text-muted-foreground">
                          {t('myWork.analyst.reports.empty')}
                        </TableCell>
                      </TableRow>
                    ) : (
                      reports.map((report, index) => (
                        <TableRow key={report.id ?? index}>
                          <TableCell className="font-medium text-foreground">{report.name ?? '—'}</TableCell>
                          <TableCell className="text-muted-foreground">{report.schedule ?? '—'}</TableCell>
                          <TableCell className="text-muted-foreground">{report.last_run_at ?? '—'}</TableCell>
                          <TableCell className="text-[13px] text-foreground">{report.formats?.length ? report.formats.join(' · ') : '—'}</TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              )}
            </MyWorkSectionCard>

            <div className="flex flex-col gap-4">
              <MyWorkSectionCard
                title={t('myWork.analyst.chart.title')}
                description={data?.applications_per_week?.summary ?? t('myWork.analyst.chart.description')}
              >
                {isPending ? (
                  <ChartSkeleton heightClassName="h-[120px]" label={t('states.loading')} />
                ) : (
                  <>
                    <div
                      className="flex h-[120px] items-end gap-1.5"
                      role="img"
                      aria-label={t('myWork.analyst.chart.description')}
                    >
                      {points.map((point) => (
                        <div
                          key={point.t}
                          className="flex min-w-0 flex-1 flex-col justify-end"
                          title={`${point.t ? weekLabel.format(new Date(`${point.t}T00:00:00Z`)) : ''} · ${number.format(point.v ?? 0)}`}
                        >
                          <div
                            className="w-full rounded-t-sm bg-primary/80"
                            style={{ height: `${Math.max(4, Math.round(((point.v ?? 0) / maxBar) * 100))}%` }}
                          />
                        </div>
                      ))}
                    </div>
                    <p className="mt-3 text-xs text-muted-foreground">{t('myWork.analyst.chart.axis')}</p>
                  </>
                )}
              </MyWorkSectionCard>

              <MyWorkSectionCard title={t('myWork.analyst.access.title')}>
                <MyWorkCapabilityList items={access} />
              </MyWorkSectionCard>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
