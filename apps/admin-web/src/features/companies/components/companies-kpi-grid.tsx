import { useTranslation } from 'react-i18next'
import { CompaniesKpiCard } from '@/features/companies/components/companies-kpi-card'
import type { CompaniesKpiMetric } from '@/features/companies/types/companies.types'

type CompaniesKpiGridProps = {
  kpis: readonly CompaniesKpiMetric[]
  isLoading?: boolean
}

/** The API's KPIs (`GET /companies`): companies, verified, suspended, to watch. */
export function CompaniesKpiGrid({
  kpis,
  isLoading = false,
}: CompaniesKpiGridProps) {
  const { t, i18n } = useTranslation()

  if (isLoading) {
    return (
      <section
        aria-label={t('companies.kpis.sectionLabel')}
        className="grid grid-cols-2 gap-3 xl:grid-cols-4"
      >
        {Array.from({ length: 4 }, (_, index) => (
          <CompaniesKpiCard
            key={`skeleton-${index}`}
            title={t('companies.states.loading')}
            value=""
            isLoading
          />
        ))}
      </section>
    )
  }

  return (
    <section
      aria-label={t('companies.kpis.sectionLabel')}
      className="grid grid-cols-2 gap-3 xl:grid-cols-4"
    >
      {kpis.map((kpi) => (
        <CompaniesKpiCard
          key={kpi.key}
          title={t(`companies.kpis.keys.${kpi.key}`, { defaultValue: kpi.key })}
          value={kpi.value.toLocaleString(i18n.resolvedLanguage)}
        />
      ))}
    </section>
  )
}
