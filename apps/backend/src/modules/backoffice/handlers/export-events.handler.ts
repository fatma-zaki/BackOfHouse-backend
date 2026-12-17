import { Injectable, Logger } from '@nestjs/common';
import { z } from 'zod';
import { DomainEvent, OnDomainEvent } from '../../../platform/outbox';
import { ExportsService } from '../services/exports.service';

const completed = z.object({ event_id: z.string().uuid() });

/** AFTER_EACH_EVENT scheduled exports run when an event completes. */
@Injectable()
export class ExportEventsHandler {
  private readonly logger = new Logger(ExportEventsHandler.name);

  constructor(private readonly exports: ExportsService) {}

  @OnDomainEvent('event.completed')
  async eventCompleted(event: DomainEvent): Promise<void> {
    const { event_id: eventId } = completed.parse(event.payload);
    const queued = await this.exports.onEventCompleted(eventId);
    if (queued > 0) this.logger.log({ eventId, queued }, 'Queued exports after an event');
  }
}
