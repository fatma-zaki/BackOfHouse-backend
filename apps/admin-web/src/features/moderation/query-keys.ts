import type { ModerationFilters } from '@/features/moderation/api/get-moderation-dashboard'

export const moderationKeys = {
  all: ['moderation'] as const,
  list: (filters: ModerationFilters) =>
    [...moderationKeys.all, 'list', filters] as const,
  counts: () => [...moderationKeys.all, 'counts'] as const,
}
