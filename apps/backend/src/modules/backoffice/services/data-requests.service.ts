import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { z } from 'zod';
import { CLOCK, Clock } from '../../../common/clock/clock';
import { Actor, staffHas } from '../../../common/context/actor';
import { DomainError, ErrorCode, ForbiddenError, NotFoundError, UnauthenticatedError } from '../../../common/errors';
import { isUuid, uuidv7 } from '../../../common/ids/uuid-v7';
import { parseInput } from '../../../common/validation/parse-input';
import { AppConfig } from '../../../config/app.config';
import { Prisma } from '../../../generated/prisma/client';
import { PrismaService, TransactionRunner } from '../../../platform/database';
import { OutboxWriter } from '../../../platform/outbox';
import { STORAGE_PORT, StoragePort } from '../../../platform/storage';
import { AuditActorType, AuditLogger, auditActorOf } from '../../audit';
import { MemberAuthService } from '../../identity';

export const DATA_REQUEST_TYPES = ['DOWNLOAD', 'DELETE'] as const;
export type DataRequestType = (typeof DATA_REQUEST_TYPES)[number];

/** contracts/app and contracts/admin `DataRequest`. */
export interface DataRequestView {
  id: string;
  type: DataRequestType;
  status: 'QUEUED' | 'PROCESSING' | 'DONE' | 'FAILED';
  requestedBy: 'MEMBER' | 'STAFF';
  createdAt: Date;
  dueAt: Date;
  completedAt: Date | null;
  /** DOWNLOAD: until when the emailed link works. */
  expiresAt: Date | null;
}

/** PDPL: a data subject request is answered within 30 days. */
const PDPL_DEADLINE_MS = 30 * 24 * 3600_000;
/** The emailed download link works this long; then the file is removed. */
const DOWNLOAD_TTL_SECONDS = 7 * 24 * 3600;
const MAX_ATTEMPTS = 3;
const STALE_PROCESSING_MS = 15 * 60_000;
const DELETED_NAME = 'Deleted member';

const requestSchema = z.object({ type: z.enum(DATA_REQUEST_TYPES, { error: 'must be DOWNLOAD or DELETE' }) }).strict();

type Row = Prisma.DataRequestGetPayload<object>;

/**
 * Data subject requests (PDPL, D10; contracts/app POST /me/data-requests, contracts/admin
 * POST /users/{id}/data-requests). The `data-requests.process` job answers them:
 * DOWNLOAD writes the member's data as JSON to the private bucket and emails them a link
 * (7 days); DELETE erases the account. Erasure keeps the users row (anonymised, so
 * applications, points and tickets keep their shape) and removes or scrubs every copy of the
 * member's name, email, phone and profile. Append-only records keep only the user id:
 * audit rows never held contact details (redact.ts), the points ledger holds none.
 */
@Injectable()
export class DataRequestsService {
  private readonly logger = new Logger(DataRequestsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly transactions: TransactionRunner,
    private readonly audit: AuditLogger,
    private readonly outbox: OutboxWriter,
    private readonly config: AppConfig,
    private readonly memberAuth: MemberAuthService,
    @Inject(STORAGE_PORT) private readonly storage: StoragePort,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** POST /me/data-requests: the signed-in member (individual or company account). */
  async requestForSelf(actor: Actor | undefined, input: unknown): Promise<DataRequestView> {
    if (actor?.kind !== 'member' && actor?.kind !== 'company') throw new UnauthenticatedError();
    const { type } = parseInput(requestSchema, input);
    return this.create(actor.userId, type, null, { type: AuditActorType.USER, userId: actor.userId });
  }

  /** GET /me/data-requests: the member's own, newest first. */
  async listForSelf(actor: Actor | undefined): Promise<DataRequestView[]> {
    if (actor?.kind !== 'member' && actor?.kind !== 'company') throw new UnauthenticatedError();
    return this.listFor(actor.userId);
  }

  /** POST /users/{id}/data-requests (`users.data_requests`, Super admin): on the member's behalf. */
  async requestByStaff(actor: Actor | undefined, userId: string, input: unknown): Promise<DataRequestView> {
    if (!staffHas(actor, 'users.data_requests')) throw new ForbiddenError();
    const { type } = parseInput(requestSchema, input);
    const user = isUuid(userId)
      ? await this.prisma.user.findUnique({ where: { id: userId }, select: { id: true } })
      : null;
    if (!user) throw new NotFoundError('User not found');
    return this.create(userId, type, actor.staffId, auditActorOf(actor));
  }

  /** GET /users/{id}/data-requests (`users.data_requests`). */
  async listByStaff(actor: Actor | undefined, userId: string): Promise<DataRequestView[]> {
    if (!staffHas(actor, 'users.data_requests')) throw new ForbiddenError();
    if (!isUuid(userId)) throw new NotFoundError('User not found');
    return this.listFor(userId);
  }

  /** The data-requests.process job. */
  async processDue(limit = 5): Promise<number> {
    const now = this.clock.now();
    const claimed = await this.prisma.$queryRaw<{ id: string }[]>`
      UPDATE app.data_requests SET status = 'PROCESSING', attempts = attempts + 1, updated_at = ${now}
       WHERE id IN (
         SELECT id FROM app.data_requests
          WHERE status = 'QUEUED'
             OR (status = 'PROCESSING' AND updated_at < ${new Date(now.getTime() - STALE_PROCESSING_MS)})
          ORDER BY created_at, id
          LIMIT ${limit}
          FOR UPDATE SKIP LOCKED)
      RETURNING id`;
    let done = 0;
    for (const { id } of claimed) {
      const row = await this.prisma.dataRequest.findUniqueOrThrow({ where: { id } });
      try {
        if (row.type === 'DOWNLOAD') await this.buildDownload(row);
        else await this.erase(row);
        done += 1;
      } catch (error) {
        this.logger.error({ dataRequestId: id, err: error }, 'Data request failed');
        await this.prisma.dataRequest.update({
          where: { id },
          data: {
            status: row.attempts >= MAX_ATTEMPTS ? 'FAILED' : 'QUEUED',
            lastError: error instanceof Error ? error.message.slice(0, 500) : 'Unknown error',
          },
        });
      }
    }
    return done;
  }

  /** Daily: download files whose link has expired. */
  async purgeDownloads(): Promise<number> {
    const due = await this.prisma.dataRequest.findMany({
      where: { type: 'DOWNLOAD', path: { not: null }, expiresAt: { lte: this.clock.now() } },
      select: { id: true, bucket: true, path: true },
    });
    for (const row of due) {
      if (row.bucket && row.path) await this.storage.remove(row.bucket, [row.path]).catch(() => undefined);
      await this.prisma.dataRequest.update({ where: { id: row.id }, data: { bucket: null, path: null } });
    }
    return due.length;
  }

  // ---- Answering ----

  private async buildDownload(row: Row): Promise<void> {
    const data = await this.collect(row.userId);
    const bytes = Buffer.from(JSON.stringify(data, null, 2), 'utf8');
    const bucket = this.config.storage.privateBucket;
    const path = `data-requests/${row.id}.json`;
    await this.storage.upload(bucket, path, bytes, 'application/json');
    const url = await this.storage.createSignedDownloadUrl(bucket, path, DOWNLOAD_TTL_SECONDS);
    const now = this.clock.now();
    await this.transactions.run(async (tx) => {
      await tx.dataRequest.update({
        where: { id: row.id },
        data: {
          status: 'DONE',
          bucket,
          path,
          completedAt: now,
          expiresAt: new Date(now.getTime() + DOWNLOAD_TTL_SECONDS * 1000),
          lastError: null,
        },
      });
      await this.audit.record({
        actor: { type: AuditActorType.SYSTEM },
        action: 'data_request.complete',
        entityType: 'data_request',
        entityId: row.id,
        changes: { after: { type: 'DOWNLOAD', user_id: row.userId } },
      });
      // The member hears about it by email (notifications looks the address up itself).
      await this.outbox.emit({
        name: 'data_request.download_ready',
        aggregateType: 'data_request',
        aggregateId: row.id,
        actor: { type: 'SYSTEM', user_id: null },
        data: { data_request_id: row.id, user_id: row.userId, url },
      });
    });
  }

  /**
   * Erasure. One transaction for the database; files and the sign-in account follow. Kept:
   * the anonymised users row, applications (no name), event registrations, points, tickets
   * (by id), audit rows. Removed: profile content, experience, projects, skills, comments,
   * likes, saves, follows, devices, notifications, preferences, verification documents,
   * sign-in codes, activity days. A company the member ran becomes unclaimed.
   */
  private async erase(row: Row): Promise<void> {
    const now = this.clock.now();
    const userId = row.userId;
    const documents = await this.prisma.verificationDocument.findMany({
      where: { request: { userId } },
      select: { bucket: true, path: true },
    });
    // Earlier copies of the member's data (DOWNLOAD files) go too.
    const downloads = await this.prisma.dataRequest.findMany({
      where: { userId, type: 'DOWNLOAD', path: { not: null } },
      select: { bucket: true, path: true },
    });

    await this.transactions.run(async (tx) => {
      // Profile content, kept only as an empty shell (the row is the member's anchor).
      await tx.profileExperience.deleteMany({ where: { userId } });
      await tx.profileProject.deleteMany({ where: { userId } });
      await tx.profileSkill.deleteMany({ where: { userId } });
      await tx.profile.updateMany({
        where: { userId },
        data: {
          headline: '',
          city: '',
          about: '',
          industry: null,
          currentCompany: null,
          availabilityNote: null,
          interests: [],
          shareEmail: false,
          sharePhone: false,
        },
      });

      // Copies of the name: applications keep their status for the company, not the person.
      await tx.$executeRaw`
        UPDATE app.applications
           SET applicant = jsonb_build_object('name', ${DELETED_NAME}::text, 'headline', '', 'profileStatus',
                 coalesce(applicant->>'profileStatus', 'PROFESSIONAL'), 'verified', false, 'city', '', 'skills', '[]'::jsonb),
               message = NULL
         WHERE applicant_user_id = ${userId}::uuid`;

      // What the member wrote or followed in public.
      await tx.articleComment.deleteMany({ where: { authorUserId: userId } });
      await tx.articleLike.deleteMany({ where: { userId } });
      await tx.articleSave.deleteMany({ where: { userId } });
      await tx.$executeRaw`
        UPDATE app.companies c SET followers_count = greatest(c.followers_count - 1, 0)
          FROM app.company_follows f WHERE f.company_id = c.id AND f.user_id = ${userId}::uuid`;
      await tx.companyFollow.deleteMany({ where: { userId } });

      // A company the member's account ran stays listed, unclaimed (database-entities.md).
      await tx.company.updateMany({ where: { accountUserId: userId }, data: { accountUserId: null } });
      // The work email given with a page claim.
      await tx.$executeRaw`
        UPDATE app.page_claims SET email = 'deleted-' || id || '@deleted.invalid' WHERE claimant_user_id = ${userId}::uuid`;

      // Notifications and devices.
      await tx.notification.deleteMany({ where: { recipientUserId: userId } });
      await tx.notificationPreference.deleteMany({ where: { userId } });
      await tx.memberDevice.deleteMany({ where: { userId } });

      // Verification: the documents go; the decisions (append-only) keep the request id.
      await tx.verificationDocument.deleteMany({ where: { request: { userId } } });
      await tx.verificationRequest.updateMany({ where: { userId }, data: { decisionNote: null } });

      // Open requests of the member are answered by the erasure.
      await tx.dataRequest.updateMany({
        where: { userId, status: 'QUEUED', id: { not: row.id } },
        data: { status: 'DONE', completedAt: now },
      });
      await tx.dataRequest.updateMany({ where: { userId, type: 'DOWNLOAD' }, data: { bucket: null, path: null } });

      await this.memberAuth.eraseAccount(tx, userId, now);

      await tx.dataRequest.update({
        where: { id: row.id },
        data: { status: 'DONE', completedAt: now, lastError: null },
      });
      await this.audit.record({
        actor: { type: AuditActorType.SYSTEM },
        action: 'data_request.complete',
        entityType: 'data_request',
        entityId: row.id,
        changes: { after: { type: 'DELETE', user_id: userId } },
      });
      await this.outbox.emit({
        name: 'user.erased',
        aggregateType: 'user',
        aggregateId: userId,
        actor: { type: 'SYSTEM', user_id: null },
        data: { user_id: userId },
      });
    });

    for (const document of [...documents, ...downloads]) {
      if (!document.bucket || !document.path) continue;
      await this.storage.remove(document.bucket, [document.path]).catch((error: unknown) => {
        this.logger.warn({ dataRequestId: row.id, err: error }, 'Could not remove a verification document');
      });
    }
    await this.memberAuth.deleteSignIn(userId).catch((error: unknown) => {
      // The account can no longer sign in anyway (sessions revoked, email replaced).
      this.logger.warn({ dataRequestId: row.id, err: error }, 'Could not delete the sign-in account');
    });
  }

  /** Everything the platform holds about the member, by area (the DOWNLOAD file). */
  private async collect(userId: string): Promise<Record<string, unknown>> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      include: {
        profile: true,
        profileExperiences: { orderBy: { startDate: 'desc' } },
        profileProjects: { orderBy: { year: 'desc' } },
        profileSkills: { include: { skill: { select: { nameEn: true } } } },
        company: { select: { id: true, name: true, companyType: true, city: true, createdAt: true } },
        verificationRequest: { select: { status: true, submittedAt: true, decidedAt: true } },
        notificationPreferences: { select: { notificationType: true, channel: true, enabled: true } },
        companyFollows: { select: { createdAt: true, company: { select: { name: true } } } },
        applications: {
          select: { submittedAt: true, status: true, message: true, listing: true },
          orderBy: { submittedAt: 'desc' },
        },
        eventRegistrations: {
          select: {
            status: true,
            registeredAt: true,
            attendanceVerifiedAt: true,
            pointsAwarded: true,
            event: { select: { titleEn: true, startsAt: true } },
          },
        },
        pointEntries: {
          select: { amount: true, type: true, title: true, createdAt: true },
          orderBy: { createdAt: 'desc' },
        },
        redemptions: {
          select: { pointsSpent: true, status: true, createdAt: true, reward: { select: { titleEn: true } } },
        },
        articleComments: { select: { text: true, createdAt: true, article: { select: { headlineEn: true } } } },
        supportTickets: {
          select: {
            number: true,
            subject: true,
            status: true,
            createdAt: true,
            messages: {
              where: { internal: false },
              select: { authorType: true, body: true, createdAt: true },
              orderBy: { createdAt: 'asc' },
            },
          },
        },
      },
    });
    return {
      exported_at: this.clock.now().toISOString(),
      account: {
        id: user.id,
        account_type: user.accountType,
        full_name: user.fullName,
        email: user.email,
        phone: user.phone,
        status: user.status,
        profile_status: user.profileStatus,
        language: user.locale,
        joined_at: user.createdAt.toISOString(),
        last_active_at: user.lastActiveAt?.toISOString() ?? null,
      },
      profile: user.profile
        ? {
            headline: user.profile.headline,
            city: user.profile.city,
            about: user.profile.about,
            industry: user.profile.industry,
            current_company: user.profile.currentCompany,
            availability: user.profile.availability,
            interests: user.profile.interests,
            share_email: user.profile.shareEmail,
            share_phone: user.profile.sharePhone,
          }
        : null,
      experience: user.profileExperiences,
      projects: user.profileProjects,
      skills: user.profileSkills.map((s) => s.skill.nameEn),
      company: user.company,
      verification: user.verificationRequest,
      notification_preferences: user.notificationPreferences,
      following: user.companyFollows.map((f) => ({ company: f.company.name, since: f.createdAt })),
      applications: user.applications,
      events: user.eventRegistrations,
      points: user.pointEntries,
      redemptions: user.redemptions,
      comments: user.articleComments,
      support_tickets: user.supportTickets,
    };
  }

  // ---- Helpers ----

  private async create(
    userId: string,
    type: DataRequestType,
    staffId: string | null,
    actor: Parameters<AuditLogger['record']>[0]['actor'],
  ): Promise<DataRequestView> {
    const now = this.clock.now();
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { deletedAt: true } });
    if (user?.deletedAt) {
      throw new DomainError(ErrorCode.INVALID_TRANSITION, 'This account has been deleted', HttpStatus.CONFLICT);
    }
    try {
      const row = await this.transactions.run(async (tx) => {
        const created = await tx.dataRequest.create({
          data: {
            id: uuidv7(now.getTime()),
            userId,
            type,
            requestedByStaffId: staffId,
            dueAt: new Date(now.getTime() + PDPL_DEADLINE_MS),
            createdAt: now,
          },
        });
        await this.audit.record({
          actor,
          action: 'data_request.create',
          entityType: 'data_request',
          entityId: created.id,
          changes: { after: { type, user_id: userId } },
        });
        return created;
      });
      return view(row);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new DomainError(
          ErrorCode.CONFLICT,
          `A ${type.toLowerCase()} request is already being handled`,
          HttpStatus.CONFLICT,
        );
      }
      throw error;
    }
  }

  private async listFor(userId: string): Promise<DataRequestView[]> {
    const rows = await this.prisma.dataRequest.findMany({
      where: { userId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
    return rows.map(view);
  }
}

function view(row: Row): DataRequestView {
  return {
    id: row.id,
    type: row.type,
    status: row.status,
    requestedBy: row.requestedByStaffId ? 'STAFF' : 'MEMBER',
    createdAt: row.createdAt,
    dueAt: row.dueAt,
    completedAt: row.completedAt,
    expiresAt: row.expiresAt,
  };
}
