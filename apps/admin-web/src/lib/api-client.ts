import axios, { AxiosError } from 'axios'
import type { AdminSchema } from '@/lib/admin-api'

/**
 * The admin API base. Locally `/api/admin/v1` goes through the Vite proxy to the
 * backend (vite.config.ts), so the session cookies belong to this origin.
 */
export const ADMIN_API_BASE_URL: string =
  import.meta.env.VITE_ADMIN_API_URL || '/api/admin/v1'

/** Readable double-submit cookie set by the sign-in callback (contracts/admin). */
const CSRF_COOKIE = '__Host-boh_csrf'
const UNSAFE_METHODS = new Set(['post', 'put', 'patch', 'delete'])

function readCookie(name: string): string | undefined {
  for (const part of document.cookie.split(';')) {
    const [key, ...rest] = part.trim().split('=')
    if (key === name) return decodeURIComponent(rest.join('='))
  }
  return undefined
}

/**
 * Axios for the admin API: sends the httpOnly session cookie and echoes the CSRF
 * cookie as `X-CSRF-Token` on writes. Never stores tokens itself.
 */
export const adminApi = axios.create({
  baseURL: ADMIN_API_BASE_URL,
  withCredentials: true,
  headers: { Accept: 'application/json' },
})

adminApi.interceptors.request.use((config) => {
  if (UNSAFE_METHODS.has((config.method ?? 'get').toLowerCase())) {
    const csrf = readCookie(CSRF_COOKIE)
    if (csrf) config.headers.set('X-CSRF-Token', csrf)
  }
  return config
})

let unauthorizedHandler: (() => void) | null = null

/** The session provider registers this to drop the session when any call answers 401. */
export function onUnauthorized(handler: (() => void) | null): void {
  unauthorizedHandler = handler
}

adminApi.interceptors.response.use(undefined, (error: unknown) => {
  if (error instanceof AxiosError && error.response?.status === 401) {
    unauthorizedHandler?.()
  }
  return Promise.reject(error)
})

export type ApiError = AdminSchema<'Error'>

/** The `error.code` of an API error response, if there is one. */
export function apiErrorCode(error: unknown): string | undefined {
  if (!(error instanceof AxiosError)) return undefined
  const body = error.response?.data as Partial<ApiError> | undefined
  return typeof body?.code === 'string' ? body.code : undefined
}

export function isUnauthorized(error: unknown): boolean {
  return error instanceof AxiosError && error.response?.status === 401
}

/** The field errors of a 422 response (`errors`: field → messages), or `{}`. */
export function apiFieldErrors(error: unknown): Record<string, string[]> {
  if (!(error instanceof AxiosError)) return {}
  const body = error.response?.data as { errors?: unknown } | undefined
  return body?.errors && typeof body.errors === 'object'
    ? (body.errors as Record<string, string[]>)
    : {}
}
