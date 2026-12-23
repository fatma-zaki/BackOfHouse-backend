import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { z } from 'zod';
import { CLOCK, Clock } from '../../../common/clock/clock';
import { Actor, StaffActor, staffHas } from '../../../common/context/actor';
import { DomainError, ErrorCode, ForbiddenError, NotFoundError } from '../../../common/errors';
import { isUuid, uuidv7 } from '../../../common/ids/uuid-v7';
import { riyadhDay } from '../../../common/time/riyadh';
import { parseInput } from '../../../common/validation/parse-input';
import { AppConfig } from '../../../config/app.config';
import type { Prisma } from '../../../generated/prisma/client';
import { PrismaService, TransactionRunner } from '../../../platform/database';
import { OutboxWriter } from '../../../platform/outbox';
import { STORAGE_PORT, StoragePort } from '../../../platform/storage';
import { permissionsForRole } from '../../access';
import { AuditActorType, AuditLogger, auditActorOf } from '../../audit';
import { ExportSchedule, nextRunAfter, runPeriod, scheduleSchema } from '../domain/export-schedule';
import {
  ExportFormat,
  exportRequestSchema,
  ExportRequestInput,
  personalColumnsAsked,
  reportDefinition,
  ReportDataset,
  resolveColumns,
} from '../domain/report-datasets';
import { DashboardsService } from './dashboards.service';
import { ExportDatasetsService, MAX_EXPORT_ROWS } from './export-datasets.service';
import { writeExport } from './export-files';

/** contracts/admin `Export`. */
export interface ExportView {
  id: string;
  dataset: ReportDataset;
  format: ExportFormat;
  status: 'QUEUED' | 'PROCESSING' | 'READY' | 'FAILED' | 'EXPIRED';
  from: string | null;
  to: string | null;
  rowCount: number | null;
  sizeBytes: number | null;
  columns: string[];
  personalDataIncluded: boolean;
  requestedBy: string;
  scheduledExportId: string | null;
  createdAt: Date;
  readyAt: Date | null;
  expiresAt: Date | null;
  error: string | null;
}

/** contracts/admin `ScheduledExport`. */
export interface ScheduledExportView {
  id: string;
  name: string;
  export: ExportRequestInput;
  schedule: ExportSchedule;
  recipients: string[];
  enabled: boolean;
  lastRunAt: Date | null;
  nextRunAt: Date | null;
  owner: string;
}

/** A download link works this long after the file is ready (docs/admin 06). */
export const EXPORT_TTL_MS = 24 * 3600_000;
const SIGNED_URL_SECONDS = 5 * 60;
const MAX_ATTEMPTS = 3;
/** A PROCESSING export older than this was left by a crashed worker: it is picked up again. */
const STALE_PROCESSING_MS = 15 * 60_000;
const MAX_SCHEDULES = 50;

const listSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  page_size: z.coerce.number().int().min(1).max(100).default(20),
  mine: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .transform((v) => v === true || v === 'true')
    .default(false),
});

const recipients = z
  .array(z.email('must be an email address').transform((e) => e.toLowerCase()))
  .max(10, 'must have at most 10 recipients')
  .transform((list) => [...new Set(list)]);
const scheduledInput = z
  .object({
    name: z.string({ error: 'is required' }).trim().min(1, 'is required').max(80, 'must be at most 80 characters'),
    export: exportRequestSchema,
    schedule: scheduleSchema,
    recipients: recipients.default([]),
    enabled: z.boolean().default(true),
  })
  .passthrough();
const scheduledPatch = z
  .object({
    name: z.string().trim().min(1, 'is required').max(80).optional(),
    export: exportRequestSchema.optional(),
    schedule: scheduleSchema.optional(),
    recipients: recipients.optional(),
    enabled: z.boolean().optional(),
  })
  .passthrough();

type ExportRow = Prisma.DataExportGetPayload<{ include: { requestedBy: { select: { name: true } } } }>;
type ScheduleRow = Prisma.ScheduledExportGetPayload<{ include: { owner: { select: { name: true } } } }>;

/**
 * Exports (contracts/admin /exports*, /scheduled-exports*, docs/admin 06). A request is
 * queued and built by the `exports.process` job into the private bucket; its download link
 * (a 5-minute signed URL, audited) works for 24 hours, then `exports.expire` removes the
 * file. Email, phone and IP columns need `exports.personal_data`. Scheduled exports queue a
 * run at their Riyadh time (or after each event) and email recipients a link to the admin
 * page, never the file.
 */
@Injectable()
export class ExportsService {
  private readonly logger = new Logger(ExportsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly transactions: TransactionRunner,
    private readonly audit: AuditLogger,
    private readonly outbox: OutboxWriter,
    private readonly config: AppConfig,
    private readonly datasets: ExportDatasetsService,
    private readonly dashboards: DashboardsService,
    @Inject(STORAGE_PORT) private readonly storage: StoragePort,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  // ---- Exports ----

  /** POST /exports: queued; ready within a minute or two (the bell says when). */
  async create(actor: Actor | undefined, input: unknown): Promise<ExportView> {
    const staff = this.require(actor, 'exports.create');
    const request = parseInput(exportRequestSchema, input);
    this.checkRequest(staff, request);
    const row = await this.transactions.run(async (tx) => {
      const created = await this.queue(tx, staff.staffId, request, staffHas(staff, 'exports.personal_data'), null);
      await this.audit.record({
        actor: auditActorOf(staff),
        action: 'export.create',
        entityType: 'export',
        entityId: created.id,
        changes: {
          after: {
            dataset: request.dataset,
            format: request.format,
            from: request.from ?? null,
            to: request.to ?? null,
            personal_data: created.personalDataIncluded,
          },
        },
      });
      return created;
    });
    return exportView(row);
  }

  /** GET /exports: everyone's exports (or `mine`), newest first. */
  async list(
    actor: Actor | undefined,
    query: unknown,
  ): Promise<{ items: ExportView[]; total: number; page: number; pageSize: number }> {
    const staff = this.require(actor, 'exports.create');
    const q = parseInput(listSchema, query ?? {});
    const where: Prisma.DataExportWhereInput = q.mine ? { requestedByStaffId: staff.staffId } : {};
    const [rows, total] = await Promise.all([
      this.prisma.dataExport.findMany({
        where,
        include: { requestedBy: { select: { name: true } } },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (q.page - 1) * q.page_size,
        take: q.page_size,
      }),
      this.prisma.dataExport.count({ where }),
    ]);
    return { items: rows.map(exportView), total, page: q.page, pageSize: q.page_size };
  }

  async get(actor: Actor | undefined, id: string): Promise<ExportView> {
    this.require(actor, 'exports.create');
    return exportView(await this.find(id));
  }

  /**
   * GET /exports/{id}/download: a 5-minute signed URL, audited. 409 before the file is
   * ready, 410 EXPORT_EXPIRED after its 24 hours; a file with personal data needs
   * `exports.personal_data`.
   */
  async download(actor: Actor | undefined, id: string): Promise<{ url: string; fileName: string }> {
    const staff = this.require(actor, 'exports.create');
    const row = await this.find(id);
    const now = this.clock.now();
    if (row.status === 'EXPIRED' || (row.status === 'READY' && row.expiresAt && row.expiresAt <= now)) {
      throw new DomainError(ErrorCode.EXPORT_EXPIRED, 'This export has expired; run it again', HttpStatus.GONE);
    }
    if (row.status !== 'READY' || !row.bucket || !row.path) {
      throw new DomainError(
        ErrorCode.INVALID_TRANSITION,
        row.status === 'FAILED' ? 'This export failed; run it again' : 'This export is not ready yet',
        HttpStatus.CONFLICT,
      );
    }
    if (row.personalDataIncluded && !staffHas(staff, 'exports.personal_data')) {
      throw new ForbiddenError('Only a Super admin can download personal data', ErrorCode.PERSONAL_DATA_FORBIDDEN);
    }
    const url = await this.storage.createSignedDownloadUrl(row.bucket, row.path, SIGNED_URL_SECONDS);
    await this.transactions.run(async () => {
      await this.audit.record({
        actor: auditActorOf(staff),
        action: 'export.download',
        entityType: 'export',
        entityId: id,
        changes: { after: { dataset: row.dataset, personal_data: row.personalDataIncluded } },
      });
    });
    return { url, fileName: row.fileName ?? `${row.dataset.toLowerCase()}.${row.format.toLowerCase()}` };
  }

  /** The exports.process job: builds queued files (and ones a crashed worker left). */
  async processDue(limit = 3): Promise<number> {
    const now = this.clock.now();
    const claimed = await this.prisma.$queryRaw<{ id: string }[]>`
      UPDATE app.data_exports SET status = 'PROCESSING', attempts = attempts + 1, updated_at = ${now}
       WHERE id IN (
         SELECT id FROM app.data_exports
          WHERE status = 'QUEUED'
             OR (status = 'PROCESSING' AND updated_at < ${new Date(now.getTime() - STALE_PROCESSING_MS)})
          ORDER BY created_at, id
          LIMIT ${limit}
          FOR UPDATE SKIP LOCKED)
      RETURNING id`;
    let built = 0;
    for (const { id } of claimed) {
      if (await this.build(id)) built += 1;
    }
    return built;
  }

  /** The exports.expire job: files past their 24 hours are removed. */
  async expireDue(): Promise<number> {
    const due = await this.prisma.dataExport.findMany({
      where: { status: 'READY', expiresAt: { lte: this.clock.now() } },
      select: { id: true, bucket: true, path: true },
      take: 500,
    });
    for (const row of due) {
      if (row.bucket && row.path) {
        await this.storage.remove(row.bucket, [row.path]).catch((error: unknown) => {
          this.logger.warn({ exportId: row.id, err: error }, 'Could not remove an expired export file');
        });
      }
      await this.prisma.dataExport.update({ where: { id: row.id }, data: { status: 'EXPIRED' } });
    }
    return due.length;
  }

  // ---- Scheduled exports ----

  /** GET /scheduled-exports (`exports.schedule`): the team's schedules. */
  async listScheduled(actor: Actor | undefined): Promise<ScheduledExportView[]> {
    this.require(actor, 'exports.schedule');
    const rows = await this.prisma.scheduledExport.findMany({
      include: { owner: { select: { name: true } } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
    return rows.map(scheduleView);
  }

  async createScheduled(actor: Actor | undefined, input: unknown): Promise<ScheduledExportView> {
    const staff = this.require(actor, 'exports.schedule');
    const data = parseInput(scheduledInput, input);
    this.checkRequest(staff, data.export);
    if ((await this.prisma.scheduledExport.count()) >= MAX_SCHEDULES) {
      throw new DomainError(ErrorCode.CONFLICT, `At most ${MAX_SCHEDULES} scheduled exports`, HttpStatus.CONFLICT);
    }
    const now = this.clock.now();
    const row = await this.transactions.run(async (tx) => {
      const created = await tx.scheduledExport.create({
        data: {
          ownerStaffId: staff.staffId,
          name: data.name,
          export: stripPeriod(data.export) as unknown as Prisma.InputJsonObject,
          frequency: data.schedule.frequency,
          dayOfWeek: data.schedule.dayOfWeek,
          dayOfMonth: data.schedule.dayOfMonth,
          time: data.schedule.time,
          recipients: data.recipients,
          enabled: data.enabled,
          nextRunAt: data.enabled ? nextRunAfter(data.schedule, now) : null,
          createdAt: now,
        },
        include: { owner: { select: { name: true } } },
      });
      await this.audit.record({
        actor: auditActorOf(staff),
        action: 'export.schedule.create',
        entityType: 'scheduled_export',
        entityId: created.id,
        changes: {
          after: {
            name: created.name,
            dataset: data.export.dataset,
            frequency: created.frequency,
            recipients: created.recipients.length,
          },
        },
      });
      return created;
    });
    return scheduleView(row);
  }

  async updateScheduled(actor: Actor | undefined, id: string, input: unknown): Promise<ScheduledExportView> {
    const staff = this.require(actor, 'exports.schedule');
    const data = parseInput(scheduledPatch, input);
    const existing = await this.findSchedule(id);
    if (data.export) this.checkRequest(staff, data.export);
    const schedule = data.schedule ?? scheduleOf(existing);
    const enabled = data.enabled ?? existing.enabled;
    const now = this.clock.now();
    const row = await this.transactions.run(async (tx) => {
      const updated = await tx.scheduledExport.update({
        where: { id },
        data: {
          ...(data.name !== undefined ? { name: data.name } : {}),
          ...(data.export ? { export: stripPeriod(data.export) as unknown as Prisma.InputJsonObject } : {}),
          ...(data.recipients ? { recipients: data.recipients } : {}),
          frequency: schedule.frequency,
          dayOfWeek: schedule.dayOfWeek,
          dayOfMonth: schedule.dayOfMonth,
          time: schedule.time,
          enabled,
          nextRunAt: enabled ? nextRunAfter(schedule, now) : null,
        },
        include: { owner: { select: { name: true } } },
      });
      await this.audit.record({
        actor: auditActorOf(staff),
        action: 'export.schedule.update',
        entityType: 'scheduled_export',
        entityId: id,
        changes: { before: { enabled: existing.enabled }, after: { fields: Object.keys(data), enabled } },
      });
      return updated;
    });
    return scheduleView(row);
  }

  async removeScheduled(actor: Actor | undefined, id: string): Promise<void> {
    const staff = this.require(actor, 'exports.schedule');
    const existing = await this.findSchedule(id);
    await this.transactions.run(async (tx) => {
      await tx.scheduledExport.delete({ where: { id } });
      await this.audit.record({
        actor: auditActorOf(staff),
        action: 'export.schedule.delete',
        entityType: 'scheduled_export',
        entityId: id,
        changes: { before: { name: existing.name } },
      });
    });
  }

  /** The exports.schedule job: queues each due schedule's run for its period. */
  async runSchedules(): Promise<number> {
    const now = this.clock.now();
    const due = await this.prisma.scheduledExport.findMany({
      where: { enabled: true, nextRunAt: { lte: now } },
      select: { id: true },
      take: 50,
    });
    let queued = 0;
    for (const { id } of due) {
      await this.transactions.run(async (tx) => {
        await tx.$queryRaw`SELECT id FROM app.scheduled_exports WHERE id = ${id}::uuid FOR UPDATE`;
        const schedule = await tx.scheduledExport.findUniqueOrThrow({ where: { id } });
        if (!schedule.enabled || !schedule.nextRunAt || schedule.nextRunAt > now) return;
        const period = runPeriod(schedule.frequency, now);
        await this.queueScheduled(tx, schedule, { from: period?.from, to: period?.to });
        await tx.scheduledExport.update({
          where: { id },
          data: { lastRunAt: now, nextRunAt: nextRunAfter(scheduleOf(schedule), now) },
        });
        queued += 1;
      });
    }
    return queued;
  }

  /** `event.completed`: AFTER_EACH_EVENT schedules run for that event (attendance by event id). */
  async onEventCompleted(eventId: string): Promise<number> {
    const schedules = await this.prisma.scheduledExport.findMany({
      where: { enabled: true, frequency: 'AFTER_EACH_EVENT' },
    });
    const event = await this.prisma.event.findUnique({ where: { id: eventId }, select: { startsAt: true } });
    if (!event) return 0;
    const day = riyadhDay(event.startsAt);
    for (const schedule of schedules) {
      await this.transactions.run(async (tx) => {
        const request = schedule.export as unknown as ExportRequestInput;
        await this.queueScheduled(
          tx,
          schedule,
          request.dataset === 'EVENTS_ATTENDANCE'
            ? { filters: { ...(request.filters ?? {}), event_id: eventId } }
            : { from: day, to: day },
        );
        await tx.scheduledExport.update({ where: { id: schedule.id }, data: { lastRunAt: this.clock.now() } });
      });
    }
    return schedules.length;
  }

  // ---- Helpers ----

  private async queueScheduled(
    tx: Prisma.TransactionClient,
    schedule: { id: string; ownerStaffId: string; export: Prisma.JsonValue },
    override: { from?: string; to?: string; filters?: Record<string, unknown> },
  ): Promise<void> {
    const request = { ...(schedule.export as unknown as ExportRequestInput), ...override };
    // The owner's permission now decides: a schedule of personal data stops when they lose it.
    const owner = await tx.staffAccount.findUnique({
      where: { id: schedule.ownerStaffId },
      select: { role: true, status: true },
    });
    const canPersonal = owner?.status === 'ACTIVE' && permissionsForRole(owner.role).includes('exports.personal_data');
    const created = await this.queue(tx, schedule.ownerStaffId, request, canPersonal, schedule.id);
    if (personalColumnsAsked(request).length > 0 && !canPersonal) {
      await tx.dataExport.update({
        where: { id: created.id },
        data: { status: 'FAILED', lastError: 'The schedule asks for personal data its owner can no longer export' },
      });
    }
    await this.audit.record({
      actor: { type: AuditActorType.SYSTEM },
      action: 'export.create',
      entityType: 'export',
      entityId: created.id,
      changes: { after: { dataset: request.dataset, format: request.format, scheduled_export_id: schedule.id } },
    });
  }

  private queue(
    tx: Prisma.TransactionClient,
    staffId: string,
    request: ExportRequestInput,
    canPersonal: boolean,
    scheduledExportId: string | null,
  ): Promise<ExportRow> {
    const columns = resolveColumns(request, canPersonal);
    const personal = reportDefinition(request.dataset).columns.some(
      (column) => column.personalData && columns.includes(column.key),
    );
    return tx.dataExport.create({
      data: {
        id: uuidv7(),
        requestedByStaffId: staffId,
        scheduledExportId,
        dataset: request.dataset,
        format: request.format,
        fromDay: request.from ?? null,
        toDay: request.to ?? null,
        filters: (request.filters ?? {}) as Prisma.InputJsonObject,
        columns,
        personalDataIncluded: personal,
        createdAt: this.clock.now(),
      },
      include: { requestedBy: { select: { name: true } } },
    });
  }

  /** Builds one claimed export; true when it is READY. */
  private async build(id: string): Promise<boolean> {
    const row = await this.prisma.dataExport.findUniqueOrThrow({
      where: { id },
      include: { scheduledExport: { select: { name: true, recipients: true } } },
    });
    try {
      const dataset = row.dataset as ReportDataset;
      const definition = reportDefinition(dataset);
      const rows = await this.datasets.rows(
        { dataset, from: row.fromDay, to: row.toDay, filters: row.filters as Record<string, unknown> },
        () => this.dashboards.overviewKpis({ from: row.fromDay ?? undefined, to: row.toDay ?? undefined }),
      );
      if (rows.length > MAX_EXPORT_ROWS) {
        await this.prisma.dataExport.update({
          where: { id },
          data: {
            status: 'FAILED',
            lastError: `More than ${MAX_EXPORT_ROWS.toLocaleString('en-US')} rows: narrow the dates or filters`,
          },
        });
        return false;
      }
      const columns = definition.columns.filter((column) => row.columns.includes(column.key));
      const file = await writeExport(row.format, columns, rows, definition.title);
      const bucket = this.config.storage.privateBucket;
      const path = `exports/${id}.${file.extension}`;
      const fileName = `${dataset.toLowerCase().replace(/_/g, '-')}${row.fromDay ? `-${row.fromDay}` : ''}${row.toDay ? `-to-${row.toDay}` : ''}.${file.extension}`;
      await this.storage.upload(bucket, path, file.bytes, file.contentType);
      const now = this.clock.now();
      await this.transactions.run(async (tx) => {
        await tx.dataExport.update({
          where: { id },
          data: {
            status: 'READY',
            rowCount: rows.length,
            sizeBytes: file.bytes.length,
            bucket,
            path,
            fileName,
            lastError: null,
            readyAt: now,
            expiresAt: new Date(now.getTime() + EXPORT_TTL_MS),
          },
        });
        await this.outbox.emit({
          name: 'export.ready',
          aggregateType: 'export',
          aggregateId: id,
          actor: { type: 'SYSTEM', user_id: null },
          data: {
            export_id: id,
            staff_id: row.requestedByStaffId,
            dataset,
            name: row.scheduledExport?.name ?? definition.title,
            recipients: row.scheduledExport?.recipients ?? [],
            link: this.adminLink(id),
          },
        });
      });
      return true;
    } catch (error) {
      this.logger.error({ exportId: id, err: error }, 'Export failed');
      await this.prisma.dataExport.update({
        where: { id },
        data: {
          status: row.attempts >= MAX_ATTEMPTS ? 'FAILED' : 'QUEUED',
          lastError: error instanceof Error ? error.message.slice(0, 500) : 'Unknown error',
        },
      });
      return false;
    }
  }

  private checkRequest(staff: StaffActor, request: ExportRequestInput): void {
    const personal = personalColumnsAsked(request);
    if (personal.length > 0 && !staffHas(staff, 'exports.personal_data')) {
      throw new ForbiddenError(
        `Only a Super admin can export ${personal.join(', ')}`,
        ErrorCode.PERSONAL_DATA_FORBIDDEN,
      );
    }
    this.datasets.checkFilters(request.dataset, request.filters ?? {});
  }

  /** The admin page that lists exports (the email never carries the file). */
  private adminLink(id: string): string {
    const base = (this.config.staffAuth.adminWebUrl ?? '').replace(/\/$/, '');
    return `${base}/admin/reports?export=${id}`;
  }

  private require(actor: Actor | undefined, permission: string): StaffActor {
    if (!staffHas(actor, permission)) throw new ForbiddenError();
    return actor;
  }

  private async find(id: string): Promise<ExportRow> {
    const row = isUuid(id)
      ? await this.prisma.dataExport.findUnique({ where: { id }, include: { requestedBy: { select: { name: true } } } })
      : null;
    if (!row) throw new NotFoundError('Export not found');
    return row;
  }

  private async findSchedule(id: string): Promise<ScheduleRow> {
    const row = isUuid(id)
      ? await this.prisma.scheduledExport.findUnique({ where: { id }, include: { owner: { select: { name: true } } } })
      : null;
    if (!row) throw new NotFoundError('Scheduled export not found');
    return row;
  }
}

/** A schedule's runs choose their own period. */
function stripPeriod(request: ExportRequestInput): ExportRequestInput {
  const { from: _from, to: _to, ...rest } = request;
  void _from;
  void _to;
  return rest;
}

function scheduleOf(row: {
  frequency: ExportSchedule['frequency'];
  dayOfWeek: number | null;
  dayOfMonth: number | null;
  time: string;
}): ExportSchedule {
  return { frequency: row.frequency, dayOfWeek: row.dayOfWeek, dayOfMonth: row.dayOfMonth, time: row.time };
}

function exportView(row: ExportRow): ExportView {
  return {
    id: row.id,
    dataset: row.dataset as ReportDataset,
    format: row.format,
    status: row.status,
    from: row.fromDay,
    to: row.toDay,
    rowCount: row.rowCount,
    sizeBytes: row.sizeBytes,
    columns: row.columns,
    personalDataIncluded: row.personalDataIncluded,
    requestedBy: row.requestedBy.name,
    scheduledExportId: row.scheduledExportId,
    createdAt: row.createdAt,
    readyAt: row.readyAt,
    expiresAt: row.expiresAt,
    error: row.status === 'FAILED' ? row.lastError : null,
  };
}

function scheduleView(row: ScheduleRow): ScheduledExportView {
  return {
    id: row.id,
    name: row.name,
    export: row.export as unknown as ExportRequestInput,
    schedule: scheduleOf(row),
    recipients: row.recipients,
    enabled: row.enabled,
    lastRunAt: row.lastRunAt,
    nextRunAt: row.nextRunAt,
    owner: row.owner.name,
  };
}
