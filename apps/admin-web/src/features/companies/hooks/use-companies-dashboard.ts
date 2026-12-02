import { keepPreviousData, useQuery } from '@tanstack/react-query'
import {
  getCompaniesDashboard,
  getCompanyDetail,
  type CompaniesFilters,
} from '@/features/companies/api/get-companies-dashboard'
import { companiesKeys } from '@/features/companies/query-keys'

export function useCompaniesDashboard(filters: CompaniesFilters) {
  return useQuery({
    queryKey: companiesKeys.list(filters),
    queryFn: () => getCompaniesDashboard(filters),
    placeholderData: keepPreviousData,
  })
}

export function useCompanyDetail(id: string | null) {
  return useQuery({
    queryKey: companiesKeys.detail(id ?? ''),
    queryFn: () => getCompanyDetail(id ?? ''),
    enabled: Boolean(id),
  })
}
