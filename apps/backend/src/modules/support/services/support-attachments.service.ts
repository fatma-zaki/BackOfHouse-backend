import { createHash } from 'node:crypto';
import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { CLOCK, Clock } from '../../../common/clock/clock';
import { Actor, staffHas } from '../../../common/context/actor';
import { DomainError, ErrorCode, ForbiddenError, ValidationFailedError } from '../../../common/errors';
import { isUuid, uuidv7 } from '../../../common/ids/uuid-v7';
import { AppConfig } from '../../../config/app.config';
import type { Prisma } from '../../../generated/prisma/client';
import { PrismaService } from '../../../platform/database';
import { MALWARE_SCANNER, MalwareScanner } from '../../../platform/scanning';
import {
  displayFileName,
  MAX_DOCUMENT_BYTES,
  sniffDocument,
  STORAGE_PORT,
  StoragePort,
} from '../../../platform/storage';

/** At most this many files on one message. */
export const MAX_ATTACHMENTS_PER_MESSAGE = 3;
/** Uploads never sent with a message are removed after this long. */
export const PENDING_ATTACHMENT_TTL_MS = 24 * 60 * 60 * 1000;

/** An uploaded file as the HTTP layer hands it over (multer memory storage). */
export interface UploadedAttachment {
  originalname?: string;
  size: number;
  buffer: Buffer;
}

/** A file on a message, with a short-lived signed download URL. */
export interface AttachmentView {
  id: string;
  name: string;
  mime: string;
  size: number;
  url: string;
}

/** Who uploads and sends: a requester (member or company account) or a staff member. */
export type Uploader = { userId: string; staffId?: undefined } | { staffId: string; userId?: undefined };

/**
 * Support attachments: PDF, JPEG or PNG up to 10 MB, checked by their real type and
 * scanned (MALWARE_SCANNER, TQ-10) before they are stored in the private bucket. A file is
 * uploaded on its own, then sent with a new ticket or a reply by the same uploader
 * (`attach`, inside the message's transaction). Files never sent are purged after a day.
 */
@Injectable()
export class SupportAttachmentsService {
  private readonly logger = new Logger(SupportAttachmentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfig,
    @Inject(STORAGE_PORT) private readonly storage: StoragePort,
    @Inject(MALWARE_SCANNER) private readonly scanner: MalwareScanner,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** POST /support/attachments (both surfaces): stores one file, not yet on any message. */
  async upload(actor: Actor | undefined, file: UploadedAttachment | undefined): Promise<AttachmentView> {
    const uploader = this.uploaderOf(actor);
    if (!file || file.size === 0) throw new ValidationFailedError({ file: ['is required'] });
    if (file.size > MAX_DOCUMENT_BYTES) {
      throw new DomainError(ErrorCode.FILE_TOO_LARGE, 'Files are limited to 10 MB', HttpStatus.PAYLOAD_TOO_LARGE);
    }
    const kind = sniffDocument(file.buffer);
    if (!kind) throw new ValidationFailedError({ file: ['must be a PDF, JPEG or PNG file'] });
    if ((await this.scanner.scan(file.buffer)) !== 'CLEAN') {
      throw new ValidationFailedError({ file: ['did not pass the virus scan'] });
    }

    const bucket = this.config.storage.privateBucket;
    const path = `support/${uuidv7()}.${kind.extension}`;
    await this.storage.upload(bucket, path, file.buffer, kind.contentType);
    try {
      const row = await this.prisma.supportAttachment.create({
        data: {
          uploaderUserId: uploader.userId ?? null,
          uploaderStaffId: uploader.staffId ?? null,
          fileName: displayFileName(file.originalname, kind.extension),
          contentType: kind.contentType,
          sizeBytes: file.size,
          sha256: createHash('sha256').update(file.buffer).digest('hex'),
          bucket,
          path,
          createdAt: this.clock.now(),
        },
      });
      return (await this.views([row]))[0]!;
    } catch (error) {
      await this.removeQuietly(bucket, path);
      throw error;
    }
  }

  /**
   * Sends the uploader's pending files with a message (inside its transaction). Every id
   * must be the uploader's own, not yet sent, and not expired; otherwise 422.
   */
  async attach(
    tx: Prisma.TransactionClient,
    uploader: Uploader,
    ids: readonly string[],
    target: { ticketId: string; messageId: string },
  ): Promise<void> {
    const unique = [...new Set(ids)];
    if (unique.length === 0) return;
    if (unique.length > MAX_ATTACHMENTS_PER_MESSAGE) {
      throw new ValidationFailedError({
        attachment_upload_ids: [`at most ${MAX_ATTACHMENTS_PER_MESSAGE} files per message`],
      });
    }
    const since = new Date(this.clock.now().getTime() - PENDING_ATTACHMENT_TTL_MS);
    const updated = await tx.supportAttachment.updateMany({
      where: {
        id: { in: unique.filter(isUuid) },
        messageId: null,
        createdAt: { gte: since },
        ...(uploader.staffId ? { uploaderStaffId: uploader.staffId } : { uploaderUserId: uploader.userId }),
      },
      data: { ticketId: target.ticketId, messageId: target.messageId },
    });
    if (updated.count !== unique.length) {
      throw new ValidationFailedError({ attachment_upload_ids: ['must be your own files, uploaded in the last day'] });
    }
  }

  /** The files on each message, with signed URLs. */
  async forMessages(messageIds: readonly string[]): Promise<Map<string, AttachmentView[]>> {
    const byMessage = new Map<string, AttachmentView[]>();
    if (messageIds.length === 0) return byMessage;
    const rows = await this.prisma.supportAttachment.findMany({
      where: { messageId: { in: [...messageIds] } },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    const views = await this.views(rows);
    rows.forEach((row, i) => {
      const list = byMessage.get(row.messageId!) ?? [];
      list.push(views[i]!);
      byMessage.set(row.messageId!, list);
    });
    return byMessage;
  }

  /** The support.attachments.purge job: removes uploads never sent within a day. */
  async purgePending(limit = 200): Promise<number> {
    const before = new Date(this.clock.now().getTime() - PENDING_ATTACHMENT_TTL_MS);
    const rows = await this.prisma.supportAttachment.findMany({
      where: { messageId: null, createdAt: { lt: before } },
      select: { id: true, bucket: true, path: true },
      orderBy: { createdAt: 'asc' },
      take: limit,
    });
    for (const row of rows) {
      const { count } = await this.prisma.supportAttachment.deleteMany({ where: { id: row.id, messageId: null } });
      if (count > 0) await this.removeQuietly(row.bucket, row.path);
    }
    return rows.length;
  }

  private async views(
    rows: { id: string; fileName: string; contentType: string; sizeBytes: number; bucket: string; path: string }[],
  ): Promise<AttachmentView[]> {
    const ttl = this.config.storage.signedUrlTtlSeconds;
    return Promise.all(
      rows.map(async (row) => ({
        id: row.id,
        name: row.fileName,
        mime: row.contentType,
        size: row.sizeBytes,
        url: await this.storage.createSignedDownloadUrl(row.bucket, row.path, ttl),
      })),
    );
  }

  private uploaderOf(actor: Actor | undefined): Uploader {
    if (actor?.kind === 'member' || actor?.kind === 'company') return { userId: actor.userId };
    if (actor?.kind === 'staff' && staffHas(actor, 'support.reply')) return { staffId: actor.staffId };
    throw new ForbiddenError();
  }

  private async removeQuietly(bucket: string, path: string): Promise<void> {
    try {
      await this.storage.remove(bucket, [path]);
    } catch (error) {
      // An orphan object is harmless (private bucket, unknown path); log it for cleanup.
      this.logger.warn({ err: error, bucket, path }, 'Could not remove a support attachment object');
    }
  }
}
