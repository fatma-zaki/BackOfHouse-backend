import { Logger, Module, OnModuleInit } from '@nestjs/common';
import { JobsModule } from '../../platform/jobs/jobs.module';
import { JobsService } from '../../platform/jobs/jobs.service';
import { ScanningModule } from '../../platform/scanning';
import { StorageModule } from '../../platform/storage';
import { AccessModule } from '../access';
import { SupportAttachmentsService } from './services/support-attachments.service';
import { SupportMacrosService } from './services/support-macros.service';
import { SupportService } from './services/support.service';

/**
 * Support (execution-plan Phase 7): tickets from members and company accounts, answered
 * by the Back of House team. Depends on access (who can be assigned), audit, and the
 * storage and scanning ports (attachments). New, assigned, overdue and rated tickets reach
 * the admin bell, and replies reach the requester, through outbox events.
 */
@Module({
  imports: [AccessModule, JobsModule, StorageModule, ScanningModule],
  providers: [SupportService, SupportAttachmentsService, SupportMacrosService],
  exports: [SupportService, SupportAttachmentsService, SupportMacrosService],
})
export class SupportModule implements OnModuleInit {
  private readonly logger = new Logger(SupportModule.name);

  constructor(
    private readonly jobs: JobsService,
    private readonly support: SupportService,
    private readonly attachments: SupportAttachmentsService,
  ) {}

  onModuleInit(): void {
    this.jobs.defineCron('support.sla', '*/10 * * * *', async () => {
      const overdue = await this.support.alertOverdue();
      if (overdue > 0) this.logger.log({ overdue }, 'Announced tickets past their first-reply deadline');
    });
    this.jobs.defineCron('support.attachments.purge', '15 3 * * *', async () => {
      const purged = await this.attachments.purgePending();
      if (purged > 0) this.logger.log({ purged }, 'Removed support files that were never sent');
    });
  }
}
