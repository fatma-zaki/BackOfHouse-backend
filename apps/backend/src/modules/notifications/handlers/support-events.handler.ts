import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { DomainEvent, OnDomainEvent } from '../../../platform/outbox';
import { StaffBellService } from '../services/staff-bell.service';

const opened = z.object({ ticket_id: z.string().uuid(), number: z.number().int() });
const assigned = opened.extend({ assignee_staff_id: z.string().uuid() });

/** The admin bell for support (docs/admin 06): new tickets for the team, assignments for the assignee. */
@Injectable()
export class SupportEventsHandler {
  constructor(private readonly bell: StaffBellService) {}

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
}
