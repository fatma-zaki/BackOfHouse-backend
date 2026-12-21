import { createHash } from 'node:crypto';
import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { z } from 'zod';
import { CLOCK, Clock } from '../../../common/clock/clock';
import { Actor, StaffActor, staffHas } from '../../../common/context/actor';
import { DomainError, ErrorCode, ForbiddenError, NotFoundError, ValidationFailedError } from '../../../common/errors';
import { isUuid, uuidv7 } from '../../../common/ids/uuid-v7';
import { parseInput } from '../../../common/validation/parse-input';
import { AppConfig } from '../../../config/app.config';
import type { Prisma } from '../../../generated/prisma/client';
import { PrismaService, TransactionRunner } from '../../../platform/database';
import { MALWARE_SCANNER, MalwareScanner } from '../../../platform/scanning';
import { displayFileName, STORAGE_PORT, StoragePort } from '../../../platform/storage';
import { AuditActorType, AuditLogger, auditActorOf } from '../../audit';
import { CompaniesService } from '../../companies';
import { EventsService } from '../../events';
import { MembersService, MemberAuthService } from '../../identity';
import { csvDataUrl, CsvError, csvLine, MAX_IMPORT_BYTES, parseCsv } from '../domain/csv';
import {
  AttendanceImportRow,
  checkHeader,
  checkRow,
  CompanyImportRow,
  EventImportRow,
  IMPORT_KINDS,
  ImportKind,
  ImportRowData,
  ImportStatus,
  templateLines,
  UserImportRow,
} from '../domain/import-kinds';

/** An uploaded file as the HTTP layer hands it over (multer memory storage). */
export interface UploadedImportFile {
  originalname?: string;
  size: number;
  buffer: Buffer;
}

/** contracts/admin `Upload` (purpose IMPORT_FILE). */
export interface ImportUploadView {
  id: string;
  name: string;
  size: number;
  rows: number;
  columns: string[];
  url: string;
}

export interface ImportError {
  row: number;
  message: string;
}

/** contracts/admin `ImportJob`. */
export interface ImportJobView {
  id: string;
  kind: ImportKind;
  fileName: string;
  status: ImportStatus;
  eventId: string | null;
  totalRows: number;
  /** Rows that passed the checks: written when the import is confirmed. */
  readyRows: number;
  processedRows: number;
  added: number;
  skipped: number;
  preview: Record<string, unknown>[];
  errors: ImportError[];
  errorCount: number;
  errorReportUrl: string | null;
  createdBy: string;
  createdAt: Date;
  confirmedAt: Date | null;
  finishedAt: Date | null;
}

interface PlanItem {
  line: number;
  data: ImportRowData;
}

const startSchema = z
  .object({
    kind: z.enum(IMPORT_KINDS, { error: `must be one of ${IMPORT_KINDS.join(', ')}` }),
    upload_id: z.string({ error: 'is required' }).uuid('must be an upload id'),
    event_id: z.string().uuid('must be an event id').nullable().optional(),
  })
  .strict();

const listSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  page_size: z.coerce.number().int().min(1).max(100).default(20),
});

/** Rows shown in the preview. */
const PREVIEW_ROWS = 10;
/** Errors listed on a job in the list; the full list is on the job and in its report. */
const LIST_ERRORS = 20;
/** Rows written per job run and transaction. */
const CHUNK = 200;
/** An upload must be used within a day; unused ones are purged. */
const UPLOAD_TTL_MS = 24 * 60 * 60 * 1000;
const SIGNED_URL_SECONDS = 10 * 60;

type JobRow = Prisma.ImportJobGetPayload<{ include: { createdBy: { select: { name: true } } } }>;

/**
 * Imports (contracts/admin /imports*): staff upload a CSV (scanned, read once), start an
 * import of a kind, check its preview, and confirm. Nothing reaches a domain table before
 * confirmation; the `imports.process` job then writes the checked rows in chunks through
 * the owning modules (companies, events, identity), which apply their own rules.
 */
@Injectable()
export class ImportsService {
  private readonly logger = new Logger(ImportsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly transactions: TransactionRunner,
    private readonly audit: AuditLogger,
    private readonly config: AppConfig,
    private readonly companies: CompaniesService,
    private readonly events: EventsService,
    private readonly members: MembersService,
    private readonly memberAuth: MemberAuthService,
    @Inject(STORAGE_PORT) private readonly storage: StoragePort,
    @Inject(MALWARE_SCANNER) private readonly scanner: MalwareScanner,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** POST /imports/uploads: a CSV of at most 5,000 rows, scanned, stored and read. */
  async upload(actor: Actor | undefined, file: UploadedImportFile | undefined): Promise<ImportUploadView> {
    const staff = this.requireStaff(actor, 'imports.run');
    if (!file || file.size === 0) throw new ValidationFailedError({ file: ['is required'] });
    if (file.size > MAX_IMPORT_BYTES) {
      throw new DomainError(ErrorCode.FILE_TOO_LARGE, 'Import files are limited to 5 MB', HttpStatus.PAYLOAD_TOO_LARGE);
    }
    const text = decodeUtf8(file.buffer);
    if (text === null) {
      throw new ValidationFailedError({ file: ['must be a CSV file saved as UTF-8 (in Excel: "CSV UTF-8")'] });
    }
    let parsed;
    try {
      parsed = parseCsv(text);
    } catch (error) {
      if (error instanceof CsvError) throw new ValidationFailedError({ file: [error.message] });
      throw error;
    }
    if ((await this.scanner.scan(file.buffer)) !== 'CLEAN') {
      throw new ValidationFailedError({ file: ['did not pass the virus scan'] });
    }

    const id = uuidv7();
    const bucket = this.config.storage.privateBucket;
    const path = `imports/${id}.csv`;
    const name = displayFileName(file.originalname, 'csv');
    await this.storage.upload(bucket, path, file.buffer, 'text/csv');
    try {
      await this.prisma.importUpload.create({
        data: {
          id,
          uploaderStaffId: staff.staffId,
          fileName: name,
          sizeBytes: file.size,
          sha256: createHash('sha256').update(file.buffer).digest('hex'),
          bucket,
          path,
          header: parsed.header,
          rows: parsed.rows as unknown as Prisma.InputJsonArray,
          createdAt: this.clock.now(),
        },
      });
    } catch (error) {
      await this.storage.remove(bucket, [path]).catch(() => undefined);
      throw error;
    }
    return {
      id,
      name,
      size: file.size,
      rows: parsed.rows.length,
      columns: parsed.header,
      url: await this.storage.createSignedDownloadUrl(bucket, path, SIGNED_URL_SECONDS),
    };
  }

  /**
   * POST /imports: checks every row of the upload for the kind and builds the preview.
   * Rows already in the platform (a company name, an email or phone with an account) or
   * repeated in the file are refused here, so the preview shows what will be written.
   */
  async start(actor: Actor | undefined, input: unknown): Promise<ImportJobView> {
    const staff = this.requireStaff(actor, 'imports.run');
    const data = parseInput(startSchema, input);
    if (data.kind === 'USERS' && !staffHas(staff, 'imports.users')) {
      throw new ForbiddenError('Importing member accounts needs a Super admin');
    }
    const upload = await this.prisma.importUpload.findUnique({ where: { id: data.upload_id }, include: { job: true } });
    if (!upload || upload.uploaderStaffId !== staff.staffId) {
      throw new ValidationFailedError({ upload_id: ['is not a file you uploaded'] });
    }
    if (upload.job) throw new ValidationFailedError({ upload_id: ['was already used for an import'] });
    if (this.clock.now().getTime() - upload.createdAt.getTime() > UPLOAD_TTL_MS) {
      throw new ValidationFailedError({ upload_id: ['has expired; upload the file again'] });
    }

    let eventId: string | null = null;
    if (data.kind === 'ATTENDANCE') {
      if (!data.event_id) throw new ValidationFailedError({ event_id: ['is required for attendance'] });
      const target = await this.events.attendanceTarget(data.event_id);
      if (target === 'NOT_FOUND') throw new ValidationFailedError({ event_id: ['is not an event'] });
      if (target === 'CLOSED') {
        throw new ValidationFailedError({ event_id: ['must be a published or completed event'] });
      }
      eventId = target.id;
    } else if (data.event_id) {
      throw new ValidationFailedError({ event_id: ['is only for attendance'] });
    }

    const { missing, unknown } = checkHeader(data.kind, upload.header);
    if (missing.length > 0) {
      throw new ValidationFailedError({ file: [`is missing the column(s): ${missing.join(', ')}`] });
    }

    const rows = upload.rows as unknown as { line: number; values: Record<string, string> }[];
    const { plan, errors } = await this.check(data.kind, rows);
    if (unknown.length > 0) errors.unshift({ row: 1, message: `columns ignored: ${unknown.join(', ')}` });

    const job = await this.transactions.run(async (tx) => {
      const created = await tx.importJob.create({
        data: {
          kind: data.kind,
          status: plan.length > 0 ? 'PREVIEW_READY' : 'FAILED',
          uploadId: upload.id,
          fileName: upload.fileName,
          eventId,
          totalRows: rows.length,
          plan: plan as unknown as Prisma.InputJsonArray,
          errors: errors as unknown as Prisma.InputJsonArray,
          createdByStaffId: staff.staffId,
          finishedAt: plan.length > 0 ? null : this.clock.now(),
          createdAt: this.clock.now(),
        },
        include: { createdBy: { select: { name: true } } },
      });
      await this.audit.record({
        actor: auditActorOf(staff),
        action: 'import.start',
        entityType: 'import_job',
        entityId: created.id,
        changes: {
          after: {
            kind: data.kind,
            file: upload.fileName,
            rows: rows.length,
            ready: plan.length,
            refused: rows.length - plan.length,
          },
        },
      });
      return created;
    });
    return this.view(job, false);
  }

  /** GET /imports: newest first. Errors are cut to the first few; the job has them all. */
  async list(
    actor: Actor | undefined,
    query: unknown,
  ): Promise<{ items: ImportJobView[]; total: number; page: number; pageSize: number }> {
    this.requireStaff(actor, 'imports.run');
    const q = parseInput(listSchema, query);
    const [rows, total] = await Promise.all([
      this.prisma.importJob.findMany({
        include: { createdBy: { select: { name: true } } },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (q.page - 1) * q.page_size,
        take: q.page_size,
      }),
      this.prisma.importJob.count(),
    ]);
    return { items: rows.map((row) => this.view(row, true)), total, page: q.page, pageSize: q.page_size };
  }

  /** GET /imports/{id}: progress, every error and the error report. */
  async get(actor: Actor | undefined, id: string): Promise<ImportJobView> {
    this.requireStaff(actor, 'imports.run');
    return this.view(await this.find(id), false);
  }

  /** POST /imports/{id}/confirm: the `imports.process` job writes the rows from the next minute. */
  async confirm(actor: Actor | undefined, id: string): Promise<ImportJobView> {
    const staff = this.requireStaff(actor, 'imports.run');
    const existing = await this.find(id);
    if (existing.kind === 'USERS' && !staffHas(staff, 'imports.users')) {
      throw new ForbiddenError('Importing member accounts needs a Super admin');
    }
    const job = await this.transactions.run(async (tx) => {
      await tx.$queryRaw`SELECT id FROM app.import_jobs WHERE id = ${id}::uuid FOR UPDATE`;
      const current = await tx.importJob.findUniqueOrThrow({ where: { id } });
      if (current.status !== 'PREVIEW_READY') {
        throw new DomainError(
          ErrorCode.INVALID_TRANSITION,
          `An import that is ${current.status.toLowerCase().replace(/_/g, ' ')} cannot be confirmed`,
          HttpStatus.CONFLICT,
        );
      }
      // Rows refused at the preview count as processed and skipped.
      const refused = current.totalRows - (current.plan as unknown[]).length;
      const updated = await tx.importJob.update({
        where: { id },
        data: { status: 'PROCESSING', confirmedAt: this.clock.now(), processedRows: refused, skipped: refused },
        include: { createdBy: { select: { name: true } } },
      });
      await this.audit.record({
        actor: auditActorOf(staff),
        action: 'import.confirm',
        entityType: 'import_job',
        entityId: id,
        changes: { after: { kind: current.kind, rows: (current.plan as unknown[]).length } },
      });
      return updated;
    });
    return this.view(job, false);
  }

  /** GET /imports/templates/{kind}: the CSV header and an example row, as a `data:` link. */
  template(actor: Actor | undefined, kind: string): { url: string; fileName: string } {
    this.requireStaff(actor, 'imports.run');
    const normalized = kind.toUpperCase();
    if (!(IMPORT_KINDS as readonly string[]).includes(normalized)) throw new NotFoundError('No template for this kind');
    const [header, example] = templateLines(normalized as ImportKind);
    return {
      url: csvDataUrl([csvLine(header), csvLine(example)]),
      fileName: `${normalized.toLowerCase()}-template.csv`,
    };
  }

  /**
   * The imports.process job: the next chunk of each confirmed import. A row the owning
   * module refuses now (taken since the preview) is skipped with an error.
   */
  async processDue(maxJobs = 5): Promise<number> {
    const jobs = await this.prisma.importJob.findMany({
      where: { status: 'PROCESSING' },
      select: { id: true },
      orderBy: { confirmedAt: 'asc' },
      take: maxJobs,
    });
    let written = 0;
    for (const { id } of jobs) {
      try {
        written += await this.processChunk(id);
      } catch (error) {
        this.logger.error({ importJobId: id, err: error }, 'Import chunk failed');
        await this.prisma.importJob.update({
          where: { id },
          data: { status: 'FAILED', finishedAt: this.clock.now() },
        });
      }
    }
    return written;
  }

  /** Daily: uploads never used for an import, and their files. */
  async purgeUploads(): Promise<number> {
    const stale = await this.prisma.importUpload.findMany({
      where: { job: null, createdAt: { lt: new Date(this.clock.now().getTime() - UPLOAD_TTL_MS) } },
      select: { id: true, bucket: true, path: true },
      take: 500,
    });
    for (const upload of stale) {
      await this.storage.remove(upload.bucket, [upload.path]).catch((error: unknown) => {
        this.logger.warn({ uploadId: upload.id, err: error }, 'Could not remove an unused import file');
      });
      await this.prisma.importUpload.delete({ where: { id: upload.id } });
    }
    return stale.length;
  }

  // ---- Checking ----

  private async check(
    kind: ImportKind,
    rows: { line: number; values: Record<string, string> }[],
  ): Promise<{ plan: PlanItem[]; errors: ImportError[] }> {
    const errors: ImportError[] = [];
    const checked: PlanItem[] = [];
    for (const row of rows) {
      const result = checkRow(kind, row.values);
      if (result.errors) result.errors.forEach((message) => errors.push({ row: row.line, message }));
      else checked.push({ line: row.line, data: result.data });
    }

    const plan: PlanItem[] = [];
    const refuse = (item: PlanItem, message: string) => errors.push({ row: item.line, message });

    if (kind === 'COMPANIES') {
      const existing = await this.companies.existingNames(checked.map((i) => (i.data as CompanyImportRow).name));
      const seen = new Set<string>();
      for (const item of checked) {
        const key = this.companies.nameKey((item.data as CompanyImportRow).name);
        if (existing.has(key)) refuse(item, 'name: a company with this name is already in the directory');
        else if (seen.has(key)) refuse(item, 'name: appears more than once in the file');
        else {
          seen.add(key);
          plan.push(item);
        }
      }
    } else if (kind === 'USERS') {
      const rowsOf = checked.map((i) => i.data as UserImportRow);
      const { byEmail, byPhone } = await this.members.idsByContact(
        rowsOf.map((r) => r.email),
        rowsOf.flatMap((r) => (r.phone ? [r.phone] : [])),
      );
      const seen = new Set<string>();
      for (const item of checked) {
        const row = item.data as UserImportRow;
        if (byEmail.has(row.email)) refuse(item, 'email: already has an account');
        else if (row.phone && byPhone.has(row.phone)) refuse(item, 'phone: already has an account');
        else if (seen.has(row.email) || (row.phone && seen.has(row.phone))) {
          refuse(item, 'email: appears more than once in the file');
        } else {
          seen.add(row.email);
          if (row.phone) seen.add(row.phone);
          plan.push(item);
        }
      }
    } else if (kind === 'ATTENDANCE') {
      const rowsOf = checked.map((i) => i.data as AttendanceImportRow);
      const { byEmail, byPhone } = await this.members.idsByContact(
        rowsOf.flatMap((r) => (r.email ? [r.email] : [])),
        rowsOf.flatMap((r) => (r.phone ? [r.phone] : [])),
      );
      const seen = new Set<string>();
      for (const item of checked) {
        const row = item.data as AttendanceImportRow;
        const userId = (row.email && byEmail.get(row.email)) || (row.phone && byPhone.get(row.phone)) || null;
        if (!userId) refuse(item, row.email ? 'email: no member has this email' : 'phone: no member has this phone');
        else if (seen.has(userId)) refuse(item, 'appears more than once in the file');
        else {
          seen.add(userId);
          plan.push({ line: item.line, data: { ...row, user_id: userId } as AttendanceImportRow });
        }
      }
    } else {
      plan.push(...checked);
    }
    errors.sort((a, b) => a.row - b.row);
    return { plan, errors };
  }

  // ---- Writing ----

  private async processChunk(id: string): Promise<number> {
    const job = await this.prisma.importJob.findUniqueOrThrow({ where: { id } });
    if (job.status !== 'PROCESSING') return 0;
    const plan = job.plan as unknown as PlanItem[];
    const done = job.processedRows - (job.totalRows - plan.length);
    const chunk = plan.slice(done, done + CHUNK);
    const newErrors: ImportError[] = [];
    let added = 0;

    switch (job.kind) {
      case 'COMPANIES': {
        const existing = await this.companies.existingNames(chunk.map((i) => (i.data as CompanyImportRow).name));
        await this.transactions.run(async (tx) => {
          for (const item of chunk) {
            const row = item.data as CompanyImportRow;
            if (existing.has(this.companies.nameKey(row.name))) {
              newErrors.push({ row: item.line, message: 'name: a company with this name was added since the preview' });
              continue;
            }
            await this.companies.createImported(tx, {
              name: row.name,
              companyType: row.company_type,
              city: row.city,
              specialization: row.specialization,
              description: row.description,
              website: row.website,
              contactEmail: row.contact_email,
              contactPhone: row.contact_phone,
              services: row.services,
            });
            added += 1;
          }
        });
        break;
      }
      case 'EVENTS':
        for (const item of chunk) {
          const row = item.data as EventImportRow;
          try {
            await this.events.createImported(job.createdByStaffId, {
              titleEn: row.title_en,
              titleAr: row.title_ar,
              descriptionEn: row.description_en,
              descriptionAr: row.description_ar,
              type: row.type,
              startsAt: new Date(row.starts_at),
              endsAt: new Date(row.ends_at),
              venue: row.venue,
              city: row.city,
              capacity: row.capacity,
              pointsForAttendance: row.points_for_attendance,
            });
            added += 1;
          } catch (error) {
            if (!(error instanceof ValidationFailedError)) throw error;
            newErrors.push({ row: item.line, message: describe(error) });
          }
        }
        break;
      case 'USERS':
        for (const item of chunk) {
          const row = item.data as UserImportRow;
          const userId = await this.memberAuth.importMember(job.createdByStaffId, {
            fullName: row.full_name,
            email: row.email,
            phone: row.phone ?? null,
            profileStatus: row.profile_status ?? 'PROFESSIONAL',
          });
          if (userId) added += 1;
          else newErrors.push({ row: item.line, message: 'email: has an account since the preview' });
        }
        break;
      case 'ATTENDANCE': {
        const result = await this.events.importAttendance(
          job.createdByStaffId,
          job.eventId as string,
          chunk.map((item) => {
            const row = item.data as AttendanceImportRow & { user_id: string };
            return { userId: row.user_id, attendedAt: row.attended_at ? new Date(row.attended_at) : null };
          }),
        );
        added = result.added;
        // Already marked attended: not an error, just nothing to add.
        break;
      }
    }

    const skippedNow = chunk.length - added;
    const finished = done + chunk.length >= plan.length;
    const errors = [...(job.errors as unknown as ImportError[]), ...newErrors].sort((a, b) => a.row - b.row);
    await this.transactions.run(async (tx) => {
      await tx.importJob.update({
        where: { id },
        data: {
          processedRows: job.processedRows + chunk.length,
          added: job.added + added,
          skipped: job.skipped + skippedNow,
          errors: errors as unknown as Prisma.InputJsonArray,
          ...(finished
            ? {
                status: job.skipped + skippedNow > 0 ? 'DONE_WITH_ERRORS' : 'DONE',
                finishedAt: this.clock.now(),
                // The rows (emails, phones) are written now: keep no copy of them (PDPL).
                plan: [],
              }
            : {}),
        },
      });
      if (finished) await tx.importUpload.update({ where: { id: job.uploadId }, data: { rows: [] } });
      if (finished) {
        await this.audit.record({
          actor: { type: AuditActorType.SYSTEM },
          action: 'import.finish',
          entityType: 'import_job',
          entityId: id,
          changes: { after: { kind: job.kind, added: job.added + added, skipped: job.skipped + skippedNow } },
        });
      }
    });
    return added;
  }

  // ---- Helpers ----

  private requireStaff(actor: Actor | undefined, permission: string): StaffActor {
    if (!staffHas(actor, permission)) throw new ForbiddenError();
    return actor;
  }

  private async find(id: string): Promise<JobRow> {
    if (!isUuid(id)) throw new NotFoundError('Import not found');
    const job = await this.prisma.importJob.findUnique({
      where: { id },
      include: { createdBy: { select: { name: true } } },
    });
    if (!job) throw new NotFoundError('Import not found');
    return job;
  }

  private view(row: JobRow, short: boolean): ImportJobView {
    const errors = row.errors as unknown as ImportError[];
    const plan = row.plan as unknown as PlanItem[];
    return {
      id: row.id,
      kind: row.kind,
      fileName: row.fileName,
      status: row.status,
      eventId: row.eventId,
      totalRows: row.totalRows,
      readyRows: plan.length,
      processedRows: row.processedRows,
      added: row.added,
      skipped: row.skipped,
      preview: plan.slice(0, PREVIEW_ROWS).map((item) => previewOf(item)),
      errors: short ? errors.slice(0, LIST_ERRORS) : errors,
      errorCount: errors.length,
      errorReportUrl:
        short || errors.length === 0
          ? null
          : csvDataUrl([csvLine(['row', 'message']), ...errors.map((e) => csvLine([e.row, e.message]))]),
      createdBy: row.createdBy.name,
      createdAt: row.createdAt,
      confirmedAt: row.confirmedAt,
      finishedAt: row.finishedAt,
    };
  }
}

/** A preview row: the file's row number and the values that will be written (internal ids left out). */
function previewOf(item: PlanItem): Record<string, unknown> {
  const { user_id: _userId, ...data } = item.data as Record<string, unknown>;
  void _userId;
  return { row: item.line, ...data };
}

function describe(error: ValidationFailedError): string {
  const fields = error.errors ?? {};
  const parts = Object.entries(fields).map(([field, messages]) => `${field}: ${messages.join(', ')}`);
  return parts.join('; ') || error.message;
}

/** The text of a UTF-8 file, or null when it is not text (binary, or another encoding). */
function decodeUtf8(bytes: Buffer): string | null {
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return text.includes('\u0000') ? null : text;
  } catch {
    return null;
  }
}
