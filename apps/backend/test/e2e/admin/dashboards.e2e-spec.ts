import type { NestExpressApplication } from '@nestjs/platform-express';
import { Client } from 'pg';
import request from 'supertest';
import { riyadhDay } from '../../../src/common/time/riyadh';
import { appRequest, bootApp, RegisteredAccount, registerAccount } from '../../support/app-harness';
import { contractErrors } from '../../support/contract';
import { connectAdmin, resetDatabase } from '../../support/database';
import { FakeClock } from '../../support/fake-staff-idp';
import { TEST_STAFF_ID } from '../../support/test-actors';

const ADMIN = '/api/admin/v1';
const PDF = Buffer.from('%PDF-1.7\n1 0 obj << >> endobj\n%%EOF\n');

/** contracts/admin /overview and /my-work/*: live numbers from the database, per role. */
describe('Admin dashboards (e2e)', () => {
  let app: NestExpressApplication;
  let clock: FakeClock;
  let admin: Client;
  let member: RegisteredAccount;

  const staff = (path: string, role = 'SUPER_ADMIN') =>
    request(app.getHttpServer()).get(`${ADMIN}${path}`).set('x-test-actor', `staff:${role}`);

  const expectContract = async (path: string, role = 'SUPER_ADMIN', specPath = path.split('?')[0]!) => {
    const res = await staff(path, role);
    expect({ status: res.status, body: res.status === 200 ? undefined : res.body }).toEqual({
      status: 200,
      body: undefined,
    });
    expect(contractErrors('admin', 'get', specPath, 200, res.body)).toEqual([]);
    return res.body.data;
  };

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
    member = await registerAccount(app, { name: 'Faisal Alotaibi' });
    await registerAccount(app, { name: 'Huda Rigger' });
    await registerAccount(app, { name: 'Owner One', company: { name: 'Saudi Events Group', company_type: 'AGENCY' } });
    // Sign-ups take the database clock; the dashboards read the test clock.
    await admin.query(`UPDATE app.users SET created_at = $1`, [clock.now()]);
  });

  it('builds the overview from live data', async () => {
    await appRequest(app, 'post', '/support/tickets', member).send({ subject: 'Points', message: 'Missing points' });
    const today = riyadhDay(clock.now());

    const data = await expectContract('/overview');
    expect(data.range.to).toBe(today);
    expect(data.kpis.map((k: { key: string }) => k.key)).toEqual([
      'total_users',
      'companies',
      'live_listings',
      'applications',
      'supplier_requests',
    ]);
    expect(data.kpis[0]).toMatchObject({ value: 3, delta: { display: 'new' } });
    expect(data.kpis[1]).toMatchObject({ value: 1, delta: { value: 0 } });
    expect(data.daily_signups.points).toHaveLength(30);
    expect(data.daily_signups.points.reduce((sum: number, p: { v: number }) => sum + p.v, 0)).toBe(3);
    expect(data.attention.find((a: { key: string }) => a.key === 'SUPPORT_OPEN')).toMatchObject({
      count: 1,
      overdue: 0,
      route: '/admin/support',
    });
    expect(data.funnel.items.map((i: { label: string }) => i.label)).toEqual([
      'LISTING_VIEWS',
      'SUBMITTED',
      'REVIEWED',
      'SHORTLISTED',
      'ACCEPTED',
    ]);

    // A custom range, and a bad one.
    const week = await expectContract(`/overview?from=${today}&to=${today}`, 'SUPER_ADMIN', '/overview');
    expect(week.daily_signups.points).toEqual([{ t: today, v: 3 }]);
    expect((await staff('/overview?from=2026-12-10&to=2026-12-01')).status).toBe(422);
    expect((await staff('/overview', 'REVIEWER')).status).toBe(403);
  });

  it('lists the reviewer queue by deadline, with counts per kind', async () => {
    for (const document of ['IDENTITY', 'EXPERIENCE']) {
      const up = await appRequest(app, 'post', '/me/verification/documents', member)
        .field('document', document)
        .attach('file', PDF, 'doc.pdf');
      expect(up.status).toBe(200);
    }
    expect((await appRequest(app, 'post', '/me/verification/submit', member)).status).toBe(200);

    const data = await expectContract('/my-work/reviewer', 'REVIEWER');
    expect(data.counts).toEqual({ all: 1, opportunity: 0, verification: 1, report: 0, claim: 0 });
    expect(data.queue).toMatchObject([
      { kind: 'VERIFICATION', title: 'Faisal Alotaibi', sla_state: 'OK', route: expect.stringContaining('/admin/') },
    ]);
    const onlyReports = await expectContract('/my-work/reviewer?kind=REPORT', 'REVIEWER', '/my-work/reviewer');
    expect(onlyReports.queue).toEqual([]);
    expect((await staff('/my-work/reviewer', 'SUPPORT')).status).toBe(403);
  });

  it('serves the editor desk, the support home and the analyst home', async () => {
    await appRequest(app, 'post', '/support/tickets', member).send({
      subject: 'Cannot sign in',
      category: 'ACCOUNT',
      message: 'Help',
    });

    const desk = await expectContract('/my-work/editor', 'EDITOR');
    expect(desk.week).toHaveLength(7);
    expect(desk.drafts).toEqual([]);
    expect(desk.kpis.map((k: { key: string }) => k.key)).toEqual(['drafts', 'scheduled', 'published_30d', 'reads_30d']);

    const support = await expectContract('/my-work/support?view=SHARED', 'SUPPORT', '/my-work/support');
    expect(support.tickets).toMatchObject([{ subject: 'Cannot sign in', category: 'ACCOUNT' }]);
    expect(support.kpis.find((k: { key: string }) => k.key === 'shared')).toMatchObject({ value: 1 });
    expect(support.kpis.find((k: { key: string }) => k.key === 'satisfaction_30d')).toMatchObject({ display: '—' });
    expect(support.by_topic.items).toEqual([{ label: 'ACCOUNT', value: 1 }]);
    expect((await expectContract('/my-work/support', 'SUPPORT')).tickets).toEqual([]);

    const analyst = await expectContract('/my-work/analyst', 'ANALYST');
    expect(analyst.kpis[0]).toMatchObject({ key: 'new_users', value: 3 });
    expect(analyst.saved_reports).toEqual([]);
    expect(analyst.applications_per_week.granularity).toBe('WEEK');

    expect((await staff('/my-work/editor', 'SUPPORT')).status).toBe(403);
    expect((await staff('/my-work/support', 'REVIEWER')).status).toBe(403);
  });
});
