import type {
  ImportEventOption,
  ImportJob,
  ImportKind,
  ImportUpload,
} from '@/features/claims-imports/types/claims-imports.types'
import type { AdminSchema } from '@/lib/admin-api'
import { adminApi } from '@/lib/api-client'

/** `GET /imports` (imports.run): newest first; each job lists its first errors only. */
export async function listImports(): Promise<ImportJob[]> {
  const { data } = await adminApi.get<{ data: ImportJob[] }>('/imports', {
    params: { page_size: 10 },
  })
  return data.data
}

/** `GET /imports/{id}`: every error and the error report link. */
export async function getImport(id: string): Promise<ImportJob> {
  const { data } = await adminApi.get<{ data: ImportJob }>(`/imports/${id}`)
  return data.data
}

/** `POST /imports/uploads`: scanned and read; used by `startImport` within a day. */
export async function uploadImportFile(file: File): Promise<ImportUpload> {
  const form = new FormData()
  form.append('file', file)
  const { data } = await adminApi.post<{ data: ImportUpload }>('/imports/uploads', form)
  return data.data
}

/** `POST /imports`: checks every row and builds the preview; nothing is saved yet. */
export async function startImport(body: {
  kind: ImportKind
  uploadId: string
  eventId: string | null
}): Promise<ImportJob> {
  const { data } = await adminApi.post<{ data: ImportJob }>('/imports', {
    kind: body.kind,
    upload_id: body.uploadId,
    ...(body.eventId ? { event_id: body.eventId } : {}),
  })
  return data.data
}

/** `POST /imports/{id}/confirm`: rows are written from the next minute. */
export async function confirmImport(id: string): Promise<ImportJob> {
  const { data } = await adminApi.post<{ data: ImportJob }>(`/imports/${id}/confirm`)
  return data.data
}

/** `GET /imports/templates/{kind}`: a CSV data link and its file name. */
export async function getImportTemplate(
  kind: ImportKind,
): Promise<{ url: string; fileName: string }> {
  const { data } = await adminApi.get<{ data: { url: string; file_name: string } }>(
    `/imports/templates/${kind.toLowerCase()}`,
  )
  return { url: data.data.url, fileName: data.data.file_name }
}

/** Published and past events, newest first, for attendance imports (`events.view`). */
export async function getImportEvents(): Promise<ImportEventOption[]> {
  const { data } = await adminApi.get<{ data: AdminSchema<'EventAdmin'>[] }>('/events', {
    params: { page_size: 100, sort: '-starts_at' },
  })
  return data.data
    .filter((event) => event.status !== 'DRAFT' && event.status !== 'CANCELLED')
    .map((event) => ({
      id: event.id,
      title: event.title || event.id,
      startsAt: event.starts_at,
    }))
}

/** Saves a `data:` or signed link as a file. */
export function downloadUrl(url: string, fileName: string): void {
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.click()
}
