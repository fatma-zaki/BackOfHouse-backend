import { keepPreviousData, useQuery } from '@tanstack/react-query'
import {
  getAnalystHome,
  getEditorDesk,
  getReviewerHome,
  getSupportHome,
} from '@/features/my-work/api/get-my-work'
import { myWorkKeys } from '@/features/my-work/query-keys'
import type { QueueKind, SupportHomeView } from '@/features/my-work/types/my-work.types'

const REFRESH_MS = 60_000

export function useMyQueue(kind: QueueKind) {
  return useQuery({
    queryKey: myWorkKeys.myQueue(kind),
    queryFn: () => getReviewerHome(kind),
    placeholderData: keepPreviousData,
    refetchInterval: REFRESH_MS,
  })
}

export function useMyDesk() {
  return useQuery({ queryKey: myWorkKeys.myDesk(), queryFn: getEditorDesk })
}

export function useMyTickets(view: SupportHomeView) {
  return useQuery({
    queryKey: myWorkKeys.myTickets(view),
    queryFn: () => getSupportHome(view),
    placeholderData: keepPreviousData,
    refetchInterval: REFRESH_MS,
  })
}

export function useAnalystHome() {
  return useQuery({ queryKey: myWorkKeys.analystHome(), queryFn: getAnalystHome })
}
