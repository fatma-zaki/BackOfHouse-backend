import type { NestExpressApplication } from '@nestjs/platform-express';
import ExcelJS from 'exceljs';
import { Client } from 'pg';
import request from 'supertest';
import { ExportsService } from '../../../src/modules/backoffice';
import { DevEmailSender, EMAIL_SENDER } from '../../../src/modules/notifications';
import { OutboxDispatcher } from '../../../src/platform/outbox';
import { InMemoryStorageAdapter, STORAGE_PORT } from '../../../src/platform/storage';
import { bootApp, registerAccount } from '../../support/app-harness';
import { contractErrors } from '../../support/contract';
import { connectAdmin, resetDatabase } from '../../support/database';
import { FakeClock } from '../../support/fake-staff-idp';
import { TEST_STAFF_ID } from '../../support/test-actors';

const ADMIN = '/api/admin/v1';
const HOUR = 3600_000;
const OTHER_STAFF = '0191f0a0-0000-7000-8000-00000000a0d4';

/** The next whole hour in Riyadh (HH:mm) and that instant. */
function nextRiyadhHour(now: Date): { time: string; at: Date } {
  const at = new Date(Math.floor(now.getTime() / HOUR) * HOUR + HOUR);
  const riyadhHour = (at.getUTCHours() + 3) % 24;
  return { time: `${String(riyadhHour).padStart(2, '0')}:00`, at };
}

/** Phase 8 exports: queued, built by the job, a 24-hour download window, scheduled runs. */
describe('Admin exports (e2e)', () => {
  let app: NestExpressApplication;
  let clock: FakeClock;
  let admin: Client;
  let exportsService: ExportsService;
  let storage: InMemoryStorageAdapter;
  let email: DevEmailSender;
  let dispatcher: OutboxDispatcher;

  const staff = (method: 'get' | 'post' | 'patch' | 'delete', path: string, role = 'SUPER_ADMIN') =>
    request(app.getHttpServer())[method](`${ADMIN}${path}`).set('x-test-actor', `staff:${role}`);

  /** The stored file of a READY export. */
  const fileOf = async (id: string) => {
    const row = (await admin.query(`SELECT bucket, path FROM app.data_exports WHERE id = $1`, [id])).rows[0];
    return storage.objects.get(`${row.bucket}/${row.path}`)?.bytes;
  };

  beforeAll(async () => {
    ({ app, clock } = await bootApp({ testStaff: true }));
    admin = await connectAdmin();
    exportsService = app.get(ExportsService);
    storage = app.get(STORAGE_PORT);
    email = app.get(EMAIL_SENDER);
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
    await registerAccount(app, { name: '=HYPERLINK("x") Faisal' });
    await registerAccount(app, { name: 'هدى الشمري' });
    await admin.query(`UPDATE app.users SET created_at = $1`, [new Date(clock.now().getTime() - HOUR)]);
  });

  it('queues, builds and downloads a CSV, then expires it after 24 hours', async () => {
    const created = await staff('post', '/exports').send({
      dataset: 'USERS',
      format: 'CSV',
      columns: ['full_name', 'email'],
    });
    expect(created.status).toBe(202);
    expect(contractErrors('admin', 'post', '/exports', 202, created.body)).toEqual([]);
    expect(created.body.data).toMatchObject({
      status: 'QUEUED',
      personal_data_included: true,
      columns: ['full_name', 'email'],
    });
    const id = created.body.data.id as string;

    expect((await staff('get', `/exports/${id}/download`)).status).toBe(409);
    expect(await exportsService.processDue()).toBe(1);

    const ready = await staff('get', `/exports/${id}`);
    expect(contractErrors('admin', 'get', '/exports/{id}', 200, ready.body)).toEqual([]);
    expect(ready.body.data).toMatchObject({ status: 'READY', row_count: 2 });
    expect(Date.parse(ready.body.data.expires_at) - Date.parse(ready.body.data.ready_at)).toBe(24 * HOUR);

    const csv = (await fileOf(id))?.toString('utf8') ?? '';
    const lines = csv.replace('﻿', '').trim().split('\r\n');
    expect(lines[0]).toBe('Name,Email');
    // A formula-looking value is written as text; Arabic survives.
    expect(lines.slice(1).sort()).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^"'=HYPERLINK\(""x""\) Faisal",member\d+@example\.com$/),
        expect.stringMatching(/^هدى الشمري,/),
      ]),
    );

    const download = await staff('get', `/exports/${id}/download`);
    expect(download.status).toBe(200);
    expect(contractErrors('admin', 'get', '/exports/{id}/download', 200, download.body)).toEqual([]);
    expect(download.body.data.file_name).toBe('users.csv');
    expect(storage.issuedUrls.at(-1)).toMatchObject({ ttlSeconds: 300 });
    // Personal data in the file: analysts may not download it.
    expect((await staff('get', `/exports/${id}/download`, 'ANALYST')).body.code).toBe('PERSONAL_DATA_FORBIDDEN');

    // The requester's bell.
    await dispatcher.dispatchOnce();
    const bell = await staff('get', '/notifications');
    expect(bell.body.data).toMatchObject([{ title: 'Export ready: Users' }]);

    clock.advance(24 * HOUR + 60_000);
    expect(await exportsService.expireDue()).toBe(1);
    const gone = await staff('get', `/exports/${id}/download`);
    expect(gone.status).toBe(410);
    expect(gone.body.code).toBe('EXPORT_EXPIRED');
    expect(await fileOf(id)).toBeUndefined();

    const audit = await admin.query(
      `SELECT action FROM app.audit_logs WHERE entity_type = 'export' ORDER BY occurred_at, id`,
    );
    expect(audit.rows.map((r) => r.action)).toEqual(['export.create', 'export.download']);
  });

  it('builds XLSX, keeps personal columns from analysts, and checks requests', async () => {
    const created = await staff('post', '/exports', 'ANALYST').send({ dataset: 'USERS', format: 'XLSX' });
    expect(created.status).toBe(202);
    // Without columns: every column the analyst may see, no email or phone.
    expect(created.body.data.columns).not.toContain('email');
    expect(created.body.data.personal_data_included).toBe(false);
    await exportsService.processDue();
    const book = new ExcelJS.Workbook();
    await book.xlsx.load((await fileOf(created.body.data.id)) as unknown as ArrayBuffer);
    const sheet = book.worksheets[0];
    expect(sheet.name).toBe('Users');
    expect(sheet.getRow(1).getCell(2).value).toBe('Name');
    expect(sheet.rowCount).toBe(3);

    const forbidden = await staff('post', '/exports', 'ANALYST').send({
      dataset: 'USERS',
      format: 'CSV',
      columns: ['phone'],
    });
    expect(forbidden.status).toBe(403);
    expect(forbidden.body.code).toBe('PERSONAL_DATA_FORBIDDEN');
    const badFilter = await staff('post', '/exports').send({
      dataset: 'USERS',
      format: 'CSV',
      filters: { colour: 'red' },
    });
    expect(badFilter.status).toBe(422);
    expect((await staff('post', '/exports').send({ dataset: 'USERS', format: 'PDF' })).status).toBe(422);
    expect((await staff('post', '/exports', 'EDITOR').send({ dataset: 'USERS', format: 'CSV' })).status).toBe(403);

    const overview = await staff('post', '/exports').send({ dataset: 'OVERVIEW', format: 'CSV' });
    await exportsService.processDue();
    const lines = (await fileOf(overview.body.data.id))?.toString('utf8').replace('﻿', '').trim().split('\r\n');
    expect(lines?.[0]).toBe('Metric,Value,Change');
    expect(lines?.[1]).toMatch(/^total_users,2,/);

    // Someone else's export is left out of "mine" but listed for everyone.
    await admin.query(
      `INSERT INTO app.staff_accounts (id, email, name, role, status, activated_at, updated_at)
       VALUES ($1, 'other@backofhouse.test', 'Other Analyst', 'ANALYST', 'ACTIVE', now(), now())`,
      [OTHER_STAFF],
    );
    await admin.query(
      `INSERT INTO app.data_exports (id, requested_by_staff_id, dataset, format, columns, updated_at)
       VALUES (gen_random_uuid(), $1, 'USERS', 'CSV', '{}', now())`,
      [OTHER_STAFF],
    );
    const mine = await staff('get', '/exports?mine=true', 'ANALYST');
    expect(contractErrors('admin', 'get', '/exports', 200, mine.body)).toEqual([]);
    expect(mine.body.data.map((e: { requested_by: string }) => e.requested_by)).toEqual(['Sami Admin', 'Sami Admin']);
    expect((await staff('get', '/exports')).body.meta.total).toBe(3);
  });

  it('runs scheduled exports at their Riyadh time and emails a link, not the file', async () => {
    const next = nextRiyadhHour(clock.now());
    const created = await staff('post', '/scheduled-exports', 'ANALYST').send({
      name: 'Daily sign-ups',
      export: { dataset: 'USERS', format: 'CSV', from: '2020-01-01' },
      schedule: { frequency: 'DAILY', time: next.time },
      recipients: ['Team@Example.com'],
    });
    expect(created.status).toBe(201);
    expect(contractErrors('admin', 'post', '/scheduled-exports', 201, created.body)).toEqual([]);
    expect(created.body.data).toMatchObject({
      recipients: ['team@example.com'],
      enabled: true,
      next_run_at: next.at.toISOString(),
      export: { dataset: 'USERS', format: 'CSV' },
    });
    expect(created.body.data.export.from).toBeUndefined();
    const id = created.body.data.id as string;

    expect(await exportsService.runSchedules()).toBe(0);
    clock.advance(next.at.getTime() - clock.now().getTime());
    expect(await exportsService.runSchedules()).toBe(1);
    // A daily run covers yesterday (Riyadh).
    const yesterday = new Date(next.at.getTime() + 3 * HOUR - 24 * HOUR).toISOString().slice(0, 10);
    const queued = await admin.query(`SELECT from_day, to_day, scheduled_export_id FROM app.data_exports`);
    expect(queued.rows).toEqual([{ from_day: yesterday, to_day: yesterday, scheduled_export_id: id }]);

    await exportsService.processDue();
    await dispatcher.dispatchOnce();
    expect(email.sent).toEqual([
      expect.objectContaining({ to: 'team@example.com', subject: 'Back of House export ready: Daily sign-ups' }),
    ]);
    expect(email.sent[0].text).toMatch(/\/admin\/reports\?export=/);

    const list = await staff('get', '/scheduled-exports', 'ANALYST');
    expect(contractErrors('admin', 'get', '/scheduled-exports', 200, list.body)).toEqual([]);
    expect(list.body.data).toMatchObject([
      { id, last_run_at: next.at.toISOString(), next_run_at: new Date(next.at.getTime() + 24 * HOUR).toISOString() },
    ]);

    const paused = await staff('patch', `/scheduled-exports/${id}`, 'ANALYST').send({ enabled: false });
    expect(paused.status).toBe(200);
    expect(contractErrors('admin', 'patch', '/scheduled-exports/{id}', 200, paused.body)).toEqual([]);
    expect(paused.body.data).toMatchObject({ enabled: false, next_run_at: null });

    const weekly = await staff('post', '/scheduled-exports').send({
      name: 'Weekly',
      export: { dataset: 'APPLICATIONS', format: 'XLSX' },
      schedule: { frequency: 'WEEKLY' },
    });
    expect(weekly.status).toBe(422);
    expect(weekly.body.errors).toEqual({ 'schedule.day_of_week': ['is required for WEEKLY'] });

    expect((await staff('delete', `/scheduled-exports/${id}`, 'ANALYST')).status).toBe(204);
    expect((await staff('get', '/scheduled-exports', 'REVIEWER')).status).toBe(403);
    const audit = await admin.query(
      `SELECT action FROM app.audit_logs WHERE entity_type = 'scheduled_export' ORDER BY occurred_at, id`,
    );
    expect(audit.rows.map((r) => r.action)).toEqual([
      'export.schedule.create',
      'export.schedule.update',
      'export.schedule.delete',
    ]);
  });

  it('builds every dataset', async () => {
    const datasets = [
      'USERS',
      'COMPANIES',
      'OPPORTUNITIES',
      'APPLICATIONS',
      'SUPPLIER_REQUESTS',
      'EVENTS_ATTENDANCE',
      'POINTS_LEDGER',
      'VERIFICATION_DECISIONS',
      'MODERATION',
      'SUPPORT_TICKETS',
      'AUDIT_LOG',
      'OVERVIEW',
    ];
    for (const dataset of datasets) {
      expect((await staff('post', '/exports').send({ dataset, format: 'XLSX', from: '2026-01-01' })).status).toBe(202);
    }
    while ((await exportsService.processDue(5)) > 0);
    const statuses = await admin.query(`SELECT dataset, status, last_error FROM app.data_exports ORDER BY dataset`);
    expect(statuses.rows.filter((r) => r.status !== 'READY')).toEqual([]);
    expect(statuses.rows).toHaveLength(datasets.length);
  });

  it('runs an after-each-event schedule for the event that completed', async () => {
    await staff('post', '/scheduled-exports').send({
      name: 'Attendance',
      export: { dataset: 'EVENTS_ATTENDANCE', format: 'CSV' },
      schedule: { frequency: 'AFTER_EACH_EVENT' },
    });
    const event = (
      await admin.query(
        `INSERT INTO app.events (id, status, title_en, starts_at, ends_at, venue, city, points_for_attendance, published_at, updated_at)
         VALUES (gen_random_uuid(), 'COMPLETED', 'Expo', now() - interval '5 hours', now() - interval '2 hours', 'Hall', 'Riyadh', 10, now(), now())
         RETURNING id`,
      )
    ).rows[0].id as string;
    expect(await exportsService.onEventCompleted(event)).toBe(1);
    const queued = await admin.query(`SELECT filters FROM app.data_exports`);
    expect(queued.rows).toEqual([{ filters: { event_id: event } }]);
  });
});
