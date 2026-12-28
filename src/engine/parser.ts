import type { ColumnMapping, CurrencyCode, NumberLocale, SheetData } from './types';

export const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB safety limit
export const MAX_ROWS = 10000;

export function detectDelimiter(text: string): ',' | '\t' | ';' {
  const sampleLines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 12);

  let tabs = 0;
  let semis = 0;
  let commas = 0;

  for (const line of sampleLines) {
    tabs += (line.match(/\t/g) ?? []).length;
    semis += (line.match(/;/g) ?? []).length;
    commas += (line.match(/,/g) ?? []).length;
  }

  if (tabs >= semis && tabs >= commas && tabs > 0) return '\t';
  if (semis > commas && semis > 0) return ';';
  return ',';
}

/**
 * RFC 4180 aware delimited text parser with quoted field support.
 */
export function parseDelimitedRows(text: string, delimiter: ',' | '\t' | ';'): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field.trim());
      rows.push(row);
      row = [];
      field = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field.trim());
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    rows.push(row);
  }

  return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
}

const HEADER_KEYWORDS = [
  'sku',
  'code',
  'item',
  'product',
  'description',
  'name',
  'price',
  'cost',
  'rate',
  'pack',
  'size',
  'uom',
  'unit',
  'barcode',
  'upc',
  'ean',
  'gtin',
  'qty',
  'quantity',
  'currency',
  'sell',
  'retail',
  'rrp',
  'msrp',
];

function scoreHeaderRow(row: string[]): number {
  let score = 0;
  const nonEmpty = row.filter((c) => c.trim() !== '');
  if (nonEmpty.length < 2) return -1;

  for (const cell of nonEmpty) {
    const lower = cell.toLowerCase();
    // Numeric-looking values hurt header likelihood
    if (/^[$€£₹]?\s*-?\d+[.,]?\d*$/.test(lower)) {
      score -= 1;
      continue;
    }
    if (HEADER_KEYWORDS.some((kw) => lower.includes(kw))) {
      score += 3;
    } else if (cell.length <= 32) {
      score += 0.5;
    }
  }
  return score;
}

const FOOTER_RE =
  /^(?:sub\s*-?\s*total|grand\s+total|total|notes?:?|prices?\s+subject\s+to|terms?\s*(?:&|and)?\s*conditions|valid\s+until|all\s+prices)\b/i;

export function parseSheet(rawText: string, fileName = 'pasted-list.csv'): SheetData {
  // Strip UTF-8 BOM if present
  const cleaned = rawText.replace(/^\uFEFF/, '');
  const delimiter = detectDelimiter(cleaned);
  const allRows = parseDelimitedRows(cleaned, delimiter);

  if (allRows.length === 0) {
    return {
      fileName,
      delimiter,
      headerRowIndex: 0,
      headers: [],
      rows: [],
      skippedFooterRows: 0,
      truncated: false,
      totalLines: 0,
    };
  }

  // Auto-detect header row within first 8 non-empty rows
  const scanLimit = Math.min(8, allRows.length);
  let bestIdx = 0;
  let bestScore = -Infinity;
  for (let i = 0; i < scanLimit; i++) {
    const s = scoreHeaderRow(allRows[i]);
    if (s > bestScore) {
      bestScore = s;
      bestIdx = i;
    }
  }

  const rawHeaders = allRows[bestIdx].map((h, i) => (h.trim() ? h.trim() : `Column ${i + 1}`));
  const width = Math.max(rawHeaders.length, ...allRows.slice(bestIdx + 1).map((r) => r.length));
  while (rawHeaders.length < width) {
    rawHeaders.push(`Column ${rawHeaders.length + 1}`);
  }

  const bodyRows = allRows.slice(bestIdx + 1);
  let skippedFooterRows = 0;

  // Strip footer rows (totals, disclaimers) at the bottom or single-cell notes
  const filteredRows: string[][] = [];
  for (let i = 0; i < bodyRows.length; i++) {
    const r = bodyRows[i];
    const first = (r[0] ?? '').trim();
    const nonEmptyCount = r.filter((c) => c.trim() !== '').length;
    if (FOOTER_RE.test(first) && nonEmptyCount <= 3) {
      skippedFooterRows++;
      continue;
    }
    const padded = [...r];
    while (padded.length < width) padded.push('');
    filteredRows.push(padded);
  }

  const truncated = filteredRows.length > MAX_ROWS;
  const rows = truncated ? filteredRows.slice(0, MAX_ROWS) : filteredRows;

  return {
    fileName,
    delimiter,
    headerRowIndex: bestIdx,
    headers: rawHeaders,
    rows,
    skippedFooterRows,
    truncated,
    totalLines: filteredRows.length,
  };
}

function findHeader(headers: string[], patterns: RegExp[], exclude: number[] = []): number {
  for (const pat of patterns) {
    const idx = headers.findIndex((h, i) => !exclude.includes(i) && pat.test(h.trim().toLowerCase()));
    if (idx !== -1) return idx;
  }
  return -1;
}

export function autoMapColumns(headers: string[]): ColumnMapping {
  const used: number[] = [];

  const sku = findHeader(headers, [
    /^(vendor\s*)?(sku|item\s*code|product\s*code|item\s*#|item\s*no|code|part\s*no|part\s*#)$/,
    /\b(sku|item\s*code|supplier\s*code|vendor\s*(?:item|code|sku)|product\s*code|variant\s*sku|item\s*number|item\s*#|ref|article)\b/,
    /\bcode\b/,
  ]);
  if (sku !== -1) used.push(sku);

  const barcode = findHeader(
    headers,
    [/\b(barcode|upc|ean|gtin|isbn|variant\s*barcode)\b/],
    used
  );
  if (barcode !== -1) used.push(barcode);

  const sellingPrice = findHeader(
    headers,
    [/\b(sell(?:ing)?\s*price|retail(?:\s*price)?|rrp|msrp|menu\s*price|variant\s*price|list\s*price\s*retail)\b/],
    used
  );
  if (sellingPrice !== -1) used.push(sellingPrice);

  const cost = findHeader(
    headers,
    [
      /\b(unit\s*cost|pack\s*cost|case\s*price|last\s*(?:cost|price)|avg\.?\s*cost|wholesale\s*(?:price|cost)|trade\s*price|net\s*price|cost\s*price|purchase\s*price|unit\s*price|cost\s*per\s*item)\b/,
      /\b(cost|price|rate)\b/,
    ],
    used
  );
  if (cost !== -1) used.push(cost);

  const pack = findHeader(
    headers,
    [/\b(pack\s*\/?\s*size|pack\s*size|pack|size|uom|unit\s*of\s*measure|purchase\s*unit|case\s*size|format|packaging|reporting\s*unit)\b/, /\bunit\b/],
    used
  );
  if (pack !== -1) used.push(pack);

  const name = findHeader(
    headers,
    [/\b(item\s*name|product\s*name|product\s*description|item\s*description|description|desc|title|item|product|name)\b/],
    used
  );
  if (name !== -1) used.push(name);

  const currency = findHeader(headers, [/\b(currency|curr|ccy)\b/], used);
  if (currency !== -1) used.push(currency);

  const monthlyQty = findHeader(
    headers,
    [/\b(monthly\s*qty|est\s*qty|qty\s*\/?\s*mo|order\s*qty|volume|quantity|qty|usage)\b/],
    used
  );

  return {
    sku,
    barcode,
    name,
    cost,
    pack,
    currency,
    sellingPrice,
    monthlyQty,
  };
}

export function detectCurrency(raw: string | undefined | null, fallback: CurrencyCode): CurrencyCode {
  if (!raw) return fallback;
  const s = raw.trim().toUpperCase();
  if (s.includes('CA$') || s.includes('CAD')) return 'CAD';
  if (s.includes('A$') || s.includes('AUD')) return 'AUD';
  if (s.includes('S$') || s.includes('SGD')) return 'SGD';
  if (s.includes('AED')) return 'AED';
  if (s.includes('GBP') || s.includes('£')) return 'GBP';
  if (s.includes('EUR') || s.includes('€')) return 'EUR';
  if (s.includes('INR') || s.includes('₹') || s.includes('RS.')) return 'INR';
  if (s.includes('USD') || s.includes('$')) return 'USD';
  return fallback;
}

/**
 * Parses US/UK ("1,234.50"), EU ("1.234,50"), or plain numbers safely.
 */
export function parseMoney(raw: string | undefined | null, locale: NumberLocale = 'auto'): number | null {
  if (!raw) return null;
  // Strip currency codes, symbols, spaces, non-breaking spaces
  let cleaned = raw
    .replace(/[\s\u00A0]/g, '')
    .replace(/(?:CA\$|A\$|S\$|USD|EUR|GBP|INR|CAD|AUD|AED|SGD|RS\.?|[$€£₹])/gi, '')
    .replace(/[^\d.,-]/g, '');

  if (!cleaned || cleaned === '-') return null;

  const hasComma = cleaned.includes(',');
  const hasDot = cleaned.includes('.');

  if (locale === 'eu') {
    cleaned = cleaned.replace(/\./g, '').replace(',', '.');
  } else if (locale === 'us') {
    cleaned = cleaned.replace(/,/g, '');
  } else {
    // Auto-detect
    if (hasComma && hasDot) {
      const lastComma = cleaned.lastIndexOf(',');
      const lastDot = cleaned.lastIndexOf('.');
      if (lastComma > lastDot) {
        // EU style: 1.234,56
        cleaned = cleaned.replace(/\./g, '').replace(',', '.');
      } else {
        // US style: 1,234.56
        cleaned = cleaned.replace(/,/g, '');
      }
    } else if (hasComma && !hasDot) {
      // Single comma with 1 or 2 trailing digits -> decimal comma ("12,50" or "3,5")
      const parts = cleaned.split(',');
      if (parts.length === 2 && parts[1].length <= 2) {
        cleaned = `${parts[0]}.${parts[1]}`;
      } else {
        // Thousands separator ("1,200")
        cleaned = cleaned.replace(/,/g, '');
      }
    }
  }

  const num = parseFloat(cleaned);
  return Number.isFinite(num) ? num : null;
}

export function isScientificNotation(raw: string): boolean {
  return /^\d+(?:[.,]\d+)?e[+-]?\d+$/i.test(raw.trim());
}

export function stripLeadingZeros(code: string): string {
  return code.trim().replace(/^0+/, '');
}

export function normalizeSku(sku: string): string {
  return sku.trim().toUpperCase().replace(/[\s\-_./]/g, '');
}
