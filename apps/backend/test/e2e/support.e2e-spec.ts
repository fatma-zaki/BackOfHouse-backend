import type { NestExpressApplication } from '@nestjs/platform-express';
import { Client } from 'pg';
import request from 'supertest';
import { PrismaClient } from '../../src/generated/prisma/client';
import { addWorkingHours } from '../../src/modules/support';
import { PrismaService } from '../../src/platform/database';
import { OutboxDispatcher } from '../../src/platform/outbox';
import { seedSupportMacros, SUPPORT_MACROS } from '../../prisma/seed/seeders/support-macros.seeder';
import { appRequest, bootApp, RegisteredAccount, registerAccount } from '../support/app-harness';
import { contractErrors } from '../support/contract';
import { connectAdmin, resetDatabase } from '../support/database';
import { FakeClock } from '../support/fake-staff-idp';
import { TEST_STAFF_ID } from '../support/test-actors';

const ADMIN = '/api/admin/v1';
const NORA = '0191f0a0-0000-7000-8000-00000000c0a1';
const HOUR = 3600_000;

/** Phase 7 support: members and companies open tickets (contracts/app), staff answer (contracts/admin). */
describe('Support (e2e)', () => {
  let app: NestExpressApplication;
  let clock: FakeClock;
  let admin: Client;
  let dispatcher: OutboxDispatcher;
  let member: RegisteredAccount;
  let other: RegisteredAccount;

  const staff = (method: 'get' | 'post' | 'patch', path: string, role = 'SUPER_ADMIN') =>
    request(app.getHttpServer())[method](`${ADMIN}${path}`).set('x-test-actor', `staff:${role}`);

  const open = async (account: RegisteredAccount, body: object = {}) => {
    const res = await appRequest(app, 'post', '/support/tickets', account).send({
      subject: 'Points missing for Riyadh Tech Summit',
      category: 'POINTS',
      message: 'I attended on day two but got no points.',
      ...body,
    });
    expect(res.status).toBe(201);
    return res.body.data as { id: string; number: number };
  };

  beforeAll(async () => {
    ({ app, clock } = await bootApp({ testStaff: true }));
    admin = await connectAdmin();
    dispatcher = app.get(OutboxDispatcher);
  });

  afterAll(async () => {
    await admin.end();
    await app.close();
  });

  beforeEach(async () => {
    await resetDatabase(admin);
    await admin.query(
      `INSERT INTO app.staff_accounts (id, email, name, role, status, activated_at, updated_at)
       VALUES ($1, 'admin@backofhouse.test', 'Sami Admin', 'SUPER_ADMIN', 'ACTIVE', now(), now()),
              ($2, 'nora@backofhouse.test', 'Nora Support', 'SUPPORT', 'ACTIVE', now(), now())`,
      [TEST_STAFF_ID, NORA],
    );
    member = await registerAccount(app, { name: 'Faisal Alotaibi' });
    other = await registerAccount(app, { name: 'Huda Rigger' });
  });

  it('a member opens a ticket, staff answer it, and the member sees only public messages', async () => {
    const opened = await appRequest(app, 'post', '/support/tickets', member).send({
      subject: 'Points missing for Riyadh Tech Summit',
      category: 'POINTS',
      message: 'I attended on day two but got no points.',
    });
    expect(opened.status).toBe(201);
    expect(contractErrors('app', 'post', '/support/tickets', 201, opened.body)).toEqual([]);
    // Numbers start at #1001 (the sequence is not reset between tests).
    expect(opened.body.data.number).toBeGreaterThanOrEqual(1001);
    expect(opened.body.data).toMatchObject({
      status: 'OPEN',
      messages: [{ from: 'ME', author_name: 'Faisal Alotaibi', body: 'I attended on day two but got no points.' }],
    });
    const id = opened.body.data.id as string;

    // The inbox, with the deadline 4 working hours out and the tab counts.
    const inbox = await staff('get', '/support/tickets?view=SHARED', 'SUPPORT');
    expect(inbox.status).toBe(200);
    expect(contractErrors('admin', 'get', '/support/tickets', 200, inbox.body)).toEqual([]);
    expect(inbox.body.data).toMatchObject([
      {
        id,
        number: opened.body.data.number,
        requester: { type: 'USER', id: member.userId, name: 'Faisal Alotaibi' },
        category: 'POINTS',
        status: 'OPEN',
        assignee: null,
        sla_state: expect.any(String),
      },
    ]);
    expect(inbox.body.data[0].first_reply_due_at).toBe(addWorkingHours(clock.now(), 4).toISOString());
    expect(inbox.body.counts).toEqual({ OPEN: 1, MINE: 0, SHARED: 1, WAITING: 0, CLOSED: 0 });

    // An internal note: no status change, never shown to the member.
    const note = await staff('post', `/support/tickets/${id}/messages`, 'SUPPORT').send({
      body: 'Check the day-two scan import.',
      internal: true,
    });
    expect(note.status).toBe(201);
    expect(contractErrors('admin', 'post', '/support/tickets/{id}/messages', 201, note.body)).toEqual([]);
    expect(note.body.data).toMatchObject({ internal: true, author: { type: 'ADMIN', name: 'Sami Admin' } });

    // A public reply: waits on the member, meets the first-reply deadline, assigns the replier.
    const reply = await staff('post', `/support/tickets/${id}/messages`, 'SUPPORT').send({
      body: 'We are checking the check-in records now.',
    });
    expect(reply.status).toBe(201);

    const detail = await staff('get', `/support/tickets/${id}`, 'REVIEWER');
    expect(detail.status).toBe(200);
    expect(contractErrors('admin', 'get', '/support/tickets/{id}', 200, detail.body)).toEqual([]);
    expect(detail.body.data).toMatchObject({
      status: 'WAITING_ON_MEMBER',
      sla_state: 'OK',
      assignee: { id: TEST_STAFF_ID, name: 'Sami Admin' },
      requester_summary: { points: 0, events_attended: 0, past_tickets: 0 },
      related: [],
    });
    expect(detail.body.data.messages.map((m: { internal: boolean }) => m.internal)).toEqual([false, true, false]);

    const mine = await appRequest(app, 'get', `/me/support/tickets/${id}`, member);
    expect(contractErrors('app', 'get', '/me/support/tickets/{id}', 200, mine.body)).toEqual([]);
    expect(mine.body.data.status).toBe('WAITING_ON_MEMBER');
    expect(mine.body.data.messages).toMatchObject([
      { from: 'ME' },
      { from: 'SUPPORT', author_name: 'Back of House', body: 'We are checking the check-in records now.' },
    ]);

    // The member answers: the ticket is open again.
    const answer = await appRequest(app, 'post', `/me/support/tickets/${id}/messages`, member).send({
      body: 'Thanks, it was gate 3.',
    });
    expect(answer.status).toBe(201);
    expect(contractErrors('app', 'post', '/me/support/tickets/{id}/messages', 201, answer.body)).toEqual([]);
    expect((await staff('get', `/support/tickets/${id}`)).body.data.status).toBe('OPEN');

    // Send & solve, then close: a closed ticket takes no more replies.
    const solved = await staff('post', `/support/tickets/${id}/messages`).send({ body: 'Points added.', solve: true });
    expect(solved.status).toBe(201);
    expect((await staff('get', `/support/tickets/${id}`)).body.data.status).toBe('SOLVED');
    const closed = await staff('patch', `/support/tickets/${id}`).send({ status: 'CLOSED' });
    expect(closed.status).toBe(200);
    expect(contractErrors('admin', 'patch', '/support/tickets/{id}', 200, closed.body)).toEqual([]);
    const late = await appRequest(app, 'post', `/me/support/tickets/${id}/messages`, member).send({ body: 'One more' });
    expect({ status: late.status, code: late.body.code }).toEqual({ status: 409, code: 'INVALID_TRANSITION' });
    const reopen = await staff('patch', `/support/tickets/${id}`).send({ status: 'OPEN' });
    expect({ status: reopen.status, code: reopen.body.code }).toEqual({ status: 409, code: 'INVALID_TRANSITION' });

    const list = await appRequest(app, 'get', '/me/support/tickets', member);
    expect(contractErrors('app', 'get', '/me/support/tickets', 200, list.body)).toEqual([]);
    expect(list.body.data).toMatchObject([{ id, status: 'CLOSED' }]);

    const audit = await admin.query(
      `SELECT action FROM app.audit_logs WHERE entity_type = 'support_ticket' ORDER BY occurred_at, id`,
    );
    expect(audit.rows.map((r) => r.action)).toEqual([
      'support.ticket.open',
      'support.ticket.note',
      'support.ticket.reply',
      'support.ticket.member_reply',
      'support.ticket.solve',
      'support.ticket.update',
    ]);
  });

  it('keeps tickets private to their requester, and a company’s to its team', async () => {
    const ticket = await open(member);
    expect((await appRequest(app, 'get', `/me/support/tickets/${ticket.id}`, other)).status).toBe(404);
    expect(
      (await appRequest(app, 'post', `/me/support/tickets/${ticket.id}/messages`, other).send({ body: 'hi' })).status,
    ).toBe(404);
    expect((await appRequest(app, 'get', '/me/support/tickets', other)).body.data).toEqual([]);

    const company = await registerAccount(app, {
      name: 'Owner One',
      company: { name: 'Saudi Events Group', company_type: 'AGENCY' },
    });
    const companyTicket = await open(company, { subject: 'Verify our company documents', category: 'COMPANY' });
    const row = (await staff('get', `/support/tickets/${companyTicket.id}`)).body.data;
    expect(row.requester).toEqual({ type: 'COMPANY', id: company.companyId, name: 'Saudi Events Group' });
    expect((await appRequest(app, 'get', `/me/support/tickets/${companyTicket.id}`, member)).status).toBe(404);
  });

  it('validates input and refuses staff without the permission', async () => {
    const bad = await appRequest(app, 'post', '/support/tickets', member).send({ subject: ' ', message: 'x' });
    expect({ status: bad.status, code: bad.body.code }).toEqual({ status: 422, code: 'VALIDATION_FAILED' });
    expect((await appRequest(app, 'post', '/support/tickets').send({ subject: 'a', message: 'b' })).status).toBe(401);

    const ticket = await open(member);
    const both = await staff('post', `/support/tickets/${ticket.id}/messages`).send({
      body: 'x',
      internal: true,
      solve: true,
    });
    expect(both.status).toBe(422);
    const stranger = await staff('patch', `/support/tickets/${ticket.id}`).send({
      assignee_id: '0191f0a0-0000-7000-8000-0000000000ff',
    });
    expect(stranger.status).toBe(422);
    expect((await staff('post', `/support/tickets/${ticket.id}/messages`, 'REVIEWER').send({ body: 'x' })).status).toBe(
      403,
    );
    expect((await staff('get', '/support/tickets', 'EDITOR')).status).toBe(403);
    expect((await staff('get', '/support/tickets/nope')).status).toBe(404);
  });

  it('shows overdue tickets and sorts the open queue by deadline', async () => {
    const first = await open(member);
    clock.advance(HOUR);
    // Access tokens are short-lived: sign up a fresh requester after moving the clock.
    const later = await registerAccount(app, { name: 'Late Member' });
    await open(later, { subject: 'Cannot sign in', category: 'ACCOUNT' });
    // Member tokens expire past this point; only staff call from here on.
    clock.advance(5 * 24 * HOUR);
    const res = await staff('get', '/support/tickets?view=OPEN');
    expect(res.body.data.map((t: { id: string }) => t.id)[0]).toBe(first.id);
    expect(res.body.data.map((t: { sla_state: string }) => t.sla_state)).toEqual(['OVERDUE', 'OVERDUE']);
    expect((await staff('get', '/support/tickets?category=ACCOUNT')).body.meta.total).toBe(1);
  });

  it('rings the bell for new tickets and for the assignee', async () => {
    const ticket = await open(member);
    await dispatcher.dispatchOnce();
    const opened = await admin.query(
      `SELECT recipient_staff_id, payload FROM app.staff_notifications WHERE type = 'staff.ticket_opened' ORDER BY recipient_staff_id`,
    );
    // Support and Super admin hold support.reply.
    expect(opened.rows.map((r) => r.recipient_staff_id).sort()).toEqual([TEST_STAFF_ID, NORA].sort());
    expect(opened.rows[0].payload).toEqual({ ticket_id: ticket.id, number: String(ticket.number) });

    const assigned = await staff('patch', `/support/tickets/${ticket.id}`).send({ assignee_id: NORA });
    expect(assigned.status).toBe(200);
    expect(assigned.body.data.assignee).toEqual({ id: NORA, name: 'Nora Support' });
    await dispatcher.dispatchOnce();
    const toNora = await admin.query(
      `SELECT recipient_staff_id FROM app.staff_notifications WHERE type = 'staff.ticket_assigned'`,
    );
    expect(toNora.rows).toEqual([{ recipient_staff_id: NORA }]);

    const bell = await request(app.getHttpServer())
      .get(`${ADMIN}/notifications`)
      .set('x-test-actor', 'staff:SUPER_ADMIN');
    expect(contractErrors('admin', 'get', '/notifications', 200, bell.body)).toEqual([]);
    expect(bell.body.data[0]).toMatchObject({ type: 'SYSTEM', title: `New support ticket #${ticket.number}` });
  });

  it('serves the saved replies in both languages', async () => {
    await seedSupportMacros(app.get(PrismaService) as unknown as PrismaClient);
    const res = await staff('get', '/support/macros', 'SUPPORT');
    expect(res.status).toBe(200);
    expect(contractErrors('admin', 'get', '/support/macros', 200, res.body)).toEqual([]);
    expect(res.body.data).toHaveLength(SUPPORT_MACROS.length);
    expect(res.body.data[0]).toMatchObject({
      title: 'Points under review',
      body: { en: expect.any(String), ar: expect.any(String) },
    });
    expect((await staff('get', '/support/macros', 'REVIEWER')).status).toBe(403);
  });
});
