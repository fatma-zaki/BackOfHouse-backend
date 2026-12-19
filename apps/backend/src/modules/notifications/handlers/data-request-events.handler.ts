import { Inject, Injectable, Logger } from '@nestjs/common';
import { z } from 'zod';
import { DomainEvent, OnDomainEvent } from '../../../platform/outbox';
import { MembersService } from '../../identity';
import { ChannelNotConfiguredError } from '../infrastructure/channel-errors';
import { EMAIL_SENDER, EmailSender } from '../infrastructure/email-sender';

const ready = z.object({ data_request_id: z.string().uuid(), user_id: z.string().uuid(), url: z.string() });

/** PDPL data requests: the member gets the link to their data by email, in their language. */
@Injectable()
export class DataRequestEventsHandler {
  private readonly logger = new Logger(DataRequestEventsHandler.name);

  constructor(
    private readonly members: MembersService,
    @Inject(EMAIL_SENDER) private readonly email: EmailSender,
  ) {}

  @OnDomainEvent('data_request.download_ready')
  async downloadReady(event: DomainEvent): Promise<void> {
    const data = ready.parse(event.payload);
    const member = await this.members.contact(data.user_id);
    if (!member) return;
    const arabic = member.locale === 'ar';
    try {
      await this.email.send({
        to: member.email,
        locale: member.locale,
        subject: arabic ? 'نسخة من بياناتك في Back of House' : 'Your Back of House data',
        text: arabic
          ? `مرحبًا ${member.fullName}،\n\nنسخة بياناتك جاهزة. نزّلها خلال 7 أيام من هذا الرابط:\n${data.url}\n\nإذا لم تطلبها، تواصل مع الدعم.\n\nفريق Back of House`
          : `Hello ${member.fullName},\n\nThe copy of your data is ready. Download it within 7 days:\n${data.url}\n\nIf you did not ask for it, contact support.\n\nThe Back of House team`,
      });
    } catch (error) {
      if (!(error instanceof ChannelNotConfiguredError)) throw error;
      this.logger.warn({ alert: 'notifications.channel.not_configured' }, 'Data request email not sent');
    }
  }
}
