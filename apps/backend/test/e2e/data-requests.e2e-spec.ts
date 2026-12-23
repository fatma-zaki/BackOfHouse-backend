import type { NestExpressApplication } from '@nestjs/platform-express';
import { Client } from 'pg';
import request from 'supertest';
import { DataRequestsService } from '../../src/modules/backoffice';
import { DevEmailSender, EMAIL_SENDER } from '../../src/modules/notifications';
import { OutboxDispatcher } from '../../src/platform/outbox';
import { InMemoryStorageAdapter, STORAGE_PORT } from '../../src/platform/storage';
import { appRequest, bootApp, RegisteredAccount, registerAccount } from '../support/app-harness';
import { contractErrors } from '../support/contract';
import { connectAdmin, resetDatabase } from '../support/database';
import { TEST_STAFF_ID } from '../support/test-actors';

const ADMIN = '/api/admin/v1';
const PDF = Buffer.from('%PDF-1.7\n1 0 obj << >> endobj\n%%EOF\n');

/**
 * Phase 8 exit (PDPL, D10): a member gets a copy of their data, and after deleting their
 * account their email and phone are absent from every table; audit rows keep only the id.
 */
describe('Data requests (e2e)', () => {
  let app: NestExpressApplication;
  let admin: Client;
  let requests: DataRequestsService;
  let email: DevEmailSender;
  let storage: InMemoryStorageAdapter;
  let dispatcher: OutboxDispatcher;
  let member: RegisteredAccount;
  let other: RegisteredAccount;

  const staff = (method: 'get' | 'post', path: string, role = 'SUPER_ADMIN') =>
    request(app.getHttpServer())[method](`${ADMIN}${path}`).set('x-test-actor', `staff:${role}`);

  /** Every text, JSON and array cell in the app schema that mentions one of `needles`. */
  const mentions = async (needles: string[]): Promise<string[]> => {
    const { rows: columns } = await admin.query(
      `SELECT table_name, column_name FROM information_schema.columns
        WHERE table_schema = 'app' AND data_type IN ('text', 'character varying', 'jsonb', 'json', 'ARRAY')`,
    );
    const found: string[] = [];
    for (const { table_name: table, column_name: column } of columns) {
      for (const needle of needles) {
        const { rows } = await admin.query(
          `SELECT count(*)::int AS n FROM app."${table}" WHERE "${column}"::text ILIKE '%' || $1 || '%'`,
          [needle],
        );
        if (rows[0].n > 0) found.push(`${table}.${column} has ${needle}`);
      }
    }
    return found;
  };

  beforeAll(async () => {
    ({ app } = await bootApp({ testStaff: true }));
    admin = await connectAdmin();
    requests = app.get(DataRequestsService);
    email = app.get(EMAIL_SENDER);
    storage = app.get(STORAGE_PORT);
    dispatcher = app.get(OutboxDispatcher);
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
    member = await registerAccount(app, { name: 'Faisal Alotaibi' });
    other = await registerAccount(app, { name: 'Owner', company: { name: 'Stage Co', company_type: 'PRODUCTION' } });
  });

  it('emails the member a link to a copy of their data', async () => {
    const asked = await appRequest(app, 'post', '/me/data-requests', member).send({ type: 'DOWNLOAD' });
    expect(asked.status).toBe(202);
    expect(contractErrors('app', 'post', '/me/data-requests', 202, asked.body)).toEqual([]);
    expect(asked.body.data).toMatchObject({ type: 'DOWNLOAD', status: 'QUEUED' });
    // One open request of a type at a time.
    expect((await appRequest(app, 'post', '/me/data-requests', member).send({ type: 'DOWNLOAD' })).status).toBe(409);

    expect(await requests.processDue()).toBe(1);
    await dispatcher.dispatchOnce();
    expect(email.sent).toEqual([expect.objectContaining({ to: member.email, subject: 'Your Back of House data' })]);

    const row = (await admin.query(`SELECT bucket, path FROM app.data_requests`)).rows[0];
    const file = JSON.parse(storage.objects.get(`${row.bucket}/${row.path}`)?.bytes.toString('utf8') ?? '{}');
    expect(file.account).toMatchObject({
      id: member.userId,
      full_name: 'Faisal Alotaibi',
      email: member.email,
      phone: member.phone,
    });

    const mine = await appRequest(app, 'get', '/me/data-requests', member);
    expect(contractErrors('app', 'get', '/me/data-requests', 200, mine.body)).toEqual([]);
    expect(mine.body.data).toMatchObject([{ type: 'DOWNLOAD', status: 'DONE', expires_at: expect.any(String) }]);
  });

  it('erases the account: no email or phone left in any table, audit rows keep only the id', async () => {
    const userId = member.userId;
    // Leave traces across the platform first.
    await appRequest(app, 'patch', '/me/profile', member).send({ headline: 'Stage manager', city: 'Riyadh' });
    for (const document of ['IDENTITY', 'EXPERIENCE']) {
      await appRequest(app, 'post', '/me/verification/documents', member)
        .field('document', document)
        .attach('file', PDF, 'doc.pdf');
    }
    const company = (await admin.query(`SELECT id FROM app.companies`)).rows[0].id;
    await admin.query(`INSERT INTO app.company_follows (user_id, company_id) VALUES ($1, $2)`, [userId, company]);
    await admin.query(`UPDATE app.companies SET followers_count = 1`);
    await admin.query(
      `INSERT INTO app.phone_sign_in_codes (id, phone, user_id, ip_hash, expires_at) VALUES (gen_random_uuid(), $1, $2, 'x', now() + interval '5 minutes')`,
      [member.phone, userId],
    );
    await admin.query(
      `INSERT INTO app.member_devices (id, user_id, token, platform) VALUES (gen_random_uuid(), $1, 'device-1', 'IOS')`,
      [userId],
    );
    await appRequest(app, 'post', '/me/data-requests', member).send({ type: 'DOWNLOAD' });
    await requests.processDue();
    // A staff action on the member: its audit row masks the contact details.
    await staff('post', `/users/${userId}/password-reset`);

    // This member's files (storage is shared by the tests of this run).
    const files = (
      await admin.query(
        `SELECT bucket || '/' || path AS key FROM app.data_requests WHERE user_id = $1 AND path IS NOT NULL
         UNION ALL
         SELECT d.bucket || '/' || d.path FROM app.verification_documents d
           JOIN app.verification_requests r ON r.id = d.request_id WHERE r.user_id = $1`,
        [userId],
      )
    ).rows.map((r) => r.key as string);
    expect(files.length).toBe(3);
    expect(files.every((key) => storage.objects.has(key))).toBe(true);

    const before = await mentions([member.email]);
    expect(before.length).toBeGreaterThan(0);

    const asked = await appRequest(app, 'post', '/me/data-requests', member).send({ type: 'DELETE' });
    expect(asked.status).toBe(202);
    expect(await requests.processDue()).toBe(1);

    const phoneDigits = member.phone.replace('+966', '');
    expect(await mentions([member.email, member.phone, phoneDigits, 'Faisal Alotaibi', 'Stage manager'])).toEqual([]);

    // The anonymised row stays; the member cannot sign in or use the old token.
    const user = (await admin.query(`SELECT full_name, status, deleted_at FROM app.users WHERE id = $1`, [userId]))
      .rows[0];
    expect(user).toMatchObject({ full_name: 'Deleted member', status: 'SUSPENDED', deleted_at: expect.any(Date) });
    const login = await request(app.getHttpServer())
      .post('/api/app/v1/auth/login')
      .send({ email: member.email, password: 'password-123' });
    expect(login.status).toBe(401);
    expect((await appRequest(app, 'get', '/me/data-requests', member)).status).toBe(401);
    // Files gone: documents and the earlier copy.
    expect(files.filter((key) => storage.objects.has(key))).toEqual([]);
    // Follows undone; a company stays listed.
    expect((await admin.query(`SELECT followers_count FROM app.companies`)).rows[0].followers_count).toBe(0);

    // Audit rows of the member keep the id only.
    const audit = await admin.query(
      `SELECT changes::text AS changes FROM app.audit_logs WHERE entity_id = $1 OR changes::text LIKE '%' || $1 || '%'`,
      [userId],
    );
    expect(audit.rowCount).toBeGreaterThan(0);
    for (const row of audit.rows) expect(row.changes ?? '').not.toContain(member.email);

    // The other account is untouched.
    expect((await admin.query(`SELECT email FROM app.users WHERE id = $1`, [other.userId])).rows[0].email).toBe(
      other.email,
    );
  });

  it('lets a Super admin ask on the member’s behalf, and only them', async () => {
    const created = await staff('post', `/users/${member.userId}/data-requests`).send({ type: 'DOWNLOAD' });
    expect(created.status).toBe(202);
    expect(contractErrors('admin', 'post', '/users/{id}/data-requests', 202, created.body)).toEqual([]);
    expect(created.body.data).toMatchObject({ job_id: expect.any(String), status: 'QUEUED' });
    expect(
      (await staff('post', `/users/${member.userId}/data-requests`, 'SUPPORT').send({ type: 'DELETE' })).status,
    ).toBe(403);
    expect((await staff('post', `/users/${member.userId}/data-requests`).send({ type: 'NOPE' })).status).toBe(422);

    const list = await staff('get', `/users/${member.userId}/data-requests`);
    expect(contractErrors('admin', 'get', '/users/{id}/data-requests', 200, list.body)).toEqual([]);
    expect(list.body.data).toMatchObject([{ type: 'DOWNLOAD', requested_by: 'STAFF' }]);
    const audit = await admin.query(
      `SELECT action, actor_type::text FROM app.audit_logs WHERE entity_type = 'data_request'`,
    );
    expect(audit.rows).toEqual([{ action: 'data_request.create', actor_type: 'STAFF' }]);
  });

  it('searches members, companies and listings within the role', async () => {
    await admin.query(
      `INSERT INTO app.opportunities (id, company_id, type, title, status, updated_at)
       SELECT gen_random_uuid(), id, 'JOB', 'Stage crew lead', 'DRAFT', now() FROM app.companies`,
    );
    const all = await staff('get', '/search?q=sta');
    expect(all.status).toBe(200);
    expect(contractErrors('admin', 'get', '/search', 200, all.body)).toEqual([]);
    expect(all.body.data.companies.map((c: { name: string }) => c.name)).toEqual(['Stage Co']);
    expect(all.body.data.opportunities.map((o: { title: string }) => o.title)).toEqual(['Stage crew lead']);

    const people = await staff('get', '/search?q=Faisal');
    expect(people.body.data.users.map((u: { full_name: string }) => u.full_name)).toEqual(['Faisal Alotaibi']);

    // Editors cannot open members or listings: those parts come back empty.
    const editor = await staff('get', '/search?q=Faisal', 'EDITOR');
    expect(editor.body.data).toEqual({ users: [], companies: [], opportunities: [] });
    expect((await staff('get', '/search?q=a')).body.data).toEqual({ users: [], companies: [], opportunities: [] });
  });
});
