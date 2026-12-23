import type { NestExpressApplication } from '@nestjs/platform-express';
import { Client } from 'pg';
import request from 'supertest';
import { ImportsService } from '../../../src/modules/imports';
import { appRequest, bootApp, registerAccount } from '../../support/app-harness';
import { contractErrors } from '../../support/contract';
import { connectAdmin, resetDatabase } from '../../support/database';
import { TEST_STAFF_ID } from '../../support/test-actors';

const ADMIN = '/api/admin/v1';
const EVENT = '0191f0a0-0000-7000-8000-0000000e0e01';
const OTHER_STAFF = '0191f0a0-0000-7000-8000-00000000a0b2';

/** Phase 7 imports: upload → preview → confirm → written in chunks by the owning modules. */
describe('Admin imports (e2e)', () => {
  let app: NestExpressApplication;
  let admin: Client;
  let imports: ImportsService;

  const staff = (method: 'get' | 'post', path: string, role = 'SUPER_ADMIN') =>
    request(app.getHttpServer())[method](`${ADMIN}${path}`).set('x-test-actor', `staff:${role}`);

  const upload = async (csv: string | Buffer, role = 'SUPER_ADMIN', name = 'import.csv') =>
    staff('post', '/imports/uploads', role).attach('file', Buffer.isBuffer(csv) ? csv : Buffer.from(csv, 'utf8'), name);

  /** Upload, start, and return the started job's body. */
  const start = async (kind: string, csv: string, extra: object = {}, role = 'SUPER_ADMIN') => {
    const file = await upload(csv, role);
    expect(file.status).toBe(201);
    return staff('post', '/imports', role).send({ kind, upload_id: file.body.data.id, ...extra });
  };

  const count = async (table: string) => Number((await admin.query(`SELECT count(*) FROM ${table}`)).rows[0].count);

  beforeAll(async () => {
    ({ app } = await bootApp({ testStaff: true }));
    admin = await connectAdmin();
    imports = app.get(ImportsService);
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

  it('imports companies: preview refuses bad and duplicate rows, confirm lists the rest unclaimed', async () => {
    await registerAccount(app, { name: 'Owner', company: { name: 'Existing Stage Co', company_type: 'PRODUCTION' } });
    const member = await registerAccount(app, { name: 'Faisal Alotaibi' });

    const file = await upload(
      [
        'Name,Company_Type,City,Services',
        'Riyadh Rigging,production,Riyadh,Rigging; Truss',
        'existing stage co,SUPPLIER,Jeddah,',
        'Riyadh Rigging,VENUE,Riyadh,',
        'Bad Type Ltd,CATERING,Dammam,',
      ].join('\n'),
    );
    expect(file.status).toBe(201);
    expect(contractErrors('admin', 'post', '/imports/uploads', 201, file.body)).toEqual([]);
    expect(file.body.data).toMatchObject({
      purpose: 'IMPORT_FILE',
      rows: 4,
      columns: ['name', 'company_type', 'city', 'services'],
    });

    const before = await count('app.companies');
    const started = await staff('post', '/imports').send({ kind: 'COMPANIES', upload_id: file.body.data.id });
    expect(started.status).toBe(202);
    expect(contractErrors('admin', 'post', '/imports', 202, started.body)).toEqual([]);
    expect(started.body.data).toMatchObject({
      kind: 'COMPANIES',
      status: 'PREVIEW_READY',
      total_rows: 4,
      processed_rows: 0,
      preview: [{ row: 2, name: 'Riyadh Rigging', company_type: 'PRODUCTION', services: ['Rigging', 'Truss'] }],
      errors: [
        { row: 3, message: 'name: a company with this name is already in the directory' },
        { row: 4, message: 'name: appears more than once in the file' },
        { row: 5, message: expect.stringMatching(/^company_type: must be one of/) },
      ],
      error_count: 3,
      created_by: 'Sami Admin',
    });
    expect(started.body.data.error_report_url).toMatch(/^data:text\/csv/);
    // Nothing written before confirmation.
    expect(await count('app.companies')).toBe(before);

    // A used upload cannot start a second import.
    const again = await staff('post', '/imports').send({ kind: 'COMPANIES', upload_id: file.body.data.id });
    expect(again.status).toBe(422);

    const id = started.body.data.id as string;
    const confirmed = await staff('post', `/imports/${id}/confirm`, 'REVIEWER');
    expect(confirmed.status).toBe(202);
    expect(contractErrors('admin', 'post', '/imports/{id}/confirm', 202, confirmed.body)).toEqual([]);
    expect(confirmed.body.data).toMatchObject({ status: 'PROCESSING', processed_rows: 3, skipped: 3 });
    expect((await staff('post', `/imports/${id}/confirm`)).status).toBe(409);

    expect(await imports.processDue()).toBe(1);
    const done = await staff('get', `/imports/${id}`);
    expect(contractErrors('admin', 'get', '/imports/{id}', 200, done.body)).toEqual([]);
    expect(done.body.data).toMatchObject({ status: 'DONE_WITH_ERRORS', processed_rows: 4, added: 1, skipped: 3 });
    expect(done.body.data.finished_at).not.toBeNull();

    const company = await admin.query(
      `SELECT account_user_id, source, city, services FROM app.companies WHERE name = 'Riyadh Rigging'`,
    );
    expect(company.rows).toEqual([
      { account_user_id: null, source: 'IMPORT', city: 'Riyadh', services: ['Rigging', 'Truss'] },
    ]);

    // Listed for members (to be found and claimed), and UNCLAIMED for staff.
    const directory = await appRequest(app, 'get', '/companies?q=Rigging', member);
    expect(directory.status).toBe(200);
    expect(directory.body.data.map((c: { name: string }) => c.name)).toEqual(['Riyadh Rigging']);
    const unclaimed = await staff('get', '/companies?status=UNCLAIMED');
    expect(unclaimed.body.data).toMatchObject([{ name: 'Riyadh Rigging', status: 'UNCLAIMED' }]);

    const list = await staff('get', '/imports', 'REVIEWER');
    expect(contractErrors('admin', 'get', '/imports', 200, list.body)).toEqual([]);
    expect(list.body.data).toMatchObject([{ id, status: 'DONE_WITH_ERRORS', error_count: 3, error_report_url: null }]);

    const audit = await admin.query(
      `SELECT action FROM app.audit_logs WHERE entity_type = 'import_job' ORDER BY occurred_at, id`,
    );
    expect(audit.rows.map((r) => r.action)).toEqual(['import.start', 'import.confirm', 'import.finish']);
  });

  it('imports events as drafts, in Riyadh time', async () => {
    const started = await start(
      'EVENTS',
      [
        'title_en,title_ar,starts_at,ends_at,venue,city,type,points_for_attendance',
        'Crew Meetup,لقاء الطواقم,2027-01-20 18:00,2027-01-20 21:00,Riyadh Front,Riyadh,meetup,40',
        'Broken,,2027-01-21 18:00,2027-01-21 17:00,Hall,Jeddah,,',
      ].join('\r\n'),
    );
    expect(started.status).toBe(202);
    expect(started.body.data).toMatchObject({
      status: 'PREVIEW_READY',
      errors: [{ row: 3, message: 'ends_at: must be after starts_at' }],
    });
    await staff('post', `/imports/${started.body.data.id}/confirm`);
    await imports.processDue();

    const events = await admin.query(`SELECT status, type, title_ar, starts_at, points_for_attendance FROM app.events`);
    expect(events.rows).toEqual([
      {
        status: 'DRAFT',
        type: 'MEETUP',
        title_ar: 'لقاء الطواقم',
        starts_at: new Date('2027-01-20T15:00:00Z'),
        points_for_attendance: 40,
      },
    ]);
  });

  it('imports member accounts for a Super admin only', async () => {
    const taken = await registerAccount(app, { name: 'Taken Member' });
    const csv = [
      'full_name,email,phone,profile_status',
      'Sara Alqahtani,SARA@example.com,0501234567,student',
      `Someone Else,${taken.email},,`,
    ].join('\n');

    // Reviewers run imports but may not create accounts.
    const refused = await start('USERS', csv, {}, 'REVIEWER');
    expect(refused.status).toBe(403);

    const started = await start('USERS', csv);
    expect(started.body.data).toMatchObject({
      status: 'PREVIEW_READY',
      errors: [{ row: 3, message: 'email: already has an account' }],
    });
    await staff('post', `/imports/${started.body.data.id}/confirm`);
    await imports.processDue();

    const user = await admin.query(
      `SELECT account_type, phone, profile_status FROM app.users WHERE email = 'sara@example.com'`,
    );
    expect(user.rows).toEqual([{ account_type: 'INDIVIDUAL', phone: '+966501234567', profile_status: 'STUDENT' }]);
  });

  it('imports attendance for a published event', async () => {
    const registered = await registerAccount(app, { name: 'Registered Member' });
    const walkIn = await registerAccount(app, { name: 'Walk In' });
    await admin.query(
      `INSERT INTO app.events (id, status, title_en, starts_at, ends_at, venue, city, points_for_attendance, published_at, updated_at)
       VALUES ($1, 'PUBLISHED', 'Expo', '2026-10-01T15:00:00Z', '2026-10-01T20:00:00Z', 'Hall', 'Riyadh', 50, now(), now())`,
      [EVENT],
    );
    await appRequest(app, 'post', `/events/${EVENT}/register`, registered);

    const missingEvent = await start('ATTENDANCE', `email\n${registered.email}`);
    expect(missingEvent.status).toBe(422);
    expect(missingEvent.body.errors).toEqual({ event_id: ['is required for attendance'] });

    const started = await start(
      'ATTENDANCE',
      [
        'email,phone,attended_at',
        `${registered.email},,`,
        `,${walkIn.phone},2026-10-01 19:00`,
        'nobody@example.com,,',
      ].join('\n'),
      { event_id: EVENT },
    );
    expect(started.body.data).toMatchObject({
      status: 'PREVIEW_READY',
      event_id: EVENT,
      errors: [{ row: 4, message: 'email: no member has this email' }],
    });
    // Internal ids stay out of the preview.
    expect(started.body.data.preview[0]).not.toHaveProperty('user_id');
    await staff('post', `/imports/${started.body.data.id}/confirm`);
    await imports.processDue();

    const rows = await admin.query(
      `SELECT user_id, status, attendance_verified_at FROM app.event_registrations WHERE event_id = $1 ORDER BY attendance_verified_at`,
      [EVENT],
    );
    expect(rows.rows).toEqual([
      { user_id: registered.userId, status: 'ATTENDED', attendance_verified_at: new Date('2026-10-01T15:00:00Z') },
      { user_id: walkIn.userId, status: 'ATTENDED', attendance_verified_at: new Date('2026-10-01T16:00:00Z') },
    ]);
  });

  it('refuses unreadable files and missing columns, and serves templates', async () => {
    const binary = await upload(Buffer.from([0xff, 0xd8, 0xff, 0x00, 0x01]), 'SUPER_ADMIN', 'photo.csv');
    expect(binary.status).toBe(422);
    expect(binary.body.errors.file[0]).toMatch(/UTF-8/);

    const headerOnly = await upload('name,company_type\n');
    expect(headerOnly.status).toBe(422);
    expect(headerOnly.body.errors).toEqual({ file: ['the file has a header but no rows'] });

    const missing = await start('COMPANIES', 'name,city\nA,Riyadh');
    expect(missing.status).toBe(422);
    expect(missing.body.errors).toEqual({ file: ['is missing the column(s): company_type'] });

    // Another staff member's upload is not usable.
    const theirs = await upload('name,company_type\nA,OTHER');
    await admin.query(
      `INSERT INTO app.staff_accounts (id, email, name, role, status, activated_at, updated_at)
       VALUES ($1, 'nora@backofhouse.test', 'Nora Reviewer', 'REVIEWER', 'ACTIVE', now(), now())`,
      [OTHER_STAFF],
    );
    await admin.query(`UPDATE app.import_uploads SET uploader_staff_id = $1`, [OTHER_STAFF]);
    const other = await staff('post', '/imports').send({ kind: 'COMPANIES', upload_id: theirs.body.data.id });
    expect(other.status).toBe(422);

    const template = await staff('get', '/imports/templates/events');
    expect(template.status).toBe(200);
    expect(contractErrors('admin', 'get', '/imports/templates/{kind}', 200, template.body)).toEqual([]);
    const text = Buffer.from(template.body.data.url.split(',')[1], 'base64').toString('utf8');
    expect(text.split('\r\n')[0]).toBe(
      '﻿title_en,starts_at,ends_at,venue,city,title_ar,description_en,description_ar,type,capacity,points_for_attendance',
    );
    expect(template.body.data.file_name).toBe('events-template.csv');
    expect((await staff('get', '/imports/templates/nope')).status).toBe(404);

    // Editors cannot import.
    expect((await upload('name,company_type\nA,OTHER', 'EDITOR')).status).toBe(403);
  });
});
