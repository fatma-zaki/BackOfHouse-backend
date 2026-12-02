import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import {
  getListingCounts,
  getListings,
  type ListingsFilters,
} from '@/features/listings/api/get-listings-review'
import { listingsKeys } from '@/features/listings/query-keys'

export function useListings(filters: ListingsFilters) {
  const { i18n } = useTranslation()
  const language = i18n.resolvedLanguage ?? 'en'
  return useQuery({
    queryKey: listingsKeys.list(filters, language),
    queryFn: () => getListings(filters, language),
    placeholderData: keepPreviousData,
  })
}

export function useListingCounts() {
  return useQuery({
    queryKey: listingsKeys.counts(),
    queryFn: getListingCounts,
  })
}
