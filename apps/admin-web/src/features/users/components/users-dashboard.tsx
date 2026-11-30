import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSession } from '@/app/providers/session'
import { ErrorState } from '@/components/shared/error-state'
import type { UsersFilters } from '@/features/users/api/get-users-dashboard'
import { UsersHeader } from '@/features/users/components/users-header'
import { UsersSelectionBar } from '@/features/users/components/users-selection-bar'
import { UsersTable } from '@/features/users/components/users-table'
import { UsersToolbar } from '@/features/users/components/users-toolbar'
import { useUsersDashboard } from '@/features/users/hooks/use-users-dashboard'

const PAGE_SIZE = 20

const INITIAL_FILTERS: UsersFilters = {
  tab: 'all',
  city: 'all',
  verified: 'all',
  students: 'all',
  joined: 'all',
  page: 1,
  pageSize: PAGE_SIZE,
}

export function UsersDashboard() {
  const { t } = useTranslation()
  const { hasPermission } = useSession()
  const [filters, setFilters] = useState<UsersFilters>(INITIAL_FILTERS)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set())
  // Cities seen so far: the API filters by name and has no city list for every role.
  const [knownCities, setKnownCities] = useState<string[]>([])
  const { data, isPending, isError, isFetching, refetch } =
    useUsersDashboard(filters)

  const rows = useMemo(() => data?.users ?? [], [data])

  const pageCities = rows
    .map((row) => row.city)
    .filter((city): city is string => Boolean(city))
  if (pageCities.some((city) => !knownCities.includes(city))) {
    setKnownCities((current) =>
      [...new Set([...current, ...pageCities])].sort((a, b) =>
        a.localeCompare(b),
      ),
    )
  }

  const clearSelection = () => setSelectedIds(new Set())

  /** Any filter change starts again at page 1 with nothing selected. */
  const update = (patch: Partial<UsersFilters>) => {
    setFilters((current) => ({ ...current, ...patch, page: 1 }))
    clearSelection()
  }

  const cityOptions = [
    { value: 'all', label: t('users.filters.allCities') },
    ...knownCities.map((city) => ({ value: city, label: city })),
  ]

  const toggleRow = (id: string, checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (checked) next.add(id)
      else next.delete(id)
      return next
    })
  }

  const toggleAll = (checked: boolean, visibleIds: readonly string[]) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      for (const id of visibleIds) {
        if (checked) next.add(id)
        else next.delete(id)
      }
      return next
    })
  }

  return (
    <div className="flex flex-col gap-4">
      <UsersHeader />

      {!isPending && isError ? (
        <ErrorState
          title={t('users.states.errorTitle')}
          description={t('users.states.errorDescription')}
          onRetry={() => {
            void refetch()
          }}
        />
      ) : (
        <>
          <UsersToolbar
            tab={filters.tab}
            onTabChange={(tab) => update({ tab })}
            tabCounts={
              data?.tabCounts ?? {
                all: 0,
                individuals: 0,
                companies: 0,
                suspended: 0,
              }
            }
            cityId={filters.city}
            onCityChange={(city) => update({ city })}
            cityOptions={cityOptions}
            verified={filters.verified}
            onVerifiedChange={(verified) => update({ verified })}
            students={filters.students}
            onStudentsChange={(students) => update({ students })}
            joined={filters.joined}
            onJoinedChange={(joined) => update({ joined })}
          />

          <UsersTable
            rows={rows}
            isLoading={isPending}
            isRefreshing={isFetching && !isPending}
            page={filters.page}
            pageSize={filters.pageSize}
            totalItems={data?.total ?? 0}
            onPageChange={(page) => {
              setFilters((current) => ({ ...current, page }))
              clearSelection()
            }}
            selectedIds={selectedIds}
            onToggleRow={toggleRow}
            onToggleAll={toggleAll}
            selectionBar={
              selectedIds.size > 0 ? (
                <UsersSelectionBar
                  selectedIds={[...selectedIds]}
                  canSuspend={
                    hasPermission('users.bulk') &&
                    hasPermission('accounts.suspend')
                  }
                  onClear={clearSelection}
                />
              ) : undefined
            }
          />
        </>
      )}
    </div>
  )
}
