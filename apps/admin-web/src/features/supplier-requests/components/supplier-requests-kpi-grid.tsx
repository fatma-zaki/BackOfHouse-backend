import { useTranslation } from 'react-i18next'
import { SupplierRequestsKpiCard } from '@/features/supplier-requests/components/supplier-requests-kpi-card'
import type { SupplierRequestsKpiMetric } from '@/features/supplier-requests/types/supplier-requests.types'

type SupplierRequestsKpiGridProps = {
  kpis: readonly SupplierRequestsKpiMetric[]
  isLoading?: boolean
}

/** The API's KPIs: open requests, awarded, responses. */
export function SupplierRequestsKpiGrid({
  kpis,
  isLoading = false,
}: SupplierRequestsKpiGridProps) {
  const { t, i18n } = useTranslation()

  return (
    <section
      aria-label={t('supplierRequests.kpis.sectionLabel')}
      className="grid grid-cols-1 gap-3 sm:grid-cols-3"
    >
      {isLoading
        ? Array.from({ length: 3 }, (_, index) => (
            <SupplierRequestsKpiCard
              key={`skeleton-${index}`}
              title={t('supplierRequests.states.loading')}
              value=""
              isLoading
            />
          ))
        : kpis.map((kpi) => (
            <SupplierRequestsKpiCard
              key={kpi.key}
              title={t(`supplierRequests.kpis.keys.${kpi.key}`, {
                defaultValue: kpi.key,
              })}
              value={kpi.value.toLocaleString(i18n.resolvedLanguage)}
            />
          ))}
    </section>
  )
}
