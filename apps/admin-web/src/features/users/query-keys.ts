import type { UsersFilters } from '@/features/users/api/get-users-dashboard'

export const usersKeys = {
  all: ['users'] as const,
  lists: () => [...usersKeys.all, 'list'] as const,
  list: (filters: UsersFilters) => [...usersKeys.lists(), filters] as const,
  detail: (userId: string) => [...usersKeys.all, 'detail', userId] as const,
}
