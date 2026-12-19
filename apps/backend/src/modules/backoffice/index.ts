// Public API of the backoffice module (nest-module-map.md §2.1 rule 1). Only surfaces and
// the worker import it.
export { BackofficeModule } from './backoffice.module';
export {
  UsersAdminService,
  BULK_USER_ACTION_EVENT,
  type UserAdminDetailView,
  type UserAdminRowView,
} from './services/users-admin.service';
export { NotesService, type NoteView } from './services/notes.service';
export { ArticleChecksService } from './services/article-checks.service';
export { AuditLogService, type AuditEntryView } from './services/audit-log.service';
export { AUDIT_CATEGORIES, auditCategoryOf, type AuditCategory } from './domain/audit-categories';
export { SupportContextService, type SupportContextView } from './services/support-context.service';
export {
  DashboardsService,
  QUEUE_KINDS,
  type BreakdownView,
  type KpiView,
  type QueueItemView,
  type SeriesView,
} from './services/dashboards.service';
export {
  AnalyticsService,
  ANALYTICS_TABS,
  BREAKDOWN_KEYS,
  SERIES_KEYS,
  type AnalyticsTab,
  type TopOpportunityStat,
} from './services/analytics.service';
export { ReportsService, type CatalogItemView, type SavedReportView } from './services/reports.service';
export {
  EXPORT_FORMATS,
  REPORT_DATASETS,
  REPORT_DEFINITIONS,
  exportRequestSchema,
  reportDefinition,
  resolveColumns,
  type ExportFormat,
  type ExportRequestInput,
  type ReportDataset,
} from './domain/report-datasets';
export type { Period } from './domain/metrics';
export {
  ExportsService,
  EXPORT_TTL_MS,
  type ExportView,
  type ScheduledExportView,
} from './services/exports.service';
export { DATASET_FILTERS, MAX_EXPORT_ROWS } from './services/export-datasets.service';
export { EXPORT_FREQUENCIES, type ExportFrequency, type ExportSchedule } from './domain/export-schedule';
export { DataRequestsService, DATA_REQUEST_TYPES, type DataRequestView } from './services/data-requests.service';
