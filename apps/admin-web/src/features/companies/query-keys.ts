import type { CompaniesFilters } from '@/features/companies/api/get-companies-dashboard'

export const companiesKeys = {
  all: ['companies'] as const,
  list: (filters: CompaniesFilters) =>
    [...companiesKeys.all, 'list', filters] as const,
  detail: (id: string) => [...companiesKeys.all, 'detail', id] as const,
}
