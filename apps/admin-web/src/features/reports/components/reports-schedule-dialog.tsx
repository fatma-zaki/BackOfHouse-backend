import { Loader2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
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
import type {
  ExportRequest,
  ScheduledExportInput,
  ScheduleFrequency,
} from '@/features/reports/types/reports.types'

const FREQUENCIES: readonly ScheduleFrequency[] = ['DAILY', 'WEEKLY', 'MONTHLY', 'AFTER_EACH_EVENT']
const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6] as const
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

type ReportsScheduleDialogProps = {
  /** The export to repeat; null closes the dialog. */
  request: Omit<ExportRequest, 'from' | 'to'> | null
  defaultName: string
  saving: boolean
  onOpenChange: (open: boolean) => void
  onSave: (input: ScheduledExportInput) => void
}

export function ReportsScheduleDialog({ request, defaultName, saving, onOpenChange, onSave }: ReportsScheduleDialogProps) {
  const { t, i18n } = useTranslation()
  const [name, setName] = useState('')
  const [frequency, setFrequency] = useState<ScheduleFrequency>('WEEKLY')
  const [dayOfWeek, setDayOfWeek] = useState(0)
  const [dayOfMonth, setDayOfMonth] = useState(1)
  const [time, setTime] = useState('08:00')
  const [recipients, setRecipients] = useState('')

  const emails = recipients
    .split(/[\s,;،]+/)
    .map((e) => e.trim())
    .filter(Boolean)
  const badEmail = emails.find((e) => !EMAIL.test(e))
  const weekday = (day: number) =>
    new Date(Date.UTC(2026, 10, 1 + day)).toLocaleDateString(i18n.language, { weekday: 'long', timeZone: 'UTC' })

  const save = () => {
    if (!request) return
    onSave({
      name: name.trim() || defaultName,
      export: request,
      schedule: {
        frequency,
        day_of_week: frequency === 'WEEKLY' ? dayOfWeek : null,
        day_of_month: frequency === 'MONTHLY' ? dayOfMonth : null,
        time,
      },
      recipients: emails,
    })
  }

  return (
    <Dialog open={request !== null} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md" closeLabel={t('reports.scheduleDialog.close')}>
        <DialogHeader>
          <DialogTitle>{t('reports.scheduleDialog.title')}</DialogTitle>
          <DialogDescription>{t('reports.scheduleDialog.description')}</DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="schedule-name">{t('reports.scheduleDialog.name')}</Label>
            <Input id="schedule-name" value={name} maxLength={80} placeholder={defaultName} onChange={(e) => setName(e.target.value)} />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="schedule-frequency">{t('reports.scheduleDialog.frequency')}</Label>
              <Select value={frequency} onValueChange={(value) => setFrequency(value as ScheduleFrequency)}>
                <SelectTrigger id="schedule-frequency" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {FREQUENCIES.map((option) => (
                    <SelectItem key={option} value={option}>
                      {t(`reports.frequencies.${option}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {frequency !== 'AFTER_EACH_EVENT' ? (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="schedule-time">{t('reports.scheduleDialog.time')}</Label>
                <Input id="schedule-time" type="time" value={time} onChange={(e) => setTime(e.target.value || '08:00')} />
              </div>
            ) : null}
          </div>

          {frequency === 'WEEKLY' ? (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="schedule-weekday">{t('reports.scheduleDialog.dayOfWeek')}</Label>
              <Select value={String(dayOfWeek)} onValueChange={(value) => setDayOfWeek(Number(value))}>
                <SelectTrigger id="schedule-weekday" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {WEEKDAYS.map((day) => (
                    <SelectItem key={day} value={String(day)}>
                      {weekday(day)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}
          {frequency === 'MONTHLY' ? (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="schedule-monthday">{t('reports.scheduleDialog.dayOfMonth')}</Label>
              <Input
                id="schedule-monthday"
                type="number"
                min={1}
                max={28}
                value={dayOfMonth}
                onChange={(e) => setDayOfMonth(Math.min(28, Math.max(1, Number(e.target.value) || 1)))}
              />
            </div>
          ) : null}

          <p className="text-xs text-muted-foreground">{t(`reports.scheduleDialog.covers.${frequency}`)}</p>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="schedule-recipients">{t('reports.scheduleDialog.recipients')}</Label>
            <Input
              id="schedule-recipients"
              dir="ltr"
              value={recipients}
              placeholder="name@backofhouse.sa, …"
              aria-invalid={badEmail !== undefined}
              onChange={(e) => setRecipients(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              {badEmail ? t('reports.scheduleDialog.badEmail', { email: badEmail }) : t('reports.scheduleDialog.recipientsHint')}
            </p>
          </div>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {t('reports.scheduleDialog.cancel')}
          </Button>
          <Button type="button" disabled={saving || badEmail !== undefined || emails.length > 10} onClick={save}>
            {saving ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
            {t('reports.scheduleDialog.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
