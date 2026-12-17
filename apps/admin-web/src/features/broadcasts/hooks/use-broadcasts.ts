import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import {
  estimateReach,
  getCities,
  listBroadcasts,
} from '@/features/broadcasts/api/broadcasts-api'
import { broadcastsKeys } from '@/features/broadcasts/query-keys'
import type { AudienceRules } from '@/features/broadcasts/types/broadcasts.types'

const REFRESH_MS = 30_000
const ESTIMATE_DEBOUNCE_MS = 400

export function useBroadcasts() {
  return useQuery({
    queryKey: broadcastsKeys.list(),
    queryFn: listBroadcasts,
    refetchInterval: REFRESH_MS,
  })
}

export function useCities(enabled: boolean) {
  return useQuery({
    queryKey: broadcastsKeys.cities(),
    queryFn: getCities,
    enabled,
    staleTime: 10 * 60_000,
  })
}

/** Reach for the rules being edited, re-counted shortly after the last change. */
export function useReachEstimate(
  audience: AudienceRules,
  marketing: boolean,
  enabled: boolean,
) {
  const body = { audience, marketing }
  const serialized = JSON.stringify(body)
  const [debounced, setDebounced] = useState(serialized)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(serialized), ESTIMATE_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [serialized])

  return useQuery({
    queryKey: broadcastsKeys.estimate(debounced),
    queryFn: () => estimateReach(JSON.parse(debounced) as typeof body),
    enabled,
    placeholderData: keepPreviousData,
  })
}
