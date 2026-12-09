import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../platform/database';

/** contracts/admin `TicketDetail.related` and `requester_summary`. */
export interface SupportContextView {
  summary: { points: number; events_attended: number; past_tickets: number };
  related: { type: 'EVENT' | 'TICKET'; id: string; title: string; subtitle: string }[];
}

const RELATED_EVENTS = 3;
const RELATED_TICKETS = 3;

/**
 * The requester's context next to a support ticket: points balance, events attended, earlier
 * tickets, and the latest of those as related records. Spans engagement, events and support,
 * so it lives in the back office read models.
 */
@Injectable()
export class SupportContextService {
  constructor(private readonly prisma: PrismaService) {}

  async of(requesterUserId: string, ticketId: string): Promise<SupportContextView> {
    const others = { requesterUserId, id: { not: ticketId } };
    const [balance, attended, pastTickets, registrations, tickets] = await Promise.all([
      this.prisma.pointBalance.findUnique({ where: { userId: requesterUserId }, select: { balance: true } }),
      this.prisma.eventRegistration.count({
        where: { userId: requesterUserId, attendanceVerifiedAt: { not: null } },
      }),
      this.prisma.supportTicket.count({ where: others }),
      this.prisma.eventRegistration.findMany({
        where: { userId: requesterUserId },
        include: { event: { select: { id: true, titleEn: true } } },
        orderBy: [{ registeredAt: 'desc' }, { id: 'desc' }],
        take: RELATED_EVENTS,
      }),
      this.prisma.supportTicket.findMany({
        where: others,
        select: { id: true, number: true, subject: true, status: true },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: RELATED_TICKETS,
      }),
    ]);
    return {
      summary: { points: balance?.balance ?? 0, events_attended: attended, past_tickets: pastTickets },
      related: [
        ...registrations.map((r) => ({
          type: 'EVENT' as const,
          id: r.event.id,
          title: r.event.titleEn,
          // REGISTERED, CANCELLED…; ATTENDED once attendance is verified, with the points it earned.
          subtitle: r.attendanceVerifiedAt ? `ATTENDED · ${r.pointsAwarded} points` : r.status,
        })),
        ...tickets.map((t) => ({
          type: 'TICKET' as const,
          id: t.id,
          title: `#${t.number} ${t.subject}`,
          subtitle: t.status,
        })),
      ],
    };
  }
}
