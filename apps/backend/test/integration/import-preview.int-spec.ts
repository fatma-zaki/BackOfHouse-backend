import type { NestExpressApplication } from '@nestjs/platform-express';
import { Client } from 'pg';
import request from 'supertest';
import { bootApp } from '../support/app-harness';
import { connectAdmin, resetDatabase } from '../support/database';
import { TEST_STAFF_ID } from '../support/test-actors';

const DOMAIN_TABLES = ['app.companies', 'app.events', 'app.users', 'app.event_registrations', 'app.audit_logs'];

/** Phase 7 exit: building a preview writes nothing to the domain tables (one audit row aside). */
describe('Import preview', () => {
  let app: NestExpressApplication;
  let admin: Client;

  const counts = async () =>
    Object.fromEntries(
      await Promise.all(
        DOMAIN_TABLES.map(async (table) => [
          table,
          Number((await admin.query(`SELECT count(*) FROM ${table}`)).rows[0].count),
        ]),
      ),
    );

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
  });

  it.each([
    ['COMPANIES', 'name,company_type\nStage One,PRODUCTION\nStage Two,VENUE'],
    ['EVENTS', 'title_en,starts_at,ends_at,venue,city\nMeetup,2027-01-20 18:00,2027-01-20 20:00,Hall,Riyadh'],
    ['USERS', 'full_name,email\nSara Alqahtani,sara@example.com'],
  ])('a %s preview writes 0 rows', async (kind, csv) => {
    const file = await request(app.getHttpServer())
      .post('/api/admin/v1/imports/uploads')
      .set('x-test-actor', 'staff:SUPER_ADMIN')
      .attach('file', Buffer.from(csv), 'import.csv');
    expect(file.status).toBe(201);

    const before = await counts();
    const started = await request(app.getHttpServer())
      .post('/api/admin/v1/imports')
      .set('x-test-actor', 'staff:SUPER_ADMIN')
      .send({ kind, upload_id: file.body.data.id });
    expect(started.status).toBe(202);
    expect(started.body.data.status).toBe('PREVIEW_READY');

    const after = await counts();
    expect(after).toEqual({ ...before, 'app.audit_logs': before['app.audit_logs'] + 1 });
  });
});
