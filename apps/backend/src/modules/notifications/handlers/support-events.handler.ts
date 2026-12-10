import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { DomainEvent, OnDomainEvent } from '../../../platform/outbox';
import { NotificationsService } from '../services/notifications.service';
import { StaffBellService } from '../services/staff-bell.service';

const opened = z.object({ ticket_id: z.string().uuid(), number: z.number().int() });
const assigned = opened.extend({ assignee_staff_id: z.string().uuid() });
const overdue = opened.extend({ assignee_staff_id: z.string().uuid().nullable() });
const rated = opened.extend({ rating: z.enum(['GOOD', 'BAD']), assignee_staff_id: z.string().uuid().nullable() });
const toRequester = opened.extend({ requester_user_id: z.string().uuid() });

/**
 * Support notifications. The admin bell (docs/admin 06): new tickets for the team,
 * assignments for the assignee, missed first-reply deadlines, poor ratings. The requester
 * (contracts/app category SUPPORT): public replies and solved tickets.
 */
@Injectable()
export class SupportEventsHandler {
  constructor(
    private readonly bell: StaffBellService,
    private readonly notifications: NotificationsService,
  ) {}

  @OnDomainEvent('support.ticket_opened')
  async opened(event: DomainEvent): Promise<void> {
    const data = opened.parse(event.payload);
    await this.bell.notifyStaff(event, {
      type: 'staff.ticket_opened',
      payload: { ticket_id: data.ticket_id, number: String(data.number) },
    });
  }

  @OnDomainEvent('support.ticket_assigned')
  async assigned(event: DomainEvent): Promise<void> {
    const data = assigned.parse(event.payload);
    await this.bell.notifyStaffMember(event, data.assignee_staff_id, {
      type: 'staff.ticket_assigned',
      payload: { ticket_id: data.ticket_id, number: String(data.number) },
    });
  }

  @OnDomainEvent('support.ticket_overdue')
  async overdue(event: DomainEvent): Promise<void> {
    const data = overdue.parse(event.payload);
    const spec = { type: 'staff.ticket_overdue', payload: { ticket_id: data.ticket_id, number: String(data.number) } };
    const sent = data.assignee_staff_id ? await this.bell.notifyStaffMember(event, data.assignee_staff_id, spec) : 0;
    // Nobody owns it (or the assignee lost access): the whole team sees it.
    if (sent === 0) await this.bell.notifyStaff(event, spec);
  }

  @OnDomainEvent('support.ticket_rated')
  async rated(event: DomainEvent): Promise<void> {
    const data = rated.parse(event.payload);
    if (data.rating !== 'BAD' || !data.assignee_staff_id) return;
    await this.bell.notifyStaffMember(event, data.assignee_staff_id, {
      type: 'staff.ticket_rated_bad',
      payload: { ticket_id: data.ticket_id, number: String(data.number) },
    });
  }

  @OnDomainEvent('support.ticket_replied')
  async replied(event: DomainEvent): Promise<void> {
    await this.notifyRequester(event, 'support.replied');
  }

  @OnDomainEvent('support.ticket_solved')
  async solved(event: DomainEvent): Promise<void> {
    await this.notifyRequester(event, 'support.solved');
  }

  private async notifyRequester(event: DomainEvent, type: string): Promise<void> {
    const data = toRequester.parse(event.payload);
    await this.notifications.notify(event, {
      type,
      recipientUserIds: [data.requester_user_id],
      payload: { number: data.number },
      target: { type: 'SUPPORT_TICKET', id: data.ticket_id },
    });
  }
}
