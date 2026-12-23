import { randomBytes } from 'node:crypto';
import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { z } from 'zod';
import { CLOCK, Clock } from '../../../common/clock/clock';
import { Actor, staffHas } from '../../../common/context/actor';
import { RequestContext } from '../../../common/context/request-context';
import { normalizeArabic } from '../../../common/text';
import {
  ConflictError,
  DomainError,
  ErrorCode,
  FieldErrors,
  ForbiddenError,
  NotFoundError,
  UnauthenticatedError,
  ValidationFailedError,
} from '../../../common/errors';
import { Prisma } from '../../../generated/prisma/client';
import { PrismaService, TransactionRunner, Tx } from '../../../platform/database';
import { OutboxWriter } from '../../../platform/outbox';
import { AuditActorType, AuditLogger, auditActorOf } from '../../audit';
import { normalizePhone } from '../domain/phone-code';
import { AuthTokens, MEMBER_AUTH_PROVIDER, MemberAuthProvider } from '../infrastructure/member-auth-provider';

const email = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .regex(/^[^@\s]+@[^@\s]+\.[^@\s]+$/, 'must be an email address');
// 72 bytes is the bcrypt limit Supabase Auth hashes with.
const password = z.string().min(8, 'must be at least 8 characters').max(72, 'must be at most 72 characters');
const phone = z.string().transform((value, ctx) => {
  const normalized = normalizePhone(value);
  if (!normalized) ctx.addIssue({ code: 'custom', message: 'must be an international number like +966501234567' });
  return normalized ?? '';
});

const registerSchema = z
  .object({
    full_name: z.string().trim().min(2, 'must be at least 2 characters').max(120),
    email,
    phone,
    password,
    account_type: z.enum(['INDIVIDUAL', 'COMPANY']),
    profile_status: z.enum(['PROFESSIONAL', 'STUDENT']).optional(),
    company: z
      .object({
        name: z.string().trim().min(1, 'is required').max(200),
        company_type: z.enum([
          'EVENT_ORGANIZER',
          'SUPPLIER',
          'VENUE',
          'PRODUCTION',
          'AGENCY',
          'SERVICE_PROVIDER',
          'OTHER',
        ]),
      })
      .strict()
      .optional(),
  })
  .strict()
  .superRefine((input, ctx) => {
    if (input.account_type === 'COMPANY') {
      if (!input.company) ctx.addIssue({ code: 'custom', path: ['company'], message: 'is required for a company' });
      if (input.profile_status) {
        ctx.addIssue({ code: 'custom', path: ['profile_status'], message: 'is for individuals only' });
      }
    } else if (input.company) {
      ctx.addIssue({ code: 'custom', path: ['company'], message: 'is for company accounts only' });
    }
  });

export type RegisterInput = z.infer<typeof registerSchema>;

/** Runs inside the registration transaction after the user row is written (company creation). */
export type OnRegistered = (tx: Tx, user: { id: string }, input: RegisterInput) => Promise<void>;

const loginSchema = z.object({ email, password: z.string().min(1).max(200), remember_me: z.boolean().optional() });
const refreshSchema = z.object({ refresh_token: z.string().min(1).max(4096) });
const forgotSchema = z.object({ email });
const resetSchema = z.object({ token: z.string().min(1).max(4096), password });

export interface AuthenticatedMember {
  userId: string;
  accountType: 'INDIVIDUAL' | 'COMPANY';
  isStudent: boolean;
  sessionId: string;
  accessToken: string;
  expiresAt: Date;
}

function parse<T extends z.ZodTypeAny>(schema: T, input: unknown): z.infer<T> {
  const parsed = schema.safeParse(input ?? {});
  if (parsed.success) return parsed.data;
  const errors: FieldErrors = {};
  for (const issue of parsed.error.issues) (errors[issue.path.join('.') || '(body)'] ??= []).push(issue.message);
  throw new ValidationFailedError(errors);
}

const invalidCredentials = () =>
  new DomainError(ErrorCode.INVALID_CREDENTIALS, 'Wrong email or password', HttpStatus.UNAUTHORIZED);

/**
 * Member sign-in (contracts/app /auth/*, ADR-003 amended, BQ-78). The provider holds
 * credentials and sessions; `users` holds the account. Every session handed out
 * belongs to an ACTIVE `users` row.
 */
@Injectable()
export class MemberAuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly transactions: TransactionRunner,
    private readonly audit: AuditLogger,
    private readonly outbox: OutboxWriter,
    @Inject(MEMBER_AUTH_PROVIDER) private readonly provider: MemberAuthProvider,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /**
   * Creates the account and signs it in. A COMPANY registration needs `onRegistered`
   * (the companies module creates the company in the same transaction).
   */
  async register(input: unknown, onRegistered?: OnRegistered): Promise<AuthTokens> {
    const data = parse(registerSchema, input);
    if (data.account_type === 'COMPANY' && !onRegistered) {
      throw new Error('Company registration goes through the companies module');
    }
    await this.assertIdentifiersFree(data.email, data.phone);

    const created = await this.provider.createUser({ email: data.email, password: data.password });
    if (!created) throw new ConflictError('This email already has an account', ErrorCode.EMAIL_TAKEN);

    try {
      await this.transactions.run(async (tx) => {
        await tx.user.create({
          data: {
            id: created.userId,
            accountType: data.account_type,
            fullName: data.full_name,
            fullNameNormalized: normalizeArabic(data.full_name),
            email: data.email,
            phone: data.phone,
            profileStatus: data.account_type === 'INDIVIDUAL' ? (data.profile_status ?? 'PROFESSIONAL') : null,
            locale: RequestContext.locale(),
          },
        });
        await onRegistered?.(tx, { id: created.userId }, data);
        await this.audit.record({
          actor: { type: AuditActorType.USER, userId: created.userId },
          action: 'user.register',
          entityType: 'user',
          entityId: created.userId,
          changes: { after: { account_type: data.account_type } },
        });
        await this.outbox.emit({
          name: 'user.registered',
          aggregateType: 'user',
          aggregateId: created.userId,
          actor: { type: 'USER', user_id: created.userId },
          data: { user_id: created.userId, channel: 'email' },
        });
      });
    } catch (error) {
      await this.provider.deleteUser(created.userId);
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        // Another registration took the email or phone in the meantime.
        await this.assertIdentifiersFree(data.email, data.phone);
      }
      throw error;
    }

    const tokens = await this.provider.signInWithPassword(data.email, data.password);
    if (!tokens) throw new Error('Could not sign in a newly registered account');
    await this.touchSignIn(tokens.userId);
    return tokens;
  }

  /**
   * An individual's account from an import file (`imports.users`): created with a random
   * password and no session. The member signs in with a phone code or resets the password.
   * Audited as the staff member who confirmed the import. Returns the new user id, or null
   * when the email or phone already has an account.
   */
  async importMember(
    staffId: string,
    row: { fullName: string; email: string; phone: string | null; profileStatus: 'PROFESSIONAL' | 'STUDENT' },
  ): Promise<string | null> {
    const taken = await this.prisma.user.count({
      where: { OR: [{ email: row.email }, ...(row.phone ? [{ phone: row.phone }] : [])] },
    });
    if (taken > 0) return null;
    const created = await this.provider.createUser({
      email: row.email,
      password: randomBytes(24).toString('base64url'),
    });
    if (!created) return null;
    try {
      await this.transactions.run(async (tx) => {
        await tx.user.create({
          data: {
            id: created.userId,
            accountType: 'INDIVIDUAL',
            fullName: row.fullName,
            fullNameNormalized: normalizeArabic(row.fullName),
            email: row.email,
            phone: row.phone,
            profileStatus: row.profileStatus,
            locale: 'ar',
          },
        });
        await this.audit.record({
          actor: { type: AuditActorType.STAFF, userId: staffId },
          action: 'user.import',
          entityType: 'user',
          entityId: created.userId,
          changes: { after: { account_type: 'INDIVIDUAL', source: 'import' } },
        });
      });
    } catch (error) {
      await this.provider.deleteUser(created.userId);
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return null;
      throw error;
    }
    return created.userId;
  }

  /**
   * Erases a member's account (PDPL data request, run by the back office): the sign-in
   * account is deleted and the users row stays, anonymised, so history keeps its shape.
   * Sign-in codes, sign-out records and activity days go. Idempotent.
   */
  async eraseAccount(tx: Tx, userId: string, at: Date): Promise<void> {
    const user = await tx.user.findUnique({ where: { id: userId }, select: { phone: true, deletedAt: true } });
    if (!user || user.deletedAt) return;
    await tx.phoneSignInCode.deleteMany({
      where: { OR: [{ userId }, ...(user.phone ? [{ phone: user.phone }] : [])] },
    });
    await tx.revokedMemberSession.deleteMany({ where: { userId } });
    await tx.userActivityDay.deleteMany({ where: { userId } });
    await tx.user.update({
      where: { id: userId },
      data: {
        fullName: 'Deleted member',
        fullNameNormalized: '',
        email: `deleted-${userId}@deleted.invalid`,
        phone: null,
        emailVerifiedAt: null,
        phoneVerifiedAt: null,
        status: 'SUSPENDED',
        suspendedAt: at,
        sessionsRevokedAt: at,
        lastSignInAt: null,
        lastActiveAt: null,
        deletedAt: at,
      },
    });
  }

  /** The sign-in account of an erased member; after the database changes are committed. */
  async deleteSignIn(userId: string): Promise<void> {
    await this.provider.deleteUser(userId);
  }

  async login(input: unknown): Promise<AuthTokens> {
    const data = parse(loginSchema, input);
    const tokens = await this.provider.signInWithPassword(data.email, data.password);
    if (!tokens) throw invalidCredentials();
    const user = await this.prisma.user.findUnique({ where: { id: tokens.userId }, select: { status: true } });
    if (user?.status !== 'ACTIVE') {
      await this.provider.signOut(tokens.accessToken);
      throw invalidCredentials();
    }
    await this.touchSignIn(tokens.userId);
    return tokens;
  }

  async refresh(input: unknown): Promise<AuthTokens> {
    const data = parse(refreshSchema, input);
    const tokens = await this.provider.refresh(data.refresh_token);
    if (!tokens) throw new UnauthenticatedError('Refresh token is invalid or expired');
    const user = await this.prisma.user.findUnique({ where: { id: tokens.userId }, select: { status: true } });
    if (user?.status !== 'ACTIVE') {
      await this.provider.signOut(tokens.accessToken);
      throw new UnauthenticatedError();
    }
    await this.prisma.user.updateMany({ where: { id: tokens.userId }, data: { locale: RequestContext.locale() } });
    return tokens;
  }

  /** Ends the caller's session; its access token is refused from now on (AUTH-02). */
  async logout(member: AuthenticatedMember): Promise<void> {
    await this.provider.signOut(member.accessToken);
    await this.prisma.revokedMemberSession.upsert({
      where: { sessionId: member.sessionId },
      create: { sessionId: member.sessionId, userId: member.userId, expiresAt: member.expiresAt },
      update: {},
    });
  }

  /** Always succeeds, so the answer never reveals whether the email has an account. */
  async forgotPassword(input: unknown): Promise<void> {
    const data = parse(forgotSchema, input);
    const user = await this.prisma.user.findUnique({ where: { email: data.email }, select: { status: true } });
    if (user?.status === 'ACTIVE') await this.provider.sendPasswordReset(data.email);
  }

  /**
   * Staff support action (contracts/admin POST /users/{id}/password-reset,
   * `users.support_actions`): emails the member a reset link. The member chooses the new
   * password; staff never see or set it.
   */
  async sendResetLinkFor(actor: Actor | undefined, userId: string): Promise<void> {
    if (!staffHas(actor, 'users.support_actions')) throw new ForbiddenError();
    const user = z.string().uuid().safeParse(userId).success
      ? await this.prisma.user.findUnique({ where: { id: userId }, select: { email: true } })
      : null;
    if (!user) throw new NotFoundError('User not found');
    await this.provider.sendPasswordReset(user.email);
    await this.transactions.run(() =>
      this.audit.record({
        actor: auditActorOf(actor),
        action: 'user.password_reset.send',
        entityType: 'user',
        entityId: userId,
      }),
    );
  }

  /**
   * Sets a new password from the emailed link and ends every session (security-and-audit
   * §2). `user.password.changed` sends the member a security alert.
   */
  async resetPassword(input: unknown): Promise<void> {
    const data = parse(resetSchema, input);
    const result = await this.provider.resetPassword(data.token, data.password);
    if (!result) throw new ValidationFailedError({ token: ['is invalid or has expired'] });
    await this.transactions.run(async (tx) => {
      await tx.user.updateMany({ where: { id: result.userId }, data: { sessionsRevokedAt: this.clock.now() } });
      await this.audit.record({
        actor: { type: AuditActorType.USER, userId: result.userId },
        action: 'user.password.reset',
        entityType: 'user',
        entityId: result.userId,
      });
      await this.outbox.emit({
        name: 'user.password.changed',
        aggregateType: 'user',
        aggregateId: result.userId,
        actor: { type: 'USER', user_id: result.userId },
        data: { user_id: result.userId },
      });
    });
  }

  /**
   * The member behind an access token, or 401: the token must verify, its session must
   * not be signed out, it must be newer than the last password reset, and the account
   * must be ACTIVE.
   */
  async authenticate(accessToken: string): Promise<AuthenticatedMember> {
    const access = await this.provider.verifyAccessToken(accessToken);
    const [user, revoked] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: access.userId },
        select: { status: true, accountType: true, profileStatus: true, sessionsRevokedAt: true },
      }),
      this.prisma.revokedMemberSession.findUnique({
        where: { sessionId: access.sessionId },
        select: { sessionId: true },
      }),
    ]);
    if (
      !user ||
      user.status !== 'ACTIVE' ||
      revoked ||
      (user.sessionsRevokedAt && access.issuedAt.getTime() < user.sessionsRevokedAt.getTime())
    ) {
      throw new UnauthenticatedError();
    }
    return {
      userId: access.userId,
      accountType: user.accountType,
      isStudent: user.profileStatus === 'STUDENT',
      sessionId: access.sessionId,
      accessToken,
      expiresAt: access.expiresAt,
    };
  }

  /** The actor for an authenticated member (individuals; Company Accounts get theirs from companies). */
  static memberActor(member: AuthenticatedMember): Actor {
    return { kind: 'member', userId: member.userId, isStudent: member.isStudent };
  }

  /** A session for an account the API authenticated itself (phone code). */
  async sessionFor(userId: string): Promise<AuthTokens> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { email: true } });
    const tokens = await this.provider.createSession({ userId, email: user.email });
    await this.touchSignIn(userId);
    return tokens;
  }

  private async assertIdentifiersFree(emailValue: string, phoneValue: string): Promise<void> {
    const taken = await this.prisma.user.findMany({
      where: { OR: [{ email: emailValue }, { phone: phoneValue }] },
      select: { email: true, phone: true },
    });
    if (taken.some((u) => u.email === emailValue)) {
      throw new ConflictError('This email already has an account', ErrorCode.EMAIL_TAKEN);
    }
    if (taken.some((u) => u.phone === phoneValue)) {
      throw new ConflictError('This phone number already has an account', ErrorCode.PHONE_TAKEN);
    }
  }

  /** Records the sign-in and the request language, which notifications are sent in. */
  private async touchSignIn(userId: string): Promise<void> {
    await this.prisma.user.updateMany({
      where: { id: userId },
      data: { lastSignInAt: this.clock.now(), locale: RequestContext.locale() },
    });
  }
}
