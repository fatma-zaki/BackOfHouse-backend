import { Logger, Module, OnModuleInit } from '@nestjs/common';
import { JobsModule } from '../../platform/jobs/jobs.module';
import { JobsService } from '../../platform/jobs/jobs.service';
import { AudienceService } from './services/audience.service';
import { BroadcastsService } from './services/broadcasts.service';

/**
 * Broadcasts (execution-plan Phase 7): messages to members picked by audience rules.
 * Sending is the `broadcasts.dispatch` job, every minute; delivery belongs to
 * notifications, reached only through outbox events (module-dependency-map.md C-8).
 */
@Module({
  imports: [JobsModule],
  providers: [BroadcastsService, AudienceService],
  exports: [BroadcastsService],
})
export class BroadcastsModule implements OnModuleInit {
  private readonly logger = new Logger(BroadcastsModule.name);

  constructor(
    private readonly jobs: JobsService,
    private readonly broadcasts: BroadcastsService,
  ) {}

  onModuleInit(): void {
    this.jobs.defineCron('broadcasts.dispatch', '* * * * *', async () => {
      const sent = await this.broadcasts.dispatchDue();
      if (sent.broadcasts > 0) this.logger.log(sent, 'Sent due broadcasts');
    });
  }
}
