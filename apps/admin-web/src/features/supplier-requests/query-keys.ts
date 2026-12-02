import type { SupplierRequestsFilters } from '@/features/supplier-requests/api/get-supplier-requests-dashboard'

export const supplierRequestsKeys = {
  all: ['supplierRequests'] as const,
  list: (filters: SupplierRequestsFilters, language: string) =>
    [...supplierRequestsKeys.all, 'list', filters, language] as const,
  responses: (id: string) =>
    [...supplierRequestsKeys.all, 'responses', id] as const,
}
