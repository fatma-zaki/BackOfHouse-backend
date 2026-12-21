import type { NestExpressApplication } from '@nestjs/platform-express';
import { Client } from 'pg';
import request from 'supertest';
import { bootApp, registerAccount } from '../support/app-harness';
import { contractErrors } from '../support/contract';
import { connectAdmin, resetDatabase } from '../support/database';
import { TEST_STAFF_ID } from '../support/test-actors';

const ADMIN = '/api/admin/v1';
/** Period under test, and the previous period of the same length (29 days each). */
const RANGE = 'from=2026-10-01&to=2026-10-29';

/**
 * Phase 8 exit: each docs/admin 06 metric matches a value worked out by hand on these
 * fixtures. The clock reads 2026-10-29 11:00 Riyadh.
 *
 * Members A, B, D are active in October, C only in September. Listings: O1 JOB (live from
 * Sep 20, 100 views), O2 PROJECT (live Oct 10, 50 views), O3 SUPPLIER_REQUEST (live Oct 13,
 * closed Oct 20), O4 JOB (live Sep 1 – Sep 10). October applications: A→O1, B→O1, A→O2,
 * D→O2; September: C→O4. First decisions: O1 6 h (Sep), O2 10 h and O3 30 h (Oct).
 * Event E1 ended Oct 15: A attended, B no-show, D registered, C cancelled. E2 ended Sep 10:
 * A and B attended. Points in October: +50, +30, −40, −20 (redemptions); September +10.
 */
describe('Analytics metrics (docs/admin 06)', () => {
  let app: NestExpressApplication;
  let admin: Client;
  const ids: Record<string, string> = {};

  const get = async (path: string) => {
    const res = await request(app.getHttpServer()).get(`${ADMIN}${path}`).set('x-test-actor', 'staff:ANALYST');
    expect(res.status).toBe(200);
    expect(
      contractErrors('admin', 'get', path.split('?')[0].replace(/(series|breakdowns)\/\w+/, '$1/{key}'), 200, res.body),
    ).toEqual([]);
    return res.body.data;
  };

  const insert = async (sql: string, params: unknown[] = []) => (await admin.query(sql, params)).rows[0]?.id as string;

  beforeAll(async () => {
    ({ app } = await bootApp({ testStaff: true }));
    admin = await connectAdmin();
    await resetDatabase(admin);
    await admin.query(
      `INSERT INTO app.staff_accounts (id, email, name, role, status, activated_at, updated_at)
       VALUES ($1, 'admin@backofhouse.test', 'Sami Admin', 'SUPER_ADMIN', 'ACTIVE', now(), now())`,
      [TEST_STAFF_ID],
    );

    for (const name of ['A', 'B', 'C', 'D'])
      ids[name] = (await registerAccount(app, { name: `Member ${name}` })).userId;
    await registerAccount(app, { name: 'Owner', company: { name: 'Stage Co', company_type: 'PRODUCTION' } });
    ids.company = (await admin.query(`SELECT id FROM app.companies`)).rows[0].id;
    for (const [member, city] of [
      ['A', 'Riyadh'],
      ['B', 'Riyadh'],
      ['D', 'riyadh'],
    ]) {
      await admin.query(
        `INSERT INTO app.profiles (user_id, city, updated_at) VALUES ($1, $2, now())
         ON CONFLICT (user_id) DO UPDATE SET city = EXCLUDED.city`,
        [ids[member], city],
      );
    }

    await admin.query(`DELETE FROM app.user_activity_days`);
    for (const [member, day] of [
      ['A', '2026-10-05'],
      ['A', '2026-10-06'],
      ['B', '2026-10-20'],
      ['C', '2026-09-15'],
      ['D', '2026-10-27'],
    ]) {
      await admin.query(`INSERT INTO app.user_activity_days (user_id, day) VALUES ($1, $2)`, [ids[member], day]);
    }

    const listing = (type: string, views: number, submitted: string, published: string, closed: string | null) =>
      insert(
        `INSERT INTO app.opportunities (id, company_id, type, title, status, views, submitted_at, published_at, closed_at, updated_at)
         VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, $8, now()) RETURNING id`,
        [ids.company, type, `${type} listing`, closed ? 'CLOSED' : 'PUBLISHED', views, submitted, published, closed],
      );
    ids.O1 = await listing('JOB', 100, '2026-09-19T09:00:00Z', '2026-09-20T00:00:00Z', null);
    ids.O2 = await listing('PROJECT', 50, '2026-10-09T06:00:00Z', '2026-10-10T00:00:00Z', null);
    ids.O3 = await listing(
      'SUPPLIER_REQUEST',
      0,
      '2026-10-12T00:00:00Z',
      '2026-10-13T06:00:00Z',
      '2026-10-20T00:00:00Z',
    );
    ids.O4 = await listing('JOB', 10, '2026-08-30T00:00:00Z', '2026-09-01T00:00:00Z', '2026-09-10T00:00:00Z');
    for (const [listingKey, at] of [
      ['O1', '2026-09-19T15:00:00Z'],
      ['O2', '2026-10-09T16:00:00Z'],
      ['O3', '2026-10-13T06:00:00Z'],
    ]) {
      await admin.query(
        `INSERT INTO app.opportunity_reviews (id, opportunity_id, decision, staff_id, created_at)
         VALUES (gen_random_uuid(), $1, 'APPROVED', $2, $3)`,
        [ids[listingKey], TEST_STAFF_ID, at],
      );
    }
    for (const [member, listingKey, at] of [
      ['A', 'O1', '2026-10-03T10:00:00Z'],
      ['B', 'O1', '2026-10-15T10:00:00Z'],
      ['A', 'O2', '2026-10-11T10:00:00Z'],
      ['D', 'O2', '2026-10-21T10:00:00Z'],
      ['C', 'O4', '2026-09-05T10:00:00Z'],
    ]) {
      await admin.query(
        `INSERT INTO app.applications (id, opportunity_id, applicant_user_id, applicant, listing, experience, submitted_at, status_changed_at, updated_at)
         VALUES (gen_random_uuid(), $1, $2, '{}', '{}', '[{"id":"x"}]', $3, $3, now())`,
        [ids[listingKey], ids[member], at],
      );
    }

    const event = (title: string, ends: string) =>
      insert(
        `INSERT INTO app.events (id, status, title_en, starts_at, ends_at, venue, city, points_for_attendance, published_at, updated_at)
         VALUES (gen_random_uuid(), 'PUBLISHED', $1, $2::timestamptz - interval '3 hours', $2, 'Hall', 'Riyadh', 50, now(), now()) RETURNING id`,
        [title, ends],
      );
    ids.E1 = await event('Expo One', '2026-10-15T18:00:00Z');
    ids.E2 = await event('Expo Two', '2026-09-10T18:00:00Z');
    let pass = 0;
    for (const [eventKey, member, status] of [
      ['E1', 'A', 'ATTENDED'],
      ['E1', 'B', 'NO_SHOW'],
      ['E1', 'D', 'REGISTERED'],
      ['E1', 'C', 'CANCELLED'],
      ['E2', 'A', 'ATTENDED'],
      ['E2', 'B', 'ATTENDED'],
    ]) {
      pass += 1;
      await admin.query(
        `INSERT INTO app.event_registrations (id, event_id, user_id, status, pass_code, registered_at, attendance_verified_at, cancelled_at, updated_at)
         VALUES (gen_random_uuid(), $1, $2, $3::app.event_registration_status, $4, '2026-09-01T00:00:00Z',
                 CASE WHEN $3::text = 'ATTENDED' THEN now() END, CASE WHEN $3::text = 'CANCELLED' THEN now() END, now())`,
        [ids[eventKey], ids[member], status, `PASS-${pass}`],
      );
    }

    const reward = (title: string) =>
      insert(
        `INSERT INTO app.rewards (id, category, kind, title_en, cost, updated_at)
         VALUES (gen_random_uuid(), 'ATTEND', 'TICKET', $1, 20, now()) RETURNING id`,
        [title],
      );
    ids.R1 = await reward('Coffee');
    ids.R2 = await reward('Ticket');
    let key = 0;
    const entry = (member: string, amount: number, type: string, at: string) => {
      key += 1;
      return insert(
        `INSERT INTO app.point_ledger (id, user_id, amount, type, title, idempotency_key, created_at)
         VALUES (gen_random_uuid(), $1, $2, $3, 'Entry', $4, $5) RETURNING id`,
        [ids[member], amount, type, `metrics:${key}`, at],
      );
    };
    await entry('A', 50, 'EVENT_ATTENDANCE', '2026-10-16T10:00:00Z');
    await entry('B', 30, 'VOLUNTEER_SHIFT', '2026-10-17T10:00:00Z');
    await entry('C', 10, 'PROFILE_COMPLETED', '2026-09-15T10:00:00Z');
    const spentA = await entry('A', -40, 'REWARD_REDEMPTION', '2026-10-18T08:00:00Z');
    const spentD = await entry('D', -20, 'REWARD_REDEMPTION', '2026-10-19T08:00:00Z');
    await admin.query(
      `INSERT INTO app.redemptions (id, reward_id, user_id, points_spent, code, ledger_entry_id, status, fulfilled_at, created_at)
       VALUES (gen_random_uuid(), $1, $2, 40, 'CODE-A', $3, 'PENDING_FULFILMENT', NULL, '2026-10-18T08:00:00Z'),
              (gen_random_uuid(), $4, $5, 20, 'CODE-D', $6, 'FULFILLED', '2026-10-20T08:00:00Z', '2026-10-19T08:00:00Z')`,
      [ids.R1, ids.A, spentA, ids.R2, ids.D, spentD],
    );
  });

  afterAll(async () => {
    await admin.end();
    await app.close();
  });

  it('computes the overview KPIs', async () => {
    const kpis = await get(`/analytics/kpis?${RANGE}`);
    expect(kpis).toEqual([
      // A, B, D now; C before: 3 vs 1.
      { key: 'active_users', value: 3, display: '3', delta: { value: 200, display: '+200%', tone: 'OK' } },
      // 4 applications ÷ 3 live listings (O1, O2, O3) = 1.3; before 1 ÷ 2 (O1, O4) = 0.5.
      {
        key: 'applications_per_listing',
        value: 1.3,
        display: '1.3',
        delta: { value: 0.8, display: '+0.8', tone: 'OK' },
      },
      // E1: 1 attended of 3 (the cancelled registration is left out) = 33%; E2: 100%.
      { key: 'event_attendance', value: 33, display: '33%', delta: { value: -67, display: '-67 pts', tone: 'WARN' } },
      // Median of 10 h and 30 h.
      {
        key: 'median_review_time',
        value: 20,
        display: '20 h',
        delta: { value: 24, display: 'target < 24 h', tone: 'OK' },
      },
    ]);
  });

  it('computes the marketplace, events and rewards KPIs', async () => {
    const marketplace = await get(`/analytics/kpis?${RANGE}&tab=MARKETPLACE`);
    expect(marketplace[0]).toMatchObject({ key: 'applications', value: 4, delta: { value: 300 } });
    const events = await get(`/analytics/kpis?${RANGE}&tab=EVENTS`);
    expect(events[0]).toMatchObject({ key: 'events_held', value: 1, delta: { value: 0 } });
    const rewards = await get(`/analytics/kpis?${RANGE}&tab=REWARDS`);
    expect(rewards).toEqual([
      { key: 'points_awarded', value: 80, display: '80', delta: { value: 700, display: '+700%', tone: 'OK' } },
      { key: 'points_redeemed', value: 60, display: '60', delta: { value: 100, display: 'new', tone: 'NEUTRAL' } },
      { key: 'redemptions', value: 2, display: '2', delta: { value: 100, display: 'new', tone: 'NEUTRAL' } },
      // Waiting since Oct 18 08:00; now Oct 29 08:00.
      { key: 'waiting_fulfillment', value: 1, display: '1', delta: { value: 11, display: 'oldest 11 d', tone: 'BAD' } },
    ]);
  });

  it('builds weekly active members, Sunday weeks, empty weeks as 0', async () => {
    const series = await get(`/analytics/series/active_users?${RANGE}&granularity=WEEK`);
    expect(series.points).toEqual([
      { t: '2026-09-27', v: 0 },
      { t: '2026-10-04', v: 1 },
      { t: '2026-10-11', v: 0 },
      { t: '2026-10-18', v: 1 },
      { t: '2026-10-25', v: 1 },
    ]);
    expect(series.summary).toBe('Up from 0 to 1 active members over 5 weeks.');
    const monthly = await get(`/analytics/series/applications?${RANGE}&granularity=MONTH`);
    expect(monthly.points).toEqual([{ t: '2026-10-01', v: 4 }]);
  });

  it('builds the breakdowns', async () => {
    expect((await get(`/analytics/breakdowns/members_by_city?${RANGE}`)).items).toEqual([
      { label: 'Riyadh', value: 3 },
    ]);
    expect((await get(`/analytics/breakdowns/applications_by_type?${RANGE}`)).items).toEqual([
      { label: 'JOB', value: 2 },
      { label: 'PROJECT', value: 2 },
    ]);
    const attendance = await get(`/analytics/breakdowns/event_attendance?${RANGE}`);
    expect(attendance.items).toEqual([{ label: 'Expo One', value: 33 }]);
    expect(attendance.summary).toBe('33% of 3 registrations were verified at the door.');
    expect((await get(`/analytics/breakdowns/redemptions_by_reward?${RANGE}`)).items).toEqual([
      { label: 'Coffee', value: 1 },
      { label: 'Ticket', value: 1 },
    ]);
  });

  it('ranks top listings by applications, with conversion = applications ÷ views', async () => {
    const top = await get(`/analytics/top-opportunities?${RANGE}`);
    expect(
      top.map((t: { opportunity: { id: string }; views: number; applications: number; conversion: number }) => [
        t.opportunity.id,
        t.views,
        t.applications,
        t.conversion,
      ]),
    ).toEqual([
      [ids.O1, 100, 2, 0.02],
      [ids.O2, 50, 2, 0.04],
    ]);
  });

  it('refuses unknown keys and tabs', async () => {
    const res = (path: string, role = 'ANALYST') =>
      request(app.getHttpServer()).get(`${ADMIN}${path}`).set('x-test-actor', `staff:${role}`);
    expect((await res('/analytics/series/nope')).status).toBe(404);
    expect((await res('/analytics/breakdowns/nope')).status).toBe(404);
    expect((await res('/analytics/kpis?tab=NOPE')).status).toBe(422);
  });
});
