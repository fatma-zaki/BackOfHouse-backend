import type { ListingsFilters } from '@/features/listings/api/get-listings-review'

export const listingsKeys = {
  all: ['listings'] as const,
  list: (filters: ListingsFilters, language: string) =>
    [...listingsKeys.all, 'list', filters, language] as const,
  counts: () => [...listingsKeys.all, 'counts'] as const,
}
