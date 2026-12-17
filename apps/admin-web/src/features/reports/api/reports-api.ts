import { format } from 'date-fns'
import type {
  CatalogItem,
  DataExport,
  ExportRequest,
  ReportsDateRange,
  ReportsDateRangeKey,
  ScheduledExport,
  ScheduledExportInput,
} from '@/features/reports/types/reports.types'
import { adminApi } from '@/lib/api-client'

export function toReportsDateRangeKey(range: ReportsDateRange): ReportsDateRangeKey {
  return { from: format(range.from, 'yyyy-MM-dd'), to: format(range.to, 'yyyy-MM-dd') }
}

/** `GET /reports/catalog` (exports.create): datasets with rows in the range; personal columns locked by role. */
export async function getCatalog(range: ReportsDateRangeKey): Promise<CatalogItem[]> {
  const { data } = await adminApi.get<{ data: CatalogItem[] }>('/reports/catalog', { params: range })
  return data.data
}

/** `GET /exports`: the latest exports, everyone's. */
export async function listExports(): Promise<DataExport[]> {
  const { data } = await adminApi.get<{ data: DataExport[] }>('/exports', { params: { page_size: 15 } })
  return data.data
}

/** `POST /exports`: queued; built within a minute or two. */
export async function createExport(request: ExportRequest): Promise<DataExport> {
  const { data } = await adminApi.post<{ data: DataExport }>('/exports', request)
  return data.data
}

/** `GET /exports/{id}/download`: a signed link valid 5 minutes (audited). */
export async function getExportDownload(id: string): Promise<{ url: string; fileName: string }> {
  const { data } = await adminApi.get<{ data: { url: string; file_name: string } }>(`/exports/${id}/download`)
  return { url: data.data.url, fileName: data.data.file_name }
}

export async function listScheduled(): Promise<ScheduledExport[]> {
  const { data } = await adminApi.get<{ data: ScheduledExport[] }>('/scheduled-exports')
  return data.data
}

export async function createScheduled(input: ScheduledExportInput): Promise<ScheduledExport> {
  const { data } = await adminApi.post<{ data: ScheduledExport }>('/scheduled-exports', input)
  return data.data
}

export async function setScheduledEnabled(id: string, enabled: boolean): Promise<ScheduledExport> {
  const { data } = await adminApi.patch<{ data: ScheduledExport }>(`/scheduled-exports/${id}`, { enabled })
  return data.data
}

export async function deleteScheduled(id: string): Promise<void> {
  await adminApi.delete(`/scheduled-exports/${id}`)
}
