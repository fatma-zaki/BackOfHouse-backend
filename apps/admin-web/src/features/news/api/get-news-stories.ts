import type {
  ArticleCheck,
  NewsCategoryId,
  NewsStory,
  NewsStoryContent,
  NewsStoryStatusId,
  NewsTabId,
} from '@/features/news/types/news.types'
import type { AdminSchema } from '@/lib/admin-api'
import { adminApi } from '@/lib/api-client'

type ArticleAdmin = AdminSchema<'ArticleAdmin'>

const TAB_STATUS: Record<
  Exclude<NewsTabId, 'all'>,
  'PUBLISHED' | 'SCHEDULED' | 'DRAFT'
> = {
  published: 'PUBLISHED',
  scheduled: 'SCHEDULED',
  drafts: 'DRAFT',
}

const STATUS_ID: Record<ArticleAdmin['status'], NewsStoryStatusId> = {
  DRAFT: 'draft',
  SCHEDULED: 'scheduled',
  PUBLISHED: 'published',
  UNPUBLISHED: 'unpublished',
}

const content = (
  t: AdminSchema<'ArticleTranslation'> | null | undefined,
): NewsStoryContent => ({
  headline: t?.headline ?? '',
  excerpt: t?.excerpt ?? '',
  body: t?.body ?? '',
})

function toStory(a: ArticleAdmin): NewsStory {
  return {
    id: a.id,
    statusId: STATUS_ID[a.status],
    category: (a.category as NewsCategoryId | undefined) ?? null,
    coverUrl: a.cover_url ?? null,
    authorName: a.author?.name ?? null,
    reads: a.reads ?? 0,
    scheduledAt: a.scheduled_at ?? null,
    publishedAt: a.published_at ?? null,
    updatedAt: a.updated_at ?? null,
    content: { en: content(a.en), ar: content(a.ar) },
  }
}

/** `GET /articles` (news.view), most recently edited first. */
export async function getArticles(tab: NewsTabId): Promise<NewsStory[]> {
  const { data } = await adminApi.get<{ data: ArticleAdmin[] }>('/articles', {
    params: {
      page_size: 100,
      sort: '-updated_at',
      ...(tab !== 'all' ? { status: TAB_STATUS[tab] } : {}),
    },
  })
  return data.data.map(toStory)
}

/** `POST /articles` (news.manage): an empty draft to start from. */
export async function createArticle(): Promise<NewsStory> {
  const { data } = await adminApi.post<{ data: ArticleAdmin }>('/articles', {})
  return toStory(data.data)
}

export type ArticleEdit = {
  category: NewsCategoryId | null
  en: NewsStoryContent
  ar: NewsStoryContent
}

const translation = (c: NewsStoryContent) => ({
  headline: c.headline.trim(),
  excerpt: c.excerpt.trim() || null,
  body: c.body,
})

/**
 * `PATCH /articles/{id}` (news.manage). A language with nothing written is left out;
 * scheduled and live articles must keep both languages complete.
 */
export async function saveArticle(
  id: string,
  edit: ArticleEdit,
): Promise<NewsStory> {
  const filled = (c: NewsStoryContent) =>
    Boolean(c.headline.trim() || c.body.trim())
  const { data } = await adminApi.patch<{ data: ArticleAdmin }>(
    `/articles/${id}`,
    {
      ...(edit.category ? { category: edit.category } : {}),
      ...(filled(edit.en) ? { en: translation(edit.en) } : {}),
      ...(filled(edit.ar) ? { ar: translation(edit.ar) } : {}),
    },
  )
  return toStory(data.data)
}

/** `GET /articles/{id}/checks`: what to fix before publishing. */
export async function getArticleChecks(id: string): Promise<ArticleCheck[]> {
  const { data } = await adminApi.get<{ data: ArticleCheck[] }>(
    `/articles/${id}/checks`,
  )
  return data.data
}

/**
 * `POST /articles/{id}/schedule`: `publishAt` null publishes now. 422
 * TRANSLATION_MISSING when English or Arabic is incomplete.
 */
export async function scheduleArticle(
  id: string,
  body: { publishAt: string | null; notifyPush: boolean },
): Promise<void> {
  await adminApi.post(`/articles/${id}/schedule`, {
    publish_at: body.publishAt,
    notify_push: body.notifyPush,
  })
}

export async function unpublishArticle(id: string): Promise<void> {
  await adminApi.post(`/articles/${id}/unpublish`)
}

export async function unscheduleArticle(id: string): Promise<void> {
  await adminApi.post(`/articles/${id}/unschedule`)
}
