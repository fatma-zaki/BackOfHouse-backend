import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate, useLocation } from 'react-router-dom'
import { useSessionState } from '@/app/providers/session'
import { ErrorState } from '@/components/shared/error-state'
import { LoadingState } from '@/components/shared/loading-state'
import { ROLE_HOME } from '@/features/auth/lib/roles'

function FullPage({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-svh items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm">{children}</div>
    </div>
  )
}

/**
 * Admin routes need a staff session. Without one, sends the browser to /login and
 * remembers where it was going. The API checks the session on every call anyway.
 */
export function AuthGuard({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  const state = useSessionState()
  const location = useLocation()

  if (state.status === 'loading') {
    return (
      <FullPage>
        <LoadingState label={t('auth.checkingSession')} />
      </FullPage>
    )
  }
  if (state.status === 'error') {
    return (
      <FullPage>
        <ErrorState
          title={t('auth.sessionError.title')}
          description={t('auth.sessionError.description')}
          onRetry={state.retry}
        />
      </FullPage>
    )
  }
  if (state.status === 'signedOut') {
    const from = `${location.pathname}${location.search}`
    return <Navigate to="/login" replace state={{ from }} />
  }
  return children
}

/** `/` and anything that only needs "go home": the signed-in role's home, or /login. */
export function HomeRedirect() {
  const state = useSessionState()
  if (state.status === 'signedIn') {
    return <Navigate to={ROLE_HOME[state.session.role]} replace />
  }
  return (
    <AuthGuard>
      <></>
    </AuthGuard>
  )
}
