import { X } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import type { TaxonomyChip } from '@/features/settings/types/settings.types'

type SettingsEditableChipsProps = {
  labelKey: string
  items: readonly TaxonomyChip[]
  /** False for fixed code lists and without `settings.manage`. */
  editable: boolean
  onChange: (items: TaxonomyChip[]) => void
}

/**
 * A taxonomy list as chips. Removing switches an item off (the API never deletes
 * taxonomy, so profiles and opportunities that use it keep their value); adding
 * needs both names, since the app shows the member's language.
 */
export function SettingsEditableChips({
  labelKey,
  items,
  editable,
  onChange,
}: SettingsEditableChipsProps) {
  const { t, i18n } = useTranslation()
  const [draft, setDraft] = useState({ en: '', ar: '' })
  const [open, setOpen] = useState(false)
  const arabic = i18n.resolvedLanguage?.startsWith('ar') ?? false

  const groupLabel = t(`settings.categories.groups.${labelKey}`)
  const label = (item: TaxonomyChip) => (arabic ? item.ar : item.en) || item.en
  const ready = draft.en.trim() !== '' && draft.ar.trim() !== ''

  const add = () => {
    const en = draft.en.trim()
    const ar = draft.ar.trim()
    const existing = items.find(
      (item) => item.en.toLowerCase() === en.toLowerCase(),
    )
    onChange(
      existing
        ? // Adding a name that was switched off turns it back on.
          items.map((item) =>
            item === existing ? { ...item, active: true } : item,
          )
        : [...items, { en, ar, active: true, order: items.length }],
    )
    setDraft({ en: '', ar: '' })
    setOpen(false)
  }

  const remove = (target: TaxonomyChip) =>
    onChange(
      target.id
        ? items.map((item) =>
            item === target ? { ...item, active: false } : item,
          )
        : // Not saved yet: just drop it.
          items.filter((item) => item !== target),
    )

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2 text-xs font-bold text-muted-foreground">
        <span>{groupLabel}</span>
        {editable ? (
          <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="link"
                size="sm"
                className="h-auto px-0 text-xs font-bold text-primary"
              >
                {t('settings.categories.add')}
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-[280px] p-2">
              <form
                className="flex flex-col gap-2"
                onSubmit={(event) => {
                  event.preventDefault()
                  if (ready) add()
                }}
              >
                <div className="flex flex-col gap-1">
                  <Label htmlFor={`chip-${labelKey}-en`} className="text-xs">
                    {t('settings.categories.nameEn')}
                  </Label>
                  <Input
                    id={`chip-${labelKey}-en`}
                    dir="ltr"
                    value={draft.en}
                    onChange={(event) =>
                      setDraft({ ...draft, en: event.target.value })
                    }
                    autoFocus
                    maxLength={120}
                    className="h-8"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <Label htmlFor={`chip-${labelKey}-ar`} className="text-xs">
                    {t('settings.categories.nameAr')}
                  </Label>
                  <Input
                    id={`chip-${labelKey}-ar`}
                    dir="rtl"
                    value={draft.ar}
                    onChange={(event) =>
                      setDraft({ ...draft, ar: event.target.value })
                    }
                    maxLength={120}
                    className="h-8"
                  />
                </div>
                <Button
                  type="submit"
                  size="sm"
                  className="h-8"
                  disabled={!ready}
                >
                  {t('settings.categories.addSubmit')}
                </Button>
              </form>
            </PopoverContent>
          </Popover>
        ) : null}
      </div>

      <ul className="flex flex-wrap gap-1.5">
        {items
          .filter((item) => item.active)
          .map((item) => (
            <li
              key={item.id ?? `new-${item.en}`}
              className="inline-flex h-[26px] items-center gap-0.5 rounded-[13px] bg-primary/10 pe-1 ps-2.5 text-xs font-bold text-primary"
            >
              <span className={editable ? undefined : 'pe-1.5'}>
                {label(item)}
              </span>
              {editable ? (
                <button
                  type="button"
                  aria-label={t('settings.categories.removeItem', {
                    item: label(item),
                  })}
                  className="flex size-[18px] items-center justify-center rounded-full text-inherit opacity-60 hover:bg-background hover:opacity-100"
                  onClick={() => remove(item)}
                >
                  <X className="size-2.5" aria-hidden="true" />
                </button>
              ) : null}
            </li>
          ))}
      </ul>
    </div>
  )
}
