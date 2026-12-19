import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import type { AdminSchema } from '@/lib/admin-api'
import { adminApi } from '@/lib/api-client'

export type SearchResults = {
  users: AdminSchema<'UserAdminRow'>[]
  companies: AdminSchema<'CompanySummary'>[]
  opportunities: AdminSchema<'OpportunityAdmin'>[]
}

const EMPTY: SearchResults = { users: [], companies: [], opportunities: [] }

/** `GET /search`: members, companies and listings the caller's role can open (5 each). */
export async function searchAdmin(q: string): Promise<SearchResults> {
  const { data } = await adminApi.get<{ data: Partial<SearchResults> }>('/search', { params: { q } })
  return { users: data.data.users ?? [], companies: data.data.companies ?? [], opportunities: data.data.opportunities ?? [] }
}

/** Searches after a short pause in typing, from 2 characters. */
export function useAdminSearch(query: string) {
  const q = query.trim()
  const [debounced, setDebounced] = useState(q)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(q), 250)
    return () => clearTimeout(timer)
  }, [q])
  const result = useQuery({
    queryKey: ['search', debounced],
    queryFn: () => searchAdmin(debounced),
    enabled: debounced.length >= 2,
    staleTime: 30_000,
  })
  return { data: debounced.length >= 2 ? (result.data ?? EMPTY) : EMPTY, isFetching: result.isFetching || debounced !== q }
}
