import { useMutation, useQueryClient } from '@tanstack/react-query'
import { AxiosError } from 'axios'
import { useEffect, useRef, useState } from 'react'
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
import { Textarea } from '@/components/ui/textarea'
import {
  MAX_COVER_BYTES,
  removeEventCover,
  saveEvent,
  uploadEventCover,
} from '@/features/events/api/get-events-dashboard'
import { eventsKeys } from '@/features/events/query-keys'
import {
  EVENT_TYPES,
  type EventRow,
} from '@/features/events/types/events.types'
import type { ApiError } from '@/lib/api-client'

/** ISO → the value a datetime-local input wants (local time, no seconds). */
function toLocalInput(iso: string | null): string {
  if (!iso) return ''
  const date = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

type Form = {
  titleEn: string
  titleAr: string
  descriptionEn: string
  descriptionAr: string
  type: string
  startsAt: string
  endsAt: string
  venue: string
  city: string
  capacity: string
  points: string
  checkInMethod: 'QR_SCAN' | 'IMPORT'
  status: 'DRAFT' | 'PUBLISHED' | 'CANCELLED'
}

function initialForm(event: EventRow | null): Form {
  return {
    titleEn: event?.titleEn ?? '',
    titleAr: event?.titleAr ?? '',
    descriptionEn: event?.descriptionEn ?? '',
    descriptionAr: event?.descriptionAr ?? '',
    type: event?.type ?? 'CONFERENCE',
    startsAt: toLocalInput(event?.startsAt ?? null),
    endsAt: toLocalInput(event?.endsAt ?? null),
    venue: event?.venue ?? '',
    city: event?.city ?? '',
    capacity: event?.capacity != null ? String(event.capacity) : '',
    points: String(event?.pointsPerAttendee ?? 0),
    checkInMethod: event?.checkInMethod ?? 'QR_SCAN',
    status: event?.status === 'COMPLETED' || !event ? 'DRAFT' : event.status,
  }
}

type EventsFormDialogProps = {
  open: boolean
  /** Null creates a new event. */
  event: EventRow | null
  onOpenChange: (open: boolean) => void
}

/** Create or edit an event (events.manage). */
export function EventsFormDialog({
  open,
  event,
  onOpenChange,
}: EventsFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-xl">
        {open ? (
          <FormBody
            key={event?.id ?? 'new'}
            event={event}
            onDone={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

function FormBody({
  event,
  onDone,
}: {
  event: EventRow | null
  onDone: () => void
}) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [form, setForm] = useState<Form>(() => initialForm(event))
  const [errors, setErrors] = useState<Record<string, string[]>>({})
  const set = <K extends keyof Form>(key: K, value: Form[K]) =>
    setForm((current) => ({ ...current, [key]: value }))
  // A new cover file, or 'remove' to take the current one away; null keeps it as is.
  const [cover, setCoverState] = useState<File | 'remove' | null>(null)
  const [coverError, setCoverError] = useState<string | null>(null)
  // Object URL of the picked file, freed when it changes or the dialog closes.
  const [preview, setPreview] = useState<string | null>(null)
  const previewRef = useRef<string | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  const setCover = (next: File | 'remove' | null) => {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current)
    previewRef.current = next instanceof File ? URL.createObjectURL(next) : null
    setPreview(previewRef.current)
    setCoverState(next)
  }

  useEffect(
    () => () => {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current)
    },
    [],
  )

  const shownCover =
    cover === 'remove' ? null : (preview ?? event?.coverUrl ?? null)

  const pickCover = (file: File | undefined) => {
    if (!file) return
    if (!['image/jpeg', 'image/png'].includes(file.type)) {
      setCoverError(t('events.form.coverHint'))
      return
    }
    if (file.size > MAX_COVER_BYTES) {
      setCoverError(t('events.form.coverTooLarge'))
      return
    }
    setCoverError(null)
    setCover(file)
  }

  const save = useMutation({
    mutationFn: async () => {
      const id = await saveEvent(event?.id ?? null, {
        title: { en: form.titleEn.trim(), ar: form.titleAr.trim() },
        description: {
          en: form.descriptionEn.trim(),
          ar: form.descriptionAr.trim(),
        },
        type: form.type,
        starts_at: new Date(form.startsAt).toISOString(),
        ends_at: new Date(form.endsAt).toISOString(),
        venue: form.venue.trim(),
        city: form.city.trim(),
        capacity: form.capacity ? Number(form.capacity) : null,
        points_for_attendance: Number(form.points || '0'),
        check_in_method: form.checkInMethod,
        status: form.status,
      })
      // The event is saved first; a failed cover upload does not undo it.
      let coverSaved = true
      try {
        if (cover instanceof File) await uploadEventCover(id, cover)
        else if (cover === 'remove' && event?.coverUrl)
          await removeEventCover(id)
      } catch {
        coverSaved = false
      }
      return { coverSaved }
    },
    onSuccess: async ({ coverSaved }) => {
      if (coverSaved)
        toast.success(t(event ? 'events.form.saved' : 'events.form.created'))
      else toast.warning(t('events.form.coverFailed'))
      await queryClient.invalidateQueries({ queryKey: eventsKeys.all })
      onDone()
    },
    onError: (error) => {
      void queryClient.invalidateQueries({ queryKey: eventsKeys.all })
      const body =
        error instanceof AxiosError
          ? (error.response?.data as Partial<ApiError> | undefined)
          : undefined
      if (body?.errors) setErrors(body.errors)
      toast.error(t('events.form.failed'))
    },
  })

  const ready =
    form.titleEn.trim() !== '' &&
    form.startsAt !== '' &&
    form.endsAt !== '' &&
    form.venue.trim() !== '' &&
    form.city.trim() !== ''

  const field = (
    key: keyof Form,
    labelKey: string,
    input: React.ReactNode,
    apiField?: string,
  ) => (
    <div className="space-y-1.5">
      <Label htmlFor={`event-${key}`}>{t(labelKey)}</Label>
      {input}
      {errors[apiField ?? key]?.length ? (
        <p role="alert" className="text-xs text-destructive">
          {errors[apiField ?? key].join(', ')}
        </p>
      ) : null}
    </div>
  )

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
          {t(event ? 'events.form.editTitle' : 'events.form.newTitle')}
        </DialogTitle>
        <DialogDescription>{t('events.form.description')}</DialogDescription>
      </DialogHeader>

      <div className="space-y-1.5">
        <Label htmlFor="event-cover">{t('events.form.cover')}</Label>
        <div className="flex items-center gap-3">
          <div className="h-20 w-32 shrink-0 overflow-hidden rounded-lg border bg-muted">
            {shownCover ? (
              <img
                src={shownCover}
                alt=""
                className="h-full w-full object-cover"
              />
            ) : null}
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => fileInput.current?.click()}
              >
                {t(
                  shownCover
                    ? 'events.form.coverReplace'
                    : 'events.form.coverChoose',
                )}
              </Button>
              {shownCover ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setCover(event?.coverUrl ? 'remove' : null)
                    setCoverError(null)
                  }}
                >
                  {t('events.form.coverRemove')}
                </Button>
              ) : null}
            </div>
            <p
              className={
                coverError
                  ? 'text-xs text-destructive'
                  : 'text-xs text-muted-foreground'
              }
              role={coverError ? 'alert' : undefined}
            >
              {coverError ?? t('events.form.coverHint')}
            </p>
          </div>
          <input
            ref={fileInput}
            id="event-cover"
            type="file"
            accept="image/jpeg,image/png"
            className="sr-only"
            onChange={(e) => {
              pickCover(e.target.files?.[0])
              e.target.value = ''
            }}
          />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {field(
          'titleEn',
          'events.form.titleEn',
          <Input
            id="event-titleEn"
            dir="ltr"
            maxLength={200}
            value={form.titleEn}
            onChange={(e) => set('titleEn', e.target.value)}
          />,
          'title.en',
        )}
        {field(
          'titleAr',
          'events.form.titleAr',
          <Input
            id="event-titleAr"
            dir="rtl"
            maxLength={200}
            value={form.titleAr}
            onChange={(e) => set('titleAr', e.target.value)}
          />,
          'title.ar',
        )}
        {field(
          'descriptionEn',
          'events.form.descriptionEn',
          <Textarea
            id="event-descriptionEn"
            dir="ltr"
            rows={3}
            maxLength={5000}
            value={form.descriptionEn}
            onChange={(e) => set('descriptionEn', e.target.value)}
          />,
        )}
        {field(
          'descriptionAr',
          'events.form.descriptionAr',
          <Textarea
            id="event-descriptionAr"
            dir="rtl"
            rows={3}
            maxLength={5000}
            value={form.descriptionAr}
            onChange={(e) => set('descriptionAr', e.target.value)}
          />,
        )}
        {field(
          'startsAt',
          'events.form.startsAt',
          <Input
            id="event-startsAt"
            type="datetime-local"
            value={form.startsAt}
            onChange={(e) => set('startsAt', e.target.value)}
          />,
          'starts_at',
        )}
        {field(
          'endsAt',
          'events.form.endsAt',
          <Input
            id="event-endsAt"
            type="datetime-local"
            value={form.endsAt}
            onChange={(e) => set('endsAt', e.target.value)}
          />,
          'ends_at',
        )}
        {field(
          'venue',
          'events.form.venue',
          <Input
            id="event-venue"
            maxLength={200}
            value={form.venue}
            onChange={(e) => set('venue', e.target.value)}
          />,
        )}
        {field(
          'city',
          'events.form.city',
          <Input
            id="event-city"
            maxLength={100}
            value={form.city}
            onChange={(e) => set('city', e.target.value)}
          />,
        )}
        {field(
          'type',
          'events.form.type',
          <Select
            value={form.type}
            onValueChange={(value) => set('type', value)}
          >
            <SelectTrigger id="event-type" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {EVENT_TYPES.map((type) => (
                <SelectItem key={type} value={type}>
                  {t(`events.types.${type}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>,
        )}
        {field(
          'status',
          'events.form.status',
          <Select
            value={form.status}
            onValueChange={(value) => set('status', value as Form['status'])}
          >
            <SelectTrigger id="event-status" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(event && event.status !== 'DRAFT'
                ? (['PUBLISHED', 'CANCELLED'] as const)
                : (['DRAFT', 'PUBLISHED', 'CANCELLED'] as const)
              ).map((status) => (
                <SelectItem key={status} value={status}>
                  {t(`events.statuses.${status}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>,
        )}
        {field(
          'capacity',
          'events.form.capacity',
          <Input
            id="event-capacity"
            inputMode="numeric"
            dir="ltr"
            value={form.capacity}
            placeholder={t('events.form.unlimited')}
            onChange={(e) => set('capacity', e.target.value.replace(/\D/g, ''))}
          />,
        )}
        {field(
          'points',
          'events.form.points',
          <Input
            id="event-points"
            inputMode="numeric"
            dir="ltr"
            value={form.points}
            onChange={(e) => set('points', e.target.value.replace(/\D/g, ''))}
          />,
          'points_for_attendance',
        )}
        {field(
          'checkInMethod',
          'events.form.checkInMethod',
          <Select
            value={form.checkInMethod}
            onValueChange={(value) =>
              set('checkInMethod', value as Form['checkInMethod'])
            }
          >
            <SelectTrigger id="event-checkInMethod" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="QR_SCAN">
                {t('events.checkInMethods.QR_SCAN')}
              </SelectItem>
              <SelectItem value="IMPORT">
                {t('events.checkInMethods.IMPORT')}
              </SelectItem>
            </SelectContent>
          </Select>,
          'check_in_method',
        )}
      </div>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          {t('actions.cancel')}
        </Button>
        <Button type="submit" disabled={!ready || save.isPending}>
          {save.isPending ? t('events.form.saving') : t('actions.save')}
        </Button>
      </DialogFooter>
    </form>
  )
}
