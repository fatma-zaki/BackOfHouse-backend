import type { NestExpressApplication } from '@nestjs/platform-express';
import { Client } from 'pg';
import request from 'supertest';
import { appRequest, bootApp, RegisteredAccount, registerAccount } from '../../support/app-harness';
import { contractErrors } from '../../support/contract';
import { connectAdmin, resetDatabase } from '../../support/database';
import { TEST_STAFF_ID } from '../../support/test-actors';

const ADMIN = '/api/admin/v1';

/** Phase 6C: rewards (contracts/app /rewards*, contracts/admin /rewards*, /redemptions*). BQ-76. */
describe('Rewards (e2e)', () => {
  let app: NestExpressApplication;
  let admin: Client;
  let member: RegisteredAccount;

  const staff = (method: 'get' | 'post' | 'patch', path: string, role = 'SUPER_ADMIN') =>
    request(app.getHttpServer())[method](`${ADMIN}${path}`).set('x-test-actor', `staff:${role}`);

  const give = (userId: string, amount: number) =>
    staff('post', '/points/adjustments').send({ user_id: userId, amount, reason: 'GOODWILL', note: 'Seed points' });

  const addReward = async (body: object = {}) => {
    const res = await staff('post', '/rewards').send({
      category: 'LEARN',
      kind: 'COURSE',
      title_i18n: { en: 'Rigging Safety Course', ar: 'دورة سلامة الرفع' },
      description_i18n: { en: 'Two days with certified riggers.', ar: 'يومان مع فنيي رفع معتمدين.' },
      cost: 500,
      benefits: ['Certificate'],
      steps: ['Show the code at the desk'],
      note: 'Seats are limited.',
      available: true,
      ...body,
    });
    expect(res.status).toBe(201);
    return res.body.data as { id: string };
  };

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

  it('lists the catalog in the request language, and admins see stock and counts', async () => {
    const created = await staff('post', '/rewards').send({
      category: 'CAREER',
      kind: 'HIGHLIGHT',
      title_i18n: { en: 'Profile Highlight', ar: 'إبراز الملف' },
      cost: 500,
      highlight_days: 30,
      stock: 5,
    });
    expect(contractErrors('admin', 'post', '/rewards', 201, created.body)).toEqual([]);
    expect(created.body.data).toMatchObject({
      live: false,
      remaining: 5,
      stock: 5,
      redeemed_count: 0,
      highlight_days: 30,
      required_level: null,
    });
    await addReward({ cost: 300 });

    const list = await appRequest(app, 'get', '/rewards', member, 'ar');
    expect(list.status).toBe(200);
    expect(contractErrors('app', 'get', '/rewards', 200, list.body)).toEqual([]);
    expect(
      list.body.data.map((r: { title: string; cost: number; available: boolean }) => [r.title, r.cost, r.available]),
    ).toEqual([
      ['دورة سلامة الرفع', 300, true],
      ['إبراز الملف', 500, false],
    ]);
    const careers = await appRequest(app, 'get', '/rewards?category=CAREER', member);
    expect(careers.body.data.map((r: { title: string }) => r.title)).toEqual(['Profile Highlight']);

    const one = await appRequest(app, 'get', `/rewards/${created.body.data.id}`, member);
    expect(contractErrors('app', 'get', '/rewards/{id}', 200, one.body)).toEqual([]);

    const adminList = await staff('get', '/rewards', 'SUPPORT');
    expect(adminList.status).toBe(200);
    expect(contractErrors('admin', 'get', '/rewards', 200, adminList.body)).toEqual([]);
    expect(adminList.body.data.kpis.find((k: { key: string }) => k.key === 'available_rewards').value).toBe(1);

    const switched = await staff('patch', `/rewards/${created.body.data.id}`).send({ live: true });
    expect(contractErrors('admin', 'patch', '/rewards/{id}', 200, switched.body)).toEqual([]);
    expect(switched.body.data.live).toBe(true);
    expect((await staff('patch', `/rewards/${created.body.data.id}`, 'SUPPORT').send({ cost: 1 })).status).toBe(403);
    const audit = await admin.query(
      `SELECT action FROM app.audit_logs WHERE entity_type = 'rewards' ORDER BY created_at`,
    );
    expect(audit.rows.map((r) => r.action)).toEqual(['reward.create', 'reward.create', 'reward.update']);
  });

  it('serves benefits, steps and note in the request language, falling back to English', async () => {
    const reward = await addReward({
      benefits_i18n: { en: ['Certificate', 'Lunch'], ar: ['شهادة', 'غداء'] },
      steps_i18n: { en: ['Show the code at the desk'], ar: ['اعرض الرمز عند المكتب'] },
      note_i18n: { en: 'Seats are limited.', ar: 'المقاعد محدودة.' },
    });
    const ar = await appRequest(app, 'get', `/rewards/${reward.id}`, member, 'ar');
    expect(ar.body.data).toMatchObject({
      benefits: ['شهادة', 'غداء'],
      steps: ['اعرض الرمز عند المكتب'],
      note: 'المقاعد محدودة.',
    });
    const en = await appRequest(app, 'get', `/rewards/${reward.id}`, member, 'en');
    expect(en.body.data).toMatchObject({ benefits: ['Certificate', 'Lunch'], note: 'Seats are limited.' });

    // A plain field edits the English only and keeps the Arabic.
    const edited = await staff('patch', `/rewards/${reward.id}`).send({ benefits: ['Certificate'] });
    expect(contractErrors('admin', 'patch', '/rewards/{id}', 200, edited.body)).toEqual([]);
    expect(edited.body.data).toMatchObject({
      benefits: ['Certificate'],
      benefits_i18n: { en: ['Certificate'], ar: ['شهادة', 'غداء'] },
      steps_i18n: { en: ['Show the code at the desk'], ar: ['اعرض الرمز عند المكتب'] },
      note_i18n: { en: 'Seats are limited.', ar: 'المقاعد محدودة.' },
    });

    // No Arabic yet: Arabic readers get the English.
    const englishOnly = await addReward();
    const fallback = await appRequest(app, 'get', `/rewards/${englishOnly.id}`, member, 'ar');
    expect(fallback.body.data).toMatchObject({
      benefits: ['Certificate'],
      steps: ['Show the code at the desk'],
      note: 'Seats are limited.',
    });
  });

  it('spends points on redeem without lowering the level, and Back of House fulfils it', async () => {
    const reward = await addReward({ cost: 500, stock: 2 });
    await addReward({ cost: 1200 });
    expect((await give(member.userId, 1600)).status).toBe(201);
    expect((await appRequest(app, 'get', '/me/points', member)).body.data).toMatchObject({
      balance: 1600,
      level: 4,
      next_benefit_at: 1600,
    });

    const redeemed = await appRequest(app, 'post', `/rewards/${reward.id}/redeem`, member);
    expect(redeemed.status).toBe(201);
    expect(contractErrors('app', 'post', '/rewards/{id}/redeem', 201, redeemed.body)).toEqual([]);
    expect(redeemed.body.data).toMatchObject({ remaining_balance: 1100, reward: { id: reward.id } });
    expect(redeemed.body.data.code).toMatch(/^BOH-[A-Z2-9]{4}-[A-Z2-9]{4}$/);

    const summary = (await appRequest(app, 'get', '/me/points', member)).body.data;
    expect(summary).toMatchObject({ balance: 1100, level: 4, total_spent: 500, next_benefit_at: 1200 });
    const spent = await appRequest(app, 'get', '/me/points/transactions?filter=REDEEMED', member);
    expect(spent.body.data).toMatchObject([
      { activity: 'REDEEMED_REWARD', points: -500, detail: 'Rigging Safety Course' },
    ]);

    const pending = await staff('get', '/redemptions?status=PENDING_FULFILMENT', 'SUPPORT');
    expect(contractErrors('admin', 'get', '/redemptions', 200, pending.body)).toEqual([]);
    expect(pending.body.data).toMatchObject([
      { points_spent: 500, status: 'PENDING_FULFILMENT', user: { id: member.userId, full_name: 'Huda Rigger' } },
    ]);
    const id = pending.body.data[0].id;
    const fulfilled = await staff('post', `/redemptions/${id}/fulfil`, 'SUPPORT');
    expect(fulfilled.status).toBe(200);
    expect(contractErrors('admin', 'post', '/redemptions/{id}/fulfil', 200, fulfilled.body)).toEqual([]);
    expect(fulfilled.body.data.status).toBe('FULFILLED');
    const again = await staff('post', `/redemptions/${id}/fulfil`, 'SUPPORT');
    expect({ status: again.status, code: again.body.code }).toEqual({ status: 409, code: 'INVALID_TRANSITION' });
    expect((await staff('post', `/redemptions/${id}/fulfil`, 'EDITOR')).status).toBe(403);
  });

  it('refuses unavailable, out-of-stock and unaffordable rewards with 409', async () => {
    const soon = await addReward({ available: false });
    const last = await addReward({ cost: 300, stock: 1 });
    const dear = await addReward({ cost: 1500 });
    await give(member.userId, 700);

    const code = async (rewardId: string) => {
      const res = await appRequest(app, 'post', `/rewards/${rewardId}/redeem`, member);
      return { status: res.status, code: res.body.code };
    };
    expect(await code(soon.id)).toEqual({ status: 409, code: 'REWARD_UNAVAILABLE' });
    expect(await code(dear.id)).toEqual({ status: 409, code: 'INSUFFICIENT_POINTS' });
    expect((await appRequest(app, 'post', `/rewards/${last.id}/redeem`, member)).status).toBe(201);
    expect(await code(last.id)).toEqual({ status: 409, code: 'OUT_OF_STOCK' });
    expect((await appRequest(app, 'get', '/rewards/not-a-reward', member)).status).toBe(404);
    // Nothing was spent by the refusals.
    expect((await appRequest(app, 'get', '/me/points', member)).body.data.balance).toBe(400);
  });

  it('gates a reward by level, and spending never lowers the level below the gate', async () => {
    const gated = await addReward({ cost: 300, required_level: 2 });
    await give(member.userId, 90);
    const low = await appRequest(app, 'post', `/rewards/${gated.id}/redeem`, member);
    expect({ status: low.status, code: low.body.code }).toEqual({ status: 409, code: 'LEVEL_TOO_LOW' });
    const listed = await appRequest(app, 'get', `/rewards/${gated.id}`, member);
    expect(listed.body.data.required_level).toBe(2);

    await give(member.userId, 610);
    expect((await appRequest(app, 'post', `/rewards/${gated.id}/redeem`, member)).status).toBe(201);
    // Balance 400, but 700 earned keeps level 3, so the gate is still met.
    expect((await appRequest(app, 'get', '/me/points', member)).body.data).toMatchObject({ balance: 400, level: 3 });
    expect((await appRequest(app, 'post', `/rewards/${gated.id}/redeem`, member)).status).toBe(201);
  });

  it('never oversells stock or overspends points under parallel redeems', async () => {
    const reward = await addReward({ cost: 100, stock: 3 });
    await give(member.userId, 1000);
    const results = await Promise.all(
      Array.from({ length: 8 }, () => appRequest(app, 'post', `/rewards/${reward.id}/redeem`, member)),
    );
    expect(results.filter((r) => r.status === 201)).toHaveLength(3);
    expect(results.filter((r) => r.status === 409).every((r) => r.body.code === 'OUT_OF_STOCK')).toBe(true);
    const stock = await admin.query(`SELECT stock FROM app.rewards WHERE id = $1`, [reward.id]);
    expect(stock.rows[0].stock).toBe(0);
    expect((await appRequest(app, 'get', '/me/points', member)).body.data.balance).toBe(700);
  });

  it('keeps company accounts out of the catalog', async () => {
    const company = await registerAccount(app, {
      name: 'Owner',
      company: { name: 'StagePro', company_type: 'SUPPLIER' },
    });
    expect((await appRequest(app, 'get', '/rewards', company)).status).toBe(403);
  });
});
