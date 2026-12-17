import { Logger, Module, OnModuleInit } from '@nestjs/common';
import { JobsModule } from '../../platform/jobs/jobs.module';
import { JobsService } from '../../platform/jobs/jobs.service';
import { ScanningModule } from '../../platform/scanning';
import { StorageModule } from '../../platform/storage';
import { CompaniesModule } from '../companies';
import { EventsModule } from '../events';
import { IdentityModule } from '../identity';
import { ImportsService } from './services/imports.service';

/**
 * Imports (execution-plan Phase 7): CSV files of companies, events, member accounts or
 * event attendance. Rows are written by the owning modules, so their rules apply; this
 * module only reads, checks and schedules. `imports.process` writes confirmed imports in
 * chunks every minute; `imports.uploads.purge` removes files never used.
 */
@Module({
  imports: [JobsModule, StorageModule, ScanningModule, CompaniesModule, EventsModule, IdentityModule],
  providers: [ImportsService],
  exports: [ImportsService],
})
export class ImportsModule implements OnModuleInit {
  private readonly logger = new Logger(ImportsModule.name);

  constructor(
    private readonly jobs: JobsService,
    private readonly imports: ImportsService,
  ) {}

  onModuleInit(): void {
    this.jobs.defineCron('imports.process', '* * * * *', async () => {
      const written = await this.imports.processDue();
      if (written > 0) this.logger.log({ written }, 'Wrote imported rows');
    });
    this.jobs.defineCron('imports.uploads.purge', '25 3 * * *', async () => {
      const purged = await this.imports.purgeUploads();
      if (purged > 0) this.logger.log({ purged }, 'Removed import files never used');
    });
  }
}
