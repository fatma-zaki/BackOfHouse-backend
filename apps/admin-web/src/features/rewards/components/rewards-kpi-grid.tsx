import { useTranslation } from 'react-i18next'
import { RewardsKpiCard } from '@/features/rewards/components/rewards-kpi-card'
import type { RewardsKpiMetric } from '@/features/rewards/types/rewards.types'

type RewardsKpiGridProps = {
  kpis: readonly RewardsKpiMetric[]
  isLoading?: boolean
}

/** Ledger entry counts for the selected range. */
export function RewardsKpiGrid({
  kpis,
  isLoading = false,
}: RewardsKpiGridProps) {
  const { t, i18n } = useTranslation()

  return (
    <section
      aria-label={t('rewards.kpis.sectionLabel')}
      className="grid grid-cols-1 gap-3 sm:grid-cols-3"
    >
      {isLoading
        ? Array.from({ length: 3 }, (_, index) => (
            <RewardsKpiCard
              key={`skeleton-${index}`}
              title={t('rewards.states.loading')}
              value=""
              isLoading
            />
          ))
        : kpis.map((kpi) => (
            <RewardsKpiCard
              key={kpi.id}
              title={t(`rewards.kpis.${kpi.id}`)}
              value={kpi.value.toLocaleString(i18n.resolvedLanguage)}
            />
          ))}
    </section>
  )
}
