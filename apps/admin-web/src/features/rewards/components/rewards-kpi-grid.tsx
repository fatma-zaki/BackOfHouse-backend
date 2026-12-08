import { useTranslation } from 'react-i18next'
import { RewardsKpiCard } from '@/features/rewards/components/rewards-kpi-card'
import type { RewardsKpiMetric } from '@/features/rewards/types/rewards.types'
import { cn } from '@/lib/utils'

type RewardsKpiGridProps = {
  kpis: readonly RewardsKpiMetric[]
  isLoading?: boolean
  /** How many cards the row holds (and skeletons while loading). */
  columns?: 3 | 4
}

/** Ledger counts for the range, or the catalog's KPIs. */
export function RewardsKpiGrid({
  kpis,
  isLoading = false,
  columns = 3,
}: RewardsKpiGridProps) {
  const { t, i18n } = useTranslation()

  return (
    <section
      aria-label={t('rewards.kpis.sectionLabel')}
      className={cn(
        'grid grid-cols-1 gap-3',
        columns === 4 ? 'sm:grid-cols-2 xl:grid-cols-4' : 'sm:grid-cols-3',
      )}
    >
      {isLoading
        ? Array.from({ length: columns }, (_, index) => (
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
