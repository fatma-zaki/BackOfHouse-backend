import { Logger, Module, OnModuleInit } from '@nestjs/common';
import { CLOCK, Clock } from '../../common/clock/clock';
import { AppConfig } from '../../config/app.config';
import { JobsModule } from '../../platform/jobs/jobs.module';
import { JobsService } from '../../platform/jobs/jobs.service';
import { AccessModule } from '../access';
import { IdentityModule } from '../identity';
import { SettingsModule } from '../settings';
import { AccountEventsHandler } from './handlers/account-events.handler';
import { BroadcastEventsHandler } from './handlers/broadcast-events.handler';
import { ExportEventsHandler } from './handlers/export-events.handler';
import { DataRequestEventsHandler } from './handlers/data-request-events.handler';
import { ModerationEventsHandler } from './handlers/moderation-events.handler';
import { ApplicationEventsHandler } from './handlers/application-events.handler';
import { OpportunityEventsHandler } from './handlers/opportunity-events.handler';
import { EventEventsHandler } from './handlers/event-events.handler';
import { PointsEventsHandler } from './handlers/points-events.handler';
import { SupportEventsHandler } from './handlers/support-events.handler';
import { SupplierEventsHandler } from './handlers/supplier-events.handler';
import { VerificationEventsHandler } from './handlers/verification-events.handler';
import { DevEmailSender, EMAIL_SENDER, EmailSender, NotConfiguredEmailSender } from './infrastructure/email-sender';
import { FcmPushSender } from './infrastructure/fcm-push-sender';
import { FakePushSender, NotConfiguredPushSender, PUSH_SENDER, PushSender } from './infrastructure/push-sender';
import { DeliveryService } from './services/delivery.service';
import { DevicesService } from './services/devices.service';
import { MemberFeedService } from './services/member-feed.service';
import { NotificationsService } from './services/notifications.service';
import { PreferencesService } from './services/preferences.service';
import { StaffBellService } from './services/staff-bell.service';

/** Every minute: due pushes after quiet hours, and retries. */
const DELIVER_CRON = '* * * * *';

const isLocalOrTest = (config: AppConfig) => config.app.appEnv === 'local' || config.app.appEnv === 'test';

/**
 * Notification delivery (nest-module-map.md §4.12). A leaf consumer: it listens to
 * outbox events and no business module imports it (module-dependency-map.md C-8).
 * Push goes through FCM when its service account is set; email through EMAIL_SENDER
 * until TQ-17 picks a provider. Local and test use in-memory senders; elsewhere an
 * unconfigured channel is SKIPPED with an alert log.
 */
@Module({
  imports: [JobsModule, IdentityModule, AccessModule, SettingsModule],
  providers: [
    NotificationsService,
    DeliveryService,
    DevicesService,
    PreferencesService,
    MemberFeedService,
    StaffBellService,
    AccountEventsHandler,
    VerificationEventsHandler,
    ModerationEventsHandler,
    OpportunityEventsHandler,
    ApplicationEventsHandler,
    SupplierEventsHandler,
    PointsEventsHandler,
    EventEventsHandler,
    SupportEventsHandler,
    BroadcastEventsHandler,
    ExportEventsHandler,
    DataRequestEventsHandler,
    {
      provide: PUSH_SENDER,
      inject: [AppConfig, CLOCK],
      useFactory: (config: AppConfig, clock: Clock): PushSender => {
        if (config.notifications.fcm) return new FcmPushSender(config.notifications.fcm, clock);
        return isLocalOrTest(config)
          ? new FakePushSender(config.app.appEnv === 'local')
          : new NotConfiguredPushSender();
      },
    },
    {
      provide: EMAIL_SENDER,
      inject: [AppConfig],
      useFactory: (config: AppConfig): EmailSender =>
        isLocalOrTest(config) ? new DevEmailSender(config.app.appEnv === 'local') : new NotConfiguredEmailSender(),
    },
  ],
  exports: [DevicesService, PreferencesService, DeliveryService, MemberFeedService, StaffBellService],
})
export class NotificationsModule implements OnModuleInit {
  private readonly logger = new Logger(NotificationsModule.name);

  constructor(
    private readonly jobs: JobsService,
    private readonly delivery: DeliveryService,
  ) {}

  onModuleInit(): void {
    this.jobs.defineCron('notifications.deliver', DELIVER_CRON, async () => {
      const run = await this.delivery.deliverDue();
      if (run.claimed > 0) this.logger.log(run, 'Delivered due notifications');
    });
  }
}
