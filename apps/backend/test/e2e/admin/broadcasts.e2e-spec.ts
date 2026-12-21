import type { NestExpressApplication } from '@nestjs/platform-express';
import { Client } from 'pg';
import request from 'supertest';
import { BroadcastsService } from '../../../src/modules/broadcasts';
import { DevEmailSender, EMAIL_SENDER } from '../../../src/modules/notifications';
import { OutboxDispatcher } from '../../../src/platform/outbox';
import { appRequest, bootApp, RegisteredAccount, registerAccount } from '../../support/app-harness';
import { contractErrors } from '../../support/contract';
import { connectAdmin, resetDatabase } from '../../support/database';
import { FakeClock } from '../../support/fake-staff-idp';
import { TEST_STAFF_ID } from '../../support/test-actors';

const ADMIN = '/api/admin/v1';

const COMPLETE = {
  title: { en: 'Crew roles just opened', ar: 'فُتحت فرص طاقم جديدة' },
  body: { en: 'Riyadh Season is hiring stage crews.', ar: 'موسم الرياض يوظّف طاقم المسرح.' },
};

/** Phase 7 broadcasts: audience rules, drafts, scheduling, sending through notifications. */
describe('Admin broadcasts (e2e)', () => {
  let app: NestExpressApplication;
  let clock: FakeClock;
  let admin: Client;
  let dispatcher: OutboxDispatcher;
  let broadcasts: BroadcastsService;
  let email: DevEmailSender;
  let riyadh: RegisteredAccount;
  let jeddah: RegisteredAccount;
  let student: RegisteredAccount;

  const staff = (method: 'get' | 'post' | 'patch', path: string, role = 'SUPER_ADMIN') =>
    request(app.getHttpServer())[method](`${ADMIN}${path}`).set('x-test-actor', `staff:${role}`);

  const setCity = (userId: string, city: string) =>
    admin.query(
      `INSERT INTO app.profiles (user_id, city, updated_at) VALUES ($1, $2, now())
       ON CONFLICT (user_id) DO UPDATE SET city = EXCLUDED.city`,
      [userId, city],
    );

  /** Runs the broadcasts.dispatch job, then the outbox (notifications creates and sends). */
  const send = async () => {
    const run = await broadcasts.dispatchDue();
    for (let i = 0; i < 3; i += 1) await dispatcher.dispatchOnce();
    return run;
  };

  beforeAll(async () => {
    ({ app, clock } = await bootApp({ testStaff: true }));
    admin = await connectAdmin();
    dispatcher = app.get(OutboxDispatcher);
    broadcasts = app.get(BroadcastsService);
    email = app.get(EMAIL_SENDER);
  });

  afterAll(async () => {
    await admin.end();
    await app.close();
  });

  beforeEach(async () => {
    await resetDatabase(admin);
    email.sent.length = 0;
    await admin.query(
      `INSERT INTO app.staff_accounts (id, email, name, role, status, activated_at, updated_at)
       VALUES ($1, 'admin@backofhouse.test', 'Sami Admin', 'SUPER_ADMIN', 'ACTIVE', now(), now())`,
      [TEST_STAFF_ID],
    );
    riyadh = await registerAccount(app, { name: 'Faisal Riyadh' });
    jeddah = await registerAccount(app, { name: 'Huda Jeddah' });
    student = await registerAccount(app, { name: 'Omar Student', profileStatus: 'STUDENT' });
    await setCity(riyadh.userId, 'Riyadh');
    await setCity(jeddah.userId, 'Jeddah');
    // Omar typed the city in Arabic; the cities list links it to Riyadh.
    await admin.query(
      `INSERT INTO app.locations (id, type, slug, name_en, name_ar, updated_at)
       VALUES (gen_random_uuid(), 'CITY', 'riyadh', 'Riyadh', 'الرياض', now())`,
    );
    await setCity(student.userId, 'الرياض');
  });

  it('drafts, estimates, schedules and sends to the matching members only', async () => {
    const audience = { match: 'ALL', rules: [{ field: 'CITY', op: 'IS', value: 'Riyadh' }] };

    const estimate = await staff('post', '/broadcasts/estimate').send({ audience });
    expect(estimate.status).toBe(200);
    expect(contractErrors('admin', 'post', '/broadcasts/estimate', 200, estimate.body)).toEqual([]);
    // Faisal (Riyadh) and Omar (الرياض).
    expect(estimate.body.data).toEqual({ reach: 2 });

    // A draft may be half written.
    const draft = await staff('post', '/broadcasts').send({
      title: { en: COMPLETE.title.en },
      body: { en: COMPLETE.body.en },
      channels: ['PUSH', 'EMAIL'],
      audience,
    });
    expect(draft.status).toBe(201);
    expect(contractErrors('admin', 'post', '/broadcasts', 201, draft.body)).toEqual([]);
    expect(draft.body.data).toMatchObject({
      status: 'DRAFT',
      estimated_reach: 2,
      scheduled_at: null,
      sent_count: 0,
      open_rate: null,
      created_by: { id: TEST_STAFF_ID, name: 'Sami Admin' },
    });
    const id = draft.body.data.id as string;

    // Scheduling needs Arabic too.
    const missing = await staff('post', `/broadcasts/${id}/schedule`).send({ send_at: null });
    expect(missing.status).toBe(422);
    expect(missing.body).toMatchObject({
      code: 'TRANSLATION_MISSING',
      errors: { 'title.ar': ['is required before scheduling'], 'body.ar': ['is required before scheduling'] },
    });

    // Narrow it to students in Riyadh and complete the text.
    const edited = await staff('patch', `/broadcasts/${id}`).send({
      ...COMPLETE,
      audience: { match: 'ALL', rules: [...audience.rules, { field: 'IS_STUDENT', op: 'IS', value: false }] },
    });
    expect(edited.status).toBe(200);
    expect(contractErrors('admin', 'patch', '/broadcasts/{id}', 200, edited.body)).toEqual([]);
    expect(edited.body.data.estimated_reach).toBe(1);

    const scheduled = await staff('post', `/broadcasts/${id}/schedule`).send({ send_at: null });
    expect(scheduled.status).toBe(200);
    expect(contractErrors('admin', 'post', '/broadcasts/{id}/schedule', 200, scheduled.body)).toEqual([]);
    expect(scheduled.body.data).toMatchObject({ status: 'SCHEDULED', scheduled_at: clock.now().toISOString() });

    expect(await send()).toEqual({ broadcasts: 1, recipients: 1 });
    const rows = await admin.query(
      `SELECT recipient_user_id, type, payload FROM app.notifications WHERE type LIKE 'broadcast.%'`,
    );
    expect(rows.rows).toEqual([
      {
        recipient_user_id: riyadh.userId,
        type: 'broadcast.announcement',
        payload: expect.objectContaining({ broadcast_id: id, title__ar: COMPLETE.title.ar, in_app: 0 }),
      },
    ]);
    // Email in the member's language; no IN_APP, so not in their feed.
    expect(email.sent.map((m) => [m.to, m.subject])).toEqual([[riyadh.email, COMPLETE.title.en]]);
    const feed = await appRequest(app, 'get', '/me/notifications', riyadh);
    expect(feed.body.data).toEqual([]);

    const list = await staff('get', '/broadcasts', 'EDITOR');
    expect(list.status).toBe(200);
    expect(contractErrors('admin', 'get', '/broadcasts', 200, list.body)).toEqual([]);
    expect(list.body.data).toMatchObject([{ id, status: 'SENT', sent_count: 1, open_rate: 0 }]);
    expect(list.body.meta).toMatchObject({ total: 1 });

    // Sent is final.
    const late = await staff('post', `/broadcasts/${id}/cancel`);
    expect(late.status).toBe(409);
    expect(late.body.code).toBe('INVALID_TRANSITION');

    const audit = await admin.query(
      `SELECT action FROM app.audit_logs WHERE entity_type = 'broadcast' ORDER BY occurred_at, id`,
    );
    expect(audit.rows.map((r) => r.action)).toEqual(['broadcast.create', 'broadcast.update', 'broadcast.schedule']);
  });

  it('shows in-app broadcasts in the feed in the member language and counts opens', async () => {
    const created = await staff('post', '/broadcasts').send({ ...COMPLETE, channels: ['IN_APP'] });
    const id = created.body.data.id as string;
    expect(created.body.data.estimated_reach).toBe(3);
    await staff('post', `/broadcasts/${id}/schedule`).send({});
    await send();

    expect(email.sent).toEqual([]);
    const feed = await appRequest(app, 'get', '/me/notifications', riyadh).set('Accept-Language', 'ar');
    expect(contractErrors('app', 'get', '/me/notifications', 200, feed.body)).toEqual([]);
    expect(feed.body.data).toMatchObject([{ category: 'NEWS', title: COMPLETE.title.ar, body: COMPLETE.body.ar }]);

    await appRequest(app, 'post', `/me/notifications/${feed.body.data[0].id}/read`, riyadh);
    const detail = await staff('get', `/broadcasts/${id}`);
    expect(contractErrors('admin', 'get', '/broadcasts/{id}', 200, detail.body)).toEqual([]);
    expect(detail.body.data).toMatchObject({ sent_count: 3, open_rate: 0.333 });
  });

  it('leaves out members who turned marketing off, on marketing broadcasts only', async () => {
    await admin.query(
      `INSERT INTO app.notification_preferences (user_id, notification_type, channel, enabled, updated_at)
       VALUES ($1, 'broadcast.marketing', 'PUSH', false, now()), ($1, 'broadcast.marketing', 'EMAIL', false, now()),
              ($2, 'broadcast.marketing', 'EMAIL', false, now())`,
      [riyadh.userId, jeddah.userId],
    );
    const everyone = { match: 'ALL', rules: [] };
    const marketing = await staff('post', '/broadcasts/estimate').send({ audience: everyone, marketing: true });
    // Faisal opted out on both channels; Huda only on email, so she still counts.
    expect(marketing.body.data.reach).toBe(2);
    const plain = await staff('post', '/broadcasts/estimate').send({ audience: everyone, marketing: false });
    expect(plain.body.data.reach).toBe(3);

    const created = await staff('post', '/broadcasts').send({ ...COMPLETE, channels: ['EMAIL'], marketing: true });
    await staff('post', `/broadcasts/${created.body.data.id}/schedule`).send({});
    await send();
    // Huda's email is skipped by her preference; Omar gets it.
    expect(email.sent.map((m) => m.to)).toEqual([student.email]);
  });

  it('cancels a scheduled broadcast, refuses bad input and lets the author send a test', async () => {
    const created = await staff('post', '/broadcasts').send({ ...COMPLETE, channels: ['PUSH', 'EMAIL'] });
    const id = created.body.data.id as string;

    const past = await staff('post', `/broadcasts/${id}/schedule`).send({
      send_at: new Date(clock.now().getTime() - 3600_000).toISOString(),
    });
    expect(past.status).toBe(422);

    const later = new Date(clock.now().getTime() + 2 * 3600_000).toISOString();
    expect((await staff('post', `/broadcasts/${id}/schedule`).send({ send_at: later })).status).toBe(200);
    expect(await send()).toEqual({ broadcasts: 0, recipients: 0 });

    const cancelled = await staff('post', `/broadcasts/${id}/cancel`);
    expect(cancelled.status).toBe(200);
    expect(contractErrors('admin', 'post', '/broadcasts/{id}/cancel', 200, cancelled.body)).toEqual([]);
    expect(cancelled.body.data.status).toBe('CANCELLED');
    clock.advance(3 * 3600_000);
    expect(await send()).toEqual({ broadcasts: 0, recipients: 0 });

    const badRule = await staff('post', '/broadcasts').send({
      audience: { rules: [{ field: 'IS_STUDENT', op: 'GTE', value: true }] },
    });
    expect(badRule.status).toBe(422);
    expect(badRule.body.code).toBe('VALIDATION_FAILED');

    // Reviewers may not send broadcasts; editors may.
    expect((await staff('post', '/broadcasts', 'REVIEWER').send(COMPLETE)).status).toBe(403);

    const test = await staff('post', `/broadcasts/${id}/test`);
    expect(test.status).toBe(204);
    await dispatcher.dispatchOnce();
    const bell = await staff('get', '/notifications');
    expect(bell.body.data).toMatchObject([
      { type: 'NEWS', title: `Test: ${COMPLETE.title.en}`, body: COMPLETE.body.en },
    ]);
    expect(email.sent.map((m) => m.to)).toEqual(['admin@backofhouse.test']);
    // Members get nothing from a test.
    expect((await admin.query(`SELECT 1 FROM app.notifications`)).rowCount).toBe(0);
  });
});
