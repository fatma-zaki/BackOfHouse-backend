import type { AdminSchema } from '@/lib/admin-api'
import { ADMIN_API_BASE_URL, adminApi, isUnauthorized } from '@/lib/api-client'

export type AdminMe = AdminSchema<'AdminMe'>

/** The signed-in staff member, or `null` when there is no valid session (401). */
export async function getMe(): Promise<AdminMe | null> {
  try {
    const { data } = await adminApi.get<{ data: AdminMe }>('/me')
    return data.data
  } catch (error) {
    if (isUnauthorized(error)) return null
    throw error
  }
}

/** Ends the server-side session and clears both cookies. A 401 means it was already gone. */
export async function logout(): Promise<void> {
  try {
    await adminApi.post('/auth/logout')
  } catch (error) {
    if (!isUnauthorized(error)) throw error
  }
}

/**
 * Full-page URL that starts Google Workspace sign-in. The API redirects to Google,
 * then back to `returnTo` in this app with the session cookies set.
 */
export function signInUrl(returnTo: string): string {
  const query = new URLSearchParams({ return_to: returnTo })
  return `${ADMIN_API_BASE_URL}/auth/oidc/start?${query}`
}

export type PasswordLoginBody = AdminSchema<'StaffPasswordLogin'>
export type PasswordChangeBody = AdminSchema<'StaffPasswordChange'>

/** Email and password sign-in. On success the API sets the session cookies (204). */
export async function passwordLogin(body: PasswordLoginBody): Promise<void> {
  await adminApi.post('/auth/password/login', body)
}

/** Sets or changes the signed-in staff member's password. Ends their other sessions. */
export async function changePassword(body: PasswordChangeBody): Promise<void> {
  await adminApi.put('/me/password', body)
}
