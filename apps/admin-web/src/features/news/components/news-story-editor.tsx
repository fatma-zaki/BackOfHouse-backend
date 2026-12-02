import { Check } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FormSkeleton } from '@/components/shared/form-skeleton'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardFooter } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import type { ArticleEdit } from '@/features/news/api/get-news-stories'
import {
  NEWS_CATEGORIES,
  type NewsCategoryId,
  type NewsEditorLocale,
  type NewsStory,
  type NewsStoryContent,
} from '@/features/news/types/news.types'
import { useDateFormat } from '@/lib/format'
import { cn } from '@/lib/utils'

const fieldClassName =
  'h-10 w-full rounded-xl border-transparent bg-muted/55 shadow-none focus-visible:border-ring'

const complete = (c: NewsStoryContent) =>
  Boolean(c.headline.trim() && c.body.trim())

type NewsStoryEditorProps = {
  story: NewsStory | null
  isLoading?: boolean
  /** Without news.manage the editor is read-only. */
  canManage: boolean
  saving?: boolean
  onSave: (edit: ArticleEdit) => Promise<void>
  /** Saves first, then opens the publish dialog. */
  onPublish: (edit: ArticleEdit) => Promise<void>
  onUnpublish: () => void
  onUnschedule: () => void
}

export function NewsStoryEditor(props: NewsStoryEditorProps) {
  const { t } = useTranslation()

  if (props.isLoading) {
    return (
      <Card className="flex min-h-[32rem] min-w-0 flex-col overflow-hidden shadow-sm">
        <CardContent className="flex flex-1 flex-col p-4 sm:p-5">
          <FormSkeleton fields={6} label={t('news.states.loading')} />
        </CardContent>
      </Card>
    )
  }

  if (!props.story) {
    return (
      <Card className="flex min-h-[32rem] min-w-0 items-center justify-center shadow-sm">
        <p className="px-6 text-center text-sm text-muted-foreground">
          {t('news.states.pickStory')}
        </p>
      </Card>
    )
  }

  // Remount per article (and per save), so the draft starts from what the server has.
  return (
    <Editor
      key={`${props.story.id}:${props.story.updatedAt}`}
      {...props}
      story={props.story}
    />
  )
}

function Editor({
  story,
  canManage,
  saving = false,
  onSave,
  onPublish,
  onUnpublish,
  onUnschedule,
}: NewsStoryEditorProps & { story: NewsStory }) {
  const { t } = useTranslation()
  const format = useDateFormat()
  const [locale, setLocale] = useState<NewsEditorLocale>('en')
  const [draft, setDraft] = useState<ArticleEdit>({
    category: story.category,
    en: story.content.en,
    ar: story.content.ar,
  })

  const dirty =
    draft.category !== story.category ||
    JSON.stringify(draft.en) !== JSON.stringify(story.content.en) ||
    JSON.stringify(draft.ar) !== JSON.stringify(story.content.ar)

  const content = draft[locale]
  const setField = (field: keyof NewsStoryContent, value: string) =>
    setDraft((current) => ({
      ...current,
      [locale]: { ...current[locale], [field]: value },
    }))

  const readOnly = !canManage
  const isDraft = story.statusId === 'draft' || story.statusId === 'unpublished'

  return (
    <Card className="flex min-w-0 flex-col overflow-hidden shadow-sm">
      <CardContent className="flex flex-1 flex-col gap-5 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label={t('news.editor.languageLabel')}
            className="inline-flex items-center gap-1 rounded-[22px] bg-primary/10 p-1"
          >
            {(['en', 'ar'] as const).map((lang) => {
              const selected = locale === lang
              return (
                <button
                  key={lang}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setLocale(lang)}
                  className={cn(
                    'inline-flex h-8 items-center gap-1.5 rounded-2xl px-3.5 text-xs font-bold transition-colors',
                    selected
                      ? 'bg-primary text-primary-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {t(`news.editor.locales.${lang}`)}
                  {complete(draft[lang]) ? (
                    <Check
                      className={cn(
                        'size-3.5 shrink-0',
                        selected ? 'text-primary-foreground' : 'text-primary',
                      )}
                      aria-label={t('news.editor.languageComplete')}
                    />
                  ) : null}
                </button>
              )
            })}
          </div>
          <p className="text-xs text-muted-foreground">
            {dirty
              ? t('news.editor.unsaved')
              : story.updatedAt
                ? t('news.editor.savedAt', {
                    date: format.fullDate(story.updatedAt),
                  })
                : null}
          </p>
        </div>

        {story.coverUrl ? (
          <img
            src={story.coverUrl}
            alt={t('news.editor.coverAlt')}
            className="aspect-[2.35/1] max-h-56 w-full min-h-[11rem] rounded-xl object-cover"
          />
        ) : (
          <p className="rounded-xl border border-dashed border-border px-3 py-6 text-center text-xs text-muted-foreground">
            {t('news.editor.noCover')}
          </p>
        )}

        <div
          className="space-y-2"
          dir={locale === 'ar' ? 'rtl' : 'ltr'}
          lang={locale}
        >
          <Label
            htmlFor="news-headline"
            className="text-xs font-bold text-muted-foreground"
          >
            {t('news.editor.headline')}
          </Label>
          <Input
            id="news-headline"
            value={content.headline}
            maxLength={90}
            readOnly={readOnly}
            onChange={(event) => setField('headline', event.target.value)}
            className={cn(fieldClassName, 'text-[15px] font-bold')}
          />
        </div>

        <div
          className="space-y-2"
          dir={locale === 'ar' ? 'rtl' : 'ltr'}
          lang={locale}
        >
          <Label
            htmlFor="news-excerpt"
            className="text-xs font-bold text-muted-foreground"
          >
            {t('news.editor.excerpt')}
          </Label>
          <Textarea
            id="news-excerpt"
            rows={2}
            value={content.excerpt}
            maxLength={200}
            readOnly={readOnly}
            onChange={(event) => setField('excerpt', event.target.value)}
            className="resize-none rounded-xl border-transparent bg-muted/55 text-[13px] shadow-none"
          />
        </div>

        <div className="space-y-2 sm:max-w-xs">
          <Label className="text-xs font-bold text-muted-foreground">
            {t('news.editor.category')}
          </Label>
          <Select
            value={draft.category ?? ''}
            disabled={readOnly}
            onValueChange={(value) =>
              setDraft((current) => ({
                ...current,
                category: value as NewsCategoryId,
              }))
            }
          >
            <SelectTrigger className={fieldClassName}>
              <SelectValue placeholder={t('news.editor.pickCategory')} />
            </SelectTrigger>
            <SelectContent>
              {NEWS_CATEGORIES.map((id) => (
                <SelectItem key={id} value={id}>
                  {t(`news.categories.${id}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div
          className="space-y-2"
          dir={locale === 'ar' ? 'rtl' : 'ltr'}
          lang={locale}
        >
          <Label
            htmlFor="news-body"
            className="text-xs font-bold text-muted-foreground"
          >
            {t('news.editor.story')}
          </Label>
          <Textarea
            id="news-body"
            value={content.body}
            readOnly={readOnly}
            onChange={(event) => setField('body', event.target.value)}
            className="min-h-[14rem] resize-y rounded-xl border-transparent bg-muted/55 px-3.5 py-3 text-[13px] leading-relaxed shadow-none"
          />
        </div>
      </CardContent>

      {canManage ? (
        <CardFooter className="flex flex-col gap-3 border-t border-border bg-card px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <p className="text-xs text-muted-foreground">
            {t('news.editor.publishHint')}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {story.statusId === 'published' ? (
              <Button
                type="button"
                variant="outline"
                className="h-9 rounded-full px-4 text-destructive"
                onClick={onUnpublish}
              >
                {t('news.actions.unpublish')}
              </Button>
            ) : null}
            {story.statusId === 'scheduled' ? (
              <Button
                type="button"
                variant="outline"
                className="h-9 rounded-full px-4"
                onClick={onUnschedule}
              >
                {t('news.actions.unschedule')}
              </Button>
            ) : null}
            <Button
              type="button"
              variant="outline"
              className="h-9 rounded-full border-primary px-4 font-medium text-primary shadow-none hover:bg-primary/5 hover:text-primary"
              disabled={!dirty || saving}
              onClick={() => void onSave(draft)}
            >
              {saving ? t('news.actions.saving') : t('news.actions.save')}
            </Button>
            {isDraft ? (
              <Button
                type="button"
                className="h-9 rounded-full px-4 font-bold shadow-none"
                disabled={saving}
                onClick={() => void onPublish(draft)}
              >
                {t('news.actions.publish')}
              </Button>
            ) : null}
          </div>
        </CardFooter>
      ) : null}
    </Card>
  )
}
