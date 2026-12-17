import { useTranslation } from 'react-i18next'
import type { StatusBadgeStatus } from '@/components/shared/status-badge'
import { AnalyticsKpiCard } from '@/features/analytics/components/analytics-kpi-card'
import type {
  AnalyticsKpiMetric,
  AnalyticsKpiTone,
} from '@/features/analytics/types/analytics.types'

type AnalyticsKpiGridProps = {
  kpis: readonly AnalyticsKpiMetric[]
  isLoading?: boolean
}

function toneToBadgeStatus(tone: AnalyticsKpiTone): StatusBadgeStatus {
  switch (tone) {
    case 'up':
      return 'success'
    case 'down':
      return 'destructive'
    case 'warning':
      return 'warning'
    case 'neutral':
      return 'neutral'
  }
}

export function AnalyticsKpiGrid({
  kpis,
  isLoading = false,
}: AnalyticsKpiGridProps) {
  const { t } = useTranslation()
  const skeletonCount = Math.max(kpis.length, 4)

  if (isLoading) {
    return (
      <section
        aria-label={t('analytics.kpis.sectionLabel')}
        className="grid grid-cols-2 gap-3 xl:grid-cols-4"
      >
        {Array.from({ length: skeletonCount }, (_, index) => (
          <AnalyticsKpiCard
            key={`skeleton-${index}`}
            title={t('analytics.states.loading')}
            value=""
            isLoading
          />
        ))}
      </section>
    )
  }

  return (
    <section
      aria-label={t('analytics.kpis.sectionLabel')}
      className="grid grid-cols-2 gap-3 xl:grid-cols-4"
    >
      {kpis.map((kpi) => (
        <AnalyticsKpiCard
          key={kpi.key}
          title={t(`analytics.kpis.labels.${kpi.key}`)}
          value={kpi.value}
          deltaLabel={kpi.delta?.label}
          deltaStatus={
            kpi.delta ? toneToBadgeStatus(kpi.delta.tone) : undefined
          }
        />
      ))}
    </section>
  )
}
