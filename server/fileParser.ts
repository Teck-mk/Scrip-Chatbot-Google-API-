import mammoth from 'mammoth';
import ExcelJS from 'exceljs';
import { SUPPORTED_FILE_EXTENSIONS } from '../src/config/models';

const MAX_FILE_BYTES = 18 * 1024 * 1024; // 18 MB

export interface ParsedFileResult {
  name: string;
  mimeType: string;
  size: number;
  kind: 'image' | 'pdf' | 'text' | 'office' | 'code';
  extractedText?: string;
  base64Data?: string;
}

const CODE_EXTENSIONS = new Set([
  'py',
  'cpp',
  'c',
  'js',
  'ts',
  'tsx',
  'jsx',
  'html',
  'css',
  'json',
  'xml',
]);

const IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'webp']);

export function validateFileExtension(filename: string): string {
  const parts = filename.split('.');
  const ext = parts.length > 1 ? parts.pop()!.toLowerCase() : '';
  if (!ext || !SUPPORTED_FILE_EXTENSIONS.includes(ext)) {
    throw new Error(
      `Dateityp ".${ext || 'unbekannt'}" wird nicht unterstützt. Erlaubt sind: ${SUPPORTED_FILE_EXTENSIONS.join(', ')}.`
    );
  }
  return ext;
}

export async function parseUploadedFile(
  filename: string,
  mimeType: string,
  base64Content: string
): Promise<ParsedFileResult> {
  const ext = validateFileExtension(filename);
  const buffer = Buffer.from(base64Content, 'base64');

  if (buffer.byteLength === 0) {
    throw new Error('Die hochgeladene Datei ist leer.');
  }
  if (buffer.byteLength > MAX_FILE_BYTES) {
    throw new Error(
      `Die Datei "${filename}" überschreitet das Größenlimit von ${Math.round(
        MAX_FILE_BYTES / (1024 * 1024)
      )} MB.`
    );
  }

  if (IMAGE_EXTENSIONS.has(ext)) {
    const normalizedMime =
      ext === 'png'
        ? 'image/png'
        : ext === 'webp'
          ? 'image/webp'
          : 'image/jpeg';
    return {
      name: filename,
      mimeType: mimeType || normalizedMime,
      size: buffer.byteLength,
      kind: 'image',
      base64Data: base64Content,
    };
  }

  if (ext === 'pdf') {
    return {
      name: filename,
      mimeType: 'application/pdf',
      size: buffer.byteLength,
      kind: 'pdf',
      base64Data: base64Content,
    };
  }

  if (ext === 'docx') {
    const result = await mammoth.extractRawText({ buffer });
    const text = result.value.trim();
    return {
      name: filename,
      mimeType:
        mimeType || 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      size: buffer.byteLength,
      kind: 'office',
      extractedText: text || '[DOCX enthält keinen extrahierbaren Text]',
    };
  }

  if (ext === 'xlsx') {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as unknown as Parameters<typeof workbook.xlsx.load>[0]);
    const sheetTexts: string[] = [];

    workbook.eachSheet((worksheet) => {
      const rows: string[] = [];
      let rowCount = 0;
      worksheet.eachRow({ includeEmpty: false }, (row) => {
        if (rowCount >= 400) return;
        rowCount++;
        const values = Array.isArray(row.values) ? row.values.slice(1) : [];
        const cells = values.map((v) => {
          if (v === null || v === undefined) return '';
          if (typeof v === 'object' && 'result' in v) return String(v.result ?? '');
          if (typeof v === 'object' && 'text' in v) return String(v.text ?? '');
          return String(v);
        });
        rows.push(`| ${cells.join(' | ')} |`);
      });
      if (rows.length > 0) {
        const colCount = Math.max(1, rows[0].split('|').length - 2);
        const headerSep = `| ${Array(colCount).fill('---').join(' | ')} |`;
        const table = [rows[0], headerSep, ...rows.slice(1)].join('\n');
        sheetTexts.push(`### Tabellenblatt: ${worksheet.name}\n\n${table}`);
      } else {
        sheetTexts.push(`### Tabellenblatt: ${worksheet.name}\n\n(leer)`);
      }
    });

    return {
      name: filename,
      mimeType:
        mimeType || 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      size: buffer.byteLength,
      kind: 'office',
      extractedText: sheetTexts.join('\n\n') || '[XLSX enthält keine Tabellenblätter]',
    };
  }

  // Plain text, markdown, csv, code
  const textContent = buffer.toString('utf8');
  const maxChars = 250_000;
  const truncated =
    textContent.length > maxChars
      ? `${textContent.slice(0, maxChars)}\n\n[... Inhalt nach ${maxChars} Zeichen gekürzt ...]`
      : textContent;

  return {
    name: filename,
    mimeType: mimeType || 'text/plain',
    size: buffer.byteLength,
    kind: CODE_EXTENSIONS.has(ext) ? 'code' : 'text',
    extractedText: truncated,
  };
}
