import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { useSession } from '@/app/providers/session'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { ErrorState } from '@/components/shared/error-state'
import {
  createArticle,
  saveArticle,
  scheduleArticle,
  unpublishArticle,
  unscheduleArticle,
  type ArticleEdit,
} from '@/features/news/api/get-news-stories'
import { NewsHeader } from '@/features/news/components/news-header'
import { NewsPublishDialog } from '@/features/news/components/news-publish-dialog'
import { NewsStoryEditor } from '@/features/news/components/news-story-editor'
import { NewsStoryList } from '@/features/news/components/news-story-list'
import { useNewsStories } from '@/features/news/hooks/use-news-dashboard'
import { newsKeys } from '@/features/news/query-keys'
import type { NewsTabId } from '@/features/news/types/news.types'
import { apiErrorCode } from '@/lib/api-client'

export function NewsDashboard() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const canManage = useSession().hasPermission('news.manage')
  const [tab, setTab] = useState<NewsTabId>('all')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [publishId, setPublishId] = useState<string | null>(null)
  const [confirm, setConfirm] = useState<'unpublish' | 'unschedule' | null>(
    null,
  )

  const stories = useNewsStories(tab)
  const rows = stories.data ?? []
  const selected = rows.find((row) => row.id === selectedId) ?? rows[0] ?? null

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: newsKeys.all })
  const errorMessage = (error: unknown) => {
    switch (apiErrorCode(error)) {
      case 'TRANSLATION_MISSING':
        return t('news.errors.translationMissing')
      case 'VALIDATION_FAILED':
        return t('news.errors.invalid')
      default:
        return t('news.errors.generic')
    }
  }

  const create = useMutation({
    mutationFn: createArticle,
    onSuccess: async (story) => {
      setTab('drafts')
      setSelectedId(story.id)
      toast.success(t('news.toasts.newDraft'))
      await refresh()
    },
    onError: (error) => toast.error(errorMessage(error)),
  })

  const save = useMutation({
    mutationFn: ({ id, edit }: { id: string; edit: ArticleEdit }) =>
      saveArticle(id, edit),
    onSuccess: () => refresh(),
    onError: (error) => toast.error(errorMessage(error)),
  })

  const publish = useMutation({
    mutationFn: (args: {
      id: string
      publishAt: string | null
      notifyPush: boolean
    }) => scheduleArticle(args.id, args),
    onSuccess: async (_data, { publishAt }) => {
      toast.success(
        t(publishAt ? 'news.toasts.scheduled' : 'news.toasts.published'),
      )
      setPublishId(null)
      await refresh()
    },
    onError: (error) => toast.error(errorMessage(error)),
  })

  const takeDown = useMutation({
    mutationFn: ({
      id,
      kind,
    }: {
      id: string
      kind: 'unpublish' | 'unschedule'
    }) => (kind === 'unpublish' ? unpublishArticle(id) : unscheduleArticle(id)),
    onSuccess: async (_data, { kind }) => {
      toast.success(t(`news.toasts.${kind}`))
      setConfirm(null)
      await refresh()
    },
    onError: (error) => toast.error(errorMessage(error)),
  })

  return (
    <div className="flex flex-col gap-4">
      <NewsHeader onNewStory={canManage ? () => create.mutate() : undefined} />

      {!stories.isPending && stories.isError ? (
        <ErrorState
          title={t('news.states.errorTitle')}
          description={t('news.states.errorDescription')}
          onRetry={() => {
            void stories.refetch()
          }}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(18rem,21.5rem)_minmax(0,1fr)]">
          <NewsStoryList
            tab={tab}
            onTabChange={(next) => {
              setTab(next)
              setSelectedId(null)
            }}
            rows={rows}
            selectedId={selected?.id ?? null}
            isLoading={stories.isPending}
            onSelect={setSelectedId}
          />
          <NewsStoryEditor
            story={selected}
            isLoading={stories.isPending}
            canManage={canManage}
            saving={save.isPending}
            onSave={async (edit) => {
              if (!selected) return
              try {
                await save.mutateAsync({ id: selected.id, edit })
                toast.success(t('news.toasts.saved'))
              } catch {
                // onError already showed the message.
              }
            }}
            onPublish={async (edit) => {
              if (!selected) return
              // Save what is on screen first; the checklist reads the saved article.
              try {
                await save.mutateAsync({ id: selected.id, edit })
                setPublishId(selected.id)
              } catch {
                // onError already showed the message.
              }
            }}
            onUnpublish={() => setConfirm('unpublish')}
            onUnschedule={() => setConfirm('unschedule')}
          />
        </div>
      )}

      <NewsPublishDialog
        articleId={publishId}
        onOpenChange={(open) => {
          if (!open) setPublishId(null)
        }}
        pending={publish.isPending}
        onConfirm={(body) => {
          if (publishId) publish.mutate({ id: publishId, ...body })
        }}
      />

      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(open) => {
          if (!open) setConfirm(null)
        }}
        title={t(`news.confirm.${confirm ?? 'unpublish'}.title`)}
        description={t(`news.confirm.${confirm ?? 'unpublish'}.description`)}
        confirmLabel={t(`news.actions.${confirm ?? 'unpublish'}`)}
        destructive={confirm === 'unpublish'}
        isLoading={takeDown.isPending}
        onConfirm={() => {
          if (selected && confirm)
            takeDown.mutate({ id: selected.id, kind: confirm })
        }}
      />
    </div>
  )
}
