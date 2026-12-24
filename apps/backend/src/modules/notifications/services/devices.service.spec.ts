import type { Clock } from '../../../common/clock/clock';
import { UnauthenticatedError, ValidationFailedError } from '../../../common/errors';
import type { PrismaService } from '../../../platform/database';
import { DevicesService } from './devices.service';

describe('DevicesService (PUT/DELETE /me/devices)', () => {
  const now = new Date('2026-12-26T10:00:00Z');
  const clock: Clock = { now: () => now } as Clock;
  let upsert: jest.Mock;
  let deleteMany: jest.Mock;
  let service: DevicesService;

  beforeEach(() => {
    upsert = jest.fn().mockResolvedValue({});
    deleteMany = jest.fn().mockResolvedValue({ count: 1 });
    const prisma = { memberDevice: { upsert, deleteMany } } as unknown as PrismaService;
    service = new DevicesService(prisma, clock);
  });

  it.each([
    ['an individual', { kind: 'member', userId: 'u1', isStudent: false }],
    ['a Company Account', { kind: 'company', userId: 'u1', companyId: 'c1', permissions: [] }],
  ] as const)('registers the phone of %s, moving a token seen under another account', async (_, actor) => {
    await service.registerFor(actor, { token: 'fcm-1', platform: 'ANDROID' });
    expect(upsert).toHaveBeenCalledWith({
      where: { token: 'fcm-1' },
      create: { userId: 'u1', token: 'fcm-1', platform: 'ANDROID', lastSeenAt: now, createdAt: now },
      update: { userId: 'u1', platform: 'ANDROID', lastSeenAt: now },
    });
  });

  it('removes only the caller’s own token', async () => {
    await service.removeFor({ kind: 'member', userId: 'u1', isStudent: false }, 'fcm-1');
    expect(deleteMany).toHaveBeenCalledWith({ where: { userId: 'u1', token: 'fcm-1' } });
  });

  it('rejects a bad body with field errors', async () => {
    await expect(
      service.registerFor({ kind: 'member', userId: 'u1', isStudent: false }, { token: '', platform: 'WEB' }),
    ).rejects.toBeInstanceOf(ValidationFailedError);
    expect(upsert).not.toHaveBeenCalled();
  });

  it.each([
    ['nobody', undefined],
    ['staff', { kind: 'staff', staffId: 's1', role: 'ADMIN', permissions: [] }],
  ] as const)('refuses %s', async (_, actor) => {
    await expect(service.registerFor(actor, { token: 'fcm-1', platform: 'IOS' })).rejects.toBeInstanceOf(
      UnauthenticatedError,
    );
    await expect(service.removeFor(actor, 'fcm-1')).rejects.toBeInstanceOf(UnauthenticatedError);
  });
});
