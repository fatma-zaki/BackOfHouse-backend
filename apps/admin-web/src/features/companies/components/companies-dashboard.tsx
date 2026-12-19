import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import { ErrorState } from '@/components/shared/error-state'
import { SearchInput } from '@/components/shared/search-input'
import type { CompaniesFilters } from '@/features/companies/api/get-companies-dashboard'
import { CompaniesDetailDialog } from '@/features/companies/components/companies-detail-dialog'
import { CompaniesHeader } from '@/features/companies/components/companies-header'
import { CompaniesKpiGrid } from '@/features/companies/components/companies-kpi-grid'
import { CompaniesTable } from '@/features/companies/components/companies-table'
import { CompaniesToolbar } from '@/features/companies/components/companies-toolbar'
import { useCompaniesDashboard } from '@/features/companies/hooks/use-companies-dashboard'
import {
  COMPANY_CATEGORIES,
  type CompaniesSortId,
  type CompanyCategory,
} from '@/features/companies/types/companies.types'

const PAGE_SIZE = 20

const INITIAL: CompaniesFilters = {
  tab: 'all',
  city: 'all',
  category: 'all',
  sort: 'newest',
  q: '',
  page: 1,
  pageSize: PAGE_SIZE,
}

export function CompaniesDashboard() {
  const { t } = useTranslation()
  // `?q=` from the top-bar search starts the list filtered.
  const [searchParams] = useSearchParams()
  const linkedQ = searchParams.get('q') ?? ''
  const [filters, setFilters] = useState<CompaniesFilters>({ ...INITIAL, q: linkedQ })
  const [viewId, setViewId] = useState<string | null>(null)
  const [search, setSearch] = useState(linkedQ)

  // Search after a pause in typing, not on every key.
  useEffect(() => {
    const timer = setTimeout(() => {
      setFilters((current) =>
        current.q === search ? current : { ...current, q: search, page: 1 },
      )
    }, 300)
    return () => clearTimeout(timer)
  }, [search])
  // Cities seen so far: the API filters by name and sends no city list.
  const [knownCities, setKnownCities] = useState<string[]>([])
  const { data, isPending, isError, isFetching, refetch } =
    useCompaniesDashboard(filters)

  const rows = data?.companies ?? []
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

  const update = (patch: Partial<CompaniesFilters>) =>
    setFilters((current) => ({ ...current, ...patch, page: 1 }))

  const cityOptions = [
    { value: 'all', label: t('companies.filters.city') },
    ...knownCities.map((city) => ({ value: city, label: city })),
  ]
  const categoryOptions = [
    { value: 'all', label: t('companies.filters.category') },
    ...COMPANY_CATEGORIES.map((value) => ({
      value,
      label: t(`companies.categories.${value}`),
    })),
  ]
  const sortOptions = (
    [
      'newest',
      'mostFollowers',
      'name',
    ] as const satisfies readonly CompaniesSortId[]
  ).map((value) => ({ value, label: t(`companies.sorts.${value}`) }))

  return (
    <div className="flex flex-col gap-4">
      <CompaniesHeader />

      {!isPending && isError ? (
        <ErrorState
          title={t('companies.states.errorTitle')}
          description={t('companies.states.errorDescription')}
          onRetry={() => {
            void refetch()
          }}
        />
      ) : (
        <>
          <CompaniesKpiGrid kpis={data?.kpis ?? []} isLoading={isPending} />

          <SearchInput
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            label={t('companies.searchPlaceholder')}
            placeholder={t('companies.searchPlaceholder')}
            className="max-w-sm"
          />

          <CompaniesToolbar
            tab={filters.tab}
            onTabChange={(tab) => update({ tab })}
            cityId={filters.city}
            onCityChange={(city) => update({ city })}
            cityOptions={cityOptions}
            category={filters.category}
            onCategoryChange={(category) =>
              update({ category: category as CompanyCategory | 'all' })
            }
            categoryOptions={categoryOptions}
            sort={filters.sort}
            onSortChange={(sort) => update({ sort })}
            sortOptions={sortOptions}
          />

          <CompaniesTable
            rows={rows}
            isLoading={isPending}
            isRefreshing={isFetching && !isPending}
            page={filters.page}
            pageSize={filters.pageSize}
            totalItems={data?.total ?? 0}
            onPageChange={(page) =>
              setFilters((current) => ({ ...current, page }))
            }
            onView={setViewId}
          />
        </>
      )}

      <CompaniesDetailDialog
        companyId={viewId}
        onOpenChange={(open) => {
          if (!open) setViewId(null)
        }}
      />
    </div>
  )
}
