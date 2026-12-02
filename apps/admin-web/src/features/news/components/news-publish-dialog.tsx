import { AlertTriangle, Check, X } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ListSkeleton } from '@/components/shared/list-skeleton'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { useArticleChecks } from '@/features/news/hooks/use-news-dashboard'
import type { ArticleCheck } from '@/features/news/types/news.types'

function CheckIcon({ result }: { result: ArticleCheck['result'] }) {
  const base = 'flex size-5 shrink-0 items-center justify-center rounded-full'
  if (result === 'PASS') {
    return (
      <span className={`${base} bg-success/15 text-success`}>
        <Check className="size-3" aria-hidden="true" />
      </span>
    )
  }
  if (result === 'WARN') {
    return (
      <span className={`${base} bg-warning/15 text-warning`}>
        <AlertTriangle className="size-3" aria-hidden="true" />
      </span>
    )
  }
  return (
    <span className={`${base} bg-destructive/10 text-destructive`}>
      <X className="size-3" aria-hidden="true" />
    </span>
  )
}

type NewsPublishDialogProps = {
  articleId: string | null
  onOpenChange: (open: boolean) => void
  pending: boolean
  /** `publishAt` null publishes now. */
  onConfirm: (body: { publishAt: string | null; notifyPush: boolean }) => void
}

/** The pre-publish checklist, then publish now or at a time, with an optional push. */
export function NewsPublishDialog({
  articleId,
  onOpenChange,
  pending,
  onConfirm,
}: NewsPublishDialogProps) {
  const { t } = useTranslation()
  const checks = useArticleChecks(articleId)
  const [when, setWhen] = useState<'now' | 'later'>('now')
  const [at, setAt] = useState('')
  const [notifyPush, setNotifyPush] = useState(false)

  const failing = (checks.data ?? []).some((check) => check.result === 'FAIL')
  const laterValid = when === 'now' || at !== ''
  const [pastError, setPastError] = useState(false)

  const close = (open: boolean) => {
    if (!open) {
      setWhen('now')
      setAt('')
      setNotifyPush(false)
      setPastError(false)
    }
    onOpenChange(open)
  }

  return (
    <Dialog open={articleId !== null} onOpenChange={close}>
      <DialogContent className="sm:max-w-md">
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            if (failing || !laterValid) return
            // Checked on submit, not while rendering: the time keeps moving.
            if (when === 'later' && new Date(at).getTime() <= Date.now()) {
              setPastError(true)
              return
            }
            onConfirm({
              publishAt: when === 'now' ? null : new Date(at).toISOString(),
              notifyPush,
            })
          }}
        >
          <DialogHeader>
            <DialogTitle>{t('news.publish.title')}</DialogTitle>
            <DialogDescription>
              {t('news.publish.description')}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2">
            <p className="text-[11px] font-bold tracking-wide text-muted-foreground uppercase">
              {t('news.publish.checks')}
            </p>
            {checks.isPending ? (
              <ListSkeleton
                rows={3}
                showAvatar={false}
                label={t('news.states.loading')}
              />
            ) : checks.isError ? (
              <p className="text-sm text-destructive">
                {t('news.states.errorDescription')}
              </p>
            ) : (
              <ul className="flex flex-col gap-2">
                {checks.data.map((check) => (
                  <li
                    key={check.key}
                    className="flex items-start gap-2 text-[13px] text-foreground"
                  >
                    <CheckIcon result={check.result} />
                    <span>
                      {t(`news.publish.checkKeys.${check.key}`, {
                        defaultValue: check.message,
                      })}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <fieldset className="space-y-2">
            <legend className="text-xs font-bold text-muted-foreground">
              {t('news.publish.when')}
            </legend>
            <div className="flex gap-2">
              {(['now', 'later'] as const).map((value) => (
                <Button
                  key={value}
                  type="button"
                  variant={when === value ? 'default' : 'outline'}
                  size="sm"
                  className="rounded-full"
                  aria-pressed={when === value}
                  onClick={() => setWhen(value)}
                >
                  {t(`news.publish.${value}`)}
                </Button>
              ))}
            </div>
            {when === 'later' ? (
              <div className="space-y-1">
                <Label htmlFor="news-publish-at" className="text-xs">
                  {t('news.publish.at')}
                </Label>
                <Input
                  id="news-publish-at"
                  type="datetime-local"
                  value={at}
                  onChange={(event) => {
                    setAt(event.target.value)
                    setPastError(false)
                  }}
                />
              </div>
            ) : null}
          </fieldset>

          <div className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2.5">
            <div>
              <p className="text-sm font-bold text-foreground">
                {t('news.publish.push')}
              </p>
              <p className="text-xs text-muted-foreground">
                {t('news.publish.pushHint')}
              </p>
            </div>
            <Switch
              checked={notifyPush}
              aria-label={t('news.publish.push')}
              onCheckedChange={setNotifyPush}
            />
          </div>

          {pastError ? (
            <p role="alert" className="text-sm text-destructive">
              {t('news.publish.pastTime')}
            </p>
          ) : null}

          {failing ? (
            <p role="alert" className="text-sm text-destructive">
              {t('news.publish.fixFirst')}
            </p>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => close(false)}
            >
              {t('actions.cancel')}
            </Button>
            <Button
              type="submit"
              disabled={pending || checks.isPending || failing || !laterValid}
            >
              {when === 'now'
                ? t('news.actions.publish')
                : t('news.actions.schedule')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
