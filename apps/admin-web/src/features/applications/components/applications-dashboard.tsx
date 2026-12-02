import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ErrorState } from '@/components/shared/error-state'
import type { ApplicationsFilters } from '@/features/applications/api/get-applications-dashboard'
import { ApplicationsDetailDialog } from '@/features/applications/components/applications-detail-dialog'
import { ApplicationsHeader } from '@/features/applications/components/applications-header'
import { ApplicationsInfoBanner } from '@/features/applications/components/applications-info-banner'
import { ApplicationsKpiGrid } from '@/features/applications/components/applications-kpi-grid'
import { ApplicationsTable } from '@/features/applications/components/applications-table'
import { ApplicationsToolbar } from '@/features/applications/components/applications-toolbar'
import { applicationsDefaultRange } from '@/features/applications/constants'
import {
  useApplicationsDashboard,
  useApplicationsKpis,
} from '@/features/applications/hooks/use-applications-dashboard'
import type { ApplicationListingTypeId } from '@/features/applications/types/applications.types'

const PAGE_SIZE = 20

const API_TYPE: Record<ApplicationListingTypeId, ApplicationsFilters['type']> =
  {
    job: 'JOB',
    coop: 'CO_OP',
    project: 'PROJECT',
    volunteer: 'VOLUNTEERING',
    supplier: 'SUPPLIER_REQUEST',
  }

/** Read-only: companies decide on applications, the back office only watches. */
export function ApplicationsDashboard() {
  const { t } = useTranslation()
  const [filters, setFilters] = useState<ApplicationsFilters>(() => ({
    ...applicationsDefaultRange(),
    tab: 'all',
    type: 'all',
    companyId: 'all',
    page: 1,
    pageSize: PAGE_SIZE,
  }))
  const [viewId, setViewId] = useState<string | null>(null)
  // Companies seen so far, for the filter (the API sends no list).
  const [seenCompanies, setSeenCompanies] = useState<Record<string, string>>({})

  const list = useApplicationsDashboard(filters)
  const kpis = useApplicationsKpis(filters)
  const rows = list.data?.applications ?? []

  const newCompanies = rows.filter(
    (row) => row.companyId && !(row.companyId in seenCompanies),
  )
  if (newCompanies.length > 0) {
    setSeenCompanies((current) => ({
      ...current,
      ...Object.fromEntries(
        newCompanies.map((row) => [row.companyId as string, row.companyName]),
      ),
    }))
  }

  const update = (patch: Partial<ApplicationsFilters>) =>
    setFilters((current) => ({ ...current, ...patch, page: 1 }))

  const viewing = rows.find((row) => row.id === viewId) ?? null
  const typeValue =
    (Object.entries(API_TYPE).find(([, api]) => api === filters.type)?.[0] as
      string | undefined) ?? 'all'

  return (
    <div className="flex flex-col gap-4">
      <ApplicationsHeader
        range={{ from: filters.from, to: filters.to }}
        onRangeChange={(range) => update({ from: range.from, to: range.to })}
      />

      {!list.isPending && list.isError ? (
        <ErrorState
          title={t('applications.states.errorTitle')}
          description={t('applications.states.errorDescription')}
          onRetry={() => {
            void list.refetch()
          }}
        />
      ) : (
        <>
          <ApplicationsKpiGrid
            kpis={kpis.data ?? []}
            isLoading={kpis.isPending}
          />

          <ApplicationsToolbar
            tab={filters.tab}
            onTabChange={(tab) => update({ tab })}
            listingTypeId={typeValue}
            onListingTypeChange={(value) =>
              update({
                type:
                  value === 'all'
                    ? 'all'
                    : API_TYPE[value as ApplicationListingTypeId],
              })
            }
            listingTypeOptions={[
              { value: 'all', label: t('applications.filters.listingType') },
              ...(Object.keys(API_TYPE) as ApplicationListingTypeId[]).map(
                (value) => ({
                  value,
                  label: t(`applications.listingTypes.${value}`),
                }),
              ),
            ]}
            companyKey={filters.companyId}
            onCompanyChange={(companyId) => update({ companyId })}
            companyOptions={[
              { value: 'all', label: t('applications.filters.company') },
              ...Object.entries(seenCompanies)
                .sort((a, b) => a[1].localeCompare(b[1]))
                .map(([id, name]) => ({ value: id, label: name })),
            ]}
          />

          <ApplicationsInfoBanner />

          <ApplicationsTable
            rows={rows}
            isLoading={list.isPending}
            page={filters.page}
            pageSize={filters.pageSize}
            totalItems={list.data?.total ?? 0}
            onPageChange={(page) =>
              setFilters((current) => ({ ...current, page }))
            }
            onView={setViewId}
          />
        </>
      )}

      <ApplicationsDetailDialog
        open={viewId !== null}
        application={viewing}
        onOpenChange={(open) => {
          if (!open) setViewId(null)
        }}
      />
    </div>
  )
}
