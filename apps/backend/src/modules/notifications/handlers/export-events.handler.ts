import { Inject, Injectable, Logger } from '@nestjs/common';
import { z } from 'zod';
import { DomainEvent, OnDomainEvent } from '../../../platform/outbox';
import { ChannelNotConfiguredError } from '../infrastructure/channel-errors';
import { EMAIL_SENDER, EmailSender } from '../infrastructure/email-sender';
import { StaffBellService } from '../services/staff-bell.service';

const ready = z.object({
  export_id: z.string().uuid(),
  staff_id: z.string().uuid(),
  name: z.string(),
  recipients: z.array(z.string()),
  link: z.string(),
});

/**
 * Exports (docs/admin 06): the requester's bell says the file is ready; a scheduled export
 * also emails its recipients a link to the admin page. The email never carries the file, so
 * only someone who can sign in to the admin (and may export) gets the data.
 */
@Injectable()
export class ExportEventsHandler {
  private readonly logger = new Logger(ExportEventsHandler.name);

  constructor(
    private readonly bell: StaffBellService,
    @Inject(EMAIL_SENDER) private readonly email: EmailSender,
  ) {}

  @OnDomainEvent('export.ready')
  async ready(event: DomainEvent): Promise<void> {
    const data = ready.parse(event.payload);
    await this.bell.notifyStaffMember(event, data.staff_id, {
      type: 'staff.export_ready',
      payload: { export_id: data.export_id, name: data.name },
    });
    for (const to of data.recipients) {
      try {
        await this.email.send({
          to,
          locale: 'en',
          subject: `Back of House export ready: ${data.name}`,
          text:
            `Your scheduled export "${data.name}" is ready.\n\n` +
            `Sign in to the Back of House admin to download it within 24 hours:\n${data.link}\n\n` +
            `— — —\n\nالتصدير المجدول «${data.name}» جاهز. سجّل الدخول إلى لوحة Back of House لتنزيله خلال 24 ساعة:\n${data.link}`,
        });
      } catch (error) {
        if (!(error instanceof ChannelNotConfiguredError)) throw error;
        this.logger.warn({ alert: 'notifications.channel.not_configured' }, 'Export email not sent');
        return;
      }
    }
  }
}
