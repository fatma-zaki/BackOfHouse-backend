import { useTranslation } from 'react-i18next'
import { ApplicationsKpiCard } from '@/features/applications/components/applications-kpi-card'
import type {
  ApplicationsKpiId,
  ApplicationsKpiMetric,
} from '@/features/applications/types/applications.types'

const KPI_LABEL_KEYS: Record<ApplicationsKpiId, string> = {
  applications: 'applications.kpis.applications',
  inReview: 'applications.kpis.inReview',
  shortlisted: 'applications.kpis.shortlisted',
  selected: 'applications.kpis.selected',
}

type ApplicationsKpiGridProps = {
  kpis: readonly ApplicationsKpiMetric[]
  isLoading?: boolean
}

export function ApplicationsKpiGrid({
  kpis,
  isLoading = false,
}: ApplicationsKpiGridProps) {
  const { t, i18n } = useTranslation()

  if (isLoading) {
    return (
      <section
        aria-label={t('applications.kpis.sectionLabel')}
        className="grid grid-cols-2 gap-3 xl:grid-cols-4"
      >
        {Array.from({ length: 4 }, (_, index) => (
          <ApplicationsKpiCard
            key={`skeleton-${index}`}
            title={t('applications.states.loading')}
            value=""
            isLoading
          />
        ))}
      </section>
    )
  }

  return (
    <section
      aria-label={t('applications.kpis.sectionLabel')}
      className="grid grid-cols-2 gap-3 xl:grid-cols-4"
    >
      {kpis.map((kpi) => (
        <ApplicationsKpiCard
          key={kpi.id}
          title={t(KPI_LABEL_KEYS[kpi.id])}
          value={kpi.value.toLocaleString(i18n.resolvedLanguage)}
        />
      ))}
    </section>
  )
}
