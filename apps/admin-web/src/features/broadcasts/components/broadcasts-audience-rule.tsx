import { ChevronDown, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { newRule, withOp } from '@/features/broadcasts/lib/broadcast-draft'
import {
  AUDIENCE_FIELD_OPS,
  AUDIENCE_FIELDS,
  PROFILE_INTERESTS,
  type AudienceField,
  type AudienceOp,
  type CityOption,
  type DraftRule,
} from '@/features/broadcasts/types/broadcasts.types'
import { cn } from '@/lib/utils'

const triggerClassName =
  'h-8 rounded-[10px] border-border bg-background px-2.5 text-[12.5px] font-medium shadow-none'

type Option = { value: string; label: string }

type BroadcastsAudienceRuleProps = {
  rule: DraftRule
  cities: readonly CityOption[]
  onChange: (rule: DraftRule) => void
  onRemove: () => void
}

/** One audience rule: field, operator, and a value input of the field's shape. */
export function BroadcastsAudienceRule({
  rule,
  cities,
  onChange,
  onRemove,
}: BroadcastsAudienceRuleProps) {
  const { t, i18n } = useTranslation()
  const ops = AUDIENCE_FIELD_OPS[rule.field] ?? [rule.op]
  const arabic = i18n.language.startsWith('ar')

  const listOptions = (): Option[] =>
    rule.field === 'CITY'
      ? cities.map((city) => ({
          value: city.en,
          label: arabic && city.ar ? city.ar : city.en,
        }))
      : PROFILE_INTERESTS.map((interest) => ({
          value: interest,
          label: t(`broadcasts.audience.interests.${interest}`),
        }))

  const value = () => {
    switch (rule.field) {
      case 'CITY':
      case 'INTERESTS': {
        const options = listOptions()
        const selected = Array.isArray(rule.value) ? (rule.value as string[]) : []
        return rule.op === 'ANY_OF' ? (
          <MultiSelect
            options={options}
            selected={selected}
            placeholder={t('broadcasts.audience.choose')}
            onChange={(next) => onChange({ ...rule, value: next })}
          />
        ) : (
          <Select
            value={selected[0] ?? ''}
            onValueChange={(next) => onChange({ ...rule, value: [next] })}
          >
            <SelectTrigger
              className={cn(triggerClassName, 'min-w-0 flex-1')}
              aria-label={t('broadcasts.audience.valueLabel')}
            >
              <SelectValue placeholder={t('broadcasts.audience.choose')} />
            </SelectTrigger>
            <SelectContent>
              {options.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )
      }
      case 'ACCOUNT_TYPE':
        return (
          <Select
            value={String(rule.value)}
            onValueChange={(next) => onChange({ ...rule, value: next })}
          >
            <SelectTrigger
              className={cn(triggerClassName, 'min-w-0 flex-1')}
              aria-label={t('broadcasts.audience.valueLabel')}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(['INDIVIDUAL', 'COMPANY'] as const).map((type) => (
                <SelectItem key={type} value={type}>
                  {t(`broadcasts.audience.accountTypes.${type}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )
      case 'IS_STUDENT':
      case 'VERIFIED':
      case 'COMPANY_VERIFIED':
        return (
          <Select
            value={rule.value ? 'yes' : 'no'}
            onValueChange={(next) => onChange({ ...rule, value: next === 'yes' })}
          >
            <SelectTrigger
              className={cn(triggerClassName, 'min-w-0 flex-1')}
              aria-label={t('broadcasts.audience.valueLabel')}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="yes">{t('broadcasts.audience.yes')}</SelectItem>
              <SelectItem value="no">{t('broadcasts.audience.no')}</SelectItem>
            </SelectContent>
          </Select>
        )
      case 'POINTS_GTE':
        return (
          <Input
            type="number"
            min={0}
            step={50}
            inputMode="numeric"
            aria-label={t('broadcasts.audience.valueLabel')}
            value={Number.isInteger(rule.value) ? String(rule.value) : ''}
            onChange={(event) => {
              const next = event.target.value
              onChange({
                ...rule,
                value: next === '' ? '' : Math.max(0, Math.trunc(Number(next))),
              })
            }}
            className={cn(triggerClassName, 'min-w-0 flex-1 tabular-nums')}
          />
        )
      case 'JOINED_AFTER':
        return (
          <Input
            type="date"
            aria-label={t('broadcasts.audience.valueLabel')}
            value={String(rule.value ?? '')}
            onChange={(event) => onChange({ ...rule, value: event.target.value })}
            className={cn(triggerClassName, 'min-w-0 flex-1')}
          />
        )
      default:
        return null
    }
  }

  return (
    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
      <Select
        value={rule.field}
        onValueChange={(next) => onChange(newRule(next as AudienceField))}
      >
        <SelectTrigger
          className={cn(triggerClassName, 'w-auto font-bold')}
          aria-label={t('broadcasts.audience.fieldLabel')}
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {AUDIENCE_FIELDS.map((field) => (
            <SelectItem key={field} value={field}>
              {t(`broadcasts.audience.fields.${field}`)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {ops.length > 1 ? (
        <Select
          value={rule.op}
          onValueChange={(next) => onChange(withOp(rule, next as AudienceOp))}
        >
          <SelectTrigger
            className={cn(triggerClassName, 'w-auto text-muted-foreground')}
            aria-label={t('broadcasts.audience.operatorLabel')}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {ops.map((op) => (
              <SelectItem key={op} value={op}>
                {t(`broadcasts.audience.operators.${op}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : (
        <span className="px-1 text-[12.5px] text-muted-foreground">
          {t(`broadcasts.audience.operators.${rule.op}`)}
        </span>
      )}

      {value()}

      <button
        type="button"
        className="inline-flex size-6 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-primary/10 hover:text-primary"
        aria-label={t('broadcasts.audience.removeRule')}
        onClick={onRemove}
      >
        <X className="size-3.5" aria-hidden="true" />
      </button>
    </div>
  )
}

function MultiSelect({
  options,
  selected,
  placeholder,
  onChange,
}: {
  options: readonly Option[]
  selected: readonly string[]
  placeholder: string
  onChange: (next: string[]) => void
}) {
  const labels = options
    .filter((option) => selected.includes(option.value))
    .map((option) => option.label)

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            triggerClassName,
            'flex min-w-0 flex-1 items-center justify-between gap-2 border text-start',
          )}
        >
          <span
            className={cn(
              'truncate',
              labels.length === 0 && 'text-muted-foreground',
            )}
          >
            {labels.length > 0 ? labels.join(' · ') : placeholder}
          </span>
          <ChevronDown className="size-3.5 shrink-0 opacity-60" aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="max-h-72 w-60 overflow-y-auto p-1.5">
        {options.map((option) => {
          const checked = selected.includes(option.value)
          return (
            <label
              key={option.value}
              className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-[13px] hover:bg-muted"
            >
              <Checkbox
                checked={checked}
                onCheckedChange={(next) =>
                  onChange(
                    next
                      ? [...selected, option.value]
                      : selected.filter((item) => item !== option.value),
                  )
                }
              />
              {option.label}
            </label>
          )
        })}
      </PopoverContent>
    </Popover>
  )
}
