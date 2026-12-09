import { addWorkingHours, FIRST_REPLY_WORKING_HOURS, slaState } from './working-hours';

/** A Riyadh wall-clock time (UTC+3). */
const riyadh = (iso: string) => new Date(`${iso}+03:00`);

describe('addWorkingHours (Sun–Thu 09:00–17:00 Riyadh)', () => {
  it('a ticket opened Thursday 16:00 Riyadh is due Sunday 12:00 (exit test)', () => {
    // 2026-12-10 is a Thursday.
    expect(addWorkingHours(riyadh('2026-12-10T16:00:00'), FIRST_REPLY_WORKING_HOURS)).toEqual(
      riyadh('2026-12-13T12:00:00'),
    );
  });

  it('counts within one working day', () => {
    expect(addWorkingHours(riyadh('2026-12-08T10:30:00'), 4)).toEqual(riyadh('2026-12-08T14:30:00'));
  });

  it('starts at opening time when opened before hours', () => {
    expect(addWorkingHours(riyadh('2026-12-08T06:00:00'), 4)).toEqual(riyadh('2026-12-08T13:00:00'));
  });

  it('moves to the next working day when opened after hours', () => {
    expect(addWorkingHours(riyadh('2026-12-08T20:00:00'), 4)).toEqual(riyadh('2026-12-09T13:00:00'));
  });

  it('skips Friday and Saturday', () => {
    expect(addWorkingHours(riyadh('2026-12-11T11:00:00'), 4)).toEqual(riyadh('2026-12-13T13:00:00'));
    expect(addWorkingHours(riyadh('2026-12-12T23:59:00'), 1)).toEqual(riyadh('2026-12-13T10:00:00'));
  });

  it('lands exactly on closing time', () => {
    expect(addWorkingHours(riyadh('2026-12-08T13:00:00'), 4)).toEqual(riyadh('2026-12-08T17:00:00'));
  });
});

describe('slaState', () => {
  const due = riyadh('2026-12-08T14:00:00');
  const open = { firstReplyDueAt: due, firstRepliedAt: null, status: 'OPEN' };

  it('is OK, then DUE_SOON in the last hour, then OVERDUE', () => {
    expect(slaState(open, riyadh('2026-12-08T12:30:00'))).toBe('OK');
    expect(slaState(open, riyadh('2026-12-08T13:00:00'))).toBe('DUE_SOON');
    expect(slaState(open, riyadh('2026-12-08T14:00:01'))).toBe('OVERDUE');
  });

  it('is OK once answered or solved', () => {
    const late = riyadh('2026-12-09T09:00:00');
    expect(slaState({ ...open, firstRepliedAt: due }, late)).toBe('OK');
    expect(slaState({ ...open, status: 'SOLVED' }, late)).toBe('OK');
  });
});
