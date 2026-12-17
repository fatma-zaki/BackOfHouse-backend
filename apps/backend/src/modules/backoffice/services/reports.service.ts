import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { z } from 'zod';
import { CLOCK, Clock } from '../../../common/clock/clock';
import { Actor, StaffActor, staffHas } from '../../../common/context/actor';
import { DomainError, ErrorCode, ForbiddenError, NotFoundError } from '../../../common/errors';
import { isUuid } from '../../../common/ids/uuid-v7';
import { riyadhDay } from '../../../common/time/riyadh';
import { parseInput } from '../../../common/validation/parse-input';
import type { Prisma } from '../../../generated/prisma/client';
import { PrismaService, TransactionRunner } from '../../../platform/database';
import { AuditLogger, auditActorOf } from '../../audit';
import { Period, rangeSchema, resolvePeriod } from '../domain/metrics';
import {
  exportRequestSchema,
  ExportFormat,
  ExportRequestInput,
  personalColumnsAsked,
  REPORT_DEFINITIONS,
  ReportDataset,
} from '../domain/report-datasets';

/** contracts/admin `ReportCatalogItem`. */
export interface CatalogItemView {
  dataset: ReportDataset;
  title: string;
  description: string;
  /** Rows the export would hold for the period (created in it); null for the overview PDF. */
  rowCount: number | null;
  formats: readonly ExportFormat[];
  columns: { key: string; label: string; personalData: boolean; locked: boolean }[];
}

/** contracts/admin `SavedReport`. */
export interface SavedReportView {
  id: string;
  name: string;
  description: string | null;
  export: ExportRequestInput;
  schedule: string | null;
  lastRunAt: Date | null;
  formats: ExportFormat[];
  createdAt: Date;
}

const savedInput = z
  .object({
    name: z.string({ error: 'is required' }).trim().min(1, 'is required').max(80, 'must be at most 80 characters'),
    description: z.string().trim().max(280, 'must be at most 280 characters').nullable().optional(),
    export: exportRequestSchema,
  })
  .passthrough();

/** Saved reports a staff member may keep. */
const MAX_SAVED_REPORTS = 50;

/**
 * The reports catalog and saved reports (contracts/admin /reports/catalog, /saved-reports).
 * Personal-data columns (email, phone, IP) are locked for roles without
 * `exports.personal_data`; asking for them is 403 PERSONAL_DATA_FORBIDDEN.
 */
@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly transactions: TransactionRunner,
    private readonly audit: AuditLogger,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** GET /reports/catalog (`exports.create`): every dataset with its rows in the period. */
  async catalog(actor: Actor | undefined, input: unknown): Promise<{ period: Period; items: CatalogItemView[] }> {
    const staff = this.require(actor, 'exports.create');
    const period = resolvePeriod(parseInput(rangeSchema, input ?? {}), riyadhDay(this.clock.now()));
    const canSeePersonal = staffHas(staff, 'exports.personal_data');
    const counts = await this.rowCounts(period);
    return {
      period,
      items: REPORT_DEFINITIONS.map((definition) => ({
        dataset: definition.dataset,
        title: definition.title,
        description: definition.description,
        rowCount: counts[definition.dataset],
        formats: definition.formats,
        columns: definition.columns.map((column) => ({
          key: column.key,
          label: column.label,
          personalData: column.personalData === true,
          locked: column.personalData === true && !canSeePersonal,
        })),
      })),
    };
  }

  /** GET /saved-reports (`analytics.view`): the caller's own, newest first. */
  async savedReports(actor: Actor | undefined): Promise<SavedReportView[]> {
    const staff = this.require(actor, 'analytics.view');
    const rows = await this.prisma.savedReport.findMany({
      where: { ownerStaffId: staff.staffId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
    return rows.map(savedView);
  }

  /** POST /saved-reports: a named export request, checked as an export would be. */
  async saveReport(actor: Actor | undefined, input: unknown): Promise<SavedReportView> {
    const staff = this.require(actor, 'analytics.view');
    const data = parseInput(savedInput, input);
    this.checkPersonalData(staff, data.export);
    const owned = await this.prisma.savedReport.count({ where: { ownerStaffId: staff.staffId } });
    if (owned >= MAX_SAVED_REPORTS) {
      throw new DomainError(
        ErrorCode.CONFLICT,
        `You can keep at most ${MAX_SAVED_REPORTS} saved reports; remove one first`,
        HttpStatus.CONFLICT,
      );
    }
    const row = await this.transactions.run(async (tx) => {
      const created = await tx.savedReport.create({
        data: {
          ownerStaffId: staff.staffId,
          name: data.name,
          description: data.description ?? null,
          export: data.export as unknown as Prisma.InputJsonObject,
          createdAt: this.clock.now(),
        },
      });
      await this.audit.record({
        actor: auditActorOf(staff),
        action: 'report.save',
        entityType: 'saved_report',
        entityId: created.id,
        changes: { after: { name: created.name, dataset: data.export.dataset, format: data.export.format } },
      });
      return created;
    });
    return savedView(row);
  }

  /** DELETE /saved-reports/{id}: the owner's own only (another's is not found). */
  async removeSavedReport(actor: Actor | undefined, id: string): Promise<void> {
    const staff = this.require(actor, 'analytics.view');
    const row = isUuid(id) ? await this.prisma.savedReport.findUnique({ where: { id } }) : null;
    if (!row || row.ownerStaffId !== staff.staffId) throw new NotFoundError('Saved report not found');
    await this.transactions.run(async (tx) => {
      await tx.savedReport.delete({ where: { id } });
      await this.audit.record({
        actor: auditActorOf(staff),
        action: 'report.delete',
        entityType: 'saved_report',
        entityId: id,
        changes: { before: { name: row.name } },
      });
    });
  }

  /** 403 PERSONAL_DATA_FORBIDDEN when email, phone or IP columns are named without the permission. */
  checkPersonalData(staff: StaffActor, request: ExportRequestInput): void {
    const personal = personalColumnsAsked(request);
    if (personal.length > 0 && !staffHas(staff, 'exports.personal_data')) {
      throw new ForbiddenError(
        `Only a Super admin can export ${personal.join(', ')}`,
        ErrorCode.PERSONAL_DATA_FORBIDDEN,
      );
    }
  }

  // ---- Helpers ----

  private async rowCounts(p: Period): Promise<Record<ReportDataset, number | null>> {
    const at = { gte: p.start, lt: p.end };
    const [
      users,
      companies,
      opportunities,
      applications,
      supplierRequests,
      registrations,
      ledger,
      decisions,
      moderation,
      tickets,
      audit,
    ] = await Promise.all([
      this.prisma.user.count({ where: { createdAt: at } }),
      this.prisma.company.count({ where: { createdAt: at } }),
      this.prisma.opportunity.count({ where: { createdAt: at } }),
      this.prisma.application.count({ where: { submittedAt: at } }),
      this.prisma.opportunity.count({ where: { createdAt: at, type: 'SUPPLIER_REQUEST' } }),
      this.prisma.eventRegistration.count({ where: { event: { startsAt: at } } }),
      this.prisma.pointEntry.count({ where: { createdAt: at } }),
      this.prisma.verificationDecision.count({ where: { decidedAt: at } }),
      this.prisma.moderationCase.count({ where: { createdAt: at } }),
      this.prisma.supportTicket.count({ where: { createdAt: at } }),
      this.prisma.auditLog.count({ where: { occurredAt: at, actorType: { not: 'USER' } } }),
    ]);
    return {
      USERS: users,
      COMPANIES: companies,
      OPPORTUNITIES: opportunities,
      APPLICATIONS: applications,
      SUPPLIER_REQUESTS: supplierRequests,
      EVENTS_ATTENDANCE: registrations,
      POINTS_LEDGER: ledger,
      VERIFICATION_DECISIONS: decisions,
      MODERATION: moderation,
      SUPPORT_TICKETS: tickets,
      AUDIT_LOG: audit,
      OVERVIEW: null,
    };
  }

  private require(actor: Actor | undefined, permission: string): StaffActor {
    if (!staffHas(actor, permission)) throw new ForbiddenError();
    return actor;
  }
}

function savedView(row: {
  id: string;
  name: string;
  description: string | null;
  export: Prisma.JsonValue;
  schedule: string | null;
  lastRunAt: Date | null;
  createdAt: Date;
}): SavedReportView {
  const request = row.export as unknown as ExportRequestInput;
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    export: request,
    schedule: row.schedule,
    lastRunAt: row.lastRunAt,
    formats: [request.format],
    createdAt: row.createdAt,
  };
}
