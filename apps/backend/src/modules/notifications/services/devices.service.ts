import { Inject, Injectable } from '@nestjs/common';
import { z } from 'zod';
import { CLOCK, Clock } from '../../../common/clock/clock';
import type { Actor } from '../../../common/context/actor';
import { FieldErrors, UnauthenticatedError, ValidationFailedError } from '../../../common/errors';
import { PrismaService } from '../../../platform/database';

const deviceSchema = z
  .object({
    token: z.string().trim().min(1, 'is required').max(4096),
    platform: z.enum(['IOS', 'ANDROID']),
  })
  .strict();

/**
 * FCM tokens of members' phones (contracts/app `PUT /me/devices`, `DELETE /me/devices/{token}`;
 * BQ-84). Individuals and Company Accounts alike: both receive pushes.
 */
@Injectable()
export class DevicesService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** PUT /me/devices: the signed-in account's phone. */
  async registerFor(actor: Actor | undefined, input: unknown): Promise<void> {
    await this.register(accountUserId(actor), input);
  }

  /** DELETE /me/devices/{token}: sign-out on that phone. Unknown tokens are ignored. */
  async removeFor(actor: Actor | undefined, token: string): Promise<void> {
    await this.remove(accountUserId(actor), token);
  }

  /** Registers or refreshes a token. A token seen under another member moves to this one. */
  async register(userId: string, input: unknown): Promise<void> {
    const parsed = deviceSchema.safeParse(input ?? {});
    if (!parsed.success) {
      const errors: FieldErrors = {};
      for (const issue of parsed.error.issues) (errors[issue.path.join('.') || '(body)'] ??= []).push(issue.message);
      throw new ValidationFailedError(errors);
    }
    const { token, platform } = parsed.data;
    const now = this.clock.now();
    await this.prisma.memberDevice.upsert({
      where: { token },
      create: { userId, token, platform, lastSeenAt: now, createdAt: now },
      update: { userId, platform, lastSeenAt: now },
    });
  }

  /** Forgets a token (sign-out on that phone). */
  async remove(userId: string, token: string): Promise<void> {
    await this.prisma.memberDevice.deleteMany({ where: { userId, token } });
  }
}

function accountUserId(actor: Actor | undefined): string {
  if (actor?.kind !== 'member' && actor?.kind !== 'company') throw new UnauthenticatedError();
  return actor.userId;
}
