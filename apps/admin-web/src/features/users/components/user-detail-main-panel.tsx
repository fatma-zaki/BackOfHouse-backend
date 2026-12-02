import { useInfiniteQuery } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { ErrorState } from '@/components/shared/error-state'
import { ListSkeleton } from '@/components/shared/list-skeleton'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  getUserApplications,
  getUserEvents,
  getUserPoints,
  type ApplicationAdmin,
  type CursorPage,
  type UserEventEntry,
} from '@/features/users/api/get-user-detail'
import { UserDetailPointsTable } from '@/features/users/components/user-detail-points-table'
import { usersKeys } from '@/features/users/query-keys'
import type { UserDetailTabId } from '@/features/users/types/users.types'
import { useDateFormat } from '@/lib/format'
import { cn } from '@/lib/utils'

const TAB_IDS: readonly UserDetailTabId[] = ['points', 'applications', 'events']

/** A cursor-paged list: the first 20, then "Load more". */
function CursorList<T>({
  queryKey,
  fetchPage,
  empty,
  children,
}: {
  queryKey: readonly unknown[]
  fetchPage: (cursor: string | null) => Promise<CursorPage<T>>
  empty: string
  children: (items: T[]) => ReactNode
}) {
  const { t } = useTranslation()
  const query = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam }) => fetchPage(pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
  })

  if (query.isPending) {
    return <ListSkeleton rows={4} label={t('users.states.loadingDetail')} />
  }
  if (query.isError) {
    return (
      <ErrorState
        title={t('users.states.errorTitle')}
        description={t('users.states.errorDescription')}
        onRetry={() => void query.refetch()}
      />
    )
  }

  const items = query.data.pages.flatMap((page) => page.items)
  if (items.length === 0) {
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">{empty}</p>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      {children(items)}
      {query.hasNextPage ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="self-center rounded-full"
          disabled={query.isFetchingNextPage}
          onClick={() => void query.fetchNextPage()}
        >
          {query.isFetchingNextPage
            ? t('users.detail.loadingMore')
            : t('users.detail.loadMore')}
        </Button>
      ) : null}
    </div>
  )
}

function ApplicationsList({ items }: { items: ApplicationAdmin[] }) {
  const { t } = useTranslation()
  const format = useDateFormat()
  return (
    <Card className="gap-0 py-0 shadow-sm">
      <CardContent className="divide-y divide-border px-0 py-0">
        {items.map((application) => (
          <div
            key={application.id}
            className="flex items-center justify-between gap-3 px-4 py-3"
          >
            <div className="min-w-0">
              <p className="truncate text-[13px] font-bold text-foreground">
                {application.opportunity?.title ?? application.reference}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {[
                  application.opportunity?.company?.name,
                  application.reference,
                  application.created_at
                    ? format.fullDate(application.created_at)
                    : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>
            <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[11px] font-bold text-muted-foreground">
              {t(`users.detail.applicationStatus.${application.status}`)}
            </span>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}

function EventsList({ items }: { items: UserEventEntry[] }) {
  const { t } = useTranslation()
  const format = useDateFormat()
  return (
    <Card className="gap-0 py-0 shadow-sm">
      <CardContent className="divide-y divide-border px-0 py-0">
        {items.map(({ event, registration }) => (
          <div
            key={registration.id}
            className="flex items-center justify-between gap-3 px-4 py-3"
          >
            <div className="min-w-0">
              <p className="truncate text-[13px] font-bold text-foreground">
                {event.title}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {[
                  event.starts_at ? format.fullDate(event.starts_at) : null,
                  event.city,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>
            <span
              className={cn(
                'shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold',
                registration.status === 'ATTENDED'
                  ? 'bg-success/10 text-success'
                  : 'bg-muted text-muted-foreground',
              )}
            >
              {t(`users.detail.registrationStatus.${registration.status}`)}
            </span>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}

type UserDetailMainPanelProps = {
  userId: string
}

export function UserDetailMainPanel({ userId }: UserDetailMainPanelProps) {
  const { t } = useTranslation()
  const [tab, setTab] = useState<UserDetailTabId>('points')

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div
        role="tablist"
        aria-label={t('users.detail.tabs.label')}
        className="flex flex-wrap gap-4 border-b border-border"
      >
        {TAB_IDS.map((tabId) => {
          const selected = tab === tabId
          return (
            <button
              key={tabId}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setTab(tabId)}
              className={cn(
                '-mb-px border-b-2 pb-2 text-sm font-bold transition-colors',
                selected
                  ? 'border-primary text-primary'
                  : 'border-transparent text-muted-foreground hover:text-foreground',
              )}
            >
              {t(`users.detail.tabs.${tabId}`)}
            </button>
          )
        })}
      </div>

      <div role="tabpanel">
        {tab === 'points' ? (
          <CursorList
            queryKey={usersKeys.points(userId)}
            fetchPage={(cursor) => getUserPoints(userId, cursor)}
            empty={t('users.detail.emptyPoints')}
          >
            {(items) => <UserDetailPointsTable entries={items} />}
          </CursorList>
        ) : null}
        {tab === 'applications' ? (
          <CursorList
            queryKey={usersKeys.applications(userId)}
            fetchPage={(cursor) => getUserApplications(userId, cursor)}
            empty={t('users.detail.emptyApplications')}
          >
            {(items) => <ApplicationsList items={items} />}
          </CursorList>
        ) : null}
        {tab === 'events' ? (
          <CursorList
            queryKey={usersKeys.events(userId)}
            fetchPage={(cursor) => getUserEvents(userId, cursor)}
            empty={t('users.detail.emptyEvents')}
          >
            {(items) => <EventsList items={items} />}
          </CursorList>
        ) : null}
      </div>
    </div>
  )
}
