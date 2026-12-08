import { useTranslation } from 'react-i18next'
import { EventsKpiCard } from '@/features/events/components/events-kpi-card'
import type { EventsKpiMetric } from '@/features/events/types/events.types'

type EventsKpiGridProps = {
  kpis: readonly EventsKpiMetric[]
  isLoading?: boolean
}

/** The API's KPIs: upcoming events, registrations, verified attendance. */
export function EventsKpiGrid({ kpis, isLoading = false }: EventsKpiGridProps) {
  const { t, i18n } = useTranslation()

  return (
    <section
      aria-label={t('events.kpis.sectionLabel')}
      className="grid grid-cols-1 gap-3 sm:grid-cols-3"
    >
      {isLoading
        ? Array.from({ length: 3 }, (_, index) => (
            <EventsKpiCard
              key={`skeleton-${index}`}
              title={t('events.states.loading')}
              value=""
              isLoading
            />
          ))
        : kpis.map((kpi) => (
            <EventsKpiCard
              key={kpi.key}
              title={t(`events.kpis.keys.${kpi.key}`, {
                defaultValue: kpi.key,
              })}
              value={kpi.value.toLocaleString(i18n.resolvedLanguage)}
            />
          ))}
    </section>
  )
}
