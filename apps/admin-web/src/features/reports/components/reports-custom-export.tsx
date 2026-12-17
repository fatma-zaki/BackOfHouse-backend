import { Loader2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FormSkeleton } from '@/components/shared/form-skeleton'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { ReportsChoiceChip } from '@/features/reports/components/reports-choice-chip'
import { CITY_FILTER_DATASETS } from '@/features/reports/constants'
import {
  TABLE_FORMATS,
  type CatalogItem,
  type Dataset,
  type ExportFormat,
  type ExportRequest,
} from '@/features/reports/types/reports.types'
import { cn } from '@/lib/utils'

type ReportsCustomExportProps = {
  catalog: readonly CatalogItem[] | undefined
  isLoading?: boolean
  canExportContacts: boolean
  canSchedule: boolean
  generating: boolean
  /** `from`/`to` come from the page's range. */
  onGenerate: (request: Omit<ExportRequest, 'from' | 'to'>) => void
  onSchedule: (request: Omit<ExportRequest, 'from' | 'to'>) => void
}

/** Choose a dataset, its columns, a format and a city, then make a file now or on a schedule. */
export function ReportsCustomExport({
  catalog,
  isLoading = false,
  canExportContacts,
  canSchedule,
  generating,
  onGenerate,
  onSchedule,
}: ReportsCustomExportProps) {
  const { t } = useTranslation()
  const [dataset, setDataset] = useState<Dataset>('APPLICATIONS')
  const [picked, setPicked] = useState<Partial<Record<Dataset, string[]>>>({})
  const [format, setFormat] = useState<ExportFormat>('XLSX')
  const [city, setCity] = useState('')

  const item = useMemo(() => catalog?.find((entry) => entry.dataset === dataset), [catalog, dataset])
  const columns = item?.columns ?? []
  const defaults = columns.filter((column) => !column.locked && !column.personal_data).map((column) => column.key ?? '')
  const selected = picked[dataset] ?? defaults
  const cityFilter = CITY_FILTER_DATASETS.includes(dataset)

  const toggle = (key: string) =>
    setPicked((prev) => ({
      ...prev,
      [dataset]: selected.includes(key) ? selected.filter((k) => k !== key) : [...selected, key],
    }))

  const request = (): Omit<ExportRequest, 'from' | 'to'> => ({
    dataset,
    format,
    // Keep the catalog's column order.
    columns: columns.map((column) => column.key ?? '').filter((key) => selected.includes(key)),
    ...(cityFilter && city.trim() ? { filters: { city: city.trim() } } : {}),
  })

  return (
    <Card className="min-w-0 shadow-sm">
      <CardHeader>
        <CardTitle className="text-[15px] font-bold">{t('reports.builder.title')}</CardTitle>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        {isLoading ? (
          <FormSkeleton fields={4} lastFieldTall={false} label={t('reports.states.loading')} />
        ) : (
          <>
            <div className={cn('grid grid-cols-1 gap-2.5', cityFilter && 'sm:grid-cols-2')}>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="reports-dataset" className="text-xs font-bold text-muted-foreground">
                  {t('reports.builder.fields.dataSet')}
                </Label>
                <Select value={dataset} onValueChange={(value) => setDataset(value as Dataset)}>
                  <SelectTrigger id="reports-dataset" className="h-9 w-full rounded-lg shadow-none">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(catalog ?? []).map((entry) => (
                      <SelectItem key={entry.dataset} value={entry.dataset}>
                        {t(`reports.datasets.${entry.dataset}.title`, { defaultValue: entry.title })}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {cityFilter ? (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="reports-city" className="text-xs font-bold text-muted-foreground">
                    {t('reports.builder.fields.city')}
                  </Label>
                  <Input
                    id="reports-city"
                    value={city}
                    placeholder={t('reports.builder.allCities')}
                    onChange={(event) => setCity(event.target.value)}
                    className="h-9 rounded-lg shadow-none"
                  />
                </div>
              ) : null}
            </div>

            <div className="flex flex-col gap-2">
              <p className="text-xs font-bold text-muted-foreground">{t('reports.builder.columnsLabel')}</p>
              <div className="flex flex-wrap gap-1.5">
                {columns.map((column) => {
                  const key = column.key ?? ''
                  return (
                    <ReportsChoiceChip
                      key={key}
                      label={t(`reports.columns.${key}`, { defaultValue: column.label })}
                      selected={selected.includes(key)}
                      locked={column.locked === true}
                      lockedNote={t('reports.builder.locked')}
                      onToggle={() => toggle(key)}
                    />
                  )
                })}
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <p className="text-xs font-bold text-muted-foreground">{t('reports.builder.formatLabel')}</p>
              <div role="radiogroup" aria-label={t('reports.builder.formatLabel')} className="inline-flex w-fit gap-1 rounded-full bg-muted p-1">
                {TABLE_FORMATS.filter((f) => item?.formats.includes(f) ?? true).map((option) => (
                  <button
                    key={option}
                    type="button"
                    role="radio"
                    aria-checked={format === option}
                    onClick={() => setFormat(option)}
                    className={cn(
                      'h-7 rounded-full px-3.5 text-xs font-bold transition-colors',
                      format === option ? 'bg-card text-primary shadow-sm' : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {t(`reports.formatLabels.${option}`)}
                  </button>
                ))}
              </div>
            </div>

            <div
              role="note"
              className="rounded-xl border border-info/20 bg-info/10 px-3 py-2.5 text-xs leading-relaxed text-foreground"
            >
              {canExportContacts ? t('reports.builder.callout.superAdmin') : t('reports.builder.callout.restricted')}
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                disabled={generating || selected.length === 0}
                className="h-9 min-w-[10rem] flex-1 rounded-full px-4 font-medium"
                onClick={() => onGenerate(request())}
              >
                {generating ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
                {t('reports.builder.generate')}
              </Button>
              {canSchedule ? (
                <Button
                  type="button"
                  variant="outline"
                  disabled={selected.length === 0}
                  className="h-9 rounded-full border-primary px-4 font-medium text-primary hover:bg-primary/5 hover:text-primary"
                  onClick={() => onSchedule(request())}
                >
                  {t('reports.builder.schedule')}
                </Button>
              ) : null}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  )
}
