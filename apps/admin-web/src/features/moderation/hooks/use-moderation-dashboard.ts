import { keepPreviousData, useQuery } from '@tanstack/react-query'
import {
  getModerationCases,
  getModerationCounts,
  type ModerationFilters,
} from '@/features/moderation/api/get-moderation-dashboard'
import { moderationKeys } from '@/features/moderation/query-keys'

export function useModerationCases(filters: ModerationFilters) {
  return useQuery({
    queryKey: moderationKeys.list(filters),
    queryFn: () => getModerationCases(filters),
    placeholderData: keepPreviousData,
  })
}

export function useModerationCounts() {
  return useQuery({
    queryKey: moderationKeys.counts(),
    queryFn: getModerationCounts,
  })
}
