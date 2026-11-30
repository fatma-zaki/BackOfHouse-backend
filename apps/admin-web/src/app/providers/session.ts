import { createContext, useContext } from 'react'
import type { AdminMe } from '@/features/auth/api/auth.api'
import type {
  Access,
  Permission,
  Role,
  SessionUser,
} from '@/features/auth/lib/roles'

export type SessionContextValue = {
  role: Role
  user: SessionUser
  me: AdminMe
  /** UI matrix check (hides screens and buttons). The API enforces permissions itself. */
  can: (permission: Permission, level?: Access) => boolean
  /** A permission key from the API, e.g. `broadcasts.manage`. */
  hasPermission: (key: string) => boolean
  signOut: () => Promise<void>
}

export type SessionState =
  | { status: 'loading' }
  | { status: 'error'; retry: () => void }
  | { status: 'signedOut' }
  | { status: 'signedIn'; session: SessionContextValue }

export const SessionContext = createContext<SessionState | null>(null)

/** The raw session state, for the route guard and the sign-in page. */
export function useSessionState(): SessionState {
  const ctx = useContext(SessionContext)
  if (!ctx) {
    throw new Error('useSessionState must be used inside <SessionProvider>')
  }
  return ctx
}

/** The signed-in session. Only for screens behind <AuthGuard>. */
export function useSession(): SessionContextValue {
  const state = useSessionState()
  if (state.status !== 'signedIn') {
    throw new Error('useSession must be used behind <AuthGuard>')
  }
  return state.session
}
