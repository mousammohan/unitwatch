import { CURRENCY_SYMBOLS } from './types';
import type { AuditResult, AuditRow, CurrencyCode } from './types';

/**
 * Strictly guards against CSV formula injection (OWASP recommendation).
 * Prefixes cells starting with =, +, -, @, tab, or CR with a single quote.
 * Pure finite numbers passed via `isNumeric = true` are left numeric.
 */
export function sanitizeCsvCell(value: unknown, isNumeric = false): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (str === '') return '';

  let safe = str;
  if (!isNumeric && /^[=+\-@\t\r]/.test(safe)) {
    safe = `'${safe}`;
  }

  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function buildCsv(headers: string[], rows: Array<Array<{ v: unknown; num?: boolean }>>): string {
  const headerLine = headers.map((h) => sanitizeCsvCell(h)).join(',');
  const dataLines = rows.map((row) => row.map((cell) => sanitizeCsvCell(cell.v, cell.num)).join(','));
  return [headerLine, ...dataLines].join('\r\n');
}

export function formatMoney(val: number | null | undefined, currency: CurrencyCode, maxFrac = 2): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  const sym = CURRENCY_SYMBOLS[currency] ?? `${currency} `;
  const abs = Math.abs(val);
  const formatted = abs.toLocaleString('en-US', {
    minimumFractionDigits: Math.min(2, maxFrac),
    maximumFractionDigits: maxFrac,
  });
  return val < 0 ? `-${sym}${formatted}` : `${sym}${formatted}`;
}

export function exportFullAuditCsv(result: AuditResult, rowsOverride?: AuditRow[]): string {
  const rows = rowsOverride ?? result.rows;
  const headers = [
    'SKU',
    'Internal SKU',
    'Vendor SKU (Prev)',
    'Vendor SKU (Curr)',
    'Item Name',
    'Status',
    'Decision',
    'Match Method',
    'Prev Pack',
    'Curr Pack',
    'Currency',
    'Prev Pack Cost',
    'Curr Pack Cost',
    'Prev Unit Cost',
    'Curr Unit Cost',
    'Unit',
    'Unit Change %',
    'Monthly Qty',
    'Monthly Impact',
    'Annual Impact',
    'Selling Price',
    'Old Margin %',
    'New Margin %',
    'Target Sell Price',
    'Flags',
    'Data Warnings',
  ];

  return buildCsv(
    headers,
    rows.map((r) => [
      { v: r.sku },
      { v: r.internalSku },
      { v: r.vendorSkuPrev },
      { v: r.vendorSkuCurr },
      { v: r.name },
      { v: r.status },
      { v: r.decision },
      { v: r.matchMethod },
      { v: r.packPrevRaw },
      { v: r.packCurrRaw },
      { v: r.currency },
      { v: r.prevPackCost, num: true },
      { v: r.currPackCost, num: true },
      { v: r.prevUnitCost, num: true },
      { v: r.currUnitCost, num: true },
      { v: r.unitLabel },
      { v: r.deltaUnitPct, num: true },
      { v: r.monthlyQty, num: true },
      { v: r.monthlyImpact, num: true },
      { v: r.annualImpact, num: true },
      { v: r.sellingPrice, num: true },
      { v: r.oldMarginPct, num: true },
      { v: r.newMarginPct, num: true },
      { v: r.targetSellingPrice, num: true },
      { v: r.flags.join('; ') },
      { v: r.warnings.join('; ') },
    ])
  );
}

/**
 * Safe Cost-Only CSV: explicitly excludes stock, inventory count, and retail selling price
 * columns so importing it cannot accidentally overwrite live POS/ERP stock or retail prices.
 */
export function exportSafeCostOnlyCsv(result: AuditResult, rowsOverride?: AuditRow[]): string {
  const rows = (rowsOverride ?? result.rows).filter(
    (r) =>
      r.currPackCost !== null &&
      r.status !== 'removed' &&
      r.status !== 'needs_review' &&
      r.status !== 'incompatible' &&
      r.decision !== 'ignored' &&
      r.decision !== 'flagged'
  );

  const headers = ['SKU', 'Item Name', 'Currency', 'New Pack Cost', 'Pack Size', 'New Unit Cost', 'Unit'];
  return buildCsv(
    headers,
    rows.map((r) => [
      { v: r.internalSku || r.sku },
      { v: r.name },
      { v: r.currency },
      { v: r.currPackCost, num: true },
      { v: r.packCurrRaw },
      { v: r.currUnitCost, num: true },
      { v: r.unitLabel },
    ])
  );
}

export function buildSupplierDisputeMessage(result: AuditResult, selectedRows?: AuditRow[]): string {
  const targetRows = (selectedRows ?? result.rows).filter(
    (r) =>
      r.decision !== 'ignored' &&
      (r.status === 'hold_violated' ||
        r.status === 'shrinkflation' ||
        r.status === 'increased' ||
        r.decision === 'flagged')
  );

  const lines: string[] = [
    `Subject: Review requested on updated price list (${result.currFileName})`,
    '',
    `Hi ${result.supplierName} team,`,
    '',
    `Thank you for sending the updated price list. Before we approve our next order, we compared it against the previous list (${result.prevFileName}) on a unit-cost basis and spotted the following items that need confirmation:`,
    '',
  ];

  if (targetRows.length === 0) {
    lines.push('- No unapproved price increases, shrinkflation items, or price-hold breaches were flagged.');
  } else {
    targetRows.slice(0, 25).forEach((r, idx) => {
      const oldU = formatMoney(r.prevUnitCost, r.currency, 3);
      const newU = formatMoney(r.currUnitCost, r.currency, 3);
      const pct = r.deltaUnitPct !== null ? `${r.deltaUnitPct > 0 ? '+' : ''}${r.deltaUnitPct}%` : 'change';
      let note = '';
      if (r.holdViolation) {
        note = ` [Price hold breached: agreed max ${formatMoney(r.holdViolation.agreedMaxPrice, r.currency, 3)}/${r.holdViolation.unit} until ${r.holdViolation.validUntil}]`;
      } else if (r.isShrinkflation) {
        note = ` [Pack size changed: ${r.packPrevRaw} -> ${r.packCurrRaw}]`;
      }
      lines.push(
        `${idx + 1}. ${r.sku} — ${r.name}: ${oldU} -> ${newU} ${r.unitLabel} (${pct})${note}`
      );
    });
    if (targetRows.length > 25) {
      lines.push(`...and ${targetRows.length - 25} more flagged lines in the attached CSV.`);
    }
  }

  lines.push('');
  lines.push(
    'Could you please confirm whether these unit-cost changes and pack sizes are intentional, honor any active price holds, or share revised pricing before we release the PO?'
  );
  lines.push('');
  lines.push('Thank you,');
  lines.push('[Your Name / Business]');

  return lines.join('\n');
}

export function buildCustomerPriceNotice(result: AuditResult, selectedRows?: AuditRow[]): string {
  const targetRows = (selectedRows ?? result.rows).filter(
    (r) =>
      r.targetSellingPrice !== null &&
      r.sellingPrice !== null &&
      r.targetSellingPrice > r.sellingPrice &&
      (r.status === 'increased' || r.status === 'shrinkflation' || r.status === 'hold_violated')
  );

  const lines: string[] = [
    'Subject: Upcoming pricing update',
    '',
    'Hello,',
    '',
    'Due to recent cost adjustments from our suppliers, we are making small updates to the items below effective [Date] so we can maintain the quality you expect:',
    '',
  ];

  if (targetRows.length === 0) {
    lines.push('- Add Selling Price column to your CSV to generate suggested retail adjustments automatically.');
  } else {
    targetRows.slice(0, 15).forEach((r) => {
      lines.push(
        `- ${r.name}: ${formatMoney(r.sellingPrice, r.currency)} -> ${formatMoney(r.targetSellingPrice, r.currency)}`
      );
    });
  }

  lines.push('');
  lines.push('Thank you for your continued support.');
  lines.push('[Your Business Name]');
  return lines.join('\n');
}

export function triggerDownload(content: string, filename: string, mimeType = 'text/csv;charset=utf-8'): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
