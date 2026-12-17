import { Module } from '@nestjs/common';
import { ConfigModule } from './config/config.module';
import { ObservabilityModule } from './platform/observability/observability.module';
import { DatabaseModule } from './platform/database/database.module';
import { OutboxModule } from './platform/outbox/outbox.module';
import { WorkerRuntimeModule } from './platform/worker-runtime/worker-runtime.module';
import { ClockModule } from './platform/clock/clock.module';
import { AccessModule } from './modules/access';
import { AuditModule } from './modules/audit/audit.module';
import { IdentityModule } from './modules/identity';
import { NotificationsModule } from './modules/notifications';
import { BackofficeModule } from './modules/backoffice';
import { CompaniesModule } from './modules/companies';
import { ProfilesModule } from './modules/profiles';
import { ContentModule } from './modules/content';
import { EngagementModule } from './modules/engagement';
import { EventsModule } from './modules/events';
import { OpportunitiesModule } from './modules/opportunities';
import { SupportModule } from './modules/support';
import { BroadcastsModule } from './modules/broadcasts';
import { ImportsModule } from './modules/imports';

/**
 * The `worker` process (ADR-022): outbox dispatcher and scheduled jobs, no HTTP.
 * Domain modules that consume events (@OnDomainEvent) are imported here as
 * they are built.
 */
@Module({
  imports: [
    ConfigModule,
    ClockModule,
    ObservabilityModule,
    DatabaseModule,
    OutboxModule,
    AuditModule,
    WorkerRuntimeModule,
    // Domain modules that declare scheduled jobs (JobsService.defineCron) or consume events.
    AccessModule,
    IdentityModule,
    NotificationsModule,
    BackofficeModule,
    // Owning modules carry out moderation removals (@OnDomainEvent).
    CompaniesModule,
    ProfilesModule,
    // Publishes scheduled articles (article.publish).
    ContentModule,
    OpportunitiesModule,
    EngagementModule,
    EventsModule,
    // Support deadlines and file purge (support.sla, support.attachments.purge).
    SupportModule,
    // Sends due broadcasts (broadcasts.dispatch).
    BroadcastsModule,
    // Writes confirmed imports (imports.process) and purges unused files.
    ImportsModule,
  ],
})
export class WorkerModule {}
