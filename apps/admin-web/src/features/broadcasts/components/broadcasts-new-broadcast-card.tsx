import { Loader2, Users } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FormSkeleton } from '@/components/shared/form-skeleton'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardFooter } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { BroadcastsAudienceRule } from '@/features/broadcasts/components/broadcasts-audience-rule'
import { newRule } from '@/features/broadcasts/lib/broadcast-draft'
import {
  BODY_MAX,
  BROADCAST_CHANNELS,
  MAX_RULES,
  TITLE_MAX,
  type BroadcastChannel,
  type BroadcastDraft,
  type BroadcastEditorLocale,
  type CityOption,
} from '@/features/broadcasts/types/broadcasts.types'
import { cn } from '@/lib/utils'

const fieldClassName =
  'h-10 w-full rounded-xl border border-border bg-background shadow-none focus-visible:border-ring'

type BroadcastsNewBroadcastCardProps = {
  draft: BroadcastDraft
  onChange: (draft: BroadcastDraft) => void
  cities: readonly CityOption[]
  reach: number | undefined
  reachLoading: boolean
  /** Languages that still need a title or message (shown after a failed schedule). */
  missing: readonly BroadcastEditorLocale[]
  busy: 'test' | 'submit' | null
  onSendTest: () => void
  onSubmit: () => void
  onReset: () => void
  isLoading?: boolean
}

export function BroadcastsNewBroadcastCard({
  isLoading = false,
  ...props
}: BroadcastsNewBroadcastCardProps) {
  const { t } = useTranslation()

  if (isLoading) {
    return (
      <Card className="flex min-w-0 flex-col gap-0 overflow-hidden border-[1.5px] border-primary/40 py-0 shadow-sm">
        <CardContent className="flex flex-1 flex-col px-5 py-4">
          <FormSkeleton fields={6} label={t('broadcasts.states.loading')} />
        </CardContent>
      </Card>
    )
  }

  return <Composer {...props} />
}

function Composer({
  draft,
  onChange,
  cities,
  reach,
  reachLoading,
  missing,
  busy,
  onSendTest,
  onSubmit,
  onReset,
}: Omit<BroadcastsNewBroadcastCardProps, 'isLoading'>) {
  const { t, i18n } = useTranslation()
  const [locale, setLocale] = useState<BroadcastEditorLocale>('en')
  const content = { title: draft.title[locale], body: draft.body[locale] }
  const editing = draft.id !== null
  const set = (patch: Partial<BroadcastDraft>) => onChange({ ...draft, ...patch })

  const toggleChannel = (id: BroadcastChannel) =>
    set({
      channels: draft.channels.includes(id)
        ? draft.channels.filter((channel) => channel !== id)
        : [...draft.channels, id],
    })

  const setText = (part: 'title' | 'body', value: string) =>
    set({ [part]: { ...draft[part], [locale]: value } })

  return (
    <Card className="flex min-w-0 flex-col gap-0 overflow-hidden border-[1.5px] border-primary/40 py-0 shadow-sm">
      <CardContent className="flex flex-1 flex-col gap-[11px] px-5 py-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[15px] font-bold tracking-tight text-foreground">
            {editing
              ? t(
                  draft.status === 'SCHEDULED'
                    ? 'broadcasts.newBroadcast.editScheduled'
                    : 'broadcasts.newBroadcast.editDraft',
                )
              : t('broadcasts.newBroadcast.title')}
          </h2>
          {editing ? (
            <Button
              type="button"
              variant="link"
              className="h-auto p-0 text-[13px] font-bold"
              onClick={onReset}
            >
              {t('broadcasts.newBroadcast.startNew')}
            </Button>
          ) : null}
        </div>

        <section className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Label className="text-xs font-bold text-muted-foreground">
              {t('broadcasts.newBroadcast.audienceLabel')}
            </Label>
            {draft.rules.length > 1 ? (
              <div
                role="radiogroup"
                aria-label={t('broadcasts.audience.matchLabel')}
                className="inline-flex items-center gap-1 rounded-full bg-muted p-0.5"
              >
                {(['ALL', 'ANY'] as const).map((match) => (
                  <button
                    key={match}
                    type="button"
                    role="radio"
                    aria-checked={draft.match === match}
                    onClick={() => set({ match })}
                    className={cn(
                      'h-6 rounded-full px-2.5 text-[11px] font-bold transition-colors',
                      draft.match === match
                        ? 'bg-card text-primary shadow-sm'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {t(`broadcasts.audience.match.${match}`)}
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          {draft.rules.length === 0 ? (
            <p className="text-[12.5px] text-muted-foreground">
              {t('broadcasts.audience.everyone')}
            </p>
          ) : (
            <div className="flex flex-col gap-1.5">
              {draft.rules.map((rule, index) => (
                <div key={rule.key} className="flex items-start gap-2">
                  <span className="w-10 shrink-0 pt-2 text-[11px] font-bold text-muted-foreground">
                    {index > 0
                      ? t(
                          draft.match === 'ALL'
                            ? 'broadcasts.audience.and'
                            : 'broadcasts.audience.or',
                        )
                      : null}
                  </span>
                  <BroadcastsAudienceRule
                    rule={rule}
                    cities={cities}
                    onChange={(next) =>
                      set({
                        rules: draft.rules.map((item) =>
                          item.key === rule.key ? { ...next, key: rule.key } : item,
                        ),
                      })
                    }
                    onRemove={() =>
                      set({ rules: draft.rules.filter((item) => item.key !== rule.key) })
                    }
                  />
                </div>
              ))}
            </div>
          )}

          <Button
            type="button"
            variant="link"
            className="h-auto ps-12 pe-0 text-[13px] font-bold text-primary"
            disabled={draft.rules.length >= MAX_RULES}
            onClick={() => set({ rules: [...draft.rules, newRule('CITY')] })}
          >
            {t('broadcasts.audience.addRule')}
          </Button>

          <div className="flex items-center justify-between gap-3 rounded-xl border border-border px-3 py-2">
            <Label htmlFor="broadcast-marketing" className="text-[12.5px] font-medium">
              {t('broadcasts.audience.marketing')}
            </Label>
            <Switch
              id="broadcast-marketing"
              checked={draft.marketing}
              onCheckedChange={(marketing) => set({ marketing })}
            />
          </div>

          <div
            role="status"
            aria-live="polite"
            className="flex items-center gap-2.5 rounded-xl bg-primary/10 px-3 py-2.5 text-[13px] leading-snug text-foreground"
          >
            {reachLoading && reach === undefined ? (
              <Loader2 className="size-[18px] shrink-0 animate-spin text-primary" aria-hidden="true" />
            ) : (
              <Users className="size-[18px] shrink-0 text-primary" aria-hidden="true" />
            )}
            <p>
              <b className="font-bold tabular-nums">
                {reach === undefined ? '—' : reach.toLocaleString(i18n.language)}
              </b>{' '}
              {t(
                draft.marketing
                  ? 'broadcasts.audience.matchBannerMarketing'
                  : 'broadcasts.audience.matchBanner',
              )}
            </p>
          </div>
        </section>

        <section className="space-y-2">
          <Label className="text-xs font-bold text-muted-foreground">
            {t('broadcasts.newBroadcast.channelsLabel')}
          </Label>
          <div
            role="group"
            aria-label={t('broadcasts.newBroadcast.channelsLabel')}
            className="flex gap-2"
          >
            {BROADCAST_CHANNELS.map((channelId) => {
              const selected = draft.channels.includes(channelId)
              return (
                <button
                  key={channelId}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => toggleChannel(channelId)}
                  className={cn(
                    'flex h-[38px] flex-1 items-center justify-between rounded-xl border-[1.5px] px-3 text-[12.5px] font-bold transition-colors',
                    selected
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'border-border bg-transparent text-muted-foreground hover:text-foreground',
                  )}
                >
                  <span>{t(`broadcasts.channels.${channelId}`)}</span>
                  <span aria-hidden="true" className="text-sm leading-none">
                    {selected ? '✓' : ''}
                  </span>
                </button>
              )
            })}
          </div>
        </section>

        <section className="space-y-[11px]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs font-bold text-muted-foreground">
              {t('broadcasts.newBroadcast.messageLabel')}
            </span>
            <div
              role="tablist"
              aria-label={t('broadcasts.editor.languageLabel')}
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
                      'relative inline-flex h-8 min-w-8 items-center justify-center rounded-2xl px-3.5 text-xs font-bold transition-colors',
                      selected
                        ? 'bg-card text-primary shadow-sm'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {t(`broadcasts.editor.locales.${lang}`)}
                    {missing.includes(lang) ? (
                      <span
                        className="absolute -top-0.5 -end-0.5 size-2 rounded-full bg-destructive"
                        aria-label={t('broadcasts.editor.missing')}
                      />
                    ) : null}
                  </button>
                )
              })}
            </div>
          </div>

          <div
            className="flex flex-col gap-[11px]"
            dir={locale === 'ar' ? 'rtl' : 'ltr'}
            lang={locale}
          >
            <Label htmlFor="broadcast-title" className="sr-only">
              {t('broadcasts.editor.title')}
            </Label>
            <Input
              id="broadcast-title"
              value={content.title}
              maxLength={TITLE_MAX}
              placeholder={t('broadcasts.editor.titlePlaceholder')}
              aria-invalid={missing.includes(locale) && content.title.trim() === ''}
              onChange={(event) => setText('title', event.target.value)}
              className={cn(fieldClassName, 'text-[14px] font-bold')}
            />

            <Label htmlFor="broadcast-body" className="sr-only">
              {t('broadcasts.editor.body')}
            </Label>
            <Textarea
              id="broadcast-body"
              value={content.body}
              maxLength={BODY_MAX}
              placeholder={t('broadcasts.editor.bodyPlaceholder')}
              aria-invalid={missing.includes(locale) && content.body.trim() === ''}
              onChange={(event) => setText('body', event.target.value)}
              rows={3}
              className="min-h-[5.5rem] w-full resize-y rounded-xl border border-border bg-background text-[13px] leading-relaxed shadow-none focus-visible:border-ring"
            />
            <p className="text-end text-[11px] tabular-nums text-muted-foreground" dir="ltr">
              {content.body.length}/{BODY_MAX}
            </p>
          </div>
        </section>

        <section className="space-y-2">
          <Label className="text-xs font-bold text-muted-foreground">
            {t('broadcasts.newBroadcast.whenLabel')}
          </Label>
          <div className="flex flex-wrap items-center gap-2">
            {(['now', 'later'] as const).map((when) => {
              const selected = (draft.sendAt === null) === (when === 'now')
              return (
                <button
                  key={when}
                  type="button"
                  aria-pressed={selected}
                  onClick={() =>
                    set({ sendAt: when === 'now' ? null : (draft.sendAt ?? nextHourLocal()) })
                  }
                  className={cn(
                    'h-8 rounded-full border-[1.5px] px-3 text-[12.5px] font-bold transition-colors',
                    selected
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'border-border text-muted-foreground hover:text-foreground',
                  )}
                >
                  {t(`broadcasts.newBroadcast.when.${when}`)}
                </button>
              )
            })}
            {draft.sendAt !== null ? (
              <Input
                type="datetime-local"
                aria-label={t('broadcasts.newBroadcast.sendAtLabel')}
                value={draft.sendAt}
                onChange={(event) => set({ sendAt: event.target.value })}
                className="h-8 w-auto rounded-full text-[12.5px]"
              />
            ) : null}
          </div>
        </section>
      </CardContent>

      <CardFooter className="mt-auto flex flex-col gap-3 border-t border-border bg-muted/40 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-sm flex-1 text-[12px] leading-snug text-muted-foreground">
          {t('broadcasts.newBroadcast.quietHoursHint')}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={busy !== null}
            className="h-9 rounded-full border-primary px-4 font-medium text-primary shadow-none hover:bg-primary/5 hover:text-primary"
            onClick={onSendTest}
          >
            {busy === 'test' ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
            {t('broadcasts.actions.sendTest')}
          </Button>
          <Button
            type="button"
            disabled={busy !== null || draft.channels.length === 0}
            className="h-9 rounded-full px-5 font-bold shadow-none"
            onClick={onSubmit}
          >
            {busy === 'submit' ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
            {t(
              draft.sendAt === null
                ? 'broadcasts.actions.sendNow'
                : 'broadcasts.actions.schedule',
            )}
          </Button>
        </div>
      </CardFooter>
    </Card>
  )
}

/** The next whole hour, as a `datetime-local` value in the browser's time. */
function nextHourLocal(): string {
  const date = new Date()
  date.setMinutes(0, 0, 0)
  date.setHours(date.getHours() + 1)
  const offset = date.getTimezoneOffset() * 60_000
  return new Date(date.getTime() - offset).toISOString().slice(0, 16)
}
