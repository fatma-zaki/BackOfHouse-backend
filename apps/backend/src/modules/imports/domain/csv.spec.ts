import { csvDataUrl, CsvError, csvLine, MAX_IMPORT_ROWS, parseCsv } from './csv';
import { checkHeader, checkRow, normalizePhone, parseInstant, templateLines } from './import-kinds';

describe('parseCsv', () => {
  it('reads quoted fields, CRLF, a BOM and blank lines', () => {
    const parsed = parseCsv('﻿Name,City\r\n"Stage, Works ""SA""",Riyadh\r\n\r\n"Two\nlines",جدة\n');
    expect(parsed.header).toEqual(['name', 'city']);
    expect(parsed.rows).toEqual([
      { line: 2, values: { name: 'Stage, Works "SA"', city: 'Riyadh' } },
      { line: 4, values: { name: 'Two\nlines', city: 'جدة' } },
    ]);
  });

  it('reads semicolon-separated files and fills missing cells with empty text', () => {
    expect(parseCsv('name;city\nA').rows).toEqual([{ line: 2, values: { name: 'A', city: '' } }]);
  });

  it.each([
    ['', /empty/],
    ['name,city\n', /no rows/],
    ['name,,x\nA,B,C', /needs a name/],
    ['name,Name\nA,B', /appears twice/],
    ['name\n"never closed', /never closed/],
  ])('refuses %j', (text, message) => {
    expect(() => parseCsv(text)).toThrow(CsvError);
    expect(() => parseCsv(text)).toThrow(message);
  });

  it(`refuses more than ${MAX_IMPORT_ROWS} rows`, () => {
    const text = `name\n${'x\n'.repeat(MAX_IMPORT_ROWS + 1)}`;
    expect(() => parseCsv(text)).toThrow(/at most 5000/);
  });

  it('writes lines and data URLs back', () => {
    expect(csvLine(['a', 'b,c', 'say "hi"', 3])).toBe('a,"b,c","say ""hi""",3');
    const url = csvDataUrl(['a,b']);
    expect(url.startsWith('data:text/csv;charset=utf-8;base64,')).toBe(true);
    expect(Buffer.from(url.split(',')[1], 'base64').toString('utf8')).toBe('﻿a,b\r\n');
  });
});

describe('import rows', () => {
  it('reads Riyadh local times and ISO instants', () => {
    expect(parseInstant('2027-01-20 18:00')?.toISOString()).toBe('2027-01-20T15:00:00.000Z');
    expect(parseInstant('2027-01-20')?.toISOString()).toBe('2027-01-19T21:00:00.000Z');
    expect(parseInstant('2027-01-20T18:00:00Z')?.toISOString()).toBe('2027-01-20T18:00:00.000Z');
    expect(parseInstant('20/01/2027')).toBeNull();
    expect(parseInstant('2027-01-20T18:00')?.toISOString()).toBe('2027-01-20T15:00:00.000Z');
  });

  it('normalises Saudi and international phones', () => {
    expect(normalizePhone('050 123 4567')).toBe('+966501234567');
    expect(normalizePhone('501234567')).toBe('+966501234567');
    expect(normalizePhone('00971501234567')).toBe('+971501234567');
    expect(normalizePhone('12345')).toBeNull();
  });

  it('checks headers per kind', () => {
    expect(checkHeader('COMPANIES', ['name', 'city', 'logo'])).toEqual({
      missing: ['company_type'],
      unknown: ['logo'],
    });
    expect(checkHeader('ATTENDANCE', ['attended_at']).missing).toEqual(['email or phone']);
  });

  it('normalises a valid company row and leaves blank cells out', () => {
    expect(
      checkRow('COMPANIES', {
        name: 'Stage Works',
        company_type: 'event organizer',
        city: '',
        services: 'Rigging; Lighting ;',
        contact_email: 'Hello@Example.com',
      }),
    ).toEqual({
      data: {
        name: 'Stage Works',
        company_type: 'EVENT_ORGANIZER',
        services: ['Rigging', 'Lighting'],
        contact_email: 'hello@example.com',
      },
    });
  });

  it('reports every problem of a row by column', () => {
    expect(checkRow('USERS', { full_name: 'S', email: 'nope', phone: '123' }).errors).toEqual([
      'full_name: must be at least 2 characters',
      'email: must be an email address',
      'phone: must be a phone number like +966500000000',
    ]);
    expect(
      checkRow('EVENTS', {
        title_en: 'Meetup',
        starts_at: '2027-01-20 18:00',
        ends_at: '2027-01-20 17:00',
        venue: 'Hall',
        city: 'Riyadh',
      }).errors,
    ).toEqual(['ends_at: must be after starts_at']);
    expect(checkRow('ATTENDANCE', { attended_at: '2027-01-20 18:00' }).errors).toEqual([
      'email: needs an email or a phone',
    ]);
  });

  it('builds templates whose example row passes its own checks', () => {
    for (const kind of ['COMPANIES', 'EVENTS', 'USERS', 'ATTENDANCE'] as const) {
      const [header, example] = templateLines(kind);
      expect(checkHeader(kind, header)).toEqual({ missing: [], unknown: [] });
      const values = Object.fromEntries(header.map((name, i) => [name, example[i]]));
      expect(checkRow(kind, values).errors).toBeUndefined();
    }
  });
});
