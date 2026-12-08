import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import {
  getAttendance,
  getEventCounts,
  getEventsDashboard,
  type EventsFilters,
} from '@/features/events/api/get-events-dashboard'
import { eventsKeys } from '@/features/events/query-keys'

export function useEventsDashboard(filters: EventsFilters) {
  const { i18n } = useTranslation()
  const language = i18n.resolvedLanguage ?? 'en'
  return useQuery({
    queryKey: eventsKeys.list(filters, language),
    queryFn: () => getEventsDashboard(filters, language),
    placeholderData: keepPreviousData,
  })
}

export function useEventCounts() {
  return useQuery({ queryKey: eventsKeys.counts(), queryFn: getEventCounts })
}

export function useAttendance(id: string | null) {
  return useQuery({
    queryKey: eventsKeys.attendance(id ?? ''),
    queryFn: () => getAttendance(id ?? ''),
    enabled: Boolean(id),
  })
}
