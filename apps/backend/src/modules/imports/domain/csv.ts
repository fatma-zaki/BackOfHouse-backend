/** Rows a single import may hold (contracts/admin POST /imports). */
export const MAX_IMPORT_ROWS = 5000;
/** A CSV of 5,000 rows fits well within this. */
export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

export interface ParsedCsv {
  /** Header names, trimmed and lower-cased. */
  header: string[];
  /** Data rows as `header → value`, trimmed; `line` is the 1-based row in the file (header = 1). */
  rows: { line: number; values: Record<string, string> }[];
}

export class CsvError extends Error {}

/**
 * RFC 4180 CSV: commas, double-quoted fields (with "" inside), CRLF or LF line ends and an
 * optional UTF-8 BOM (Excel's "CSV UTF-8"). Semicolon-separated files from Arabic Excel are
 * read too when the header has no comma. Blank lines are skipped.
 */
export function parseCsv(text: string): ParsedCsv {
  const source = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const firstLine = source.slice(0, source.search(/\r?\n|$/));
  const delimiter = !firstLine.includes(',') && firstLine.includes(';') ? ';' : ',';

  const records: { line: number; fields: string[] }[] = [];
  let fields: string[] = [];
  let field = '';
  let quoted = false;
  let line = 1;
  let recordLine = 1;
  let fieldStarted = false;

  const endField = () => {
    fields.push(field);
    field = '';
    fieldStarted = false;
  };
  const endRecord = () => {
    endField();
    if (!(fields.length === 1 && fields[0].trim() === '')) records.push({ line: recordLine, fields });
    fields = [];
  };

  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (quoted) {
      if (char === '"') {
        if (source[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        if (char === '\n') line += 1;
        field += char;
      }
      continue;
    }
    if (char === '"' && !fieldStarted && field.trim() === '') {
      quoted = true;
      fieldStarted = true;
      field = '';
    } else if (char === delimiter) {
      endField();
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && source[i + 1] === '\n') i += 1;
      endRecord();
      line += 1;
      recordLine = line;
    } else {
      field += char;
      if (char.trim() !== '') fieldStarted = true;
    }
  }
  if (quoted) throw new CsvError(`a quoted value starting on row ${recordLine} is never closed`);
  if (field !== '' || fields.length > 0) endRecord();

  if (records.length === 0) throw new CsvError('the file is empty');
  const header = records[0].fields.map((name) => name.trim().toLowerCase());
  if (header.some((name) => name === '')) throw new CsvError('every column needs a name in the first row');
  const seen = new Set<string>();
  for (const name of header) {
    if (seen.has(name)) throw new CsvError(`the column "${name}" appears twice`);
    seen.add(name);
  }
  const data = records.slice(1);
  if (data.length === 0) throw new CsvError('the file has a header but no rows');
  if (data.length > MAX_IMPORT_ROWS)
    throw new CsvError(`the file has ${data.length} rows; at most ${MAX_IMPORT_ROWS} are allowed`);

  return {
    header,
    rows: data.map((record) => ({
      line: record.line,
      values: Object.fromEntries(header.map((name, index) => [name, (record.fields[index] ?? '').trim()])),
    })),
  };
}

/** One CSV line, quoting values that need it. */
export function csvLine(values: readonly (string | number)[]): string {
  return values
    .map((value) => {
      const text = String(value);
      return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
    })
    .join(',');
}

/** A CSV document as a `data:` URL (UTF-8 with a BOM, so spreadsheet apps read Arabic). */
export function csvDataUrl(lines: readonly string[]): string {
  const body = `﻿${lines.join('\r\n')}\r\n`;
  return `data:text/csv;charset=utf-8;base64,${Buffer.from(body, 'utf8').toString('base64')}`;
}
