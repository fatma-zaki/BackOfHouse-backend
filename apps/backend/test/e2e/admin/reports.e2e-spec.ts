import type { NestExpressApplication } from '@nestjs/platform-express';
import { Client } from 'pg';
import request from 'supertest';
import { bootApp, registerAccount } from '../../support/app-harness';
import { contractErrors } from '../../support/contract';
import { connectAdmin, resetDatabase } from '../../support/database';
import { FakeClock } from '../../support/fake-staff-idp';
import { TEST_STAFF_ID } from '../../support/test-actors';

const ADMIN = '/api/admin/v1';
const OTHER_STAFF = '0191f0a0-0000-7000-8000-00000000a0c3';

/** Phase 8: the reports catalog (personal data locked by role) and saved reports. */
describe('Admin reports (e2e)', () => {
  let app: NestExpressApplication;
  let clock: FakeClock;
  let admin: Client;

  const staff = (method: 'get' | 'post' | 'delete', path: string, role = 'ANALYST') =>
    request(app.getHttpServer())[method](`${ADMIN}${path}`).set('x-test-actor', `staff:${role}`);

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
       VALUES ($1, 'analyst@backofhouse.test', 'Amal Analyst', 'ANALYST', 'ACTIVE', now(), now()),
              ($2, 'other@backofhouse.test', 'Other Analyst', 'ANALYST', 'ACTIVE', now(), now())`,
      [TEST_STAFF_ID, OTHER_STAFF],
    );
    await registerAccount(app, { name: 'Faisal Alotaibi' });
    await registerAccount(app, { name: 'Huda Rigger' });
    await admin.query(`UPDATE app.users SET created_at = $1`, [clock.now()]);
  });

  it('lists datasets with row counts and locks personal data below Super admin', async () => {
    const catalog = await staff('get', '/reports/catalog');
    expect(catalog.status).toBe(200);
    expect(contractErrors('admin', 'get', '/reports/catalog', 200, catalog.body)).toEqual([]);
    const users = catalog.body.data.find((item: { dataset: string }) => item.dataset === 'USERS');
    expect(users).toMatchObject({ title: 'Users', row_count: 2, formats: ['CSV', 'XLSX'] });
    expect(users.columns.find((c: { key: string }) => c.key === 'email')).toEqual({
      key: 'email',
      label: 'Email',
      personal_data: true,
      locked: true,
    });
    expect(users.columns.find((c: { key: string }) => c.key === 'city')).toMatchObject({ locked: false });
    const overview = catalog.body.data.find((item: { dataset: string }) => item.dataset === 'OVERVIEW');
    expect(overview).toMatchObject({ row_count: null, formats: ['CSV', 'XLSX'] });

    const superAdmin = await staff('get', '/reports/catalog', 'SUPER_ADMIN');
    const unlocked = superAdmin.body.data.find((item: { dataset: string }) => item.dataset === 'USERS');
    expect(unlocked.columns.find((c: { key: string }) => c.key === 'email').locked).toBe(false);

    // Only Super admins and analysts make exports.
    expect((await staff('get', '/reports/catalog', 'EDITOR')).status).toBe(403);
  });

  it('saves, lists and removes my reports; personal data needs a Super admin', async () => {
    const forbidden = await staff('post', '/saved-reports').send({
      name: 'Members with contacts',
      export: { dataset: 'USERS', format: 'CSV', columns: ['full_name', 'email'] },
    });
    expect(forbidden.status).toBe(403);
    expect(forbidden.body.code).toBe('PERSONAL_DATA_FORBIDDEN');

    const badFormat = await staff('post', '/saved-reports').send({
      name: 'Overview as PDF',
      export: { dataset: 'OVERVIEW', format: 'PDF' },
    });
    expect(badFormat.status).toBe(422);
    expect(badFormat.body.errors).toEqual({ 'export.format': ['must be one of CSV, XLSX for OVERVIEW'] });

    const saved = await staff('post', '/saved-reports').send({
      name: 'Monthly sign-ups',
      description: 'Members by city',
      export: {
        dataset: 'USERS',
        format: 'XLSX',
        from: '2026-10-01',
        to: '2026-10-31',
        columns: ['full_name', 'city'],
      },
    });
    expect(saved.status).toBe(201);
    expect(contractErrors('admin', 'post', '/saved-reports', 201, saved.body)).toEqual([]);
    expect(saved.body.data).toMatchObject({
      name: 'Monthly sign-ups',
      schedule: null,
      last_run_at: null,
      formats: ['XLSX'],
      export: { dataset: 'USERS', columns: ['full_name', 'city'] },
    });
    const id = saved.body.data.id as string;

    const mine = await staff('get', '/saved-reports');
    expect(contractErrors('admin', 'get', '/saved-reports', 200, mine.body)).toEqual([]);
    expect(mine.body.data.map((r: { id: string }) => r.id)).toEqual([id]);
    const home = await staff('get', '/my-work/analyst');
    expect(contractErrors('admin', 'get', '/my-work/analyst', 200, home.body)).toEqual([]);
    expect(home.body.data.saved_reports).toMatchObject([{ id, name: 'Monthly sign-ups' }]);

    // Private to the owner.
    await admin.query(`UPDATE app.saved_reports SET owner_staff_id = $1`, [OTHER_STAFF]);
    expect((await staff('get', '/saved-reports')).body.data).toEqual([]);
    expect((await staff('delete', `/saved-reports/${id}`)).status).toBe(404);
    await admin.query(`UPDATE app.saved_reports SET owner_staff_id = $1`, [TEST_STAFF_ID]);
    expect((await staff('delete', `/saved-reports/${id}`)).status).toBe(204);
    expect((await staff('get', '/saved-reports')).body.data).toEqual([]);

    const audit = await admin.query(
      `SELECT action FROM app.audit_logs WHERE entity_type = 'saved_report' ORDER BY occurred_at, id`,
    );
    expect(audit.rows.map((r) => r.action)).toEqual(['report.save', 'report.delete']);
  });
});
