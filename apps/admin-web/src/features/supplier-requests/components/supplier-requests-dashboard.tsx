import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ErrorState } from '@/components/shared/error-state'
import type { SupplierRequestsFilters } from '@/features/supplier-requests/api/get-supplier-requests-dashboard'
import { SupplierRequestsDetail } from '@/features/supplier-requests/components/supplier-requests-detail'
import { SupplierRequestsHeader } from '@/features/supplier-requests/components/supplier-requests-header'
import { SupplierRequestsKpiGrid } from '@/features/supplier-requests/components/supplier-requests-kpi-grid'
import { SupplierRequestsTable } from '@/features/supplier-requests/components/supplier-requests-table'
import { supplierRequestsDefaultRange } from '@/features/supplier-requests/constants'
import { useSupplierRequestsDashboard } from '@/features/supplier-requests/hooks/use-supplier-requests-dashboard'

/** contracts/app `CompanyType`: who a supplier request can invite. */
const COMPANY_TYPES = [
  'EVENT_ORGANIZER',
  'SUPPLIER',
  'VENUE',
  'PRODUCTION',
  'AGENCY',
  'SERVICE_PROVIDER',
  'OTHER',
] as const

export function SupplierRequestsDashboard() {
  const { t } = useTranslation()
  const [filters, setFilters] = useState<SupplierRequestsFilters>(() => ({
    ...supplierRequestsDefaultRange(),
    tab: 'open',
    category: 'all',
    city: 'all',
  }))
  const [selectedId, setSelectedId] = useState<string | null>(null)
  // Cities seen so far, for the filter (the API sends no city list).
  const [seenCities, setSeenCities] = useState<string[]>([])

  const { data, isPending, isError, refetch } =
    useSupplierRequestsDashboard(filters)
  const rows = data?.requests ?? []

  const newCities = rows
    .map((row) => row.city)
    .filter(
      (city): city is string =>
        Boolean(city) && !seenCities.includes(city as string),
    )
  if (newCities.length > 0)
    setSeenCities((current) => [...new Set([...current, ...newCities])].sort())

  const update = (patch: Partial<SupplierRequestsFilters>) => {
    setFilters((current) => ({ ...current, ...patch }))
    setSelectedId(null)
  }

  const selected = rows.find((row) => row.id === selectedId) ?? rows[0] ?? null

  return (
    <div className="flex flex-col gap-5">
      <SupplierRequestsHeader
        range={{ from: filters.from, to: filters.to }}
        onRangeChange={(range) => update({ from: range.from, to: range.to })}
      />

      {!isPending && isError ? (
        <ErrorState
          title={t('supplierRequests.states.errorTitle')}
          description={t('supplierRequests.states.errorDescription')}
          onRetry={() => {
            void refetch()
          }}
        />
      ) : (
        <>
          <SupplierRequestsKpiGrid
            kpis={data?.kpis ?? []}
            isLoading={isPending}
          />

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(20rem,1fr)]">
            <SupplierRequestsTable
              rows={rows}
              selectedId={selected?.id ?? null}
              isLoading={isPending}
              onSelect={setSelectedId}
              tab={filters.tab}
              onTabChange={(tab) => update({ tab })}
              categoryId={filters.category}
              onCategoryChange={(category) => update({ category })}
              categoryOptions={[
                {
                  value: 'all',
                  label: t('supplierRequests.filters.allCategories'),
                },
                ...COMPANY_TYPES.map((type) => ({
                  value: type,
                  label: t(`supplierRequests.companyTypes.${type}`, {
                    defaultValue: type,
                  }),
                })),
              ]}
              cityId={filters.city}
              onCityChange={(city) => update({ city })}
              cityOptions={[
                {
                  value: 'all',
                  label: t('supplierRequests.filters.allCities'),
                },
                ...seenCities.map((city) => ({ value: city, label: city })),
              ]}
            />
            <SupplierRequestsDetail request={selected} isLoading={isPending} />
          </div>
        </>
      )}
    </div>
  )
}
