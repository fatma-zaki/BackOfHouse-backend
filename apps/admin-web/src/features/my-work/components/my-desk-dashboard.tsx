import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { ErrorState } from '@/components/shared/error-state'
import { ListSkeleton } from '@/components/shared/list-skeleton'
import { PageHeader } from '@/components/shared/page-header'
import { SkeletonRegion } from '@/components/shared/skeleton-region'
import { TableSkeleton } from '@/components/shared/table-skeleton'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { MyWorkKpiGrid } from '@/features/my-work/components/my-work-kpi-grid'
import { MyWorkMeterList } from '@/features/my-work/components/my-work-meter-list'
import { MyWorkSectionCard } from '@/features/my-work/components/my-work-section-card'
import { useMyDesk } from '@/features/my-work/hooks/use-my-work'
import { useKpiCards } from '@/features/my-work/lib/use-kpi-cards'
import { useDateFormat } from '@/lib/format'
import { cn } from '@/lib/utils'

export function MyDeskDashboard() {
  const { t, i18n } = useTranslation()
  const format = useDateFormat()
  const { data, isPending, isError, refetch, dataUpdatedAt } = useMyDesk()
  const kpiCards = useKpiCards('myWork.desk.kpis')
  const arabic = i18n.resolvedLanguage?.startsWith('ar') ?? false
  const dayLabel = new Intl.DateTimeFormat(arabic ? 'ar' : 'en', {
    weekday: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  })

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={t('myWork.desk.title')}
        description={t('myWork.desk.description')}
        actions={
          <Button asChild className="h-9 rounded-full px-4">
            <Link to="/admin/news">{t('myWork.desk.actions.newStory')}</Link>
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

          <MyWorkSectionCard
            title={t('myWork.desk.week.title')}
            action={<span className="text-xs text-muted-foreground">{t('myWork.desk.week.note')}</span>}
          >
            {isPending ? (
              <SkeletonRegion label={t('states.loading')}>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
                  {Array.from({ length: 7 }, (_, index) => (
                    <Skeleton key={index} className="min-h-[108px] w-full rounded-lg" />
                  ))}
                </div>
              </SkeletonRegion>
            ) : (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
                {(data?.week ?? []).map((day, index) => (
                  <div
                    key={day.date}
                    className={cn(
                      'flex min-h-[108px] flex-col gap-2 rounded-lg border border-border p-2.5',
                      index === 0 && 'border-primary/40 bg-primary/5',
                    )}
                  >
                    <span className="text-[11px] font-extrabold tracking-wider text-muted-foreground uppercase">
                      {day.date ? dayLabel.format(new Date(`${day.date}T00:00:00Z`)) : ''}
                    </span>
                    {(day.items ?? []).map((item) => (
                      <Link
                        key={item.article_id}
                        to="/admin/news"
                        dir="auto"
                        className={cn(
                          'rounded-md px-2 py-1.5 text-[12px] leading-snug font-medium',
                          item.status === 'SCHEDULED' ? 'bg-info/10 text-info' : 'bg-success/10 text-success',
                        )}
                      >
                        {item.label}
                      </Link>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </MyWorkSectionCard>

          <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
            <MyWorkSectionCard title={t('myWork.desk.drafts.title')} flush>
              {isPending ? (
                <div className="px-2 pb-4">
                  <TableSkeleton rows={4} columns={4} dense label={t('states.loading')} />
                </div>
              ) : (
                <Table aria-label={t('myWork.desk.drafts.title')}>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t('myWork.desk.columns.story')}</TableHead>
                      <TableHead>{t('myWork.desk.columns.languages')}</TableHead>
                      <TableHead>{t('myWork.desk.columns.edited')}</TableHead>
                      <TableHead className="w-[72px] text-end">
                        <span className="sr-only">{t('myWork.desk.columns.open')}</span>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(data?.drafts ?? []).length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={4} className="text-muted-foreground">
                          {t('myWork.desk.drafts.empty')}
                        </TableCell>
                      </TableRow>
                    ) : (
                      (data?.drafts ?? []).map((draft) => {
                        const languages = [draft.en ? 'EN' : null, draft.ar ? 'AR' : null].filter(Boolean)
                        return (
                          <TableRow key={draft.id}>
                            <TableCell>
                              <div className="flex min-w-0 flex-col">
                                <span className="truncate font-medium text-foreground" dir="auto">
                                  {draft.en?.headline || draft.ar?.headline || draft.slug}
                                </span>
                                <span className="truncate text-xs text-muted-foreground">
                                  {draft.category ?? '—'}
                                </span>
                              </div>
                            </TableCell>
                            <TableCell className="text-[13px] text-foreground">
                              {languages.length ? languages.join(' · ') : '—'}
                            </TableCell>
                            <TableCell className="text-muted-foreground">
                              {draft.updated_at ? format.relative(draft.updated_at, dataUpdatedAt) : '—'}
                            </TableCell>
                            <TableCell className="text-end">
                              <Button asChild variant="link" className="h-auto px-0 text-[13px] font-bold">
                                <Link to="/admin/news">{t('myWork.desk.actions.open')}</Link>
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

            <MyWorkSectionCard
              title={t('myWork.desk.mostRead.title')}
              description={t('myWork.desk.mostRead.description')}
            >
              {isPending ? (
                <ListSkeleton rows={5} showAvatar={false} showMeta={false} />
              ) : (
                <MyWorkMeterList
                  items={(data?.most_read?.items ?? []).map((item, index) => ({
                    id: String(index),
                    label: item.label ?? '',
                    value: item.value ?? 0,
                  }))}
                  emptyLabel={t('myWork.desk.mostRead.empty')}
                />
              )}
            </MyWorkSectionCard>
          </div>
        </>
      )}
    </div>
  )
}
