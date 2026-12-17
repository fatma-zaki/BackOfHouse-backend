import type { AdminSchema } from '@/lib/admin-api'

export type ReportsDateRange = { from: Date; to: Date }
export type ReportsDateRangeKey = { from: string; to: string }

export type CatalogItem = AdminSchema<'ReportCatalogItem'>
export type Dataset = CatalogItem['dataset']
export type ExportRequest = AdminSchema<'ExportRequest'>
export type ExportFormat = ExportRequest['format']
export type DataExport = AdminSchema<'Export'>
export type ScheduledExport = AdminSchema<'ScheduledExport'>
export type ScheduledExportInput = AdminSchema<'ScheduledExportInput'>
export type ScheduleFrequency = AdminSchema<'ExportScheduleInput'>['frequency']

/** Formats files can be made in today (the overview PDF is not available yet). */
export const TABLE_FORMATS: readonly ExportFormat[] = ['CSV', 'XLSX']

export type RecentExportTone = 'info' | 'danger' | 'success'
