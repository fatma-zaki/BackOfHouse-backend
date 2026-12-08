import { AxiosError } from 'axios'
import { apiErrorCode, type ApiError } from '@/lib/api-client'

/** The first field error from a 422, if any. */
function fieldError(error: unknown): string | undefined {
  if (!(error instanceof AxiosError)) return undefined
  const body = error.response?.data as Partial<ApiError> | undefined
  const first = body?.errors ? Object.values(body.errors)[0] : undefined
  return first?.[0]
}

export function errorMessage(
  t: (key: string, options?: Record<string, unknown>) => string,
  error: unknown,
): string {
  switch (apiErrorCode(error)) {
    case 'MONTHLY_CAP_REACHED':
      return t('users.errors.monthlyCap')
    case 'FORBIDDEN':
      return t('users.errors.forbidden')
    case 'VALIDATION_FAILED': {
      const detail = fieldError(error)
      return detail
        ? t('users.errors.invalidWith', { detail })
        : t('users.errors.invalid')
    }
    default:
      return t('users.errors.generic')
  }
}
