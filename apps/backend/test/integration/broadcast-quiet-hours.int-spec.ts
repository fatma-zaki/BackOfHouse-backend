import type { NestExpressApplication } from '@nestjs/platform-express';
import { Client } from 'pg';
import request from 'supertest';
import { BroadcastsService } from '../../src/modules/broadcasts';
import { DeliveryService } from '../../src/modules/notifications';
import { OutboxDispatcher } from '../../src/platform/outbox';
import { bootApp, registerAccount } from '../support/app-harness';
import { connectAdmin, resetDatabase } from '../support/database';
import { FakeClock } from '../support/fake-staff-idp';
import { TEST_STAFF_ID } from '../support/test-actors';

const HOUR = 3600_000;

/**
 * Phase 7 exit: a broadcast push sent at 23:30 Riyadh waits for the end of quiet hours
 * (23:00–08:00 by default) and goes out at 08:00; its email is not held.
 */
describe('Broadcast push and quiet hours', () => {
  let app: NestExpressApplication;
  let clock: FakeClock;
  let admin: Client;

  beforeAll(async () => {
    ({ app, clock } = await bootApp({ testStaff: true }));
    admin = await connectAdmin();
  });

  afterAll(async () => {
    await admin.end();
    await app.close();
  });

  beforeEach(async () => {
    await resetDatabase(admin);
    await admin.query(
      `INSERT INTO app.staff_accounts (id, email, name, role, status, activated_at, updated_at)
       VALUES ($1, 'admin@backofhouse.test', 'Sami Admin', 'SUPER_ADMIN', 'ACTIVE', now(), now())`,
      [TEST_STAFF_ID],
    );
  });

  it('delivers a push scheduled for 23:30 at 08:00', async () => {
    const member = await registerAccount(app, { name: 'Faisal Alotaibi' });
    await admin.query(
      `INSERT INTO app.member_devices (id, user_id, token, platform) VALUES (gen_random_uuid(), $1, 'device-1', 'ANDROID')`,
      [member.userId],
    );
    // The clock starts 2026-10-29 11:00 Riyadh; 23:30 Riyadh is 20:30Z.
    const at2330 = new Date('2026-10-29T20:30:00Z');
    const created = await request(app.getHttpServer())
      .post('/api/admin/v1/broadcasts')
      .set('x-test-actor', 'staff:SUPER_ADMIN')
      .send({
        title: { en: 'Late news', ar: 'خبر متأخر' },
        body: { en: 'Read it in the morning.', ar: 'اقرأه في الصباح.' },
        channels: ['PUSH', 'EMAIL'],
      });
    const scheduled = await request(app.getHttpServer())
      .post(`/api/admin/v1/broadcasts/${created.body.data.id}/schedule`)
      .set('x-test-actor', 'staff:SUPER_ADMIN')
      .send({ send_at: at2330.toISOString() });
    expect(scheduled.status).toBe(200);

    clock.advance(at2330.getTime() - clock.now().getTime());
    expect(await app.get(BroadcastsService).dispatchDue()).toEqual({ broadcasts: 1, recipients: 1 });
    await app.get(OutboxDispatcher).dispatchOnce();

    const deliveries = async () =>
      (
        await admin.query(
          `SELECT channel::text, status::text, next_attempt_at FROM app.notification_deliveries ORDER BY channel::text DESC`,
        )
      ).rows;
    expect(await deliveries()).toEqual([
      { channel: 'PUSH', status: 'QUEUED', next_attempt_at: new Date('2026-10-30T05:00:00Z') },
      { channel: 'EMAIL', status: 'SENT', next_attempt_at: expect.any(Date) },
    ]);

    // 07:59 Riyadh: still held.
    clock.advance(8.5 * HOUR - 60_000);
    const delivery = app.get(DeliveryService);
    expect((await delivery.deliverDue()).claimed).toBe(0);

    // 08:00 Riyadh: sent.
    clock.advance(60_000);
    expect(await delivery.deliverDue()).toMatchObject({ claimed: 1, sent: 1 });
    expect((await deliveries())[0]).toMatchObject({ channel: 'PUSH', status: 'SENT' });
  });
});
