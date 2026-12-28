import {
  detectCurrency,
  isScientificNotation,
  normalizeSku,
  parseMoney,
  parsePackSizeSafe,
  stripLeadingZeros,
} from './auditHelpers';
import type {
  AuditConfig,
  AuditResult,
  AuditRow,
  AuditStatus,
  CurrencyCode,
  FileConfig,
  PriceHoldEntry,
  SkuMappingEntry,
} from './types';

interface NormalizedInputRow {
  rowIndex: number;
  rawSku: string;
  internalSku: string;
  mapped: boolean;
  normSku: string;
  barcode: string;
  barcodeClean: string;
  name: string;
  currency: CurrencyCode;
  packRaw: string;
  pack: ReturnType<typeof parsePackSizeSafe>;
  rawPackCost: number | null;
  packCostExclTax: number | null;
  unitCost: number | null;
  unitLabel: string;
  sellingPrice: number | null;
  monthlyQty: number;
  hasExplicitQty: boolean;
  warnings: string[];
  isDuplicateSku: boolean;
}

function getCell(row: string[], idx: number): string {
  if (idx < 0 || idx >= row.length) return '';
  return (row[idx] ?? '').trim();
}

function tokenizeName(name: string): Set<string> {
  const stop = new Set(['the', 'and', 'for', 'with', 'pack', 'case', 'box', 'bag', 'of', 'in']);
  const tokens = name
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !stop.has(t));
  return new Set(tokens);
}

function nameSimilarity(a: string, b: string): number {
  const ta = tokenizeName(a);
  const tb = tokenizeName(b);
  if (ta.size === 0 || tb.size === 0) return 0;
  let inter = 0;
  for (const t of ta) {
    if (tb.has(t)) inter++;
  }
  const union = ta.size + tb.size - inter;
  return union === 0 ? 0 : Math.round((inter / union) * 100);
}

function buildRows(
  fc: FileConfig,
  skuMap: SkuMappingEntry[],
  defaultCurrency: CurrencyCode
): NormalizedInputRow[] {
  const sheet = fc.sheet;
  if (!sheet) return [];

  const mapByVendor = new Map<string, SkuMappingEntry>();
  for (const entry of skuMap) {
    if (entry.vendorSku.trim()) {
      mapByVendor.set(normalizeSku(entry.vendorSku), entry);
    }
  }

  const rows: NormalizedInputRow[] = [];
  const skuCounts = new Map<string, number>();

  sheet.rows.forEach((rawRow, idx) => {
    const rawSku = getCell(rawRow, fc.mapping.sku);
    const barcode = getCell(rawRow, fc.mapping.barcode);
    const name = getCell(rawRow, fc.mapping.name) || rawSku || `Row ${idx + 1}`;
    const packCol = getCell(rawRow, fc.mapping.pack);
    const costRaw = getCell(rawRow, fc.mapping.cost);
    const currRaw = getCell(rawRow, fc.mapping.currency);
    const sellRaw = getCell(rawRow, fc.mapping.sellingPrice);
    const qtyRaw = getCell(rawRow, fc.mapping.monthlyQty);

    const warnings: string[] = [];

    if (!rawSku) warnings.push('Missing SKU');
    if (barcode && isScientificNotation(barcode)) {
      warnings.push(`Excel scientific notation barcode (${barcode})`);
    }
    if (rawSku && isScientificNotation(rawSku)) {
      warnings.push(`Excel scientific notation SKU (${rawSku})`);
    }

    const mappedEntry = rawSku ? mapByVendor.get(normalizeSku(rawSku)) : undefined;
    const internalSku = mappedEntry?.internalSku?.trim() || rawSku;
    const normSku = normalizeSku(internalSku);
    if (normSku) {
      skuCounts.set(normSku, (skuCounts.get(normSku) ?? 0) + 1);
    }

    // Use mapped pack override, else Pack column, else fallback parse from Name
    const effectivePackRaw = mappedEntry?.packOverride?.trim() || packCol;
    let pack = parsePackSizeSafe(effectivePackRaw);
    if (pack.dimension === 'unknown' && name) {
      const fromName = parsePackSizeSafe(name);
      if (fromName.dimension !== 'unknown') {
        pack = { ...fromName, raw: effectivePackRaw || fromName.raw };
      }
    }

    const rowCurrency = currRaw ? detectCurrency(currRaw, fc.currency) : detectCurrency(costRaw, fc.currency || defaultCurrency);
    const rawPackCost = parseMoney(costRaw, fc.locale);
    if (rawPackCost === null) {
      warnings.push('Blank or unreadable cost');
    } else if (rawPackCost <= 0) {
      warnings.push(`Non-positive cost (${rawPackCost})`);
    }

    const taxDivisor = fc.taxBasis === 'incl' && fc.taxRate > 0 ? 1 + fc.taxRate / 100 : 1;
    const packCostExclTax = rawPackCost !== null ? rawPackCost / taxDivisor : null;
    const unitCost =
      packCostExclTax !== null && pack.baseQty > 0 ? packCostExclTax / pack.baseQty : packCostExclTax;
    const unitLabel =
      pack.dimension === 'unknown' ? 'per pack' : `per ${pack.baseUnit}`;

    const sellingPrice = parseMoney(sellRaw, fc.locale);
    const parsedQty = parseMoney(qtyRaw, fc.locale);
    const hasExplicitQty = parsedQty !== null && parsedQty > 0;

    rows.push({
      rowIndex: idx,
      rawSku,
      internalSku,
      mapped: Boolean(mappedEntry),
      normSku,
      barcode,
      barcodeClean: barcode ? stripLeadingZeros(barcode) : '',
      name,
      currency: rowCurrency,
      packRaw: effectivePackRaw || (pack.dimension !== 'unknown' ? pack.itemLabel : ''),
      pack,
      rawPackCost,
      packCostExclTax,
      unitCost,
      unitLabel,
      sellingPrice,
      monthlyQty: hasExplicitQty ? parsedQty! : 1,
      hasExplicitQty,
      warnings,
      isDuplicateSku: false,
    });
  });

  // Mark duplicate SKUs
  for (const r of rows) {
    if (r.normSku && (skuCounts.get(r.normSku) ?? 0) > 1) {
      r.isDuplicateSku = true;
      r.warnings.push(`Duplicate SKU (${r.internalSku})`);
    }
  }

  return rows;
}

function daysUntil(dateStr: string): number {
  if (!dateStr) return Infinity;
  const target = new Date(`${dateStr}T23:59:59`);
  if (Number.isNaN(target.getTime())) return Infinity;
  const now = new Date();
  return Math.ceil((target.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
}

function findHold(
  holds: PriceHoldEntry[],
  internalSku: string,
  vendorSku: string,
  currency: CurrencyCode
): PriceHoldEntry | null {
  const candidates = new Set([normalizeSku(internalSku), normalizeSku(vendorSku)].filter(Boolean));
  for (const h of holds) {
    if (candidates.has(normalizeSku(h.sku)) && h.currency === currency) {
      return h;
    }
  }
  return null;
}

function round(val: number, digits = 4): number {
  const factor = 10 ** digits;
  return Math.round(val * factor) / factor;
}

export function runAudit(
  prevConfig: FileConfig,
  currConfig: FileConfig,
  skuMap: SkuMappingEntry[],
  priceHolds: PriceHoldEntry[],
  config: AuditConfig
): AuditResult {
  const prevRows = buildRows(prevConfig, skuMap, config.defaultCurrency);
  const currRows = buildRows(currConfig, skuMap, config.defaultCurrency);

  const usedPrev = new Set<number>();
  const matchedPairs: Array<{
    prev: NormalizedInputRow;
    curr: NormalizedInputRow;
    method: AuditRow['matchMethod'];
    confidence: number;
  }> = [];
  const unmatchedCurr: NormalizedInputRow[] = [];

  const confirmedSet = new Set(config.confirmedFuzzyIds);
  const rejectedSet = new Set(config.rejectedFuzzyIds);

  // Build quick lookup maps (non-duplicate rows first for unambiguous pairing)
  const prevByExact = new Map<string, NormalizedInputRow[]>();
  const prevByNorm = new Map<string, NormalizedInputRow[]>();
  const prevByBarcode = new Map<string, NormalizedInputRow[]>();

  for (const p of prevRows) {
    if (p.internalSku) {
      const k = p.internalSku;
      prevByExact.set(k, [...(prevByExact.get(k) ?? []), p]);
    }
    if (p.normSku) {
      prevByNorm.set(p.normSku, [...(prevByNorm.get(p.normSku) ?? []), p]);
    }
    if (p.barcodeClean && p.barcodeClean.length >= 6 && !isScientificNotation(p.barcode)) {
      prevByBarcode.set(p.barcodeClean, [...(prevByBarcode.get(p.barcodeClean) ?? []), p]);
    }
  }

  for (const c of currRows) {
    let matched: { prev: NormalizedInputRow; method: AuditRow['matchMethod']; confidence: number } | null = null;

    // 1. Exact internal SKU (or mapped SKU)
    if (c.internalSku) {
      const candidates = (prevByExact.get(c.internalSku) ?? []).filter(
        (p) => !usedPrev.has(p.rowIndex)
      );
      if (candidates.length === 1) {
        matched = { prev: candidates[0], method: c.mapped || candidates[0].mapped ? 'mapped' : 'exact', confidence: 100 };
      }
    }

    // 2. Normalized SKU (trim, uppercase, strip dashes/spaces)
    if (!matched && c.normSku) {
      const candidates = (prevByNorm.get(c.normSku) ?? []).filter(
        (p) => !usedPrev.has(p.rowIndex)
      );
      if (candidates.length === 1) {
        matched = {
          prev: candidates[0],
          method: c.mapped || candidates[0].mapped ? 'mapped' : 'normalized',
          confidence: 96,
        };
      }
    }

    // 3. Leading-zero-safe Barcode match
    if (!matched && c.barcodeClean && c.barcodeClean.length >= 6 && !isScientificNotation(c.barcode)) {
      const candidates = (prevByBarcode.get(c.barcodeClean) ?? []).filter(
        (p) => !usedPrev.has(p.rowIndex)
      );
      if (candidates.length === 1) {
        matched = { prev: candidates[0], method: 'barcode', confidence: 92 };
      }
    }

    if (matched) {
      usedPrev.add(matched.prev.rowIndex);
      matchedPairs.push({ prev: matched.prev, curr: c, method: matched.method, confidence: matched.confidence });
    } else {
      unmatchedCurr.push(c);
    }
  }

  // 4. Fuzzy description match queue (only for clean 1:1 best candidates >= 55% similarity)
  const remainingCurr: NormalizedInputRow[] = [];
  for (const c of unmatchedCurr) {
    let best: NormalizedInputRow | null = null;
    let bestSim = 0;

    for (const p of prevRows) {
      if (usedPrev.has(p.rowIndex)) continue;
      const sim = nameSimilarity(p.name, c.name);
      if (sim > bestSim) {
        bestSim = sim;
        best = p;
      }
    }

    const fuzzyPairId = best ? `fuzzy:${best.rowIndex}:${c.rowIndex}` : '';
    if (best && bestSim >= 55 && !rejectedSet.has(fuzzyPairId)) {
      usedPrev.add(best.rowIndex);
      matchedPairs.push({
        prev: best,
        curr: c,
        method: 'fuzzy_name',
        confidence: bestSim,
      });
    } else {
      remainingCurr.push(c);
    }
  }

  const auditRows: AuditRow[] = [];
  let rowSeq = 1;

  const targetCurrency = currConfig.currency || config.defaultCurrency;

  for (const { prev, curr, method, confidence } of matchedPairs) {
    const id = method === 'fuzzy_name' ? `fuzzy:${prev.rowIndex}:${curr.rowIndex}` : `row:${rowSeq++}`;
    const flags: string[] = [];
    const warnings: string[] = [...new Set([...prev.warnings, ...curr.warnings])];

    // Check leading-zero barcode corruption
    if (
      prev.barcode &&
      curr.barcode &&
      prev.barcode !== curr.barcode &&
      stripLeadingZeros(prev.barcode) === stripLeadingZeros(curr.barcode)
    ) {
      warnings.push(`Barcode leading zero changed (${prev.barcode} → ${curr.barcode})`);
    }

    // Check FX conversion when currencies differ
    const currencyMismatch = prev.currency !== curr.currency;
    const fx = currencyMismatch ? config.fxRatePrevToCurr : 1;
    const fxValid = !currencyMismatch || (Number.isFinite(fx) && fx > 0);
    if (currencyMismatch && fxValid) {
      flags.push(`FX ${prev.currency}→${curr.currency} @ ${fx}`);
    } else if (currencyMismatch && !fxValid) {
      warnings.push(`Currency mismatch (${prev.currency} vs ${curr.currency})`);
    }

    // Check unit compatibility
    const bothParsed = prev.pack.dimension !== 'unknown' && curr.pack.dimension !== 'unknown';
    const incompatibleUnits = bothParsed && prev.pack.dimension !== curr.pack.dimension;
    if (incompatibleUnits) {
      warnings.push(`Incompatible units (${prev.pack.baseUnit} vs ${curr.pack.baseUnit})`);
    }

    const prevPackCostConv =
      prev.packCostExclTax !== null && fxValid ? prev.packCostExclTax * fx : null;
    const currPackCost = curr.packCostExclTax;

    const prevUnitCostConv =
      prev.unitCost !== null && fxValid ? prev.unitCost * fx : null;
    const currUnitCost = curr.unitCost;

    // Detect pack-size shrinkflation
    const isShrinkflation =
      bothParsed &&
      !incompatibleUnits &&
      curr.pack.baseQty < prev.pack.baseQty - 0.0001;

    if (isShrinkflation) {
      flags.push(`Pack shrank ${prev.pack.itemLabel} → ${curr.pack.itemLabel}`);
    } else if (
      bothParsed &&
      !incompatibleUnits &&
      curr.pack.baseQty > prev.pack.baseQty + 0.0001
    ) {
      flags.push(`Pack grew ${prev.pack.itemLabel} → ${curr.pack.itemLabel}`);
    }

    if (prev.rawSku && curr.rawSku && prev.rawSku !== curr.rawSku && method === 'mapped') {
      flags.push(`Mapped SKU (${prev.rawSku} → ${curr.rawSku})`);
    }

    const deltaPackPct =
      prevPackCostConv && currPackCost !== null && prevPackCostConv > 0
        ? round(((currPackCost - prevPackCostConv) / prevPackCostConv) * 100, 2)
        : null;

    const deltaUnitAbs =
      !incompatibleUnits && prevUnitCostConv !== null && currUnitCost !== null
        ? round(currUnitCost - prevUnitCostConv, 4)
        : null;

    const deltaUnitPct =
      !incompatibleUnits && prevUnitCostConv && currUnitCost !== null && prevUnitCostConv > 0
        ? round(((currUnitCost - prevUnitCostConv) / prevUnitCostConv) * 100, 2)
        : null;

    const isBigJump =
      deltaUnitPct !== null &&
      (deltaUnitPct >= config.bigJumpPct || deltaUnitPct <= -50);
    if (isBigJump) {
      flags.push('Big jump — check case vs each');
    }

    // Price-hold check
    let holdViolation: AuditRow['holdViolation'] = null;
    const hold = findHold(priceHolds, curr.internalSku, curr.rawSku, curr.currency);
    if (hold && currPackCost !== null && currUnitCost !== null) {
      const daysLeft = daysUntil(hold.validUntil);
      const isActive = daysLeft >= 0;
      const isExpiringSoon = isActive && daysLeft <= 30;
      const actualCompared = hold.unit === 'pack' ? currPackCost : currUnitCost;
      const compatibleHold =
        hold.unit === 'pack' || (!incompatibleUnits && curr.pack.baseUnit === hold.unit);

      if (isActive && compatibleHold && actualCompared > hold.agreedMaxPrice + 0.0001) {
        holdViolation = {
          agreedMaxPrice: hold.agreedMaxPrice,
          actualCompared: round(actualCompared, 4),
          unit: hold.unit === 'pack' ? 'pack' : hold.unit,
          validUntil: hold.validUntil,
          supplier: hold.supplier,
          isExpiringSoon,
        };
        flags.push(`Price hold breached (max ${hold.agreedMaxPrice}/${hold.unit})`);
      } else if (isExpiringSoon) {
        flags.push(`Hold expires in ${daysLeft}d (${hold.validUntil})`);
      } else if (!isActive) {
        flags.push(`Hold expired (${hold.validUntil})`);
      }
    }

    // Margin impact (selling price treated as per listed pack unless unit-matched)
    const sellingPrice = curr.sellingPrice ?? prev.sellingPrice ?? null;
    let oldMarginPct: number | null = null;
    let newMarginPct: number | null = null;
    let marginDropPts: number | null = null;
    let targetSellingPrice: number | null = null;

    if (
      sellingPrice !== null &&
      sellingPrice > 0 &&
      prevPackCostConv !== null &&
      currPackCost !== null
    ) {
      // Compare cost for the same base volume as the previous pack so pack-size
      // shrinkflation accurately exposes hidden margin erosion.
      const effectiveCurrCost =
        !incompatibleUnits &&
        bothParsed &&
        prev.pack.baseQty > 0 &&
        currUnitCost !== null
          ? currUnitCost * prev.pack.baseQty
          : currPackCost;

      oldMarginPct = round(((sellingPrice - prevPackCostConv) / sellingPrice) * 100, 1);
      newMarginPct = round(((sellingPrice - effectiveCurrCost) / sellingPrice) * 100, 1);
      marginDropPts = round(newMarginPct - oldMarginPct, 1);

      const oldMarginFrac = (sellingPrice - prevPackCostConv) / sellingPrice;
      if (oldMarginFrac < 0.99 && oldMarginFrac > -1) {
        targetSellingPrice = round(effectiveCurrCost / (1 - oldMarginFrac), 2);
      }
    }

    // Monthly / annual impact based on unit-cost delta scaled to current pack quantity
    const qty = curr.hasExplicitQty ? curr.monthlyQty : prev.monthlyQty;
    const hasExplicitQty = curr.hasExplicitQty || prev.hasExplicitQty;
    let monthlyImpact: number | null = null;
    let annualImpact: number | null = null;

    if (!incompatibleUnits && deltaUnitAbs !== null && curr.pack.baseQty > 0) {
      // Cost difference for buying the same base volume as `qty` current packs
      monthlyImpact = round(deltaUnitAbs * curr.pack.baseQty * qty, 2);
      annualImpact = round(monthlyImpact * 12, 2);
    }

    // Determine primary status
    let status: AuditStatus = 'unchanged';
    const hasHardDataIssue =
      prev.rawPackCost === null ||
      prev.rawPackCost <= 0 ||
      curr.rawPackCost === null ||
      curr.rawPackCost <= 0 ||
      prev.isDuplicateSku ||
      curr.isDuplicateSku;

    if (hasHardDataIssue) {
      status = 'data_warning';
    } else if (incompatibleUnits || (currencyMismatch && !fxValid)) {
      status = 'incompatible';
    } else if (method === 'fuzzy_name' && !confirmedSet.has(id)) {
      status = 'needs_review';
      flags.push(`Possible match by name (${confidence}%)`);
    } else if (holdViolation) {
      status = 'hold_violated';
    } else if (isShrinkflation && (deltaUnitPct === null || deltaUnitPct >= -0.01)) {
      status = 'shrinkflation';
    } else if (deltaUnitPct !== null && deltaUnitPct >= Math.max(0.01, config.alertThresholdPct)) {
      status = 'increased';
    } else if (deltaUnitPct !== null && deltaUnitPct <= -0.01) {
      status = 'decreased';
    } else if (deltaUnitPct !== null && deltaUnitPct >= 0.01) {
      status = 'unchanged';
      flags.push(`Small rise +${deltaUnitPct}% (below ${config.alertThresholdPct}% alert)`);
    }

    auditRows.push({
      id,
      sku: curr.internalSku || prev.internalSku || curr.rawSku || prev.rawSku || `ROW-${rowSeq}`,
      internalSku: curr.internalSku || prev.internalSku,
      vendorSkuPrev: prev.rawSku,
      vendorSkuCurr: curr.rawSku,
      barcodePrev: prev.barcode,
      barcodeCurr: curr.barcode,
      name: curr.name || prev.name,
      matchMethod: method,
      matchConfidence: confidence,
      status,
      flags,
      warnings,
      packPrevRaw: prev.packRaw || prev.pack.itemLabel,
      packCurrRaw: curr.packRaw || curr.pack.itemLabel,
      packPrev: prev.pack,
      packCurr: curr.pack,
      currency: curr.currency,
      prevPackCost: prevPackCostConv !== null ? round(prevPackCostConv, 4) : null,
      currPackCost: currPackCost !== null ? round(currPackCost, 4) : null,
      prevUnitCost: prevUnitCostConv !== null ? round(prevUnitCostConv, 4) : null,
      currUnitCost: currUnitCost !== null ? round(currUnitCost, 4) : null,
      unitLabel: incompatibleUnits ? 'mismatch' : curr.unitLabel,
      deltaUnitAbs,
      deltaUnitPct,
      deltaPackPct,
      isShrinkflation,
      isBigJump,
      holdViolation,
      sellingPrice,
      oldMarginPct,
      newMarginPct,
      marginDropPts,
      targetSellingPrice,
      monthlyQty: qty,
      hasExplicitQty,
      monthlyImpact,
      annualImpact,
      decision: 'pending',
    });
  }

  // New items (in current, not in previous)
  for (const c of remainingCurr) {
    const id = `new:${rowSeq++}`;
    auditRows.push({
      id,
      sku: c.internalSku || c.rawSku || `NEW-${rowSeq}`,
      internalSku: c.internalSku,
      vendorSkuPrev: '',
      vendorSkuCurr: c.rawSku,
      barcodePrev: '',
      barcodeCurr: c.barcode,
      name: c.name,
      matchMethod: 'none',
      matchConfidence: 0,
      status: c.rawPackCost === null || c.rawPackCost <= 0 || c.isDuplicateSku ? 'data_warning' : 'new',
      flags: ['New line item'],
      warnings: c.warnings,
      packPrevRaw: '',
      packCurrRaw: c.packRaw || c.pack.itemLabel,
      packPrev: null,
      packCurr: c.pack,
      currency: c.currency,
      prevPackCost: null,
      currPackCost: c.packCostExclTax !== null ? round(c.packCostExclTax, 4) : null,
      prevUnitCost: null,
      currUnitCost: c.unitCost !== null ? round(c.unitCost, 4) : null,
      unitLabel: c.unitLabel,
      deltaUnitAbs: null,
      deltaUnitPct: null,
      deltaPackPct: null,
      isShrinkflation: false,
      isBigJump: false,
      holdViolation: null,
      sellingPrice: c.sellingPrice,
      oldMarginPct: null,
      newMarginPct:
        c.sellingPrice && c.packCostExclTax && c.sellingPrice > 0
          ? round(((c.sellingPrice - c.packCostExclTax) / c.sellingPrice) * 100, 1)
          : null,
      marginDropPts: null,
      targetSellingPrice: null,
      monthlyQty: c.monthlyQty,
      hasExplicitQty: c.hasExplicitQty,
      monthlyImpact: null,
      annualImpact: null,
      decision: 'pending',
    });
  }

  // Removed items (in previous, missing from current)
  for (const p of prevRows) {
    if (usedPrev.has(p.rowIndex)) continue;
    const id = `rem:${rowSeq++}`;
    auditRows.push({
      id,
      sku: p.internalSku || p.rawSku || `REM-${rowSeq}`,
      internalSku: p.internalSku,
      vendorSkuPrev: p.rawSku,
      vendorSkuCurr: '',
      barcodePrev: p.barcode,
      barcodeCurr: '',
      name: p.name,
      matchMethod: 'none',
      matchConfidence: 0,
      status: 'removed',
      flags: ['Missing from new list'],
      warnings: p.warnings,
      packPrevRaw: p.packRaw || p.pack.itemLabel,
      packCurrRaw: '',
      packPrev: p.pack,
      packCurr: null,
      currency: p.currency,
      prevPackCost: p.packCostExclTax !== null ? round(p.packCostExclTax, 4) : null,
      currPackCost: null,
      prevUnitCost: p.unitCost !== null ? round(p.unitCost, 4) : null,
      currUnitCost: null,
      unitLabel: p.unitLabel,
      deltaUnitAbs: null,
      deltaUnitPct: null,
      deltaPackPct: null,
      isShrinkflation: false,
      isBigJump: false,
      holdViolation: null,
      sellingPrice: p.sellingPrice,
      oldMarginPct: null,
      newMarginPct: null,
      marginDropPts: null,
      targetSellingPrice: null,
      monthlyQty: p.monthlyQty,
      hasExplicitQty: p.hasExplicitQty,
      monthlyImpact: null,
      annualImpact: null,
      decision: 'pending',
    });
  }

  // Priority sort: hold violations, shrinkflation, big jumps / increases, needs review, data warnings, incompatible, new, removed, decreased, unchanged
  const order: Record<AuditStatus, number> = {
    hold_violated: 0,
    shrinkflation: 1,
    increased: 2,
    needs_review: 3,
    data_warning: 4,
    incompatible: 5,
    new: 6,
    removed: 7,
    decreased: 8,
    unchanged: 9,
  };

  auditRows.sort((a, b) => {
    const diff = order[a.status] - order[b.status];
    if (diff !== 0) return diff;
    return (b.deltaUnitPct ?? 0) - (a.deltaUnitPct ?? 0);
  });

  // Compute summary KPIs
  let increased = 0;
  let shrinkflation = 0;
  let holdViolated = 0;
  let holdExpiringSoon = 0;
  let dataWarnings = 0;
  let needsReview = 0;
  let incompatible = 0;
  let decreased = 0;
  let unchanged = 0;
  let added = 0;
  let removed = 0;
  let monthlyNetImpact = 0;
  let monthlyHikeExposure = 0;
  let anyExplicitQty = false;

  for (const r of auditRows) {
    if (r.hasExplicitQty) anyExplicitQty = true;
    if (r.holdViolation?.isExpiringSoon || r.flags.some((f) => f.startsWith('Hold expires in'))) {
      holdExpiringSoon++;
    }
    if (r.warnings.length > 0 && r.status !== 'data_warning') {
      dataWarnings++;
    }
    switch (r.status) {
      case 'hold_violated':
        holdViolated++;
        break;
      case 'shrinkflation':
        shrinkflation++;
        break;
      case 'increased':
        increased++;
        break;
      case 'data_warning':
        dataWarnings++;
        break;
      case 'needs_review':
        needsReview++;
        break;
      case 'incompatible':
        incompatible++;
        break;
      case 'decreased':
        decreased++;
        break;
      case 'unchanged':
        unchanged++;
        break;
      case 'new':
        added++;
        break;
      case 'removed':
        removed++;
        break;
    }

    if (r.monthlyImpact !== null && r.status !== 'needs_review' && r.status !== 'incompatible' && r.status !== 'data_warning') {
      if (r.monthlyImpact > 0) {
        monthlyHikeExposure += r.monthlyImpact;
        monthlyNetImpact += r.monthlyImpact;
      } else if (config.includeDecreasesInNet) {
        monthlyNetImpact += r.monthlyImpact;
      }
    }
  }

  return {
    createdAt: new Date().toISOString(),
    supplierName: config.supplierName.trim() || 'Supplier',
    prevFileName: prevConfig.sheet?.fileName ?? 'previous.csv',
    currFileName: currConfig.sheet?.fileName ?? 'current.csv',
    currency: targetCurrency,
    rows: auditRows,
    summary: {
      totalRows: auditRows.length,
      increased,
      shrinkflation,
      holdViolated,
      holdExpiringSoon,
      dataWarnings,
      needsReview,
      incompatible,
      decreased,
      unchanged,
      added,
      removed,
      monthlyNetImpact: round(monthlyNetImpact, 2),
      annualNetImpact: round(monthlyNetImpact * 12, 2),
      monthlyHikeExposure: round(monthlyHikeExposure, 2),
      hasExplicitQty: anyExplicitQty,
      currency: targetCurrency,
    },
  };
}
