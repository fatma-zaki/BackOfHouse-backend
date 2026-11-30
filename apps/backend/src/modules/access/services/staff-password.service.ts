import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { z } from 'zod';
import { CLOCK, Clock } from '../../../common/clock/clock';
import type { Actor, StaffActor } from '../../../common/context/actor';
import { hashPassword, verifyPassword } from '../../../common/crypto/password';
import {
  DomainError,
  ErrorCode,
  FieldErrors,
  UnauthenticatedError,
  ValidationFailedError,
} from '../../../common/errors';
import { PrismaService, TransactionRunner } from '../../../platform/database';
import { AuditLogger, auditActorOf, SYSTEM_ACTOR } from '../../audit';
import { permissionsForRole, StaffRole } from '../domain/permissions';
import { normalizeEmail } from '../domain/staff';
import { NewSession, StaffSessionsService } from './staff-sessions.service';

/** Staff passwords: 12 to 128 characters (NIST 800-63B: length over composition rules). */
export const STAFF_PASSWORD_MIN = 12;
export const STAFF_PASSWORD_MAX = 128;

const newPassword = z.string().min(STAFF_PASSWORD_MIN).max(STAFF_PASSWORD_MAX);

const signInSchema = z
  .object({ email: z.string().trim().email().max(254), password: z.string().min(1).max(STAFF_PASSWORD_MAX) })
  .strict();

const changeSchema = z
  .object({ current_password: z.string().min(1).max(STAFF_PASSWORD_MAX).optional(), new_password: newPassword })
  .strict();

function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  const errors: FieldErrors = {};
  for (const issue of result.error.issues) {
    (errors[issue.path.join('.') || '(body)'] ??= []).push(issue.message);
  }
  throw new ValidationFailedError(errors);
}

export interface PasswordSignInResult extends NewSession {
  staffId: string;
}

/**
 * Staff email and password sign-in, next to Google Workspace (ADR-032 amendment).
 * One answer for every refusal (`INVALID_CREDENTIALS`: no account, no password set,
 * wrong password, disabled) after the same hashing work, so the response does not
 * reveal which staff emails exist. Sign-ins and refusals are audited.
 */
@Injectable()
export class StaffPasswordService {
  private readonly logger = new Logger(StaffPasswordService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly transactions: TransactionRunner,
    private readonly audit: AuditLogger,
    private readonly sessions: StaffSessionsService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async signIn(input: unknown, meta: { ipAddress?: string; userAgent?: string }): Promise<PasswordSignInResult> {
    const { email: rawEmail, password } = parse(signInSchema, input);
    const email = normalizeEmail(rawEmail);
    const staff = await this.prisma.staffAccount.findUnique({ where: { email } });
    const matches = await verifyPassword(password, staff?.passwordHash);

    if (!staff || !matches || staff.status === 'DISABLED') {
      const reason = !staff ? 'NO_STAFF_ACCOUNT' : !matches ? 'WRONG_PASSWORD' : 'DISABLED';
      // Audited against the account when there is one; an unknown email is only logged.
      if (staff) {
        await this.transactions.run(() =>
          this.audit.record({
            actor: SYSTEM_ACTOR,
            action: 'admin.sign_in_denied',
            entityType: 'staff_account',
            entityId: staff.id,
            changes: { after: { reason, method: 'password' } },
          }),
        );
      }
      this.logger.warn(`Staff password sign-in refused (${reason})`);
      throw new DomainError(ErrorCode.INVALID_CREDENTIALS, 'Wrong email or password', HttpStatus.UNAUTHORIZED);
    }

    const now = this.clock.now();
    return this.transactions.run(async (tx) => {
      const activated = staff.status === 'INVITED';
      await tx.staffAccount.update({
        where: { id: staff.id },
        data: {
          status: 'ACTIVE',
          ...(activated ? { activatedAt: now } : {}),
          lastSignInAt: now,
          lastActiveAt: now,
        },
      });
      const session = await this.sessions.create(tx, staff.id, meta);
      const role = staff.role as StaffRole;
      await this.audit.record({
        actor: auditActorOf({ kind: 'staff', staffId: staff.id, role, permissions: permissionsForRole(role) }),
        action: 'admin.sign_in',
        entityType: 'staff_account',
        entityId: staff.id,
        changes: activated
          ? { before: { status: 'INVITED' }, after: { status: 'ACTIVE', method: 'password' } }
          : { after: { method: 'password' } },
      });
      return { ...session, staffId: staff.id };
    });
  }

  /**
   * Sets or changes the caller's password (PUT /me/password). The current password is
   * required once one is set. Ends the caller's other sessions.
   */
  async change(actor: Actor | undefined, sessionId: string, input: unknown): Promise<void> {
    if (actor?.kind !== 'staff') throw new UnauthenticatedError();
    const { current_password: current, new_password: next } = parse(changeSchema, input);
    const staff = await this.prisma.staffAccount.findUniqueOrThrow({ where: { id: actor.staffId } });

    if (staff.passwordHash) {
      if (!current) throw new ValidationFailedError({ current_password: ['is required'] });
      if (!(await verifyPassword(current, staff.passwordHash))) {
        throw new ValidationFailedError({ current_password: ['is incorrect'] });
      }
    }
    if (next.trim().toLowerCase() === staff.email.toLowerCase()) {
      throw new ValidationFailedError({ new_password: ['must not be your email'] });
    }

    const passwordHash = await hashPassword(next);
    const now = this.clock.now();
    await this.transactions.run(async (tx) => {
      await tx.staffAccount.update({ where: { id: staff.id }, data: { passwordHash, passwordChangedAt: now } });
      await tx.adminSession.updateMany({
        where: { staffId: staff.id, revokedAt: null, id: { not: sessionId } },
        data: { revokedAt: now, revokeReason: 'PASSWORD_CHANGED' },
      });
      await this.audit.record({
        actor: auditActorOf(actor as StaffActor),
        action: staff.passwordHash ? 'admin.password_changed' : 'admin.password_set',
        entityType: 'staff_account',
        entityId: staff.id,
      });
    });
  }
}
