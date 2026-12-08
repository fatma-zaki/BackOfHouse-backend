import type { NestExpressApplication } from '@nestjs/platform-express';
import { Client } from 'pg';
import request from 'supertest';
import { bootApp, RegisteredAccount, registerAccount } from '../../support/app-harness';
import { contractErrors } from '../../support/contract';
import { connectAdmin, resetDatabase } from '../../support/database';
import { TEST_STAFF_ID } from '../../support/test-actors';

const ADMIN = '/api/admin/v1';

/** contracts/admin GET /audit-log: the team's and the system's actions, newest first. */
describe('Audit log (e2e)', () => {
  let app: NestExpressApplication;
  let admin: Client;
  let member: RegisteredAccount;

  const staff = (method: 'get' | 'post' | 'patch', path: string, role = 'SUPER_ADMIN') =>
    request(app.getHttpServer())[method](`${ADMIN}${path}`).set('x-test-actor', `staff:${role}`);

  beforeAll(async () => {
    ({ app } = await bootApp({ testStaff: true }));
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
    member = await registerAccount(app, { name: 'Huda Rigger' });
  });

  it('lists staff and system actions with names and labels, not members’ own actions', async () => {
    const adjusted = await staff('post', '/points/adjustments').send({
      user_id: member.userId,
      amount: 100,
      reason: 'GOODWILL',
      note: 'Thanks for helping',
    });
    expect(adjusted.status).toBe(201);
    const reward = await staff('post', '/rewards').send({
      category: 'LEARN',
      kind: 'COURSE',
      title_i18n: { en: 'Rigging Safety Course', ar: 'دورة سلامة الرفع' },
      cost: 500,
    });
    expect(reward.status).toBe(201);
    expect((await staff('patch', `/rewards/${reward.body.data.id}`).send({ cost: 600 })).status).toBe(200);
    await admin.query(
      `INSERT INTO app.audit_logs (id, actor_type, action, entity_type, entity_id, request_id)
       VALUES (gen_random_uuid(), 'SYSTEM', 'admin.sign_in_denied', 'staff_account', $1, 'req-test')`,
      [TEST_STAFF_ID],
    );

    const res = await staff('get', '/audit-log');
    expect(res.status).toBe(200);
    expect(contractErrors('admin', 'get', '/audit-log', 200, res.body)).toEqual([]);
    const actions = res.body.data.map((e: { action: string }) => e.action);
    expect(actions).toEqual(['admin.sign_in_denied', 'reward.update', 'reward.create', 'points.adjust']);
    // The member's own sign-up is audited but not listed.
    expect(
      (await admin.query(`SELECT count(*)::int AS n FROM app.audit_logs WHERE actor_type = 'USER'`)).rows[0].n,
    ).toBeGreaterThan(0);
    expect(res.body.meta).toMatchObject({ page: 1, total: 4 });

    const [denied, updated, , adjustment] = res.body.data;
    expect(denied).toMatchObject({ actor: { name: 'System' }, target: { label: 'Sami Admin' } });
    expect(denied.actor.id).toBeUndefined();
    expect(updated).toMatchObject({
      actor: { id: TEST_STAFF_ID, name: 'Sami Admin', role: 'SUPER_ADMIN' },
      target: { type: 'rewards', label: 'Rigging Safety Course' },
      details: 'cost: 500 → 600',
    });
    expect(adjustment.target).toMatchObject({ type: 'user', id: member.userId, label: 'Huda Rigger' });
  });

  it('filters by category, action family, actor and date, and pages', async () => {
    const adjusted = await staff('post', '/points/adjustments').send({
      user_id: member.userId,
      amount: 50,
      reason: 'GOODWILL',
      note: 'Helped at the gate',
    });
    expect(adjusted.status).toBe(201);
    const created = await staff('post', '/rewards').send({
      category: 'LEARN',
      kind: 'COURSE',
      title: 'Course',
      cost: 300,
    });
    expect(created.status).toBe(201);
    await admin.query(
      `INSERT INTO app.audit_logs (id, actor_type, actor_user_id, actor_platform_roles, action, entity_type, entity_id, request_id, occurred_at)
       VALUES (gen_random_uuid(), 'STAFF', $1, '{SUPER_ADMIN}', 'admin.sign_in', 'staff_account', $1, 'req-old', '2026-01-10T10:00:00Z')`,
      [TEST_STAFF_ID],
    );

    const list = async (query: string) => (await staff('get', `/audit-log?${query}`)).body;
    expect((await list('category=ACCESS')).data.map((e: { action: string }) => e.action)).toEqual(['admin.sign_in']);
    expect((await list('category=POINTS')).meta.total).toBe(2);
    expect((await list('action=reward')).data.map((e: { action: string }) => e.action)).toEqual(['reward.create']);
    expect((await list(`actor_id=${TEST_STAFF_ID}`)).meta.total).toBe(3);
    expect((await list('actor_id=0191f0a0-0000-7000-8000-0000000000ff')).meta.total).toBe(0);
    expect((await list('from=2026-01-10&to=2026-01-10')).data.map((e: { action: string }) => e.action)).toEqual([
      'admin.sign_in',
    ]);
    const paged = await list('page=2&page_size=2&sort=at');
    expect(paged.meta).toMatchObject({ page: 2, page_size: 2, total: 3, total_pages: 2 });
    expect(paged.data.map((e: { action: string }) => e.action)).toEqual(['reward.create']);

    expect((await staff('get', '/audit-log?category=NOPE')).status).toBe(422);
    expect((await staff('get', '/audit-log?from=2026-02-01&to=2026-01-01')).status).toBe(422);
    expect((await staff('get', '/audit-log', 'SUPPORT')).status).toBe(403);
  });
});
