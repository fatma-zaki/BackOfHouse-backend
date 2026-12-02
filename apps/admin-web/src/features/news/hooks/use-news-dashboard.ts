import { useQuery } from '@tanstack/react-query'
import {
  getArticleChecks,
  getArticles,
} from '@/features/news/api/get-news-stories'
import { newsKeys } from '@/features/news/query-keys'
import type { NewsTabId } from '@/features/news/types/news.types'

export function useNewsStories(tab: NewsTabId) {
  return useQuery({
    queryKey: newsKeys.list(tab),
    queryFn: () => getArticles(tab),
  })
}

/** The pre-publish checklist, fetched when the publish dialog opens. */
export function useArticleChecks(id: string | null) {
  return useQuery({
    queryKey: newsKeys.checks(id ?? ''),
    queryFn: () => getArticleChecks(id ?? ''),
    enabled: Boolean(id),
    staleTime: 0,
  })
}
