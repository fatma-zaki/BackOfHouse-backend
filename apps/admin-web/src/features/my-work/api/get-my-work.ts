import type {
  ApiAnalystHome,
  ApiEditorDesk,
  ApiReviewerHome,
  ApiSupportHome,
  QueueKind,
  SupportHomeView,
} from '@/features/my-work/types/my-work.types'
import { adminApi } from '@/lib/api-client'

/** `GET /my-work/reviewer` (opportunities.review): one queue across listings, verification, reports and claims. */
export async function getReviewerHome(kind: QueueKind): Promise<ApiReviewerHome> {
  const { data } = await adminApi.get<{ data: ApiReviewerHome }>('/my-work/reviewer', { params: { kind } })
  return data.data
}

/** `GET /my-work/editor` (news.manage). */
export async function getEditorDesk(): Promise<ApiEditorDesk> {
  const { data } = await adminApi.get<{ data: ApiEditorDesk }>('/my-work/editor')
  return data.data
}

/** `GET /my-work/support` (support.reply). */
export async function getSupportHome(view: SupportHomeView): Promise<ApiSupportHome> {
  const { data } = await adminApi.get<{ data: ApiSupportHome }>('/my-work/support', { params: { view } })
  return data.data
}

/** `GET /my-work/analyst` (analytics.view): the last 30 days. */
export async function getAnalystHome(): Promise<ApiAnalystHome> {
  const { data } = await adminApi.get<{ data: ApiAnalystHome }>('/my-work/analyst')
  return data.data
}
