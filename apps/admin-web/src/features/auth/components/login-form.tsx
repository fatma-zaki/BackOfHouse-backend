import { Lock } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { signInUrl } from '@/features/auth/api/auth.api'

/** Matches the API's `return_to` rule: one leading `/`, no `//`, no whitespace. */
function safeReturnTo(path: string | undefined): string {
  if (!path || !path.startsWith('/') || path.startsWith('//')) return '/'
  if (/\s/.test(path) || path.length > 512 || path.startsWith('/login')) return '/'
  return path
}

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
 * Staff sign in with Google Workspace (contracts/admin `/auth/oidc/start`). A full-page
 * navigation, not a fetch: the API redirects to Google and back with the session cookie.
 */
export function LoginForm({ returnTo }: { returnTo?: string }) {
  const { t } = useTranslation()
  const [isRedirecting, setIsRedirecting] = useState(false)

  const startSignIn = () => {
    setIsRedirecting(true)
    window.location.assign(signInUrl(safeReturnTo(returnTo)))
  }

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

      <Button
        type="button"
        onClick={startSignIn}
        disabled={isRedirecting}
        className="h-[50px] w-full gap-3 rounded-full border border-[#E5E7EB] bg-white text-base font-bold text-[#1A1A2E] shadow-[0_8px_20px_-8px_rgba(26,26,46,0.25)] hover:bg-[#F7F7FF]"
      >
        <GoogleMark />
        {isRedirecting ? t('login.redirecting') : t('login.google')}
      </Button>

      <p className="text-xs leading-relaxed text-[#6B7280]">
        {t('login.workspaceNote')}
      </p>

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
