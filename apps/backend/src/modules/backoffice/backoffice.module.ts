import { Logger, Module, OnModuleInit } from '@nestjs/common';
import { JobsModule } from '../../platform/jobs/jobs.module';
import { JobsService } from '../../platform/jobs/jobs.service';
import { StorageModule } from '../../platform/storage';
import { AccessModule } from '../access';
import { CompaniesModule } from '../companies';
import { ContentModule } from '../content';
import { IdentityModule } from '../identity';
import { VerificationModule } from '../verification';
import { BulkUserActionsHandler } from './handlers/bulk-user-actions.handler';
import { ExportEventsHandler } from './handlers/export-events.handler';
import { ExportDatasetsService } from './services/export-datasets.service';
import { ExportsService } from './services/exports.service';
import { DataRequestsService } from './services/data-requests.service';
import { AuditLogService } from './services/audit-log.service';
import { DashboardsService } from './services/dashboards.service';
import { SupportContextService } from './services/support-context.service';
import { ArticleChecksService } from './services/article-checks.service';
import { NotesService } from './services/notes.service';
import { AnalyticsService } from './services/analytics.service';
import { ReportsService } from './services/reports.service';
import { UsersAdminService } from './services/users-admin.service';

/**
 * Back office (module-dependency-map.md `admin`): staff read models and records that span
 * modules, such as the users table and internal notes. A leaf: business modules never
 * import it.
 */
@Module({
  imports: [
    AccessModule,
    IdentityModule,
    CompaniesModule,
    VerificationModule,
    ContentModule,
    JobsModule,
    StorageModule,
  ],
  providers: [
    UsersAdminService,
    NotesService,
    ArticleChecksService,
    AuditLogService,
    SupportContextService,
    DashboardsService,
    AnalyticsService,
    ReportsService,
    ExportDatasetsService,
    ExportsService,
    DataRequestsService,
    BulkUserActionsHandler,
    ExportEventsHandler,
  ],
  exports: [
    UsersAdminService,
    NotesService,
    ArticleChecksService,
    AuditLogService,
    SupportContextService,
    DashboardsService,
    AnalyticsService,
    ReportsService,
    ExportsService,
    DataRequestsService,
  ],
})
export class BackofficeModule implements OnModuleInit {
  private readonly logger = new Logger(BackofficeModule.name);

  constructor(
    private readonly jobs: JobsService,
    private readonly exports: ExportsService,
    private readonly dataRequests: DataRequestsService,
  ) {}

  onModuleInit(): void {
    // Exports (docs/admin 06): build queued files, queue scheduled runs, remove files past 24 h.
    this.jobs.defineCron('exports.process', '* * * * *', async () => {
      const built = await this.exports.processDue();
      if (built > 0) this.logger.log({ built }, 'Built exports');
    });
    this.jobs.defineCron('exports.schedule', '* * * * *', async () => {
      const queued = await this.exports.runSchedules();
      if (queued > 0) this.logger.log({ queued }, 'Queued scheduled exports');
    });
    // Data subject requests (PDPL): answered within minutes; download files removed after 7 days.
    this.jobs.defineCron('data-requests.process', '* * * * *', async () => {
      const done = await this.dataRequests.processDue();
      if (done > 0) this.logger.log({ done }, 'Answered data requests');
    });
    this.jobs.defineCron('data-requests.purge', '35 3 * * *', async () => {
      const purged = await this.dataRequests.purgeDownloads();
      if (purged > 0) this.logger.log({ purged }, 'Removed expired data request files');
    });
    this.jobs.defineCron('exports.expire', '*/15 * * * *', async () => {
      const expired = await this.exports.expireDue();
      if (expired > 0) this.logger.log({ expired }, 'Removed expired export files');
    });
  }
}
