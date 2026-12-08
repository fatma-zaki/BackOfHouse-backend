import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSession } from '@/app/providers/session'
import { ErrorState } from '@/components/shared/error-state'
import type { EventsFilters } from '@/features/events/api/get-events-dashboard'
import { EventsDetail } from '@/features/events/components/events-detail'
import { EventsFormDialog } from '@/features/events/components/events-form-dialog'
import { EventsHeader } from '@/features/events/components/events-header'
import { EventsKpiGrid } from '@/features/events/components/events-kpi-grid'
import { EventsTable } from '@/features/events/components/events-table'
import {
  useEventCounts,
  useEventsDashboard,
} from '@/features/events/hooks/use-events-dashboard'
import type { EventRow } from '@/features/events/types/events.types'

type FormState = { open: false } | { open: true; event: EventRow | null }

export function EventsDashboard() {
  const { t } = useTranslation()
  const canManage = useSession().hasPermission('events.manage')
  const [filters, setFilters] = useState<EventsFilters>({
    tab: 'upcoming',
    city: 'all',
  })
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [form, setForm] = useState<FormState>({ open: false })
  // Cities seen so far, for the filter (the API sends no city list).
  const [seenCities, setSeenCities] = useState<string[]>([])

  const { data, isPending, isError, refetch } = useEventsDashboard(filters)
  const counts = useEventCounts()
  const rows = data?.events ?? []

  const newCities = rows
    .map((row) => row.city)
    .filter(
      (city): city is string =>
        Boolean(city) && !seenCities.includes(city as string),
    )
  if (newCities.length > 0) {
    setSeenCities((current) => [...new Set([...current, ...newCities])].sort())
  }

  const selected = rows.find((row) => row.id === selectedId) ?? rows[0] ?? null

  return (
    <div className="flex flex-col gap-4">
      <EventsHeader
        onNewEvent={
          canManage ? () => setForm({ open: true, event: null }) : undefined
        }
      />

      {!isPending && isError ? (
        <ErrorState
          title={t('events.states.errorTitle')}
          description={t('events.states.errorDescription')}
          onRetry={() => {
            void refetch()
          }}
        />
      ) : (
        <>
          <EventsKpiGrid kpis={data?.kpis ?? []} isLoading={isPending} />

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(20rem,1fr)]">
            <EventsTable
              rows={rows}
              selectedId={selected?.id ?? null}
              isLoading={isPending}
              onSelect={setSelectedId}
              tab={filters.tab}
              onTabChange={(tab) => {
                setFilters((current) => ({ ...current, tab }))
                setSelectedId(null)
              }}
              tabCounts={counts.data}
              cityId={filters.city}
              onCityChange={(city) => {
                setFilters((current) => ({ ...current, city }))
                setSelectedId(null)
              }}
              cityOptions={[
                { value: 'all', label: t('events.filters.allCities') },
                ...seenCities.map((city) => ({ value: city, label: city })),
              ]}
            />
            <EventsDetail
              event={selected}
              isLoading={isPending}
              onEdit={
                canManage && selected
                  ? () => setForm({ open: true, event: selected })
                  : undefined
              }
            />
          </div>
        </>
      )}

      <EventsFormDialog
        open={form.open}
        event={form.open ? form.event : null}
        onOpenChange={(open) => {
          if (!open) setForm({ open: false })
        }}
      />
    </div>
  )
}
