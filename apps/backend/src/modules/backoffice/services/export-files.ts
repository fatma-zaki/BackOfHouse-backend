import ExcelJS from 'exceljs';
import type { ExportFormat, ReportColumn } from '../domain/report-datasets';
import type { Cell, ExportRow } from './export-datasets.service';

export interface ExportFile {
  bytes: Buffer;
  contentType: string;
  extension: string;
}

/** A value spreadsheet apps would run as a formula is written as text (CSV injection). */
function safe(value: Cell): Cell {
  if (typeof value !== 'string') return value;
  // Signed numbers ("+20%", "-3") are data, not formulas.
  return /^(=|@|\t|\r|[+-](?![\d.]))/.test(value) ? `'${value}` : value;
}

function csvCell(value: Cell): string {
  if (value === null) return '';
  const text = String(safe(value));
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/**
 * Writes the rows as CSV (UTF-8 with a BOM, so Excel reads Arabic) or XLSX (a header row,
 * frozen, with column widths). Only `columns` are written, in that order.
 */
export async function writeExport(
  format: ExportFormat,
  columns: readonly ReportColumn[],
  rows: readonly ExportRow[],
  sheetName: string,
): Promise<ExportFile> {
  if (format === 'CSV') {
    const lines = [
      columns.map((c) => csvCell(c.label)).join(','),
      ...rows.map((row) => columns.map((c) => csvCell(row[c.key] ?? null)).join(',')),
    ];
    return {
      bytes: Buffer.from(`﻿${lines.join('\r\n')}\r\n`, 'utf8'),
      contentType: 'text/csv; charset=utf-8',
      extension: 'csv',
    };
  }
  if (format === 'XLSX') {
    const book = new ExcelJS.Workbook();
    book.creator = 'Back of House';
    const sheet = book.addWorksheet(sheetName.slice(0, 31), { views: [{ state: 'frozen', ySplit: 1 }] });
    sheet.columns = columns.map((c) => ({
      header: c.label,
      key: c.key,
      width: Math.min(
        60,
        Math.max(12, c.label.length + 2, ...rows.slice(0, 200).map((r) => String(r[c.key] ?? '').length + 2)),
      ),
    }));
    sheet.getRow(1).font = { bold: true };
    for (const row of rows) sheet.addRow(Object.fromEntries(columns.map((c) => [c.key, safe(row[c.key] ?? null)])));
    const buffer = await book.xlsx.writeBuffer();
    return {
      bytes: Buffer.from(buffer as ArrayBuffer),
      contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      extension: 'xlsx',
    };
  }
  throw new Error('PDF exports are not available yet');
}
