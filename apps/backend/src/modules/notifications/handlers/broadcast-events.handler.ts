import { Inject, Injectable, Logger } from '@nestjs/common';
import { z } from 'zod';
import { PrismaService } from '../../../platform/database';
import { DomainEvent, OnDomainEvent } from '../../../platform/outbox';
import { BROADCAST_TYPES, NotificationChannel } from '../domain/catalog';
import { ChannelNotConfiguredError } from '../infrastructure/channel-errors';
import { EMAIL_SENDER, EmailSender } from '../infrastructure/email-sender';
import { NotificationsService } from '../services/notifications.service';
import { StaffBellService } from '../services/staff-bell.service';

const message = z.object({
  broadcast_id: z.string().uuid(),
  title__en: z.string(),
  title__ar: z.string(),
  body__en: z.string(),
  body__ar: z.string(),
  channels: z.array(z.enum(['PUSH', 'EMAIL', 'IN_APP'])),
});
const batch = message.extend({
  notification_type: z.enum(BROADCAST_TYPES),
  recipient_user_ids: z.array(z.string().uuid()),
});
const test = message.extend({ staff_id: z.string().uuid() });

/**
 * Broadcasts (contracts/admin /broadcasts). A batch becomes one notification per member, on
 * the broadcast's channels only; without IN_APP the row stays out of the member's feed
 * (`in_app: 0`). Push waits for quiet hours like any other notification.
 */
@Injectable()
export class BroadcastEventsHandler {
  private readonly logger = new Logger(BroadcastEventsHandler.name);

  constructor(
    private readonly notifications: NotificationsService,
    private readonly bell: StaffBellService,
    private readonly prisma: PrismaService,
    @Inject(EMAIL_SENDER) private readonly email: EmailSender,
  ) {}

  @OnDomainEvent('broadcast.batch')
  async batch(event: DomainEvent): Promise<void> {
    const data = batch.parse(event.payload);
    await this.notifications.notify(event, {
      type: data.notification_type,
      recipientUserIds: data.recipient_user_ids,
      payload: { ...text(data), in_app: data.channels.includes('IN_APP') ? 1 : 0 },
      channels: data.channels.filter((c): c is NotificationChannel => c !== 'IN_APP'),
      target: { type: 'BROADCAST', id: data.broadcast_id },
    });
  }

  /** The author's own preview: the admin bell, and their work email when the broadcast uses email. */
  @OnDomainEvent('broadcast.test_requested')
  async test(event: DomainEvent): Promise<void> {
    const data = test.parse(event.payload);
    await this.bell.notifyStaffMember(event, data.staff_id, { type: 'staff.broadcast_test', payload: text(data) });
    if (!data.channels.includes('EMAIL')) return;
    const staff = await this.prisma.staffAccount.findUnique({
      where: { id: data.staff_id },
      select: { email: true, name: true },
    });
    if (!staff) return;
    try {
      await this.email.send({
        to: staff.email,
        locale: 'en',
        subject: `[Test] ${data.title__en}`,
        text:
          `Hello ${staff.name},\n\n${data.body__en}\n\nThe Back of House team\n\n— — —\n\n` +
          `${data.title__ar}\n\n${data.body__ar}`,
      });
    } catch (error) {
      // A test is best effort: the bell item is already there.
      if (!(error instanceof ChannelNotConfiguredError)) throw error;
      this.logger.warn({ alert: 'notifications.channel.not_configured' }, 'Broadcast test email not sent');
    }
  }
}

function text(data: z.infer<typeof message>): Record<string, string> {
  return {
    broadcast_id: data.broadcast_id,
    title__en: data.title__en,
    title__ar: data.title__ar,
    body__en: data.body__en,
    body__ar: data.body__ar,
  };
}
