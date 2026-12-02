import type { AdminSchema } from '@/lib/admin-api'

export type NewsStoryStatusId =
  'draft' | 'published' | 'scheduled' | 'unpublished'

export type NewsTabId = 'all' | 'published' | 'scheduled' | 'drafts'

export type NewsEditorLocale = 'en' | 'ar'

/** contracts/app `NewsTopic`. */
export type NewsCategoryId = 'TECHNICAL' | 'REGULATORY' | 'MARKET'

export const NEWS_CATEGORIES: readonly NewsCategoryId[] = [
  'TECHNICAL',
  'REGULATORY',
  'MARKET',
]

export type NewsStoryContent = {
  headline: string
  excerpt: string
  body: string
}

export type ArticleCheck = AdminSchema<'ArticleCheck'>

/** An article from `GET /articles`. */
export type NewsStory = {
  id: string
  statusId: NewsStoryStatusId
  category: NewsCategoryId | null
  coverUrl: string | null
  authorName: string | null
  reads: number
  scheduledAt: string | null
  publishedAt: string | null
  updatedAt: string | null
  content: {
    en: NewsStoryContent
    ar: NewsStoryContent
  }
}
