import type { NewsTabId } from '@/features/news/types/news.types'

export const newsKeys = {
  all: ['news'] as const,
  list: (tab: NewsTabId) => [...newsKeys.all, 'list', tab] as const,
  checks: (id: string) => [...newsKeys.all, 'checks', id] as const,
}
