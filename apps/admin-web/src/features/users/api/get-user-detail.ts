import { AxiosError } from 'axios'
import { initialsOf } from '@/features/auth/lib/roles'
import { toneFor } from '@/features/users/api/get-users-dashboard'
import type {
  UserDetailData,
  UserTypeId,
} from '@/features/users/types/users.types'
import type { AdminSchema } from '@/lib/admin-api'
import { adminApi } from '@/lib/api-client'

type UserAdminDetail = AdminSchema<'UserAdminDetail'>
type CursorMeta = AdminSchema<'CursorMeta'>
export type PointsTransaction = AdminSchema<'PointsTransaction'>
export type ApplicationAdmin = AdminSchema<'ApplicationAdmin'>
export type UserEventEntry = {
  event: AdminSchema<'Event'>
  registration: AdminSchema<'Registration'>
}
export type Note = AdminSchema<'Note'>
export type CursorPage<T> = { items: T[]; nextCursor: string | null }
export type AdjustmentReason = AdminSchema<'PointsAdjustmentRequest'>['reason']

export class UserDetailNotFoundError extends Error {
  readonly code = 'user_not_found' as const

  constructor(userId: string) {
    super(`User not found: ${userId}`)
    this.name = 'UserDetailNotFoundError'
  }
}

const TYPE_ID: Record<
  NonNullable<UserAdminDetail['user']['type']>,
  UserTypeId
> = {
  INDIVIDUAL: 'individual',
  STUDENT: 'student',
  COMPANY: 'company',
}

function toDetail(detail: UserAdminDetail): UserDetailData {
  const { user } = detail
  return {
    profile: {
      id: user.id,
      name: user.full_name,
      email: detail.email ?? null,
      phone: detail.phone ?? null,
      university: detail.university ?? null,
      initials: initialsOf(user.full_name),
      avatarTone: user.status === 'SUSPENDED' ? 'slate' : toneFor(user.id),
      verified: user.verification === 'VERIFIED',
      typeId: TYPE_ID[user.type],
      city: user.city ?? null,
      suspended: user.status === 'SUSPENDED',
      joinedAt: user.joined_at ?? null,
      lastActiveAt: user.last_active_at ?? null,
      verifiedAt: detail.verified_at ?? null,
      verifiedBy: detail.verified_by ?? null,
    },
    memberProfile: detail.profile ?? null,
    companyProfile: detail.company ?? null,
    stats: {
      points: detail.stats.points ?? 0,
      applications: detail.stats.applications ?? 0,
      eventsAttended: detail.stats.events_attended ?? 0,
      reportsAgainst: detail.stats.reports_against ?? 0,
    },
    allowedActions: detail.allowed_actions,
  }
}

/** `GET /users/{id}` (users.view). Email and phone only for users.contact.view. */
export async function getUserDetail(userId: string): Promise<UserDetailData> {
  try {
    const { data } = await adminApi.get<{ data: UserAdminDetail }>(
      `/users/${encodeURIComponent(userId)}`,
    )
    return toDetail(data.data)
  } catch (error) {
    if (error instanceof AxiosError && error.response?.status === 404) {
      throw new UserDetailNotFoundError(userId)
    }
    throw error
  }
}

async function cursorPage<T>(
  path: string,
  cursor: string | null,
): Promise<CursorPage<T>> {
  const { data } = await adminApi.get<{ data: T[]; meta: CursorMeta }>(path, {
    params: { limit: 20, ...(cursor ? { cursor } : {}) },
  })
  return { items: data.data, nextCursor: data.meta.next_cursor ?? null }
}

/** `GET /users/{id}/points`, newest first. */
export const getUserPoints = (userId: string, cursor: string | null) =>
  cursorPage<PointsTransaction>(`/users/${userId}/points`, cursor)

/** `GET /users/{id}/applications`, newest first. */
export const getUserApplications = (userId: string, cursor: string | null) =>
  cursorPage<ApplicationAdmin>(`/users/${userId}/applications`, cursor)

/** `GET /users/{id}/events`: registrations and attendance, newest first. */
export const getUserEvents = (userId: string, cursor: string | null) =>
  cursorPage<UserEventEntry>(`/users/${userId}/events`, cursor)

/** `GET /users/{id}/notes` (notes.view). */
export async function getUserNotes(userId: string): Promise<Note[]> {
  const { data } = await adminApi.get<{ data: Note[] }>(
    `/users/${userId}/notes`,
  )
  return data.data
}

/** `POST /users/{id}/notes` (notes.write). Notes cannot be edited later. */
export async function addUserNote(userId: string, body: string): Promise<Note> {
  const { data } = await adminApi.post<{ data: Note }>(
    `/users/${userId}/notes`,
    {
      body,
    },
  )
  return data.data
}

/** `POST /users/{id}/password-reset` (users.support_actions): emails the member a link. */
export async function sendPasswordReset(userId: string): Promise<void> {
  await adminApi.post(`/users/${userId}/password-reset`)
}

/** `POST /users/{id}/suspend` (accounts.suspend): ends their sessions at once. */
export async function suspendUser(
  userId: string,
  reason: string,
): Promise<void> {
  await adminApi.post(`/users/${userId}/suspend`, { reason })
}

/** `POST /users/{id}/unsuspend` (accounts.suspend). */
export async function unsuspendUser(userId: string): Promise<void> {
  await adminApi.post(`/users/${userId}/unsuspend`)
}

/** `POST /users/{id}/verification/remove` (verification.decide). */
export async function removeVerification(
  userId: string,
  reason: string,
): Promise<void> {
  await adminApi.post(`/users/${userId}/verification/remove`, { reason })
}

/**
 * `POST /points/adjustments` (points.adjust). Support: add only, 500 a month per
 * member. `idempotencyKey` is made once per dialog, so a retry never adjusts twice.
 */
export async function adjustPoints(
  body: AdminSchema<'PointsAdjustmentRequest'>,
  idempotencyKey: string,
): Promise<void> {
  await adminApi.post('/points/adjustments', body, {
    headers: { 'Idempotency-Key': idempotencyKey },
  })
}
