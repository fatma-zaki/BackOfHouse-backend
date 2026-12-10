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
