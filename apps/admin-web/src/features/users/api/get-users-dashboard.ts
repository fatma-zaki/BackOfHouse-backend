import { initialsOf } from '@/features/auth/lib/roles'
import type {
  UserAvatarTone,
  UserJoinedFilter,
  UserRow,
  UsersDashboardData,
  UsersTabId,
  UserStudentsFilter,
  UserTypeId,
  UserVerificationFilter,
} from '@/features/users/types/users.types'
import type { AdminSchema, operations } from '@/lib/admin-api'
import { adminApi } from '@/lib/api-client'

type UserAdminRow = AdminSchema<'UserAdminRow'>
type UsersQuery = NonNullable<
  operations['getAdminUsers']['parameters']['query']
>

export type UsersFilters = {
  tab: UsersTabId
  city: string
  verified: UserVerificationFilter
  students: UserStudentsFilter
  joined: UserJoinedFilter
  page: number
  pageSize: number
}

const TYPE_ID: Record<UserAdminRow['type'], UserTypeId> = {
  INDIVIDUAL: 'individual',
  STUDENT: 'student',
  COMPANY: 'company',
}

const TONES: readonly UserAvatarTone[] = [
  'violet',
  'sky',
  'mint',
  'amber',
  'rose',
]

/** A stable colour per person. */
export function toneFor(id: string): UserAvatarTone {
  let hash = 0
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) | 0
  return TONES[Math.abs(hash) % TONES.length]
}

export function toUserRow(row: UserAdminRow): UserRow {
  return {
    id: row.id,
    name: row.full_name,
    email: row.email_masked ?? '',
    initials: initialsOf(row.full_name),
    avatarTone: row.status === 'SUSPENDED' ? 'slate' : toneFor(row.id),
    typeId: TYPE_ID[row.type],
    city: row.city ?? null,
    points: row.points ?? null,
    verified: row.verification === 'VERIFIED',
    suspended: row.status === 'SUSPENDED',
    joinedAt: row.joined_at ?? null,
    lastActiveAt: row.last_active_at ?? null,
  }
}

const JOINED_DAYS: Record<Exclude<UserJoinedFilter, 'all'>, number> = {
  last30: 30,
  last90: 90,
  lastYear: 365,
}

function isoDateDaysAgo(days: number): string {
  const date = new Date(Date.now() - days * 24 * 60 * 60 * 1000)
  return date.toISOString().slice(0, 10)
}

/**
 * Filters → `GET /users` query. The API's `type` is one value: INDIVIDUAL means
 * professionals and STUDENT students, so the students filter picks between them and
 * the Individuals tab without it shows professionals.
 */
export function toUsersQuery(filters: UsersFilters): UsersQuery {
  const query: UsersQuery = { page: filters.page, page_size: filters.pageSize }

  if (filters.tab === 'companies') query.type = 'COMPANY'
  else if (filters.students === 'students') query.type = 'STUDENT'
  else if (
    filters.students === 'nonStudents' ||
    filters.tab === 'individuals'
  ) {
    query.type = 'INDIVIDUAL'
  }
  if (filters.tab === 'suspended') query.status = 'SUSPENDED'
  if (filters.city !== 'all') query.city = filters.city
  if (filters.verified !== 'all')
    query.verified = filters.verified === 'verified'
  if (filters.joined !== 'all') {
    query.joined_from = isoDateDaysAgo(JOINED_DAYS[filters.joined])
  }
  return query
}

/** `GET /users` (users.view): one page, plus the tab counts. */
export async function getUsersDashboard(
  filters: UsersFilters,
): Promise<UsersDashboardData> {
  const { data } = await adminApi.get<{
    data: UserAdminRow[]
    meta: AdminSchema<'PageMeta'>
    counts?: Partial<UsersDashboardData['tabCounts']>
  }>('/users', { params: toUsersQuery(filters) })

  return {
    users: data.data.map(toUserRow),
    total: data.meta.total,
    tabCounts: {
      all: data.counts?.all ?? 0,
      individuals: data.counts?.individuals ?? 0,
      companies: data.counts?.companies ?? 0,
      suspended: data.counts?.suspended ?? 0,
    },
  }
}

/** `POST /users/bulk` SUSPEND (users.bulk and accounts.suspend), carried out by the worker. */
export async function bulkSuspend(userIds: string[]): Promise<void> {
  await adminApi.post('/users/bulk', { action: 'SUSPEND', user_ids: userIds })
}
