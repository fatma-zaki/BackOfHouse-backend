import type { ApplicationsFilters } from '@/features/applications/api/get-applications-dashboard'

export const applicationsKeys = {
  all: ['applications'] as const,
  list: (filters: ApplicationsFilters) =>
    [...applicationsKeys.all, 'list', filters] as const,
  kpis: (filters: Omit<ApplicationsFilters, 'tab' | 'page' | 'pageSize'>) =>
    [...applicationsKeys.all, 'kpis', filters] as const,
}
