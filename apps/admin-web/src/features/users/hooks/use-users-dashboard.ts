import { keepPreviousData, useQuery } from '@tanstack/react-query'
import {
  getUsersDashboard,
  type UsersFilters,
} from '@/features/users/api/get-users-dashboard'
import { usersKeys } from '@/features/users/query-keys'

/** One page of `GET /users`; the previous page stays on screen while the next loads. */
export function useUsersDashboard(filters: UsersFilters) {
  return useQuery({
    queryKey: usersKeys.list(filters),
    queryFn: () => getUsersDashboard(filters),
    placeholderData: keepPreviousData,
  })
}
