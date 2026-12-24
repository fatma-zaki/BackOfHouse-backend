import { useQuery } from '@tanstack/react-query'
import { useSession } from '@/app/providers/session'
import { claimsImportsKeys } from '@/features/claims-imports/query-keys'
import { listingsKeys } from '@/features/listings/query-keys'
import { moderationKeys } from '@/features/moderation/query-keys'
import { supportKeys } from '@/features/support/query-keys'
import { verificationKeys } from '@/features/verification/query-keys'
import type { AdminSchema } from '@/lib/admin-api'
import { adminApi } from '@/lib/api-client'

/** The sidebar items that show how much is waiting for staff. */
export type NavCountKey =
  | 'listings'
  | 'verification'
  | 'claims'
  | 'moderation'
  | 'support'

type NavCountSource = {
  /** Under the feature's root key, so the page's own invalidations refresh it too. */
  queryKey: readonly unknown[]
  permission: string
  fetch: () => Promise<number>
}

/** The total of one filtered list, read from its page meta (one row fetched). */
async function total(path: string, params: Record<string, string>) {
  const { data } = await adminApi.get<{ meta: AdminSchema<'PageMeta'> }>(
    path,
    { params: { ...params, page_size: 1 } },
  )
  return data.meta.total
}

/** The same numbers as the "waiting" tab on each page. */
const SOURCES: Record<NavCountKey, NavCountSource> = {
  listings: {
    queryKey: [...listingsKeys.all, 'navCount'],
    permission: 'opportunities.view',
    fetch: () => total('/opportunities', { status: 'IN_REVIEW' }),
  },
  verification: {
    queryKey: [...verificationKeys.all, 'navCount'],
    permission: 'verification.view',
    fetch: () => total('/verification-requests', { status: 'PENDING' }),
  },
  claims: {
    queryKey: [...claimsImportsKeys.all, 'navCount'],
    permission: 'claims.view',
    fetch: () => total('/claims', { status: 'OPEN' }),
  },
  moderation: {
    queryKey: [...moderationKeys.all, 'navCount'],
    permission: 'moderation.view',
    fetch: () => total('/moderation/cases', { status: 'OPEN' }),
  },
  support: {
    queryKey: [...supportKeys.all, 'navCount'],
    permission: 'support.view',
    fetch: () => total('/support/tickets', { view: 'OPEN' }),
  },
}

const REFRESH_MS = 60_000

function useNavCount(key: NavCountKey): number | undefined {
  const { hasPermission } = useSession()
  const source = SOURCES[key]
  const { data } = useQuery({
    queryKey: source.queryKey,
    queryFn: source.fetch,
    enabled: hasPermission(source.permission),
    refetchInterval: REFRESH_MS,
  })
  return data
}

/** Live counts for the sidebar badges; undefined while loading or without access. */
export function useNavCounts(): Record<NavCountKey, number | undefined> {
  return {
    listings: useNavCount('listings'),
    verification: useNavCount('verification'),
    claims: useNavCount('claims'),
    moderation: useNavCount('moderation'),
    support: useNavCount('support'),
  }
}
