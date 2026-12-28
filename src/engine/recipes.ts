import { formatMoney } from './export';
import { normalizeSku } from './parser';
import type {
  AuditResult,
  AuditRow,
  CreditClaimLine,
  CreditClaimPack,
  FixOneThingInsight,
  RecipeEntry,
  RecipeImpactRow,
} from './types';

function round(val: number, digits = 2): number {
  const factor = 10 ** digits;
  return Math.round(val * factor) / factor;
}

function findAuditRowForSku(rows: AuditRow[], rawSku: string): AuditRow | undefined {
  const target = normalizeSku(rawSku);
  if (!target) return undefined;
  return rows.find(
    (r) =>
      normalizeSku(r.internalSku) === target ||
      normalizeSku(r.sku) === target ||
      normalizeSku(r.vendorSkuCurr) === target ||
      normalizeSku(r.vendorSkuPrev) === target
  );
}

/**
 * Computes exact dish/product cost ripple from the latest supplier audit.
 * Works with just 5-20 hero dishes — no 17,000-entry catalog required.
 */
export function computeRecipeImpacts(
  result: AuditResult,
  recipes: RecipeEntry[]
): RecipeImpactRow[] {
  return recipes.map((recipe) => {
    let oldPlateCost = 0;
    let newPlateCost = 0;
    let matchedCount = 0;
    const missingSkus: string[] = [];
    let topDriverSku = '';
    let topDriverName = '';
    let topDriverDelta = 0;

    for (const ing of recipe.ingredients) {
      const row = findAuditRowForSku(result.rows, ing.sku);
      if (!row) {
        missingSkus.push(ing.sku);
        continue;
      }

      const usePack = ing.unit === 'pack';
      const oldCostEach = usePack
        ? row.prevPackCost ?? row.currPackCost ?? 0
        : row.prevUnitCost ?? row.currUnitCost ?? 0;
      const newCostEach = usePack
        ? row.currPackCost ?? row.prevPackCost ?? 0
        : row.currUnitCost ?? row.prevUnitCost ?? 0;

      const oldPart = oldCostEach * ing.qty;
      const newPart = newCostEach * ing.qty;
      const delta = newPart - oldPart;

      oldPlateCost += oldPart;
      newPlateCost += newPart;
      matchedCount++;

      if (Math.abs(delta) > Math.abs(topDriverDelta)) {
        topDriverDelta = delta;
        topDriverSku = row.sku;
        topDriverName = row.name;
      }
    }

    const deltaPerPlate = newPlateCost - oldPlateCost;
    const menuPrice = recipe.menuPrice > 0 ? recipe.menuPrice : 0;
    const oldFoodCostPct = menuPrice > 0 ? (oldPlateCost / menuPrice) * 100 : 0;
    const newFoodCostPct = menuPrice > 0 ? (newPlateCost / menuPrice) * 100 : 0;
    const fcDriftPts = newFoodCostPct - oldFoodCostPct;

    const targetFrac = recipe.targetFoodCostPct > 0 ? recipe.targetFoodCostPct / 100 : oldFoodCostPct / 100;
    const rawSuggested =
      targetFrac > 0.01 && newPlateCost > 0 ? newPlateCost / targetFrac : menuPrice;
    // Round up cleanly to nearest $0.25/$0.05 increment feel (2 decimals here)
    const suggestedMenuPrice = Math.max(menuPrice, round(rawSuggested, 2));

    const monthlyProfitHit = deltaPerPlate * Math.max(0, recipe.monthlySold);
    const annualProfitHit = monthlyProfitHit * 12;

    return {
      recipeId: recipe.id,
      name: recipe.name,
      menuPrice: round(menuPrice, 2),
      targetFoodCostPct: recipe.targetFoodCostPct,
      monthlySold: recipe.monthlySold,
      oldPlateCost: round(oldPlateCost, 3),
      newPlateCost: round(newPlateCost, 3),
      deltaPerPlate: round(deltaPerPlate, 3),
      oldFoodCostPct: round(oldFoodCostPct, 1),
      newFoodCostPct: round(newFoodCostPct, 1),
      fcDriftPts: round(fcDriftPts, 1),
      monthlyProfitHit: round(monthlyProfitHit, 2),
      annualProfitHit: round(annualProfitHit, 2),
      suggestedMenuPrice,
      matchedCount,
      totalIngredients: recipe.ingredients.length,
      missingSkus,
      topDriverSku,
      topDriverName,
      topDriverDelta: round(topDriverDelta, 3),
      currency: result.currency,
    };
  }).sort((a, b) => b.monthlyProfitHit - a.monthlyProfitHit);
}

/**
 * Zero-AI deterministic equivalent to MarginEdge's "Ask Tom" insight card:
 * highlights the single highest-dollar fix from this audit.
 */
export function getFixOneThingInsight(
  result: AuditResult,
  recipeImpacts: RecipeImpactRow[]
): FixOneThingInsight | null {
  const worstRecipe = recipeImpacts.find((r) => r.monthlyProfitHit > 0.5 && r.matchedCount > 0);
  const worstHold = result.rows
    .filter((r) => r.status === 'hold_violated' && r.holdViolation)
    .sort((a, b) => (b.monthlyImpact ?? 0) - (a.monthlyImpact ?? 0))[0];
  const worstShrink = result.rows
    .filter((r) => r.status === 'shrinkflation' && (r.monthlyImpact ?? 0) > 0)
    .sort((a, b) => (b.monthlyImpact ?? 0) - (a.monthlyImpact ?? 0))[0];
  const worstInc = result.rows
    .filter((r) => r.status === 'increased' && (r.monthlyImpact ?? 0) > 0)
    .sort((a, b) => (b.monthlyImpact ?? 0) - (a.monthlyImpact ?? 0))[0];

  if (worstRecipe && worstRecipe.monthlyProfitHit >= Math.max(worstHold?.monthlyImpact ?? 0, worstShrink?.monthlyImpact ?? 0) * 0.5) {
    const raise = Math.max(0, round(worstRecipe.suggestedMenuPrice - worstRecipe.menuPrice, 2));
    const actionLine =
      raise > 0.01
        ? `Raising price by ${formatMoney(raise, result.currency, 2)} (to ${formatMoney(worstRecipe.suggestedMenuPrice, result.currency, 2)}) restores your ${worstRecipe.targetFoodCostPct}% target and protects ${formatMoney(worstRecipe.monthlyProfitHit, result.currency, 0)}/mo.`
        : `Still inside your ${worstRecipe.targetFoodCostPct}% target, but margin eroded ${worstRecipe.fcDriftPts > 0 ? `+${worstRecipe.fcDriftPts}` : worstRecipe.fcDriftPts} pts — a ${formatMoney(Math.max(0.05, worstRecipe.deltaPerPlate), result.currency, 2)} bump (to ${formatMoney(worstRecipe.menuPrice + worstRecipe.deltaPerPlate, result.currency, 2)}) covers the cost hike and protects ${formatMoney(worstRecipe.monthlyProfitHit, result.currency, 0)}/mo.`;
    return {
      source: 'recipe',
      currency: result.currency,
      savingsMonthly: round(worstRecipe.monthlyProfitHit, 2),
      savingsAnnual: round(worstRecipe.annualProfitHit, 2),
      headline: `Fix 1 menu item: ${worstRecipe.name}`,
      detail: `${worstRecipe.topDriverName || worstRecipe.topDriverSku} pushed plate cost ${formatMoney(worstRecipe.oldPlateCost, result.currency, 2)} → ${formatMoney(worstRecipe.newPlateCost, result.currency, 2)} (${worstRecipe.oldFoodCostPct}% → ${worstRecipe.newFoodCostPct}% food cost). ${actionLine}`,
    };
  }

  if (worstHold && worstHold.holdViolation) {
    const diff =
      worstHold.holdViolation.actualCompared - worstHold.holdViolation.agreedMaxPrice;
    const mo = Math.max(0, worstHold.monthlyImpact ?? diff * worstHold.monthlyQty);
    return {
      source: 'hold',
      currency: result.currency,
      savingsMonthly: round(mo, 2),
      savingsAnnual: round(mo * 12, 2),
      headline: `Claim contracted credit on ${worstHold.sku} (${worstHold.name})`,
      detail: `Billed ${formatMoney(worstHold.holdViolation.actualCompared, worstHold.currency, 2)}/${worstHold.holdViolation.unit} vs locked rate ${formatMoney(worstHold.holdViolation.agreedMaxPrice, worstHold.currency, 2)} valid until ${worstHold.holdViolation.validUntil}.`,
    };
  }

  if (worstShrink) {
    const mo = worstShrink.monthlyImpact ?? 0;
    return {
      source: 'shrinkflation',
      currency: result.currency,
      savingsMonthly: round(mo, 2),
      savingsAnnual: round(mo * 12, 2),
      headline: `Push back on pack shrink: ${worstShrink.name}`,
      detail: `Pack shrank ${worstShrink.packPrevRaw} → ${worstShrink.packCurrRaw}, raising real unit cost ${worstShrink.deltaUnitPct !== null ? `+${worstShrink.deltaUnitPct}%` : ''} (${formatMoney(worstShrink.prevUnitCost, worstShrink.currency, 3)} → ${formatMoney(worstShrink.currUnitCost, worstShrink.currency, 3)} ${worstShrink.unitLabel}).`,
    };
  }

  if (worstInc) {
    const mo = worstInc.monthlyImpact ?? 0;
    return {
      source: 'increase',
      currency: result.currency,
      savingsMonthly: round(mo, 2),
      savingsAnnual: round(mo * 12, 2),
      headline: `Biggest price hike: ${worstInc.name}`,
      detail: `Unit cost jumped +${worstInc.deltaUnitPct}% (${formatMoney(worstInc.prevUnitCost, worstInc.currency, 3)} → ${formatMoney(worstInc.currUnitCost, worstInc.currency, 3)} ${worstInc.unitLabel}). Review before releasing the next PO.`,
    };
  }

  return null;
}

/**
 * Generates a numbered Vendor Credit Claim Memo for breached price holds,
 * silent shrinkflation, and manually flagged items.
 */
export function buildCreditClaimPack(
  result: AuditResult,
  decisions: Record<string, string> = {}
): CreditClaimPack {
  const lines: CreditClaimLine[] = [];

  for (const r of result.rows) {
    const dec = decisions[r.id] ?? r.decision;
    if (dec === 'ignored') continue;

    if (r.status === 'hold_violated' && r.holdViolation) {
      const over = r.holdViolation.actualCompared - r.holdViolation.agreedMaxPrice;
      const mult =
        r.holdViolation.unit === 'pack'
          ? r.monthlyQty
          : (r.packCurr?.baseQty ?? 1) * r.monthlyQty;
      const credit = Math.max(0, round(over * mult, 2));
      lines.push({
        sku: r.sku,
        name: r.name,
        reason: 'price_hold',
        expectedLabel: `${formatMoney(r.holdViolation.agreedMaxPrice, r.currency, 2)}/${r.holdViolation.unit}`,
        billedLabel: `${formatMoney(r.holdViolation.actualCompared, r.currency, 2)}/${r.holdViolation.unit}`,
        qty: r.monthlyQty,
        creditAmount: credit,
        currency: r.currency,
      });
    } else if (
      (r.status === 'shrinkflation' || dec === 'flagged') &&
      r.monthlyImpact !== null &&
      r.monthlyImpact > 0
    ) {
      lines.push({
        sku: r.sku,
        name: r.name,
        reason: r.status === 'shrinkflation' ? 'shrinkflation' : 'flagged',
        expectedLabel: `${formatMoney(r.prevUnitCost, r.currency, 3)} ${r.unitLabel}`,
        billedLabel: `${formatMoney(r.currUnitCost, r.currency, 3)} ${r.unitLabel}`,
        qty: r.monthlyQty,
        creditAmount: round(r.monthlyImpact, 2),
        currency: r.currency,
      });
    }
  }

  const totalClaim = round(
    lines.reduce((acc, l) => acc + l.creditAmount, 0),
    2
  );
  const dateCompact = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const claimRef = `UW-CM-${dateCompact}`;
  const createdDate = new Date().toISOString().slice(0, 10);

  const memoLines = [
    `VENDOR CREDIT CLAIM REQUEST`,
    `Reference: ${claimRef}`,
    `Date: ${createdDate}`,
    `Supplier: ${result.supplierName}`,
    `Compared: ${result.prevFileName} -> ${result.currFileName}`,
    `--------------------------------------------------`,
    '',
  ];

  if (lines.length === 0) {
    memoLines.push('No price-hold breaches, shrinkflation items, or flagged lines found for credit claim.');
  } else {
    lines.forEach((l, i) => {
      const reasonText =
        l.reason === 'price_hold'
          ? 'Price Hold Breach'
          : l.reason === 'shrinkflation'
            ? 'Pack-Size Shrinkflation'
            : 'Flagged Variance';
      memoLines.push(
        `${i + 1}. ${l.sku} — ${l.name} [${reasonText}]`,
        `   Expected: ${l.expectedLabel} | Billed: ${l.billedLabel} | Est. Qty: ${l.qty}`,
        `   Credit Requested: ${formatMoney(l.creditAmount, l.currency, 2)}`,
        ''
      );
    });
    memoLines.push(`--------------------------------------------------`);
    memoLines.push(`TOTAL ESTIMATED CREDIT REQUESTED: ${formatMoney(totalClaim, result.currency, 2)}`);
  }

  memoLines.push(
    '',
    'Please issue a revised quote or credit memo before our next order/payment cycle, or reply with written confirmation of these adjustments.',
    '',
    'Prepared by: [Your Name / Business]',
    'Note: Verify quantities against received invoices before submitting.'
  );

  return {
    claimRef,
    createdDate,
    supplierName: result.supplierName,
    currency: result.currency,
    totalClaim,
    lines,
    memoText: memoLines.join('\n'),
  };
}
