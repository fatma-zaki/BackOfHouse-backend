import { keepPreviousData, useQuery } from '@tanstack/react-query'
import {
  getApplicationsDashboard,
  getApplicationsKpis,
  type ApplicationsFilters,
} from '@/features/applications/api/get-applications-dashboard'
import { applicationsKeys } from '@/features/applications/query-keys'

export function useApplicationsDashboard(filters: ApplicationsFilters) {
  return useQuery({
    queryKey: applicationsKeys.list(filters),
    queryFn: () => getApplicationsDashboard(filters),
    placeholderData: keepPreviousData,
  })
}

/** KPIs ignore the tab and page: they count every status in the range. */
export function useApplicationsKpis(filters: ApplicationsFilters) {
  const scope = {
    from: filters.from,
    to: filters.to,
    type: filters.type,
    companyId: filters.companyId,
  }
  return useQuery({
    queryKey: applicationsKeys.kpis(scope),
    queryFn: () => getApplicationsKpis(filters),
    placeholderData: keepPreviousData,
  })
}
