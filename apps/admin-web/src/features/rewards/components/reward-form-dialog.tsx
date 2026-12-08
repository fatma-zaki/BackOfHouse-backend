import { useMutation, useQueryClient } from '@tanstack/react-query'
import { AxiosError } from 'axios'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { saveReward } from '@/features/rewards/api/rewards-catalog'
import { rewardsKeys } from '@/features/rewards/query-keys'
import {
  REWARD_CATEGORIES,
  REWARD_KINDS,
  type RewardCategory,
  type RewardKind,
  type RewardRow,
} from '@/features/rewards/types/rewards.types'
import type { ApiError } from '@/lib/api-client'

const ANY_LEVEL = 'any'

type Form = {
  titleEn: string
  titleAr: string
  descriptionEn: string
  descriptionAr: string
  category: RewardCategory
  kind: RewardKind
  cost: string
  stock: string
  requiredLevel: string
  partner: string
  highlightDays: string
  imageUrl: string
  benefitsEn: string
  benefitsAr: string
  stepsEn: string
  stepsAr: string
  noteEn: string
  noteAr: string
  live: boolean
}

function initialForm(reward: RewardRow | null): Form {
  return {
    titleEn: reward?.titleEn ?? '',
    titleAr: reward?.titleAr ?? '',
    descriptionEn: reward?.descriptionEn ?? '',
    descriptionAr: reward?.descriptionAr ?? '',
    category: reward?.category ?? 'LEARN',
    kind: reward?.kind ?? 'COURSE',
    cost: reward ? String(reward.cost) : '',
    stock: reward?.stock != null ? String(reward.stock) : '',
    requiredLevel: reward?.requiredLevel ? String(reward.requiredLevel) : ANY_LEVEL,
    partner: reward?.partner ?? '',
    highlightDays: reward?.highlightDays ? String(reward.highlightDays) : '',
    imageUrl: reward?.imageUrl ?? '',
    benefitsEn: reward?.benefitsEn.join('\n') ?? '',
    benefitsAr: reward?.benefitsAr.join('\n') ?? '',
    stepsEn: reward?.stepsEn.join('\n') ?? '',
    stepsAr: reward?.stepsAr.join('\n') ?? '',
    noteEn: reward?.noteEn ?? '',
    noteAr: reward?.noteAr ?? '',
    live: reward?.live ?? false,
  }
}

/** One item per non-empty line. */
const lines = (text: string) =>
  text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)

type RewardFormDialogProps = {
  open: boolean
  /** Null adds a new reward. */
  reward: RewardRow | null
  onOpenChange: (open: boolean) => void
}

/** Add or edit a reward (rewards.manage). */
export function RewardFormDialog({
  open,
  reward,
  onOpenChange,
}: RewardFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-xl">
        {open ? (
          <FormBody
            key={reward?.id ?? 'new'}
            reward={reward}
            onDone={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

function FormBody({
  reward,
  onDone,
}: {
  reward: RewardRow | null
  onDone: () => void
}) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [form, setForm] = useState<Form>(() => initialForm(reward))
  const [errors, setErrors] = useState<Record<string, string[]>>({})
  const set = <K extends keyof Form>(key: K, value: Form[K]) =>
    setForm((current) => ({ ...current, [key]: value }))

  const save = useMutation({
    mutationFn: () =>
      saveReward(reward?.id ?? null, {
        title_i18n: { en: form.titleEn.trim(), ar: form.titleAr.trim() },
        description_i18n: {
          en: form.descriptionEn.trim(),
          ar: form.descriptionAr.trim(),
        },
        category: form.category,
        kind: form.kind,
        cost: Number(form.cost),
        stock: form.stock ? Number(form.stock) : null,
        required_level:
          form.requiredLevel === ANY_LEVEL ? null : Number(form.requiredLevel),
        partner: form.partner.trim() || null,
        highlight_days:
          form.kind === 'HIGHLIGHT' && form.highlightDays
            ? Number(form.highlightDays)
            : null,
        image_url: form.imageUrl.trim() || null,
        benefits_i18n: {
          en: lines(form.benefitsEn),
          ar: lines(form.benefitsAr),
        },
        steps_i18n: { en: lines(form.stepsEn), ar: lines(form.stepsAr) },
        note_i18n: { en: form.noteEn.trim(), ar: form.noteAr.trim() },
        live: form.live,
      }),
    onSuccess: async () => {
      toast.success(
        t(reward ? 'rewards.form.saved' : 'rewards.form.created'),
      )
      await queryClient.invalidateQueries({ queryKey: rewardsKeys.catalog() })
      onDone()
    },
    onError: (error) => {
      const body =
        error instanceof AxiosError
          ? (error.response?.data as Partial<ApiError> | undefined)
          : undefined
      if (body?.errors) setErrors(body.errors)
      toast.error(t('rewards.catalog.saveFailed'))
    },
  })

  const ready = form.titleEn.trim() !== '' && Number(form.cost) >= 1

  const field = (
    key: keyof Form,
    labelKey: string,
    input: React.ReactNode,
    apiField?: string,
  ) => (
    <div className="space-y-1.5">
      <Label htmlFor={`reward-${key}`}>{t(labelKey)}</Label>
      {input}
      {errors[apiField ?? key]?.length ? (
        <p role="alert" className="text-xs text-destructive">
          {errors[apiField ?? key].join(', ')}
        </p>
      ) : null}
    </div>
  )

  const digits = (value: string) => value.replace(/\D/g, '')

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (ready) save.mutate()
      }}
    >
      <DialogHeader>
        <DialogTitle>
          {t(reward ? 'rewards.form.editTitle' : 'rewards.form.newTitle')}
        </DialogTitle>
        <DialogDescription>{t('rewards.form.description')}</DialogDescription>
      </DialogHeader>

      <div className="grid gap-3 sm:grid-cols-2">
        {field(
          'titleEn',
          'rewards.form.titleEn',
          <Input
            id="reward-titleEn"
            dir="ltr"
            maxLength={120}
            value={form.titleEn}
            onChange={(e) => set('titleEn', e.target.value)}
          />,
          'title',
        )}
        {field(
          'titleAr',
          'rewards.form.titleAr',
          <Input
            id="reward-titleAr"
            dir="rtl"
            maxLength={120}
            value={form.titleAr}
            onChange={(e) => set('titleAr', e.target.value)}
          />,
          'title_i18n.ar',
        )}
        {field(
          'descriptionEn',
          'rewards.form.descriptionEn',
          <Textarea
            id="reward-descriptionEn"
            dir="ltr"
            rows={3}
            maxLength={2000}
            value={form.descriptionEn}
            onChange={(e) => set('descriptionEn', e.target.value)}
          />,
          'description_i18n.en',
        )}
        {field(
          'descriptionAr',
          'rewards.form.descriptionAr',
          <Textarea
            id="reward-descriptionAr"
            dir="rtl"
            rows={3}
            maxLength={2000}
            value={form.descriptionAr}
            onChange={(e) => set('descriptionAr', e.target.value)}
          />,
          'description_i18n.ar',
        )}
        {field(
          'category',
          'rewards.form.category',
          <Select
            value={form.category}
            onValueChange={(value) => set('category', value as RewardCategory)}
          >
            <SelectTrigger id="reward-category" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {REWARD_CATEGORIES.map((category) => (
                <SelectItem key={category} value={category}>
                  {t(`rewards.catalog.categories.${category}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>,
        )}
        {field(
          'kind',
          'rewards.form.kind',
          <Select
            value={form.kind}
            onValueChange={(value) => set('kind', value as RewardKind)}
          >
            <SelectTrigger id="reward-kind" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {REWARD_KINDS.map((kind) => (
                <SelectItem key={kind} value={kind}>
                  {t(`rewards.catalog.kinds.${kind}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>,
        )}
        {field(
          'cost',
          'rewards.form.cost',
          <Input
            id="reward-cost"
            inputMode="numeric"
            dir="ltr"
            value={form.cost}
            onChange={(e) => set('cost', digits(e.target.value))}
          />,
        )}
        {field(
          'stock',
          'rewards.form.stock',
          <Input
            id="reward-stock"
            inputMode="numeric"
            dir="ltr"
            value={form.stock}
            placeholder={t('rewards.catalog.unlimited')}
            onChange={(e) => set('stock', digits(e.target.value))}
          />,
        )}
        {field(
          'requiredLevel',
          'rewards.form.requiredLevel',
          <Select
            value={form.requiredLevel}
            onValueChange={(value) => set('requiredLevel', value)}
          >
            <SelectTrigger id="reward-requiredLevel" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ANY_LEVEL}>
                {t('rewards.form.anyLevel')}
              </SelectItem>
              {['1', '2', '3', '4'].map((level) => (
                <SelectItem key={level} value={level}>
                  {t('rewards.catalog.level', { level })}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>,
          'required_level',
        )}
        {field(
          'partner',
          'rewards.form.partner',
          <Input
            id="reward-partner"
            maxLength={120}
            value={form.partner}
            onChange={(e) => set('partner', e.target.value)}
          />,
        )}
        {form.kind === 'HIGHLIGHT'
          ? field(
              'highlightDays',
              'rewards.form.highlightDays',
              <Input
                id="reward-highlightDays"
                inputMode="numeric"
                dir="ltr"
                value={form.highlightDays}
                onChange={(e) => set('highlightDays', digits(e.target.value))}
              />,
              'highlight_days',
            )
          : null}
        {field(
          'imageUrl',
          'rewards.form.imageUrl',
          <Input
            id="reward-imageUrl"
            type="url"
            dir="ltr"
            maxLength={2000}
            value={form.imageUrl}
            onChange={(e) => set('imageUrl', e.target.value)}
          />,
          'image_url',
        )}
        {(['benefits', 'steps'] as const).map((list) =>
          (['En', 'Ar'] as const).map((lang) => {
            const key = `${list}${lang}` as const
            return (
              <div key={key}>
                {field(
                  key,
                  `rewards.form.${key}`,
                  <Textarea
                    id={`reward-${key}`}
                    dir={lang === 'Ar' ? 'rtl' : 'ltr'}
                    rows={3}
                    placeholder={t('rewards.form.onePerLine')}
                    value={form[key]}
                    onChange={(e) => set(key, e.target.value)}
                  />,
                  `${list}_i18n.${lang.toLowerCase()}`,
                )}
              </div>
            )
          }),
        )}
        {(['En', 'Ar'] as const).map((lang) => {
          const key = `note${lang}` as const
          return (
            <div key={key}>
              {field(
                key,
                `rewards.form.${key}`,
                <Input
                  id={`reward-${key}`}
                  dir={lang === 'Ar' ? 'rtl' : 'ltr'}
                  maxLength={500}
                  value={form[key]}
                  onChange={(e) => set(key, e.target.value)}
                />,
                `note_i18n.${lang.toLowerCase()}`,
              )}
            </div>
          )
        })}
        <label className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5 sm:col-span-2">
          <span className="text-sm">
            <span className="block font-bold">{t('rewards.form.live')}</span>
            <span className="text-xs text-muted-foreground">
              {t('rewards.form.liveHint')}
            </span>
          </span>
          <Switch
            checked={form.live}
            onCheckedChange={(live) => set('live', live)}
          />
        </label>
      </div>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          {t('actions.cancel')}
        </Button>
        <Button type="submit" disabled={!ready || save.isPending}>
          {save.isPending ? t('rewards.form.saving') : t('actions.save')}
        </Button>
      </DialogFooter>
    </form>
  )
}
