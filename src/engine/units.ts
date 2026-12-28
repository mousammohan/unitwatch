import type { CanonicalUnit, ParsedPack, UnitDimension } from './types';

interface UnitDef {
  dimension: UnitDimension;
  canonical: CanonicalUnit;
  factor: number; // multiply raw value by this to get canonical unit
}

const UNIT_DEFS: Record<string, UnitDef> = {
  // Mass → kg
  kg: { dimension: 'mass', canonical: 'kg', factor: 1 },
  kgs: { dimension: 'mass', canonical: 'kg', factor: 1 },
  kilo: { dimension: 'mass', canonical: 'kg', factor: 1 },
  kilos: { dimension: 'mass', canonical: 'kg', factor: 1 },
  kilogram: { dimension: 'mass', canonical: 'kg', factor: 1 },
  kilograms: { dimension: 'mass', canonical: 'kg', factor: 1 },
  g: { dimension: 'mass', canonical: 'kg', factor: 0.001 },
  gm: { dimension: 'mass', canonical: 'kg', factor: 0.001 },
  gms: { dimension: 'mass', canonical: 'kg', factor: 0.001 },
  gr: { dimension: 'mass', canonical: 'kg', factor: 0.001 },
  gram: { dimension: 'mass', canonical: 'kg', factor: 0.001 },
  grams: { dimension: 'mass', canonical: 'kg', factor: 0.001 },
  mg: { dimension: 'mass', canonical: 'kg', factor: 0.000001 },
  lb: { dimension: 'mass', canonical: 'kg', factor: 0.45359237 },
  lbs: { dimension: 'mass', canonical: 'kg', factor: 0.45359237 },
  pound: { dimension: 'mass', canonical: 'kg', factor: 0.45359237 },
  pounds: { dimension: 'mass', canonical: 'kg', factor: 0.45359237 },
  oz: { dimension: 'mass', canonical: 'kg', factor: 0.0283495231 },
  ounce: { dimension: 'mass', canonical: 'kg', factor: 0.0283495231 },
  ounces: { dimension: 'mass', canonical: 'kg', factor: 0.0283495231 },

  // Volume → L
  l: { dimension: 'volume', canonical: 'L', factor: 1 },
  lt: { dimension: 'volume', canonical: 'L', factor: 1 },
  ltr: { dimension: 'volume', canonical: 'L', factor: 1 },
  ltrs: { dimension: 'volume', canonical: 'L', factor: 1 },
  liter: { dimension: 'volume', canonical: 'L', factor: 1 },
  liters: { dimension: 'volume', canonical: 'L', factor: 1 },
  litre: { dimension: 'volume', canonical: 'L', factor: 1 },
  litres: { dimension: 'volume', canonical: 'L', factor: 1 },
  ml: { dimension: 'volume', canonical: 'L', factor: 0.001 },
  milliliter: { dimension: 'volume', canonical: 'L', factor: 0.001 },
  milliliters: { dimension: 'volume', canonical: 'L', factor: 0.001 },
  millilitre: { dimension: 'volume', canonical: 'L', factor: 0.001 },
  millilitres: { dimension: 'volume', canonical: 'L', factor: 0.001 },
  cl: { dimension: 'volume', canonical: 'L', factor: 0.01 },
  floz: { dimension: 'volume', canonical: 'L', factor: 0.0295735296 },
  gal: { dimension: 'volume', canonical: 'L', factor: 3.78541178 },
  gals: { dimension: 'volume', canonical: 'L', factor: 3.78541178 },
  gallon: { dimension: 'volume', canonical: 'L', factor: 3.78541178 },
  gallons: { dimension: 'volume', canonical: 'L', factor: 3.78541178 },
  qt: { dimension: 'volume', canonical: 'L', factor: 0.946352946 },
  quart: { dimension: 'volume', canonical: 'L', factor: 0.946352946 },
  quarts: { dimension: 'volume', canonical: 'L', factor: 0.946352946 },
  pt: { dimension: 'volume', canonical: 'L', factor: 0.473176473 },
  pint: { dimension: 'volume', canonical: 'L', factor: 0.473176473 },
  pints: { dimension: 'volume', canonical: 'L', factor: 0.473176473 },
};

const COUNT_WORDS =
  'ea|each|pc|pcs|piece|pieces|unit|units|pk|pack|packs|ct|count|btl|bottle|bottles|can|cans|jar|jars|tin|tins|roll|rolls|bar|bars|bag|bags|pouch|pouches|box|boxes|tray|trays|case|cases|cs|sachet|sachets|tub|tubs|sleeve|sleeves';

function toNum(raw: string): number {
  return parseFloat(raw.replace(',', '.'));
}

function formatQty(val: number): string {
  if (Number.isInteger(val)) return String(val);
  return Number(val.toFixed(3)).toString();
}

function lookupUnit(rawUnit: string): UnitDef | null {
  const clean = rawUnit.toLowerCase().replace(/[\s.]+/g, '');
  return UNIT_DEFS[clean] ?? null;
}

/**
 * Deterministically parses supplier pack descriptions into a canonical base unit
 * (kg for mass, L for volume, ea for count).
 */
export function parsePackSize(rawInput: string | undefined | null): ParsedPack {
  const raw = (rawInput ?? '').trim();
  if (!raw) {
    return {
      raw: '',
      baseQty: 1,
      baseUnit: 'ea',
      dimension: 'unknown',
      multiplier: 1,
      itemLabel: '1 unit (unparsed)',
      confidence: 'none',
    };
  }

  // Normalize multiplication signs and fluid ounces
  const normalized = raw
    .replace(/[×*]/g, ' x ')
    .replace(/\bfl\.?\s*oz\b/gi, 'floz')
    .replace(/\s+/g, ' ')
    .trim();

  // 1. Multi-pack with weight/volume: "10 x 1 kg", "6x750ml", "4 x 2.5 L sack", "12 x 16 floz"
  const multiMeasureRe =
    /(\d+(?:[.,]\d+)?)\s*(?:x|\/|packs?\s+of|cs\s+of|case\s+of)\s*(\d+(?:[.,]\d+)?)\s*(kg|kgs|kilos?|kilograms?|g|gm|gms|gr|grams?|mg|lbs?|pounds?|oz|ounces?|l|lt|ltrs?|liters?|litres?|ml|milliliters?|millilitres?|cl|floz|gals?|gallons?|qts?|quarts?|pts?|pints?)\b/i;
  const mm = normalized.match(multiMeasureRe);
  if (mm) {
    const mult = toNum(mm[1]);
    const qty = toNum(mm[2]);
    const def = lookupUnit(mm[3]);
    if (def && mult > 0 && qty > 0) {
      const total = mult * qty * def.factor;
      return {
        raw,
        baseQty: total,
        baseUnit: def.canonical,
        dimension: def.dimension,
        multiplier: mult,
        itemLabel: `${formatQty(total)} ${def.canonical}`,
        confidence: 'high',
      };
    }
  }

  // 2. Reverse multi-pack: "500g x 12", "1 kg x 10", "750 ml / 6"
  const reverseMeasureRe =
    /(\d+(?:[.,]\d+)?)\s*(kg|kgs|kilos?|kilograms?|g|gm|gms|gr|grams?|mg|lbs?|pounds?|oz|ounces?|l|lt|ltrs?|liters?|litres?|ml|milliliters?|millilitres?|cl|floz|gals?|gallons?|qts?|quarts?|pts?|pints?)\s*(?:x|\/)\s*(\d+(?:[.,]\d+)?)\b/i;
  const rm = normalized.match(reverseMeasureRe);
  if (rm) {
    const qty = toNum(rm[1]);
    const def = lookupUnit(rm[2]);
    const mult = toNum(rm[3]);
    if (def && mult > 0 && qty > 0) {
      const total = mult * qty * def.factor;
      return {
        raw,
        baseQty: total,
        baseUnit: def.canonical,
        dimension: def.dimension,
        multiplier: mult,
        itemLabel: `${formatQty(total)} ${def.canonical}`,
        confidence: 'high',
      };
    }
  }

  // 3. Single weight/volume: "25 kg sack", "20kg bag", "500g", "1 gal", "2.5 L"
  const singleMeasureRe =
    /(\d+(?:[.,]\d+)?)\s*(kg|kgs|kilos?|kilograms?|g|gm|gms|gr|grams?|mg|lbs?|pounds?|oz|ounces?|l|lt|ltrs?|liters?|litres?|ml|milliliters?|millilitres?|cl|floz|gals?|gallons?|qts?|quarts?|pts?|pints?)\b/i;
  const sm = normalized.match(singleMeasureRe);
  if (sm) {
    const qty = toNum(sm[1]);
    const def = lookupUnit(sm[2]);
    if (def && qty > 0) {
      const total = qty * def.factor;
      return {
        raw,
        baseQty: total,
        baseUnit: def.canonical,
        dimension: def.dimension,
        multiplier: 1,
        itemLabel: `${formatQty(total)} ${def.canonical}`,
        confidence: 'high',
      };
    }
  }

  // 4. Dozen phrases: "2 dozen", "dozen", "doz"
  const dozenRe = /(?:(\d+(?:[.,]\d+)?)\s*)?\b(?:doz|dozen)\b/i;
  const dm = normalized.match(dozenRe);
  if (dm) {
    const count = (dm[1] ? toNum(dm[1]) : 1) * 12;
    if (count > 0) {
      return {
        raw,
        baseQty: count,
        baseUnit: 'ea',
        dimension: 'count',
        multiplier: count,
        itemLabel: `${formatQty(count)} ea`,
        confidence: 'high',
      };
    }
  }

  // 5. Case / box / tray / pack of N: "case of 12", "box of 50", "pk/24", "cs 10", "tray of 30"
  const containerOfRe =
    /\b(?:case|cs|box|bx|tray|pack|pk|carton|ctn|crate|bag|sleeve|bundle)\s*(?:of|\/|:|-|\s)\s*(\d+)\b/i;
  const cm = normalized.match(containerOfRe);
  if (cm) {
    const count = parseInt(cm[1], 10);
    if (count > 0) {
      return {
        raw,
        baseQty: count,
        baseUnit: 'ea',
        dimension: 'count',
        multiplier: count,
        itemLabel: `${count} ea`,
        confidence: 'high',
      };
    }
  }

  // 6. N per case/pack: "12/cs", "24/case", "10 per box", "24-pk", "50 ct", "12 ea"
  const perContainerRe = new RegExp(
    `(\\d+)\\s*(?:\\/|-|\\s+)?(?:per\\s+)?(?:${COUNT_WORDS})\\b`,
    'i'
  );
  const pm = normalized.match(perContainerRe);
  if (pm) {
    const count = parseInt(pm[1], 10);
    if (count > 0) {
      return {
        raw,
        baseQty: count,
        baseUnit: 'ea',
        dimension: 'count',
        multiplier: count,
        itemLabel: `${count} ea`,
        confidence: 'high',
      };
    }
  }

  // 7. Single-unit labels ("each", "ea", "unit", "single", "1 pc")
  if (/\b(?:each|ea|unit|single|pc|piece)\b/i.test(normalized)) {
    return {
      raw,
      baseQty: 1,
      baseUnit: 'ea',
      dimension: 'count',
      multiplier: 1,
      itemLabel: '1 ea',
      confidence: 'medium',
    };
  }

  // 8. Pure integer count like "12"
  if (/^\d+$/.test(normalized)) {
    const count = parseInt(normalized, 10);
    if (count > 0 && count <= 10000) {
      return {
        raw,
        baseQty: count,
        baseUnit: 'ea',
        dimension: 'count',
        multiplier: count,
        itemLabel: `${count} ea`,
        confidence: 'medium',
      };
    }
  }

  return {
    raw,
    baseQty: 1,
    baseUnit: 'ea',
    dimension: 'unknown',
    multiplier: 1,
    itemLabel: raw,
    confidence: 'none',
  };
}
