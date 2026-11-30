import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { AxiosError } from 'axios'
import { Lock } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { passwordLogin, signInUrl } from '@/features/auth/api/auth.api'
import { authQueryKeys } from '@/features/auth/query-keys'
import {
  createPasswordLoginSchema,
  type PasswordLoginValues,
} from '@/features/auth/schemas/password.schema'
import { apiErrorCode } from '@/lib/api-client'

/** Matches the API's `return_to` rule: one leading `/`, no `//`, no whitespace. */
function safeReturnTo(path: string | undefined): string {
  if (!path || !path.startsWith('/') || path.startsWith('//')) return '/'
  if (/\s/.test(path) || path.length > 512 || path.startsWith('/login'))
    return '/'
  return path
}

/** i18n key for a failed password sign-in. */
function loginErrorKey(error: unknown): string {
  const code = apiErrorCode(error)
  if (code === 'INVALID_CREDENTIALS') return 'login.errors.invalidCredentials'
  if (error instanceof AxiosError && error.response?.status === 429) {
    return 'login.errors.tooManyAttempts'
  }
  if (error instanceof AxiosError && !error.response) {
    return 'login.errors.network'
  }
  return 'login.errors.generic'
}

const inputClassName =
  'h-[48px] rounded-[14px] border-[#E5E7EB] bg-white px-4 text-base text-[#1A1A2E] shadow-none placeholder:text-[#9CA3AF] focus-visible:border-[#6437FA] focus-visible:ring-[#6437FA]/20 md:text-sm'

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.5 12.27c0-.85-.08-1.67-.22-2.45H12v4.64h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.56-5.17 3.56-8.81Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.96-1.07 7.94-2.91l-3.88-3.01c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.28v3.11A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.29 14.28A7.2 7.2 0 0 1 4.91 12c0-.79.14-1.56.38-2.28V6.61H1.28a12 12 0 0 0 0 10.78l4.01-3.11Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.77c1.76 0 3.34.61 4.59 1.8l3.44-3.44A11.5 11.5 0 0 0 12 0 12 12 0 0 0 1.28 6.61l4.01 3.11C6.23 6.88 8.88 4.77 12 4.77Z"
      />
    </svg>
  )
}

/**
 * Staff sign in: email and password (`POST /auth/password/login`), or Google
 * Workspace (`/auth/oidc/start`, a full-page navigation). Both end with the API's
 * session cookies; the login page then follows the session to `returnTo`.
 */
export function LoginForm({ returnTo }: { returnTo?: string }) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [isRedirecting, setIsRedirecting] = useState(false)

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<PasswordLoginValues>({
    resolver: zodResolver(createPasswordLoginSchema(t)),
    defaultValues: { email: '', password: '' },
  })

  const login = useMutation({
    mutationFn: passwordLogin,
    // The session cookie is set; reloading /me flips the login page to signed in.
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: authQueryKeys.me }),
  })

  const onSubmit = handleSubmit((values) => {
    login.mutate({ email: values.email, password: values.password })
  })

  const startGoogle = () => {
    setIsRedirecting(true)
    window.location.assign(signInUrl(safeReturnTo(returnTo)))
  }

  const busy = login.isPending || isRedirecting

  return (
    <div className="flex w-full max-w-[400px] flex-col gap-5">
      <div className="space-y-1.5">
        <h2 className="text-[1.7rem] font-bold tracking-tight text-[#1A1A2E] sm:text-[1.85rem]">
          {t('login.title')}
        </h2>
        <p className="text-sm leading-snug text-[#6B7280]">
          {t('login.subtitle')}
        </p>
      </div>

      <form className="flex flex-col gap-3.5" onSubmit={onSubmit} noValidate>
        <div className="space-y-1.5">
          <Label
            htmlFor="login-email"
            className="text-sm font-bold text-[#374151]"
          >
            {t('login.fields.email')}
          </Label>
          <Input
            id="login-email"
            type="email"
            autoComplete="username"
            inputMode="email"
            dir="ltr"
            placeholder={t('login.fields.emailPlaceholder')}
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? 'login-email-error' : undefined}
            className={inputClassName}
            {...register('email', { onChange: () => login.reset() })}
          />
          {errors.email ? (
            <p
              id="login-email-error"
              role="alert"
              className="text-sm text-destructive"
            >
              {errors.email.message}
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label
            htmlFor="login-password"
            className="text-sm font-bold text-[#374151]"
          >
            {t('login.fields.password')}
          </Label>
          <Input
            id="login-password"
            type="password"
            autoComplete="current-password"
            dir="ltr"
            aria-invalid={Boolean(errors.password)}
            aria-describedby={
              errors.password ? 'login-password-error' : undefined
            }
            className={inputClassName}
            {...register('password', { onChange: () => login.reset() })}
          />
          {errors.password ? (
            <p
              id="login-password-error"
              role="alert"
              className="text-sm text-destructive"
            >
              {errors.password.message}
            </p>
          ) : null}
        </div>

        {login.isError ? (
          <p role="alert" className="text-sm text-destructive">
            {t(loginErrorKey(login.error))}
          </p>
        ) : null}

        <Button
          type="submit"
          disabled={busy}
          className="h-[50px] w-full rounded-full bg-[#6437FA] text-base font-bold text-white shadow-[0_12px_28px_-6px_rgba(100,55,250,0.55)] hover:bg-[#6437FA]/90"
        >
          {login.isPending ? t('login.submitting') : t('login.submit')}
        </Button>
      </form>

      <div
        className="flex items-center gap-3 text-xs text-[#9CA3AF]"
        aria-hidden="true"
      >
        <span className="h-px flex-1 bg-[#E5E7EB]" />
        {t('login.or')}
        <span className="h-px flex-1 bg-[#E5E7EB]" />
      </div>

      <Button
        type="button"
        onClick={startGoogle}
        disabled={busy}
        className="h-[50px] w-full gap-3 rounded-full border border-[#E5E7EB] bg-white text-base font-bold text-[#1A1A2E] shadow-[0_8px_20px_-8px_rgba(26,26,46,0.25)] hover:bg-[#F7F7FF]"
      >
        <GoogleMark />
        {isRedirecting ? t('login.redirecting') : t('login.google')}
      </Button>

      <div className="flex items-start gap-2.5 rounded-[14px] border border-[#E5E7EB] bg-[#F0F0F5] px-3.5 py-3 text-xs leading-relaxed text-[#6B7280]">
        <Lock
          className="mt-0.5 size-3.5 shrink-0 stroke-[1.8] text-[#6437FA]"
          aria-hidden="true"
        />
        <p>{t('login.auditNote')}</p>
      </div>
    </div>
  )
}
