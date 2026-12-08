import type { EventsFilters } from '@/features/events/api/get-events-dashboard'

export const eventsKeys = {
  all: ['events'] as const,
  list: (filters: EventsFilters, language: string) =>
    [...eventsKeys.all, 'list', filters, language] as const,
  counts: () => [...eventsKeys.all, 'counts'] as const,
  attendance: (id: string) => [...eventsKeys.all, 'attendance', id] as const,
}
