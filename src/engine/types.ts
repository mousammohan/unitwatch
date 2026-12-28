export type CurrencyCode = 'USD' | 'EUR' | 'GBP' | 'INR' | 'CAD' | 'AUD' | 'AED' | 'SGD';

export type NumberLocale = 'auto' | 'us' | 'eu';

export type TaxBasis = 'excl' | 'incl';

export type UnitDimension = 'mass' | 'volume' | 'count' | 'unknown';

export type CanonicalUnit = 'kg' | 'L' | 'ea';

export interface ParsedPack {
  raw: string;
  /** Total base quantity per listed pack (in kg, L, or ea). */
  baseQty: number;
  baseUnit: CanonicalUnit;
  dimension: UnitDimension;
  /** Outer count when multi-pack was parsed (e.g. 10 for "10 x 1 kg"). */
  multiplier: number;
  /** Per-item quantity when multi-pack or single unit. */
  itemLabel: string;
  confidence: 'high' | 'medium' | 'none';
}

export interface SheetData {
  fileName: string;
  delimiter: ',' | '\t' | ';';
  headerRowIndex: number;
  headers: string[];
  rows: string[][];
  skippedFooterRows: number;
  truncated: boolean;
  totalLines: number;
}

export interface ColumnMapping {
  sku: number; // -1 if unmapped
  barcode: number;
  name: number;
  cost: number;
  pack: number;
  currency: number;
  sellingPrice: number;
  monthlyQty: number;
}

export interface FileConfig {
  label: string;
  sheet: SheetData | null;
  mapping: ColumnMapping;
  locale: NumberLocale;
  currency: CurrencyCode;
  taxBasis: TaxBasis;
  taxRate: number; // percentage, e.g. 10 means 10%
}

export interface SkuMappingEntry {
  id: string;
  supplier: string;
  vendorSku: string;
  internalSku: string;
  packOverride: string;
  notes: string;
}

export interface PriceHoldEntry {
  id: string;
  supplier: string;
  sku: string; // matches internal or vendor SKU
  agreedMaxPrice: number;
  currency: CurrencyCode;
  unit: CanonicalUnit | 'pack';
  validUntil: string; // YYYY-MM-DD
  notes: string;
}

export type AuditStatus =
  | 'shrinkflation'
  | 'hold_violated'
  | 'increased'
  | 'decreased'
  | 'unchanged'
  | 'new'
  | 'removed'
  | 'needs_review'
  | 'incompatible'
  | 'data_warning';

export type ReviewDecision = 'pending' | 'approved' | 'flagged' | 'ignored';

export interface AuditRow {
  id: string;
  sku: string;
  internalSku: string;
  vendorSkuPrev: string;
  vendorSkuCurr: string;
  barcodePrev: string;
  barcodeCurr: string;
  name: string;
  matchMethod: 'exact' | 'mapped' | 'normalized' | 'barcode' | 'fuzzy_name' | 'none';
  matchConfidence: number; // 0-100
  status: AuditStatus;
  flags: string[];
  warnings: string[];
  packPrevRaw: string;
  packCurrRaw: string;
  packPrev: ParsedPack | null;
  packCurr: ParsedPack | null;
  currency: CurrencyCode;
  prevPackCost: number | null;
  currPackCost: number | null;
  prevUnitCost: number | null;
  currUnitCost: number | null;
  unitLabel: string; // e.g. "per kg", "per L", "per ea", "per pack"
  deltaUnitAbs: number | null;
  deltaUnitPct: number | null;
  deltaPackPct: number | null;
  isShrinkflation: boolean;
  isBigJump: boolean;
  holdViolation: {
    agreedMaxPrice: number;
    actualCompared: number;
    unit: string;
    validUntil: string;
    supplier: string;
    isExpiringSoon: boolean;
  } | null;
  sellingPrice: number | null;
  oldMarginPct: number | null;
  newMarginPct: number | null;
  marginDropPts: number | null;
  targetSellingPrice: number | null;
  monthlyQty: number;
  hasExplicitQty: boolean;
  monthlyImpact: number | null;
  annualImpact: number | null;
  decision: ReviewDecision;
}

export interface AuditConfig {
  alertThresholdPct: number; // e.g. 2 means >= 2% increase counts as alert
  bigJumpPct: number; // e.g. 25 means > 25% triggers case-vs-each warning
  defaultCurrency: CurrencyCode;
  fxRatePrevToCurr: number; // 1.0 when same currency
  supplierName: string;
  includeDecreasesInNet: boolean;
  confirmedFuzzyIds: string[];
  rejectedFuzzyIds: string[];
}

export interface AuditSummary {
  totalRows: number;
  increased: number;
  shrinkflation: number;
  holdViolated: number;
  holdExpiringSoon: number;
  dataWarnings: number;
  needsReview: number;
  incompatible: number;
  decreased: number;
  unchanged: number;
  added: number;
  removed: number;
  monthlyNetImpact: number;
  annualNetImpact: number;
  monthlyHikeExposure: number;
  hasExplicitQty: boolean;
  currency: CurrencyCode;
}

export interface AuditResult {
  createdAt: string;
  supplierName: string;
  prevFileName: string;
  currFileName: string;
  currency: CurrencyCode;
  rows: AuditRow[];
  summary: AuditSummary;
}

export interface SavedSnapshot {
  id: string;
  createdAt: string;
  label: string;
  supplierName: string;
  prevFileName: string;
  currFileName: string;
  currency: CurrencyCode;
  summary: AuditSummary;
  topChanges: Array<{
    sku: string;
    name: string;
    status: AuditStatus;
    deltaUnitPct: number | null;
    prevUnitCost: number | null;
    currUnitCost: number | null;
    unitLabel: string;
  }>;
}

export interface WorkspaceBackup {
  schemaVersion: 1;
  exportedAt: string;
  skuMap: SkuMappingEntry[];
  priceHolds: PriceHoldEntry[];
  snapshots: SavedSnapshot[];
}

export const CURRENCY_SYMBOLS: Record<CurrencyCode, string> = {
  USD: '$',
  EUR: '€',
  GBP: '£',
  INR: '₹',
  CAD: 'CA$',
  AUD: 'A$',
  AED: 'AED ',
  SGD: 'S$',
};

export const CURRENCY_OPTIONS: CurrencyCode[] = [
  'USD',
  'GBP',
  'EUR',
  'CAD',
  'AUD',
  'INR',
  'AED',
  'SGD',
];
