import type { UsersFilters } from '@/features/users/api/get-users-dashboard'

export const usersKeys = {
  all: ['users'] as const,
  lists: () => [...usersKeys.all, 'list'] as const,
  list: (filters: UsersFilters) => [...usersKeys.lists(), filters] as const,
  detail: (userId: string) => [...usersKeys.all, 'detail', userId] as const,
  points: (userId: string) => [...usersKeys.detail(userId), 'points'] as const,
  applications: (userId: string) =>
    [...usersKeys.detail(userId), 'applications'] as const,
  events: (userId: string) => [...usersKeys.detail(userId), 'events'] as const,
  notes: (userId: string) => [...usersKeys.detail(userId), 'notes'] as const,
  dataRequests: (userId: string) =>
    [...usersKeys.detail(userId), 'dataRequests'] as const,
}
