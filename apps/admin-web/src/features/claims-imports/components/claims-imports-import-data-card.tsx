import { Download, Loader2, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  IMPORT_KINDS,
  type ImportEventOption,
  type ImportKind,
} from '@/features/claims-imports/types/claims-imports.types'
import { cn } from '@/lib/utils'

type ClaimsImportsImportDataCardProps = {
  /** Kinds the signed-in staff member may import (USERS needs imports.users). */
  allowedKinds: readonly ImportKind[]
  events: readonly ImportEventOption[] | undefined
  eventsLoading: boolean
  /** Without events.view the event list cannot be read, so attendance is off. */
  canPickEvent: boolean
  busy: boolean
  onImport: (input: { kind: ImportKind; file: File; eventId: string | null }) => void
  onTemplate: (kind: ImportKind) => void
}

export function ClaimsImportsImportDataCard({
  allowedKinds,
  events,
  eventsLoading,
  canPickEvent,
  busy,
  onImport,
  onTemplate,
}: ClaimsImportsImportDataCardProps) {
  const { t, i18n } = useTranslation()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [kind, setKind] = useState<ImportKind>(allowedKinds[0] ?? 'COMPANIES')
  const [eventId, setEventId] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)

  const needsEvent = kind === 'ATTENDANCE'
  const ready = !busy && (!needsEvent || eventId !== null)

  const pick = (file: File | undefined) => {
    if (!file || !ready) return
    onImport({ kind, file, eventId: needsEvent ? eventId : null })
  }

  const kindDisabled = (option: ImportKind) =>
    !allowedKinds.includes(option) || (option === 'ATTENDANCE' && !canPickEvent)

  return (
    <Card className="min-w-0 shadow-sm">
      <CardHeader className="pb-2">
        <CardTitle className="text-base font-bold">{t('claimsImports.importData.title')}</CardTitle>
        <CardDescription className="sr-only">{t('claimsImports.importData.dropzoneHint')}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="space-y-2">
          <Label className="text-xs font-bold text-muted-foreground">{t('claimsImports.importData.kindLabel')}</Label>
          <div role="radiogroup" aria-label={t('claimsImports.importData.kindLabel')} className="grid grid-cols-2 gap-1.5">
            {IMPORT_KINDS.map((option) => {
              const selected = kind === option
              const disabled = kindDisabled(option)
              return (
                <button
                  key={option}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  disabled={disabled}
                  title={disabled ? t('claimsImports.importData.kindLocked') : undefined}
                  onClick={() => {
                    setKind(option)
                    setEventId(null)
                  }}
                  className={cn(
                    'h-8 rounded-full border-[1.5px] px-3 text-xs font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-50',
                    selected
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'border-border text-muted-foreground hover:text-foreground',
                  )}
                >
                  {t(`claimsImports.kinds.${option}`)}
                </button>
              )
            })}
          </div>
          <p className="text-[11.5px] leading-relaxed text-muted-foreground">
            {t(`claimsImports.importData.kindHints.${kind}`)}
          </p>
        </div>

        {needsEvent ? (
          <div className="space-y-1.5">
            <Label htmlFor="import-event" className="text-xs font-bold text-muted-foreground">
              {t('claimsImports.importData.eventLabel')}
            </Label>
            <Select value={eventId ?? ''} onValueChange={setEventId} disabled={eventsLoading}>
              <SelectTrigger id="import-event" className="w-full">
                <SelectValue
                  placeholder={
                    eventsLoading ? t('claimsImports.states.loadingEvents') : t('claimsImports.importData.eventPlaceholder')
                  }
                />
              </SelectTrigger>
              <SelectContent>
                {(events ?? []).map((event) => (
                  <SelectItem key={event.id} value={event.id}>
                    {event.title} ·{' '}
                    {new Date(event.startsAt).toLocaleDateString(i18n.language, {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {events && events.length === 0 ? (
              <p className="text-[11.5px] text-muted-foreground">{t('claimsImports.importData.noEvents')}</p>
            ) : null}
          </div>
        ) : null}

        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,text/csv"
          className="sr-only"
          aria-hidden="true"
          tabIndex={-1}
          onChange={(event) => {
            pick(event.target.files?.[0])
            event.target.value = ''
          }}
        />
        <button
          type="button"
          disabled={!ready}
          onClick={() => fileInputRef.current?.click()}
          onDragOver={(event) => {
            event.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault()
            setDragging(false)
            pick(event.dataTransfer.files?.[0])
          }}
          className={cn(
            'flex w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-border bg-muted/20 px-4 py-8 text-center transition-colors',
            'hover:border-primary/40 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
            'disabled:cursor-not-allowed disabled:opacity-60',
            dragging && 'border-primary bg-primary/5',
          )}
        >
          {busy ? (
            <Loader2 className="size-8 animate-spin text-primary" aria-hidden="true" />
          ) : (
            <Upload className="size-8 text-primary" aria-hidden="true" />
          )}
          <span className="text-sm font-bold text-foreground">
            {busy
              ? t('claimsImports.importData.checking')
              : needsEvent && !eventId
                ? t('claimsImports.importData.pickEventFirst')
                : t('claimsImports.importData.dropzoneTitle')}
          </span>
          <span className="max-w-xs text-xs leading-relaxed text-muted-foreground">
            {t('claimsImports.importData.dropzoneHint')}
          </span>
        </button>

        <div className="space-y-2">
          <p className="text-xs font-bold text-muted-foreground">{t('claimsImports.importData.templatesLabel')}</p>
          <div className="flex flex-wrap gap-2">
            {IMPORT_KINDS.map((option) => (
              <Button
                key={option}
                type="button"
                variant="outline"
                size="sm"
                className="h-8 rounded-full border-primary/50 bg-transparent px-3 text-xs font-bold text-primary shadow-none hover:bg-primary/5 hover:text-primary"
                onClick={() => onTemplate(option)}
              >
                <Download data-icon="inline-start" className="size-3.5" />
                {t(`claimsImports.kinds.${option}`)}
              </Button>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
