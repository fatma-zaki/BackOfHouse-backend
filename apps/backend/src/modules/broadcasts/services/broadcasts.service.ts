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
import { AuditLogger, auditActorOf } from '../../audit';
import { Audience, audienceSchema } from '../domain/audience';
import {
  BROADCAST_CHANNELS,
  BroadcastAction,
  BroadcastChannel,
  BroadcastStatus,
  batches,
  missingForSchedule,
  nextBroadcastStatus,
} from '../domain/broadcast-state';
import { AudienceService, BROADCAST_NOTIFICATION_TYPE } from './audience.service';

/** contracts/admin `Broadcast`. */
export interface BroadcastView {
  id: string;
  title: { en: string; ar: string };
  body: { en: string; ar: string };
  channels: BroadcastChannel[];
  audience: Audience;
  marketing: boolean;
  estimatedReach: number;
  status: BroadcastStatus;
  scheduledAt: Date | null;
  sentAt: Date | null;
  sentCount: number;
  /** Share of recipients who opened it in the app; null until sent. */
  openRate: number | null;
  createdBy: { id: string; name: string };
  createdAt: Date;
}

const text = (max: number) =>
  z.object({
    en: z.string().trim().max(max, `must be at most ${max} characters`).default(''),
    ar: z.string().trim().max(max, `must be at most ${max} characters`).default(''),
  });

const fields = {
  title: text(80),
  body: text(500),
  channels: z
    .array(z.enum(BROADCAST_CHANNELS, { error: `must be among ${BROADCAST_CHANNELS.join(', ')}` }))
    .max(3)
    .transform((list) => [...new Set(list)]),
  audience: audienceSchema,
  marketing: z.boolean(),
};

const createSchema = z
  .object({
    title: fields.title.default({ en: '', ar: '' }),
    body: fields.body.default({ en: '', ar: '' }),
    channels: fields.channels.default([]),
    audience: fields.audience.default({ match: 'ALL', rules: [] }),
    marketing: fields.marketing.default(false),
  })
  .passthrough()
  .transform(({ title, body, channels, audience, marketing }) => ({ title, body, channels, audience, marketing }));

const updateSchema = z
  .object({
    title: fields.title.optional(),
    body: fields.body.optional(),
    channels: fields.channels.optional(),
    audience: fields.audience.optional(),
    marketing: fields.marketing.optional(),
  })
  .strict();

const estimateSchema = z.object({
  audience: audienceSchema,
  channels: z.array(z.string()).optional(),
  marketing: z.boolean().default(false),
});

const scheduleSchema = z.object({ send_at: z.iso.datetime({ offset: true }).nullable().default(null) }).strict();

const listSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  page_size: z.coerce.number().int().min(1).max(100).default(20),
  sort: z
    .enum(['created_at', '-created_at', 'scheduled_at', '-scheduled_at', 'sent_at', '-sent_at'], {
      error: 'must be created_at, scheduled_at or sent_at, optionally prefixed with -',
    })
    .default('-created_at'),
});

const SORT_FIELDS = { created_at: 'createdAt', scheduled_at: 'scheduledAt', sent_at: 'sentAt' } as const;

/** A schedule time may be this far in the past (the form's clock) and this far ahead. */
const SCHEDULE_GRACE_MS = 5 * 60_000;
const SCHEDULE_HORIZON_MS = 90 * 86_400_000;
/** Broadcasts sent per job run. */
const DISPATCH_BATCH = 10;

type Row = Prisma.BroadcastGetPayload<{ include: { createdBy: { select: { id: true; name: true } } } }>;

/**
 * Broadcasts (contracts/admin /broadcasts): drafts, reach estimates, a test to oneself,
 * scheduling and cancelling. The `broadcasts.dispatch` job sends due broadcasts as
 * `broadcast.batch` outbox events; notifications delivers them (preferences, push quiet
 * hours, retries). Every staff write is audited.
 */
@Injectable()
export class BroadcastsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly transactions: TransactionRunner,
    private readonly outbox: OutboxWriter,
    private readonly audit: AuditLogger,
    private readonly audience: AudienceService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** GET /broadcasts: newest first by default. */
  async list(
    actor: Actor | undefined,
    query: unknown,
  ): Promise<{ items: BroadcastView[]; total: number; page: number; pageSize: number }> {
    this.requireStaff(actor, 'broadcasts.view');
    const q = parseInput(listSchema, query);
    const field = SORT_FIELDS[q.sort.replace('-', '') as keyof typeof SORT_FIELDS];
    const direction = q.sort.startsWith('-') ? 'desc' : 'asc';
    const [rows, total] = await Promise.all([
      this.prisma.broadcast.findMany({
        include: { createdBy: { select: { id: true, name: true } } },
        orderBy: [{ [field]: field === 'createdAt' ? direction : { sort: direction, nulls: 'last' } }, { id: 'desc' }],
        skip: (q.page - 1) * q.page_size,
        take: q.page_size,
      }),
      this.prisma.broadcast.count(),
    ]);
    const reads = await this.readCounts(rows.filter((r) => r.status === 'SENT').map((r) => r.id));
    return {
      items: rows.map((row) => this.view(row, reads.get(row.id) ?? 0)),
      total,
      page: q.page,
      pageSize: q.page_size,
    };
  }

  async get(actor: Actor | undefined, id: string): Promise<BroadcastView> {
    this.requireStaff(actor, 'broadcasts.view');
    const row = await this.find(id);
    const reads = await this.readCounts(row.status === 'SENT' ? [row.id] : []);
    return this.view(row, reads.get(row.id) ?? 0);
  }

  /** POST /broadcasts/estimate: how many members the rules reach now. */
  async estimate(actor: Actor | undefined, input: unknown): Promise<number> {
    this.requireStaff(actor, 'broadcasts.manage');
    const data = parseInput(estimateSchema, input);
    return this.audience.count(data.audience, data.marketing);
  }

  /** POST /broadcasts: a draft. Text may be incomplete until it is scheduled. */
  async create(actor: Actor | undefined, input: unknown): Promise<BroadcastView> {
    const staff = this.requireStaff(actor, 'broadcasts.manage');
    const data = parseInput(createSchema, input);
    const reach = await this.audience.count(data.audience, data.marketing);
    const row = await this.transactions.run(async (tx) => {
      const created = await tx.broadcast.create({
        data: {
          titleEn: data.title.en,
          titleAr: data.title.ar,
          bodyEn: data.body.en,
          bodyAr: data.body.ar,
          channels: data.channels,
          audience: data.audience as unknown as Prisma.InputJsonObject,
          marketing: data.marketing,
          estimatedReach: reach,
          createdByStaffId: staff.staffId,
          createdAt: this.clock.now(),
        },
        include: { createdBy: { select: { id: true, name: true } } },
      });
      await this.audit.record({
        actor: auditActorOf(staff),
        action: 'broadcast.create',
        entityType: 'broadcast',
        entityId: created.id,
        changes: { after: { title: created.titleEn || created.titleAr, channels: data.channels, reach } },
      });
      return created;
    });
    return this.view(row, 0);
  }

  /** PATCH /broadcasts/{id}: drafts and scheduled broadcasts only; a scheduled one must stay complete. */
  async update(actor: Actor | undefined, id: string, input: unknown): Promise<BroadcastView> {
    const staff = this.requireStaff(actor, 'broadcasts.manage');
    const data = parseInput(updateSchema, input);
    const existing = await this.find(id);
    if (existing.status !== 'DRAFT' && existing.status !== 'SCHEDULED') {
      throw new DomainError(
        ErrorCode.INVALID_TRANSITION,
        `A ${existing.status.toLowerCase()} broadcast cannot be edited`,
        HttpStatus.CONFLICT,
      );
    }
    const title = { en: data.title?.en ?? existing.titleEn, ar: data.title?.ar ?? existing.titleAr };
    const body = { en: data.body?.en ?? existing.bodyEn, ar: data.body?.ar ?? existing.bodyAr };
    const channels = data.channels ?? (existing.channels as BroadcastChannel[]);
    const audience = data.audience ?? parseStored(existing.audience);
    const marketing = data.marketing ?? existing.marketing;
    if (existing.status === 'SCHEDULED') this.requireComplete({ title, body }, channels);
    const reach = await this.audience.count(audience, marketing);

    const row = await this.transactions.run(async (tx) => {
      const updated = await tx.broadcast.update({
        where: { id },
        data: {
          titleEn: title.en,
          titleAr: title.ar,
          bodyEn: body.en,
          bodyAr: body.ar,
          channels,
          audience: audience as unknown as Prisma.InputJsonObject,
          marketing,
          estimatedReach: reach,
        },
        include: { createdBy: { select: { id: true, name: true } } },
      });
      await this.audit.record({
        actor: auditActorOf(staff),
        action: 'broadcast.update',
        entityType: 'broadcast',
        entityId: id,
        changes: { after: { fields: Object.keys(data), reach } },
      });
      return updated;
    });
    return this.view(row, 0);
  }

  /** POST /broadcasts/{id}/schedule: `send_at` null sends on the next job run (within a minute). */
  async schedule(actor: Actor | undefined, id: string, input: unknown): Promise<BroadcastView> {
    const staff = this.requireStaff(actor, 'broadcasts.manage');
    const data = parseInput(scheduleSchema, input);
    const now = this.clock.now();
    const sendAt = data.send_at ? new Date(data.send_at) : now;
    if (sendAt.getTime() < now.getTime() - SCHEDULE_GRACE_MS) {
      throw new ValidationFailedError({ send_at: ['must not be in the past'] });
    }
    if (sendAt.getTime() > now.getTime() + SCHEDULE_HORIZON_MS) {
      throw new ValidationFailedError({ send_at: ['must be within 90 days'] });
    }
    const existing = await this.find(id);
    this.requireComplete(
      { title: { en: existing.titleEn, ar: existing.titleAr }, body: { en: existing.bodyEn, ar: existing.bodyAr } },
      existing.channels as BroadcastChannel[],
    );
    const reach = await this.audience.count(parseStored(existing.audience), existing.marketing);

    const row = await this.transactions.run(async (tx) => {
      const current = await this.lock(tx, id);
      const status = this.transition(current.status, 'schedule');
      const updated = await tx.broadcast.update({
        where: { id },
        data: { status, scheduledAt: sendAt < now ? now : sendAt, estimatedReach: reach },
        include: { createdBy: { select: { id: true, name: true } } },
      });
      await this.audit.record({
        actor: auditActorOf(staff),
        action: 'broadcast.schedule',
        entityType: 'broadcast',
        entityId: id,
        changes: {
          before: { status: current.status, scheduled_at: current.scheduledAt?.toISOString() ?? null },
          after: { status, scheduled_at: updated.scheduledAt?.toISOString() ?? null, reach },
        },
      });
      return updated;
    });
    return this.view(row, 0);
  }

  /** POST /broadcasts/{id}/cancel: a scheduled broadcast that has not started sending. */
  async cancel(actor: Actor | undefined, id: string): Promise<BroadcastView> {
    const staff = this.requireStaff(actor, 'broadcasts.manage');
    await this.find(id);
    const row = await this.transactions.run(async (tx) => {
      const current = await this.lock(tx, id);
      const status = this.transition(current.status, 'cancel');
      const updated = await tx.broadcast.update({
        where: { id },
        data: { status, cancelledAt: this.clock.now() },
        include: { createdBy: { select: { id: true, name: true } } },
      });
      await this.audit.record({
        actor: auditActorOf(staff),
        action: 'broadcast.cancel',
        entityType: 'broadcast',
        entityId: id,
        changes: { before: { status: current.status }, after: { status } },
      });
      return updated;
    });
    return this.view(row, 0);
  }

  /**
   * POST /broadcasts/{id}/test: the message as it will read, to the caller only (their
   * admin bell, plus their work email when the broadcast uses email). Needs the text in
   * at least one language.
   */
  async sendTest(actor: Actor | undefined, id: string): Promise<void> {
    const staff = this.requireStaff(actor, 'broadcasts.manage');
    const row = await this.find(id);
    if (!(row.titleEn || row.titleAr) || !(row.bodyEn || row.bodyAr)) {
      throw new ValidationFailedError({ title: ['a title and a message are needed for a test'] });
    }
    await this.transactions.run(async () => {
      await this.outbox.emit({
        name: 'broadcast.test_requested',
        aggregateType: 'broadcast',
        aggregateId: id,
        actor: { type: 'STAFF', user_id: staff.staffId },
        data: { broadcast_id: id, staff_id: staff.staffId, ...messageData(row) },
      });
      await this.audit.record({
        actor: auditActorOf(staff),
        action: 'broadcast.test',
        entityType: 'broadcast',
        entityId: id,
        changes: {},
      });
    });
  }

  /**
   * The broadcasts.dispatch job: each due broadcast is resolved to its recipients now and
   * handed to notifications in batches (`broadcast.batch`), in one transaction with the
   * move to SENT, so a broadcast is sent once.
   */
  async dispatchDue(limit = DISPATCH_BATCH): Promise<{ broadcasts: number; recipients: number }> {
    const now = this.clock.now();
    const due = await this.prisma.broadcast.findMany({
      where: { status: 'SCHEDULED', scheduledAt: { lte: now } },
      select: { id: true },
      orderBy: { scheduledAt: 'asc' },
      take: limit,
    });
    let broadcasts = 0;
    let recipients = 0;
    for (const { id } of due) {
      await this.transactions.run(async (tx) => {
        const row = await this.lock(tx, id);
        if (row.status !== 'SCHEDULED' || !row.scheduledAt || row.scheduledAt > now) return;
        await tx.broadcast.update({ where: { id }, data: { status: this.transition(row.status, 'dispatch') } });
        const ids = await this.audience.recipientIds(parseStored(row.audience), row.marketing);
        const message = messageData(row);
        for (const [index, batch] of batches(ids).entries()) {
          await this.outbox.emit({
            name: 'broadcast.batch',
            aggregateType: 'broadcast',
            aggregateId: id,
            actor: { type: 'SYSTEM', user_id: null },
            data: {
              broadcast_id: id,
              batch: index,
              notification_type: row.marketing
                ? BROADCAST_NOTIFICATION_TYPE.marketing
                : BROADCAST_NOTIFICATION_TYPE.announcement,
              recipient_user_ids: batch,
              ...message,
            },
          });
        }
        await tx.broadcast.update({
          where: { id },
          data: { status: this.transition('SENDING', 'finish'), sentAt: now, sentCount: ids.length },
        });
        broadcasts += 1;
        recipients += ids.length;
      });
    }
    return { broadcasts, recipients };
  }

  // ---- Helpers ----

  private requireStaff(actor: Actor | undefined, permission: string): StaffActor {
    if (!staffHas(actor, permission)) throw new ForbiddenError();
    return actor;
  }

  private requireComplete(
    text: { title: { en: string; ar: string }; body: { en: string; ar: string } },
    channels: BroadcastChannel[],
  ) {
    const gaps = missingForSchedule(text, channels);
    if (Object.keys(gaps).length === 0) return;
    const onlyChannels = Object.keys(gaps).every((key) => key === 'channels');
    if (onlyChannels) throw new ValidationFailedError(gaps);
    throw new DomainError(
      ErrorCode.TRANSLATION_MISSING,
      'English and Arabic must both be complete',
      HttpStatus.UNPROCESSABLE_ENTITY,
      gaps,
    );
  }

  private transition(from: BroadcastStatus, action: BroadcastAction): BroadcastStatus {
    const to = nextBroadcastStatus(from, action);
    if (!to) {
      throw new DomainError(
        ErrorCode.INVALID_TRANSITION,
        `A ${from.toLowerCase()} broadcast cannot be ${action === 'cancel' ? 'cancelled' : 'scheduled'}`,
        HttpStatus.CONFLICT,
      );
    }
    return to;
  }

  private async find(id: string): Promise<Row> {
    if (!isUuid(id)) throw new NotFoundError('Broadcast not found');
    const row = await this.prisma.broadcast.findUnique({
      where: { id },
      include: { createdBy: { select: { id: true, name: true } } },
    });
    if (!row) throw new NotFoundError('Broadcast not found');
    return row;
  }

  private async lock(tx: Prisma.TransactionClient, id: string) {
    await tx.$queryRaw`SELECT id FROM app.broadcasts WHERE id = ${id}::uuid FOR UPDATE`;
    return tx.broadcast.findUniqueOrThrow({ where: { id } });
  }

  /** In-app reads per sent broadcast (its notifications marked read). */
  private async readCounts(ids: string[]): Promise<Map<string, number>> {
    if (ids.length === 0) return new Map();
    const rows = await this.prisma.$queryRaw<{ broadcast_id: string; reads: bigint }[]>`
      SELECT payload->>'broadcast_id' AS broadcast_id, count(*) AS reads
      FROM app.notifications
      WHERE type IN (${BROADCAST_NOTIFICATION_TYPE.announcement}, ${BROADCAST_NOTIFICATION_TYPE.marketing})
        AND payload->>'broadcast_id' = ANY(${ids}::text[])
        AND read_at IS NOT NULL
      GROUP BY 1
    `;
    return new Map(rows.map((row) => [row.broadcast_id, Number(row.reads)]));
  }

  private view(row: Row, reads: number): BroadcastView {
    return {
      id: row.id,
      title: { en: row.titleEn, ar: row.titleAr },
      body: { en: row.bodyEn, ar: row.bodyAr },
      channels: row.channels as BroadcastChannel[],
      audience: parseStored(row.audience),
      marketing: row.marketing,
      estimatedReach: row.estimatedReach,
      status: row.status,
      scheduledAt: row.scheduledAt,
      sentAt: row.sentAt,
      sentCount: row.sentCount,
      openRate: row.status === 'SENT' && row.sentCount > 0 ? Math.round((reads / row.sentCount) * 1000) / 1000 : null,
      createdBy: { id: row.createdBy.id, name: row.createdBy.name },
      createdAt: row.createdAt,
    };
  }
}

/** Stored audiences were checked when saved; read them back as the domain type. */
function parseStored(value: Prisma.JsonValue): Audience {
  const parsed = audienceSchema.safeParse(value);
  return parsed.success ? parsed.data : { match: 'ALL', rules: [] };
}

/** What notifications needs to render and route the message, in both languages. */
function messageData(row: {
  titleEn: string;
  titleAr: string;
  bodyEn: string;
  bodyAr: string;
  channels: string[];
}): Record<string, unknown> {
  // A language left empty (drafts, tests) falls back to the other one.
  return {
    title__en: row.titleEn || row.titleAr,
    title__ar: row.titleAr || row.titleEn,
    body__en: row.bodyEn || row.bodyAr,
    body__ar: row.bodyAr || row.bodyEn,
    channels: row.channels,
  };
}
