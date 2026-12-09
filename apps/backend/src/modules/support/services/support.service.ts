import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { z } from 'zod';
import { CLOCK, Clock } from '../../../common/clock/clock';
import { Actor, StaffActor, staffHas } from '../../../common/context/actor';
import { DomainError, ErrorCode, ForbiddenError, NotFoundError, ValidationFailedError } from '../../../common/errors';
import { isUuid } from '../../../common/ids/uuid-v7';
import { parseInput } from '../../../common/validation/parse-input';
import type { Prisma } from '../../../generated/prisma/client';
import { PrismaService, TransactionRunner } from '../../../platform/database';
import { OutboxWriter } from '../../../platform/outbox';
import { PermissionKey, TeamService } from '../../access';
import { AuditLogger, auditActorOf } from '../../audit';
import { addWorkingHours, FIRST_REPLY_WORKING_HOURS, SlaState, slaState } from '../domain/working-hours';
import { AttachmentView, MAX_ATTACHMENTS_PER_MESSAGE, SupportAttachmentsService } from './support-attachments.service';

export const SUPPORT_CATEGORIES = ['POINTS', 'ACCOUNT', 'VERIFICATION', 'COMPANY', 'OTHER'] as const;
export const SUPPORT_STATUSES = ['OPEN', 'WAITING_ON_MEMBER', 'SOLVED', 'CLOSED'] as const;
export const SUPPORT_VIEWS = ['OPEN', 'MINE', 'SHARED', 'WAITING', 'CLOSED'] as const;
export type SupportCategory = (typeof SUPPORT_CATEGORIES)[number];
export type SupportStatus = (typeof SUPPORT_STATUSES)[number];
export const SUPPORT_RATINGS = ['GOOD', 'BAD'] as const;
export type SupportRating = (typeof SUPPORT_RATINGS)[number];

const text = (max: number) => z.string({ error: 'is required' }).trim().min(1, 'is required').max(max);

const openSchema = z
  .object({
    subject: text(150),
    category: z.enum(SUPPORT_CATEGORIES).default('OTHER'),
    message: text(5000),
    attachment_upload_ids: z.array(z.string()).max(MAX_ATTACHMENTS_PER_MESSAGE).default([]),
  })
  .strict();

const attachmentIds = z.array(z.string()).max(MAX_ATTACHMENTS_PER_MESSAGE).default([]);

const memberReplySchema = z.object({ body: text(5000), attachment_upload_ids: attachmentIds }).strict();

const rateSchema = z
  .object({ rating: z.enum(SUPPORT_RATINGS), comment: z.string().trim().max(1000).nullable().optional() })
  .strict();

const staffReplySchema = z
  .object({
    body: text(5000),
    internal: z.boolean().default(false),
    solve: z.boolean().default(false),
    attachment_upload_ids: attachmentIds,
  })
  .strict()
  .refine((r) => !(r.internal && r.solve), { message: 'an internal note cannot solve a ticket', path: ['solve'] });

const updateSchema = z
  .object({
    assignee_id: z.string().uuid().nullable().optional(),
    status: z.enum(SUPPORT_STATUSES).optional(),
  })
  .strict()
  .refine((u) => u.assignee_id !== undefined || u.status !== undefined, { message: 'nothing to change' });

const mineSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  page_size: z.coerce.number().int().min(1).max(50).default(20),
});

const SORTS = ['created_at', 'last_message_at', 'first_reply_due_at', 'number'] as const;
const listSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  page_size: z.coerce.number().int().min(1).max(100).default(20),
  sort: z.enum([...SORTS, ...SORTS.map((s) => `-${s}` as const)]).optional(),
  view: z.enum(SUPPORT_VIEWS).optional(),
  category: z.enum(SUPPORT_CATEGORIES).optional(),
});

const SORT_FIELDS: Record<(typeof SORTS)[number], keyof Prisma.SupportTicketOrderByWithRelationInput> = {
  created_at: 'createdAt',
  last_message_at: 'lastMessageAt',
  first_reply_due_at: 'firstReplyDueAt',
  number: 'number',
};

/** contracts/admin `Ticket` (and the member's own ticket). */
export interface TicketView {
  id: string;
  number: number;
  requester: { type: 'USER' | 'COMPANY'; id: string; name: string; userId: string };
  subject: string;
  category: SupportCategory;
  status: SupportStatus;
  assignee: { id: string; name: string } | null;
  firstReplyDueAt: Date;
  slaState: SlaState;
  createdAt: Date;
  lastMessageAt: Date;
  /** The requester's answer once the ticket was solved. */
  satisfaction: { rating: SupportRating; comment: string | null; ratedAt: Date } | null;
}

/** contracts/admin `TicketMessage`. */
export interface TicketMessageView {
  id: string;
  author: { type: 'MEMBER' | 'ADMIN' | 'SYSTEM'; name: string };
  body: string;
  internal: boolean;
  attachments: AttachmentView[];
  createdAt: Date;
}

export interface TicketDetailView extends TicketView {
  messages: TicketMessageView[];
}

const ticketInclude = {
  requester: { select: { id: true, fullName: true } },
  requesterCompany: { select: { id: true, name: true } },
  assignee: { select: { id: true, name: true } },
} satisfies Prisma.SupportTicketInclude;

const messageInclude = {
  authorUser: { select: { fullName: true } },
  authorStaff: { select: { name: true } },
} satisfies Prisma.SupportMessageInclude;

type TicketRow = Prisma.SupportTicketGetPayload<{ include: typeof ticketInclude }>;
type MessageRow = Prisma.SupportMessageGetPayload<{ include: typeof messageInclude }>;

const BACK_OF_HOUSE = 'Back of House';

/**
 * Support tickets (execution-plan Phase 7; docs/admin 01 §11). Members and company accounts
 * open tickets and reply; staff with `support.view` read the inbox and those with
 * `support.reply` answer, add internal notes, assign and change status. The first public
 * staff reply is due 4 working hours after opening (D9). Internal notes never reach the
 * requester. A closed ticket is final. Messages carry up to 3 files (SupportAttachmentsService);
 * the requester rates a solved ticket once. Public replies and solving notify the requester
 * (`support.ticket_replied`, `support.ticket_solved`); the support.sla job announces missed
 * first-reply deadlines once (`support.ticket_overdue`).
 */
@Injectable()
export class SupportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly transactions: TransactionRunner,
    private readonly audit: AuditLogger,
    private readonly outbox: OutboxWriter,
    private readonly team: TeamService,
    private readonly attachments: SupportAttachmentsService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  // ---- Members and company accounts (contracts/app) ----

  /** POST /support/tickets: opens a ticket with its first message. */
  async open(actor: Actor | undefined, input: unknown): Promise<TicketDetailView> {
    const requester = this.requireRequester(actor);
    const data = parseInput(openSchema, input);
    const now = this.clock.now();
    const id = await this.transactions.run(async (tx) => {
      const ticket = await tx.supportTicket.create({
        data: {
          requesterUserId: requester.userId,
          requesterCompanyId: requester.companyId,
          subject: data.subject,
          category: data.category,
          firstReplyDueAt: addWorkingHours(now, FIRST_REPLY_WORKING_HOURS),
          lastMessageAt: now,
          createdAt: now,
        },
      });
      const message = await tx.supportMessage.create({
        data: {
          ticketId: ticket.id,
          authorType: 'MEMBER',
          authorUserId: requester.userId,
          body: data.message,
          createdAt: now,
        },
      });
      await this.attachments.attach(tx, { userId: requester.userId }, data.attachment_upload_ids, {
        ticketId: ticket.id,
        messageId: message.id,
      });
      await this.audit.record({
        actor: auditActorOf(actor),
        action: 'support.ticket.open',
        entityType: 'support_ticket',
        entityId: ticket.id,
        organizationId: requester.companyId ?? undefined,
        changes: { after: { number: ticket.number, category: ticket.category } },
      });
      await this.outbox.emit({
        name: 'support.ticket_opened',
        aggregateType: 'support_ticket',
        aggregateId: ticket.id,
        actor: { type: 'USER', user_id: requester.userId },
        data: { ticket_id: ticket.id, number: ticket.number, category: ticket.category },
      });
      return ticket.id;
    });
    return this.memberDetail(actor, id);
  }

  /** GET /me/support/tickets: the requester's tickets, latest activity first. */
  async mine(actor: Actor | undefined, input: unknown): Promise<{ items: TicketView[]; total: number }> {
    const requester = this.requireRequester(actor);
    const query = parseInput(mineSchema, input);
    const where = this.ownedBy(requester);
    const [rows, total] = await Promise.all([
      this.prisma.supportTicket.findMany({
        where,
        include: ticketInclude,
        orderBy: [{ lastMessageAt: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.page_size,
        take: query.page_size,
      }),
      this.prisma.supportTicket.count({ where }),
    ]);
    return { items: rows.map((r) => this.view(r)), total };
  }

  /** GET /me/support/tickets/{id}: one of the requester's tickets with its public messages. */
  async memberDetail(actor: Actor | undefined, ticketId: string): Promise<TicketDetailView> {
    const requester = this.requireRequester(actor);
    const ticket = await this.findOwned(requester, ticketId);
    const messages = await this.prisma.supportMessage.findMany({
      where: { ticketId: ticket.id, internal: false },
      include: messageInclude,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    // Members see "Back of House", not the staff member's name.
    return { ...this.view(ticket), messages: await this.messageViews(messages, true) };
  }

  /** POST /me/support/tickets/{id}/messages: a waiting or solved ticket opens again; a closed one is final. */
  async memberReply(actor: Actor | undefined, ticketId: string, input: unknown): Promise<TicketMessageView> {
    const requester = this.requireRequester(actor);
    const { body, attachment_upload_ids: attachmentIds } = parseInput(memberReplySchema, input);
    const owned = await this.findOwned(requester, ticketId);
    const now = this.clock.now();
    const message = await this.transactions.run(async (tx) => {
      const ticket = await this.lock(tx, owned.id);
      if (ticket.status === 'CLOSED') throw this.closed();
      const created = await tx.supportMessage.create({
        data: { ticketId: ticket.id, authorType: 'MEMBER', authorUserId: requester.userId, body, createdAt: now },
        include: messageInclude,
      });
      await this.attachments.attach(tx, { userId: requester.userId }, attachmentIds, {
        ticketId: ticket.id,
        messageId: created.id,
      });
      await tx.supportTicket.update({
        where: { id: ticket.id },
        data: { lastMessageAt: now, ...(ticket.status !== 'OPEN' ? { status: 'OPEN', solvedAt: null } : {}) },
      });
      await this.audit.record({
        actor: auditActorOf(actor),
        action: 'support.ticket.member_reply',
        entityType: 'support_ticket',
        entityId: ticket.id,
        changes: { before: { status: ticket.status }, after: { status: 'OPEN' } },
      });
      return created;
    });
    return (await this.messageViews([message], true))[0]!;
  }

  /**
   * POST /me/support/tickets/{id}/rating: the requester rates a solved (or closed) ticket,
   * once. The assignee sees a bad rating in the bell (`support.ticket_rated`).
   */
  async rate(actor: Actor | undefined, ticketId: string, input: unknown): Promise<TicketView> {
    const requester = this.requireRequester(actor);
    const data = parseInput(rateSchema, input);
    const owned = await this.findOwned(requester, ticketId);
    const now = this.clock.now();
    await this.transactions.run(async (tx) => {
      const ticket = await this.lock(tx, owned.id);
      if (ticket.status !== 'SOLVED' && ticket.status !== 'CLOSED') {
        throw new DomainError(ErrorCode.INVALID_TRANSITION, 'Only a solved ticket can be rated', HttpStatus.CONFLICT);
      }
      if (ticket.rating) {
        throw new DomainError(ErrorCode.INVALID_TRANSITION, 'This ticket was already rated', HttpStatus.CONFLICT);
      }
      const comment = data.comment ? data.comment : null;
      await tx.supportTicket.update({
        where: { id: ticket.id },
        data: { rating: data.rating, ratingComment: comment, ratedAt: now },
      });
      await this.audit.record({
        actor: auditActorOf(actor),
        action: 'support.ticket.rate',
        entityType: 'support_ticket',
        entityId: ticket.id,
        changes: { after: { rating: data.rating } },
      });
      await this.outbox.emit({
        name: 'support.ticket_rated',
        aggregateType: 'support_ticket',
        aggregateId: ticket.id,
        actor: { type: 'USER', user_id: requester.userId },
        data: {
          ticket_id: ticket.id,
          number: ticket.number,
          rating: data.rating,
          assignee_staff_id: ticket.assigneeStaffId,
        },
      });
    });
    return this.view(await this.find(owned.id));
  }

  // ---- Back of House (contracts/admin) ----

  /** GET /support/tickets (`support.view`): the inbox, by view and category. */
  async list(actor: Actor | undefined, input: unknown): Promise<{ items: TicketView[]; total: number }> {
    const staff = this.requireStaff(actor, 'support.view');
    const query = parseInput(listSchema, input);
    const live: Prisma.SupportTicketWhereInput = { status: { in: ['OPEN', 'WAITING_ON_MEMBER'] } };
    const byView: Record<(typeof SUPPORT_VIEWS)[number], Prisma.SupportTicketWhereInput> = {
      OPEN: { status: 'OPEN' },
      MINE: { ...live, assigneeStaffId: staff.staffId },
      SHARED: { ...live, assigneeStaffId: null },
      WAITING: { status: 'WAITING_ON_MEMBER' },
      CLOSED: { status: { in: ['SOLVED', 'CLOSED'] } },
    };
    const where: Prisma.SupportTicketWhereInput = {
      ...(query.view ? byView[query.view] : {}),
      ...(query.category ? { category: query.category } : {}),
    };
    // Open work is answered oldest deadline first; everything else newest activity first.
    const sort =
      query.sort ?? (query.view === 'OPEN' || query.view === 'SHARED' ? 'first_reply_due_at' : '-last_message_at');
    const field = SORT_FIELDS[sort.replace(/^-/, '') as (typeof SORTS)[number]];
    const direction = sort.startsWith('-') ? 'desc' : 'asc';
    const [rows, total] = await Promise.all([
      this.prisma.supportTicket.findMany({
        where,
        include: ticketInclude,
        orderBy: [{ [field]: direction }, { id: direction }],
        skip: (query.page - 1) * query.page_size,
        take: query.page_size,
      }),
      this.prisma.supportTicket.count({ where }),
    ]);
    return { items: rows.map((r) => this.view(r)), total };
  }

  /** Counts per inbox view for the staff member (tab badges). */
  async counts(actor: Actor | undefined): Promise<Record<(typeof SUPPORT_VIEWS)[number], number>> {
    const staff = this.requireStaff(actor, 'support.view');
    const live = { status: { in: ['OPEN', 'WAITING_ON_MEMBER'] as SupportStatus[] } };
    const [open, mine, shared, waiting, closed] = await Promise.all([
      this.prisma.supportTicket.count({ where: { status: 'OPEN' } }),
      this.prisma.supportTicket.count({ where: { ...live, assigneeStaffId: staff.staffId } }),
      this.prisma.supportTicket.count({ where: { ...live, assigneeStaffId: null } }),
      this.prisma.supportTicket.count({ where: { status: 'WAITING_ON_MEMBER' } }),
      this.prisma.supportTicket.count({ where: { status: { in: ['SOLVED', 'CLOSED'] } } }),
    ]);
    return { OPEN: open, MINE: mine, SHARED: shared, WAITING: waiting, CLOSED: closed };
  }

  /** GET /support/tickets/{id} (`support.view`): every message, internal notes included. */
  async get(actor: Actor | undefined, ticketId: string): Promise<TicketDetailView> {
    this.requireStaff(actor, 'support.view');
    const ticket = await this.find(ticketId);
    const messages = await this.prisma.supportMessage.findMany({
      where: { ticketId: ticket.id },
      include: messageInclude,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    return { ...this.view(ticket), messages: await this.messageViews(messages, false) };
  }

  /** PATCH /support/tickets/{id} (`support.reply`): assign, or change status. */
  async update(actor: Actor | undefined, ticketId: string, input: unknown): Promise<TicketView> {
    const staff = this.requireStaff(actor, 'support.reply');
    const data = parseInput(updateSchema, input);
    const existing = await this.find(ticketId);
    if (data.assignee_id) await this.requireAssignable(data.assignee_id);
    const now = this.clock.now();
    await this.transactions.run(async (tx) => {
      const ticket = await this.lock(tx, existing.id);
      if (ticket.status === 'CLOSED' && data.status !== undefined && data.status !== 'CLOSED') throw this.closed();
      const status = data.status ?? ticket.status;
      const assignee = data.assignee_id !== undefined ? data.assignee_id : ticket.assigneeStaffId;
      await tx.supportTicket.update({
        where: { id: ticket.id },
        data: {
          status,
          assigneeStaffId: assignee,
          solvedAt: status === 'SOLVED' ? (ticket.solvedAt ?? now) : status === 'CLOSED' ? ticket.solvedAt : null,
          closedAt: status === 'CLOSED' ? (ticket.closedAt ?? now) : null,
        },
      });
      await this.audit.record({
        actor: auditActorOf(staff),
        action: 'support.ticket.update',
        entityType: 'support_ticket',
        entityId: ticket.id,
        changes: {
          before: { status: ticket.status, assignee_id: ticket.assigneeStaffId },
          after: { status, assignee_id: assignee },
        },
      });
      if (status === 'SOLVED' && ticket.status !== 'SOLVED') {
        await this.emitToRequester('support.ticket_solved', ticket, staff.staffId);
      }
      if (assignee && assignee !== ticket.assigneeStaffId && assignee !== staff.staffId) {
        await this.outbox.emit({
          name: 'support.ticket_assigned',
          aggregateType: 'support_ticket',
          aggregateId: ticket.id,
          actor: { type: 'STAFF', user_id: staff.staffId },
          data: { ticket_id: ticket.id, number: ticket.number, assignee_staff_id: assignee },
        });
      }
    });
    return this.view(await this.find(existing.id));
  }

  /**
   * POST /support/tickets/{id}/messages (`support.reply`). A public reply waits on the member,
   * or solves the ticket with `solve`; the first one meets the first-reply deadline, and an
   * unassigned ticket becomes the replier's. An internal note changes nothing else.
   */
  async reply(actor: Actor | undefined, ticketId: string, input: unknown): Promise<TicketMessageView> {
    const staff = this.requireStaff(actor, 'support.reply');
    const data = parseInput(staffReplySchema, input);
    const existing = await this.find(ticketId);
    const now = this.clock.now();
    const message = await this.transactions.run(async (tx) => {
      const ticket = await this.lock(tx, existing.id);
      if (ticket.status === 'CLOSED') throw this.closed();
      const created = await tx.supportMessage.create({
        data: {
          ticketId: ticket.id,
          authorType: 'ADMIN',
          authorStaffId: staff.staffId,
          body: data.body,
          internal: data.internal,
          createdAt: now,
        },
        include: messageInclude,
      });
      await this.attachments.attach(tx, { staffId: staff.staffId }, data.attachment_upload_ids, {
        ticketId: ticket.id,
        messageId: created.id,
      });
      const status: SupportStatus = data.internal ? ticket.status : data.solve ? 'SOLVED' : 'WAITING_ON_MEMBER';
      if (!data.internal) {
        await tx.supportTicket.update({
          where: { id: ticket.id },
          data: {
            status,
            lastMessageAt: now,
            firstRepliedAt: ticket.firstRepliedAt ?? now,
            assigneeStaffId: ticket.assigneeStaffId ?? staff.staffId,
            solvedAt: status === 'SOLVED' ? now : null,
          },
        });
        await this.emitToRequester(
          status === 'SOLVED' ? 'support.ticket_solved' : 'support.ticket_replied',
          ticket,
          staff.staffId,
        );
      }
      await this.audit.record({
        actor: auditActorOf(staff),
        action: data.internal ? 'support.ticket.note' : data.solve ? 'support.ticket.solve' : 'support.ticket.reply',
        entityType: 'support_ticket',
        entityId: ticket.id,
        changes: { before: { status: ticket.status }, after: { status, message_id: created.id } },
      });
      return created;
    });
    return (await this.messageViews([message], false))[0]!;
  }

  /**
   * The support.sla job: open tickets past their first-reply deadline with no public reply
   * yet are announced once (`support.ticket_overdue`) to the assignee, or to the team.
   */
  async alertOverdue(limit = 100): Promise<number> {
    const now = this.clock.now();
    const overdue = await this.prisma.supportTicket.findMany({
      where: { status: 'OPEN', firstRepliedAt: null, slaAlertedAt: null, firstReplyDueAt: { lt: now } },
      select: { id: true },
      orderBy: { firstReplyDueAt: 'asc' },
      take: limit,
    });
    let announced = 0;
    for (const { id } of overdue) {
      await this.transactions.run(async (tx) => {
        const ticket = await this.lock(tx, id);
        if (ticket.status !== 'OPEN' || ticket.firstRepliedAt || ticket.slaAlertedAt) return;
        await tx.supportTicket.update({ where: { id }, data: { slaAlertedAt: now } });
        await this.outbox.emit({
          name: 'support.ticket_overdue',
          aggregateType: 'support_ticket',
          aggregateId: id,
          actor: { type: 'SYSTEM', user_id: null },
          data: {
            ticket_id: id,
            number: ticket.number,
            assignee_staff_id: ticket.assigneeStaffId,
            due_at: ticket.firstReplyDueAt.toISOString(),
          },
        });
        announced += 1;
      });
    }
    return announced;
  }

  // ---- Helpers ----

  private view(row: TicketRow): TicketView {
    return {
      id: row.id,
      number: row.number,
      requester: row.requesterCompany
        ? { type: 'COMPANY', id: row.requesterCompany.id, name: row.requesterCompany.name, userId: row.requesterUserId }
        : { type: 'USER', id: row.requester.id, name: row.requester.fullName, userId: row.requesterUserId },
      subject: row.subject,
      category: row.category,
      status: row.status,
      assignee: row.assignee ? { id: row.assignee.id, name: row.assignee.name } : null,
      firstReplyDueAt: row.firstReplyDueAt,
      slaState: slaState(row, this.clock.now()),
      createdAt: row.createdAt,
      lastMessageAt: row.lastMessageAt,
      satisfaction:
        row.rating && row.ratedAt ? { rating: row.rating, comment: row.ratingComment, ratedAt: row.ratedAt } : null,
    };
  }

  private async messageViews(rows: MessageRow[], forMember: boolean): Promise<TicketMessageView[]> {
    const files = await this.attachments.forMessages(rows.map((r) => r.id));
    return rows.map((row) => this.messageView(row, forMember, files.get(row.id) ?? []));
  }

  /** The requester hears about public replies and solving (member notifications). */
  private async emitToRequester(
    name: 'support.ticket_replied' | 'support.ticket_solved',
    ticket: { id: string; number: number; requesterUserId: string },
    staffId: string,
  ): Promise<void> {
    await this.outbox.emit({
      name,
      aggregateType: 'support_ticket',
      aggregateId: ticket.id,
      actor: { type: 'STAFF', user_id: staffId },
      data: { ticket_id: ticket.id, number: ticket.number, requester_user_id: ticket.requesterUserId },
    });
  }

  private messageView(row: MessageRow, forMember: boolean, attachments: AttachmentView[]): TicketMessageView {
    const name =
      row.authorType === 'MEMBER'
        ? (row.authorUser?.fullName ?? '')
        : row.authorType === 'ADMIN' && !forMember
          ? (row.authorStaff?.name ?? BACK_OF_HOUSE)
          : BACK_OF_HOUSE;
    return {
      id: row.id,
      author: { type: row.authorType, name },
      body: row.body,
      internal: row.internal,
      attachments,
      createdAt: row.createdAt,
    };
  }

  private requireRequester(actor: Actor | undefined): { userId: string; companyId: string | null } {
    if (actor?.kind === 'member') return { userId: actor.userId, companyId: null };
    if (actor?.kind === 'company') return { userId: actor.userId, companyId: actor.companyId };
    throw new ForbiddenError();
  }

  /** A company's tickets are shared by its team; an individual's are their own. */
  private ownedBy(requester: { userId: string; companyId: string | null }): Prisma.SupportTicketWhereInput {
    return requester.companyId
      ? { requesterCompanyId: requester.companyId }
      : { requesterUserId: requester.userId, requesterCompanyId: null };
  }

  private async findOwned(
    requester: { userId: string; companyId: string | null },
    ticketId: string,
  ): Promise<TicketRow> {
    const row = isUuid(ticketId)
      ? await this.prisma.supportTicket.findFirst({
          where: { id: ticketId, ...this.ownedBy(requester) },
          include: ticketInclude,
        })
      : null;
    if (!row) throw new NotFoundError('Ticket not found');
    return row;
  }

  private async find(ticketId: string): Promise<TicketRow> {
    const row = isUuid(ticketId)
      ? await this.prisma.supportTicket.findUnique({ where: { id: ticketId }, include: ticketInclude })
      : null;
    if (!row) throw new NotFoundError('Ticket not found');
    return row;
  }

  private async lock(tx: Prisma.TransactionClient, ticketId: string) {
    await tx.$queryRaw`SELECT 1 FROM app.support_tickets WHERE id = ${ticketId}::uuid FOR UPDATE`;
    return tx.supportTicket.findUniqueOrThrow({ where: { id: ticketId } });
  }

  /** An assignee is an active staff member who can read the inbox. */
  private async requireAssignable(staffId: string): Promise<void> {
    const ids = await this.team.activeStaffIdsWith('support.view' as PermissionKey);
    if (!ids.includes(staffId)) {
      throw new ValidationFailedError({ assignee_id: ['must be an active team member with support access'] });
    }
  }

  private closed(): DomainError {
    return new DomainError(ErrorCode.INVALID_TRANSITION, 'This ticket is closed', HttpStatus.CONFLICT);
  }

  private requireStaff(actor: Actor | undefined, permission: string): StaffActor {
    if (!staffHas(actor, permission)) throw new ForbiddenError();
    return actor;
  }
}
