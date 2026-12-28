import { describe, expect, it } from 'vitest';
import { runAudit } from './audit';
import {
  buildCustomerPriceNotice,
  buildSupplierDisputeMessage,
  exportSafeCostOnlyCsv,
  sanitizeCsvCell,
} from './export';
import { autoMapColumns, isScientificNotation, parseMoney, parseSheet } from './parser';
import {
  SYNTHETIC_CURR_CSV,
  SYNTHETIC_PREV_CSV,
  SYNTHETIC_PRICE_HOLDS,
  SYNTHETIC_SKU_MAP,
} from './samples';
import { parsePackSize } from './units';

describe('parsePackSize', () => {
  it('parses single weight and volume packs into canonical kg / L', () => {
    const flour = parsePackSize('25 kg sack');
    expect(flour.baseQty).toBe(25);
    expect(flour.baseUnit).toBe('kg');

    const oil = parsePackSize('500 ml bottle');
    expect(oil.baseQty).toBeCloseTo(0.5, 4);
    expect(oil.baseUnit).toBe('L');

    const gal = parsePackSize('1 gal');
    expect(gal.baseQty).toBeCloseTo(3.7854, 3);
    expect(gal.baseUnit).toBe('L');
  });

  it('parses multi-packs and case counts accurately', () => {
    const coffee = parsePackSize('10 x 1 kg');
    expect(coffee.baseQty).toBe(10);
    expect(coffee.baseUnit).toBe('kg');

    const milk = parsePackSize('6×750ml');
    expect(milk.baseQty).toBeCloseTo(4.5, 4);
    expect(milk.baseUnit).toBe('L');

    const case12 = parsePackSize('case of 12');
    expect(case12.baseQty).toBe(12);
    expect(case12.baseUnit).toBe('ea');

    const slash10 = parsePackSize('10/cs');
    expect(slash10.baseQty).toBe(10);
    expect(slash10.baseUnit).toBe('ea');

    const dozen = parsePackSize('2 dozen');
    expect(dozen.baseQty).toBe(24);
    expect(dozen.baseUnit).toBe('ea');
  });
});

describe('parser & money locale', () => {
  it('parses US, UK, EU, and Indian money formats', () => {
    expect(parseMoney('$1,234.50', 'auto')).toBe(1234.5);
    expect(parseMoney('€ 1.234,56', 'auto')).toBe(1234.56);
    expect(parseMoney('12,50', 'auto')).toBe(12.5);
    expect(parseMoney('₹2,499', 'auto')).toBe(2499);
    expect(parseMoney('1.250,00', 'eu')).toBe(1250);
  });

  it('detects semicolon EU delimiter and skips banner/footer noise', () => {
    const euCsv = [
      'Supplier Price Export',
      'SKU;Name;Pack;Price',
      'A-1;Flour;25 kg;45,50',
      'Total;;;45,50',
    ].join('\n');
    const sheet = parseSheet(euCsv, 'eu.csv');
    expect(sheet.delimiter).toBe(';');
    expect(sheet.headerRowIndex).toBe(1);
    expect(sheet.rows).toHaveLength(1);
    expect(sheet.skippedFooterRows).toBe(1);
  });

  it('detects Excel scientific notation', () => {
    expect(isScientificNotation('7.11E+10')).toBe(true);
    expect(isScientificNotation('004123456789')).toBe(false);
  });
});

describe('runAudit (synthetic edge-case suite)', () => {
  const prevSheet = parseSheet(SYNTHETIC_PREV_CSV, 'old.csv');
  const currSheet = parseSheet(SYNTHETIC_CURR_CSV, 'new.csv');

  const result = runAudit(
    {
      label: 'Previous',
      sheet: prevSheet,
      mapping: autoMapColumns(prevSheet.headers),
      locale: 'auto',
      currency: 'USD',
      taxBasis: 'excl',
      taxRate: 0,
    },
    {
      label: 'Current',
      sheet: currSheet,
      mapping: autoMapColumns(currSheet.headers),
      locale: 'auto',
      currency: 'USD',
      taxBasis: 'excl',
      taxRate: 0,
    },
    SYNTHETIC_SKU_MAP,
    SYNTHETIC_PRICE_HOLDS,
    {
      alertThresholdPct: 2,
      bigJumpPct: 25,
      defaultCurrency: 'USD',
      fxRatePrevToCurr: 1,
      supplierName: 'Synthetic Foods Co',
      includeDecreasesInNet: true,
      confirmedFuzzyIds: [],
      rejectedFuzzyIds: [],
    }
  );

  it('catches 25 kg -> 20 kg and 12 -> 10 silent shrinkflation', () => {
    const flour = result.rows.find((r) => r.sku === 'FLR-25');
    expect(flour?.status).toBe('shrinkflation');
    expect(flour?.deltaUnitPct).toBeCloseTo(12.5, 1);
    expect(flour?.warnings.some((w) => w.includes('leading zero'))).toBe(true);

    const oil = result.rows.find((r) => r.sku === 'OLV-12');
    expect(oil?.status).toBe('shrinkflation');
    // $42 / 12 = $3.50 vs $38 / 10 = $3.80 -> +8.57%
    expect(oil?.deltaUnitPct).toBeCloseTo(8.57, 1);
  });

  it('maps renamed vendor SKU and flags scientific notation barcode', () => {
    const coffee = result.rows.find((r) => r.internalSku === 'COF-10');
    expect(coffee?.matchMethod).toBe('mapped');
    expect(coffee?.warnings.some((w) => w.includes('scientific notation'))).toBe(true);
  });

  it('flags active price-hold breach and duplicate SKU', () => {
    const sugar = result.rows.find((r) => r.sku === 'SUG-10');
    expect(sugar?.status).toBe('hold_violated');

    const cocoa = result.rows.find((r) => r.sku === 'COC-02');
    expect(cocoa?.status).toBe('data_warning');
    expect(cocoa?.warnings.some((w) => w.includes('Duplicate SKU'))).toBe(true);
  });

  it('queues fuzzy description match for manual review instead of guessing', () => {
    const salt = result.rows.find((r) => r.name.includes('Flaky Sea Salt'));
    expect(salt?.status).toBe('needs_review');
  });

  it('flags +100% big jump and computes margin preservation selling price', () => {
    const cups = result.rows.find((r) => r.sku === 'CUP-500');
    expect(cups?.isBigJump).toBe(true);
    expect(cups?.deltaUnitPct).toBe(100);
    expect(cups?.targetSellingPrice).toBe(116);
  });

  it('sanitizes CSV formula injection in exports and excludes retail/stock columns', () => {
    expect(sanitizeCsvCell('=SUM(1,2)')).toBe(`"'=SUM(1,2)"`);
    expect(sanitizeCsvCell('+cmd|calc')).toBe("'+cmd|calc");
    expect(sanitizeCsvCell('@HYPERLINK("http://x")')).toBe(`"'@HYPERLINK(""http://x"")"`);

    const costOnly = exportSafeCostOnlyCsv(result);
    const header = costOnly.split('\r\n')[0];
    expect(header).not.toContain('Selling Price');
    expect(header).not.toContain('Stock');
    expect(costOnly).toContain("'=SUM(1,2) Caramel Syrup");
  });

  it('builds supplier dispute and customer notice messages', () => {
    const dispute = buildSupplierDisputeMessage(result);
    expect(dispute).toContain('OLV-12');
    expect(dispute).toContain('SUG-10');

    const notice = buildCustomerPriceNotice(result);
    expect(notice).toContain('Extra Virgin Olive Oil');
    expect(notice).toContain('Organic Bread Flour');
  });
});

describe('tax basis & FX normalization', () => {
  it('normalizes excl-tax vs incl-tax sheets so tax does not look like a hike', () => {
    const prev = parseSheet('SKU,Pack,Cost\nA,1 kg,100.00', 'prev.csv');
    const curr = parseSheet('SKU,Pack,Cost\nA,1 kg,110.00', 'curr.csv');
    const res = runAudit(
      { label: 'P', sheet: prev, mapping: autoMapColumns(prev.headers), locale: 'auto', currency: 'USD', taxBasis: 'excl', taxRate: 10 },
      { label: 'C', sheet: curr, mapping: autoMapColumns(curr.headers), locale: 'auto', currency: 'USD', taxBasis: 'incl', taxRate: 10 },
      [],
      [],
      { alertThresholdPct: 2, bigJumpPct: 25, defaultCurrency: 'USD', fxRatePrevToCurr: 1, supplierName: 'T', includeDecreasesInNet: true, confirmedFuzzyIds: [], rejectedFuzzyIds: [] }
    );
    expect(res.rows[0].status).toBe('unchanged');
    expect(res.rows[0].deltaUnitPct).toBeCloseTo(0, 2);
  });

  it('applies manual FX rate when supplier switches currency', () => {
    const prev = parseSheet('SKU,Pack,Cost\nA,1 kg,100.00', 'prev.csv');
    const curr = parseSheet('SKU,Pack,Cost\nA,1 kg,110.00', 'curr.csv');
    const res = runAudit(
      { label: 'P', sheet: prev, mapping: autoMapColumns(prev.headers), locale: 'auto', currency: 'EUR', taxBasis: 'excl', taxRate: 0 },
      { label: 'C', sheet: curr, mapping: autoMapColumns(curr.headers), locale: 'auto', currency: 'USD', taxBasis: 'excl', taxRate: 0 },
      [],
      [],
      { alertThresholdPct: 2, bigJumpPct: 25, defaultCurrency: 'USD', fxRatePrevToCurr: 1.1, supplierName: 'T', includeDecreasesInNet: true, confirmedFuzzyIds: [], rejectedFuzzyIds: [] }
    );
    expect(res.rows[0].status).toBe('unchanged');
    expect(res.rows[0].flags.some((f) => f.includes('FX EUR→USD'))).toBe(true);
  });
});

describe('Big 3 switch wedge: Recipe Ripple, Fix-1-Thing, Credit Claim, Competitor CSV', () => {
  it('auto-maps MarketMan / MarginEdge / xtraCHEF / Shopify CSV column headers', () => {
    const headers = ['Vendor Item #', 'GTIN', 'Product Description', 'Pack/Size', 'Case Price', 'Menu Price'];
    const map = autoMapColumns(headers);
    expect(map.sku).toBe(0);
    expect(map.barcode).toBe(1);
    expect(map.name).toBe(2);
    expect(map.pack).toBe(3);
    expect(map.cost).toBe(4);
    expect(map.sellingPrice).toBe(5);
  });

  it('computes recipe margin ripple, Fix 1 Thing insight, and Credit Claim Pack', async () => {
    const { buildCreditClaimPack, computeRecipeImpacts, getFixOneThingInsight } = await import('./recipes');
    const { SYNTHETIC_RECIPES } = await import('./samples');
    const prevSheet = parseSheet(SYNTHETIC_PREV_CSV, 'old.csv');
    const currSheet = parseSheet(SYNTHETIC_CURR_CSV, 'new.csv');
    const audit = runAudit(
      { label: 'P', sheet: prevSheet, mapping: autoMapColumns(prevSheet.headers), locale: 'auto', currency: 'USD', taxBasis: 'excl', taxRate: 0 },
      { label: 'C', sheet: currSheet, mapping: autoMapColumns(currSheet.headers), locale: 'auto', currency: 'USD', taxBasis: 'excl', taxRate: 0 },
      SYNTHETIC_SKU_MAP,
      SYNTHETIC_PRICE_HOLDS,
      { alertThresholdPct: 2, bigJumpPct: 25, defaultCurrency: 'USD', fxRatePrevToCurr: 1, supplierName: 'Synthetic Foods Co', includeDecreasesInNet: true, confirmedFuzzyIds: [], rejectedFuzzyIds: [] }
    );

    const impacts = computeRecipeImpacts(audit, SYNTHETIC_RECIPES);
    expect(impacts.length).toBe(3);
    const sourdough = impacts.find((r) => r.name.includes('Sourdough'));
    expect(sourdough?.deltaPerPlate).toBeGreaterThan(0);
    expect(sourdough?.topDriverSku).toBe('FLR-25');

    const insight = getFixOneThingInsight(audit, impacts);
    expect(insight).not.toBeNull();
    expect(insight?.savingsMonthly).toBeGreaterThan(0);

    const claim = buildCreditClaimPack(audit);
    expect(claim.claimRef).toMatch(/^UW-CM-\d{8}$/);
    expect(claim.totalClaim).toBeGreaterThan(0);
    expect(claim.memoText).toContain('SUG-10');
    expect(claim.memoText).toContain('FLR-25');
  });
});
