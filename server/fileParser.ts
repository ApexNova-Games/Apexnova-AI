import * as XLSX from 'xlsx';
import mammoth from 'mammoth';
import type { AttachmentPayload } from '../src/types/apex.ts';

const MAX_EXTRACTED_CHARS = 45_000;
const MAX_SPREADSHEET_BYTES = 5 * 1024 * 1024; // 5 MB safety cap against oversized/crafted workbooks
const MAX_SHEET_ROWS = 2_000;
const MAX_SHEET_COUNT = 5;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function sanitizeSpreadsheetRow(rawRow: Record<string, unknown>): Record<string, unknown> {
  const safeRow = Object.create(null) as Record<string, unknown>;
  for (const key of Object.keys(rawRow)) {
    if (FORBIDDEN_KEYS.has(key)) continue;
    if (!Object.prototype.hasOwnProperty.call(rawRow, key)) continue;
    safeRow[key] = rawRow[key];
  }
  return safeRow;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function computeNumericColumnStats(rows: Record<string, unknown>[], headers: string[]): string[] {
  const statsLines: string[] = [];
  for (const header of headers.slice(0, 25)) {
    if (FORBIDDEN_KEYS.has(header)) continue;
    const nums: number[] = [];
    let nonEmpty = 0;
    for (const row of rows) {
      const val = row[header];
      if (val !== null && val !== undefined && String(val).trim() !== '') {
        nonEmpty += 1;
        const cleaned = typeof val === 'number' ? val : Number(String(val).replace(/[$,%\s,]/g, ''));
        if (!Number.isNaN(cleaned) && Number.isFinite(cleaned)) {
          nums.push(cleaned);
        }
      }
    }
    if (nums.length >= Math.max(2, Math.floor(nonEmpty * 0.6))) {
      nums.sort((a, b) => a - b);
      const sum = nums.reduce((a, b) => a + b, 0);
      const mean = sum / nums.length;
      const mid = Math.floor(nums.length / 2);
      const median = nums.length % 2 === 0 ? (nums[mid - 1] + nums[mid]) / 2 : nums[mid];
      statsLines.push(
        `  - ${header}: count=${nums.length}, min=${nums[0].toFixed(2)}, max=${nums[nums.length - 1].toFixed(2)}, mean=${mean.toFixed(2)}, median=${median.toFixed(2)}, sum=${sum.toFixed(2)}`
      );
    } else {
      const uniqueValues = new Set(
        rows
          .map((r) => r[header])
          .filter((v) => v !== null && v !== undefined && String(v).trim() !== '')
          .map((v) => String(v).trim())
      );
      statsLines.push(`  - ${header}: categorical/text (${nonEmpty} non-empty, ${uniqueValues.size} unique values)`);
    }
  }
  return statsLines;
}

export async function parseUploadedFile(file: {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}): Promise<AttachmentPayload> {
  const id = `att_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const ext = file.originalname.split('.').pop()?.toLowerCase() ?? '';
  const mime = file.mimetype || 'application/octet-stream';

  // 1. Images -> pass inlineData natively to Gemini multimodal vision
  if (mime.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(ext)) {
    const resolvedMime = mime.startsWith('image/')
      ? mime
      : ext === 'jpg' || ext === 'jpeg'
      ? 'image/jpeg'
      : ext === 'webp'
      ? 'image/webp'
      : ext === 'gif'
      ? 'image/gif'
      : 'image/png';
    const base64Data = file.buffer.toString('base64');
    return {
      id,
      name: file.originalname,
      mimeType: resolvedMime,
      size: file.size,
      kind: 'image',
      base64Data,
      summary: `Image (${resolvedMime.replace('image/', '').toUpperCase()}, ${formatBytes(file.size)})`,
      previewUrl: `data:${resolvedMime};base64,${base64Data}`,
    };
  }

  // 2. PDF -> Gemini natively understands PDF documents via inlineData
  if (mime === 'application/pdf' || ext === 'pdf') {
    const base64Data = file.buffer.toString('base64');
    return {
      id,
      name: file.originalname,
      mimeType: 'application/pdf',
      size: file.size,
      kind: 'pdf',
      base64Data,
      summary: `PDF Document (${formatBytes(file.size)})`,
    };
  }

  // 3. Spreadsheets (XLSX / XLS / CSV) -> Parse workbook with strict size/row bounds and prototype-pollution filtering
  if (
    ext === 'xlsx' ||
    ext === 'xls' ||
    ext === 'csv' ||
    mime.includes('spreadsheet') ||
    mime === 'text/csv'
  ) {
    if (file.buffer.byteLength > MAX_SPREADSHEET_BYTES || file.size > MAX_SPREADSHEET_BYTES) {
      throw new Error('Spreadsheet exceeds the 5 MB safety limit. Please upload a smaller CSV or workbook.');
    }

    const workbook = XLSX.read(file.buffer, {
      type: 'buffer',
      sheetRows: MAX_SHEET_ROWS,
      cellFormula: false,
      cellHTML: false,
      cellStyles: false,
      cellNF: false,
      dense: true,
    });
    const sheetSummaries: string[] = [];
    let totalRows = 0;

    for (const sheetName of workbook.SheetNames.slice(0, MAX_SHEET_COUNT)) {
      if (FORBIDDEN_KEYS.has(sheetName)) continue;
      const sheet = workbook.Sheets[sheetName];
      if (!sheet) continue;
      const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' }).slice(0, MAX_SHEET_ROWS);
      const rows = rawRows.map((row) => sanitizeSpreadsheetRow(row));
      totalRows += rows.length;
      const headers = rows.length > 0 ? Object.keys(rows[0]).filter((h) => !FORBIDDEN_KEYS.has(h)) : [];
      const stats = computeNumericColumnStats(rows, headers);
      const csvSample = XLSX.utils
        .sheet_to_csv(sheet)
        .split('\n')
        .slice(0, 120)
        .join('\n');

      sheetSummaries.push(
        [
          `=== Sheet: "${sheetName}" (${rows.length} rows, ${headers.length} columns) ===`,
          `Columns: ${headers.join(', ') || '(empty)'}`,
          stats.length > 0 ? `Column Statistics:\n${stats.join('\n')}` : '',
          `Data Rows (CSV format, up to 120 rows):\n${csvSample}`,
        ]
          .filter(Boolean)
          .join('\n\n')
      );
    }

    const extractedText = sheetSummaries.join('\n\n').slice(0, MAX_EXTRACTED_CHARS);
    return {
      id,
      name: file.originalname,
      mimeType: mime,
      size: file.size,
      kind: 'spreadsheet',
      extractedText,
      summary: `Spreadsheet (${workbook.SheetNames.length} sheet${workbook.SheetNames.length === 1 ? '' : 's'}, ${totalRows} rows, ${formatBytes(file.size)})`,
    };
  }

  // 4. Word Documents (.docx)
  if (
    ext === 'docx' ||
    mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    const result = await mammoth.extractRawText({ buffer: file.buffer });
    const text = (result.value || '').trim().slice(0, MAX_EXTRACTED_CHARS);
    const wordCount = text ? text.split(/\s+/).length : 0;
    return {
      id,
      name: file.originalname,
      mimeType: mime,
      size: file.size,
      kind: 'document',
      extractedText: text,
      summary: `Word Document (~${wordCount} words, ${formatBytes(file.size)})`,
    };
  }

  // 5. Plain text, Markdown, JSON, source code files
  const textContent = file.buffer.toString('utf-8').slice(0, MAX_EXTRACTED_CHARS);
  const lineCount = textContent.split('\n').length;
  return {
    id,
    name: file.originalname,
    mimeType: mime || 'text/plain',
    size: file.size,
    kind: 'text',
    extractedText: textContent,
    summary: `Text File (${lineCount} lines, ${formatBytes(file.size)})`,
  };
}
