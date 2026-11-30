import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, type ReactNode } from 'react'
import { getMe, logout } from '@/features/auth/api/auth.api'
import {
  API_ROLE,
  can as roleCan,
  initialsOf,
  type Access,
  type Permission,
} from '@/features/auth/lib/roles'
import { authQueryKeys } from '@/features/auth/query-keys'
import { onUnauthorized } from '@/lib/api-client'
import {
  SessionContext,
  useSession,
  type SessionContextValue,
  type SessionState,
} from './session'

/**
 * The staff session from `GET /me`. The session itself is the httpOnly cookie the
 * API set at sign-in; nothing is stored in the browser here.
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const meQuery = useQuery({
    queryKey: authQueryKeys.me,
    queryFn: getMe,
    staleTime: 5 * 60_000,
    retry: 1,
  })

  const dropSession = useCallback(() => {
    queryClient.setQueryData(authQueryKeys.me, null)
  }, [queryClient])

  // Any API call answering 401 means the session ended (idle timeout, sign-out elsewhere).
  useEffect(() => {
    onUnauthorized(dropSession)
    return () => onUnauthorized(null)
  }, [dropSession])

  const signOut = useCallback(async () => {
    try {
      await logout()
    } finally {
      queryClient.clear()
      dropSession()
    }
  }, [queryClient, dropSession])

  const me = meQuery.data
  const { refetch } = meQuery

  const state = useMemo<SessionState>(() => {
    if (meQuery.isPending) return { status: 'loading' }
    if (meQuery.isError) return { status: 'error', retry: () => void refetch() }
    if (!me) return { status: 'signedOut' }

    const role = API_ROLE[me.role]
    const permissions = new Set(me.permissions)
    const session: SessionContextValue = {
      role,
      me,
      user: {
        id: me.id,
        name: me.name,
        email: me.email ?? '',
        initials: initialsOf(me.name),
      },
      can: (permission: Permission, level?: Access) =>
        roleCan(role, permission, level),
      hasPermission: (key) => permissions.has(key),
      signOut,
    }
    return { status: 'signedIn', session }
  }, [meQuery.isPending, meQuery.isError, me, refetch, signOut])

  return (
    <SessionContext.Provider value={state}>{children}</SessionContext.Provider>
  )
}

/** Renders children only when the signed-in role has the permission. */
export function Can({
  permission,
  level = 'full',
  children,
}: {
  permission: Permission
  level?: Access
  children: ReactNode
}) {
  return useSession().can(permission, level) ? <>{children}</> : null
}
