import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import {
  getSupplierRequestsDashboard,
  getSupplierResponses,
  type SupplierRequestsFilters,
} from '@/features/supplier-requests/api/get-supplier-requests-dashboard'
import { supplierRequestsKeys } from '@/features/supplier-requests/query-keys'

export function useSupplierRequestsDashboard(filters: SupplierRequestsFilters) {
  const { i18n } = useTranslation()
  const language = i18n.resolvedLanguage ?? 'en'
  return useQuery({
    queryKey: supplierRequestsKeys.list(filters, language),
    queryFn: () => getSupplierRequestsDashboard(filters, language),
    placeholderData: keepPreviousData,
  })
}

export function useSupplierResponses(id: string | null) {
  return useQuery({
    queryKey: supplierRequestsKeys.responses(id ?? ''),
    queryFn: () => getSupplierResponses(id ?? ''),
    enabled: Boolean(id),
  })
}
