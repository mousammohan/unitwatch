import { useMemo, useState } from 'react';
import { ArrowRight, Plus, Trash2, Utensils } from 'lucide-react';
import { formatMoney } from '../engine/export';
import { computeRecipeImpacts } from '../engine/recipes';
import type { AuditResult, CanonicalUnit, RecipeEntry, RecipeIngredient } from '../engine/types';

interface MenuRippleTabProps {
  recipes: RecipeEntry[];
  auditResult: AuditResult | null;
  onChange: (next: RecipeEntry[]) => void;
  onLoadSyntheticDemo: () => void;
  onToast: (msg: string) => void;
}

export function MenuRippleTab({
  recipes,
  auditResult,
  onChange,
  onLoadSyntheticDemo,
  onToast,
}: MenuRippleTabProps) {
  const [name, setName] = useState('');
  const [menuPrice, setMenuPrice] = useState('');
  const [targetFc, setTargetFc] = useState('25');
  const [monthlySold, setMonthlySold] = useState('300');
  const [ingSku, setIngSku] = useState('');
  const [ingQty, setIngQty] = useState('');
  const [ingUnit, setIngUnit] = useState<CanonicalUnit | 'pack'>('kg');
  const [draftIngs, setDraftIngs] = useState<RecipeIngredient[]>([]);

  const impacts = useMemo(
    () => (auditResult ? computeRecipeImpacts(auditResult, recipes) : []),
    [auditResult, recipes]
  );

  const totalMonthlyHit = useMemo(
    () => impacts.reduce((sum, r) => sum + (r.monthlyProfitHit > 0 ? r.monthlyProfitHit : 0), 0),
    [impacts]
  );

  const addDraftIngredient = () => {
    const qty = parseFloat(ingQty);
    if (!ingSku.trim() || !Number.isFinite(qty) || qty <= 0) {
      onToast('Enter ingredient SKU and quantity per plate');
      return;
    }
    setDraftIngs((prev) => [...prev, { sku: ingSku.trim(), qty, unit: ingUnit }]);
    setIngSku('');
    setIngQty('');
  };

  const handleSaveRecipe = (e: React.FormEvent) => {
    e.preventDefault();
    const price = parseFloat(menuPrice);
    const sold = parseInt(monthlySold, 10) || 0;
    const target = parseFloat(targetFc) || 25;
    if (!name.trim() || !Number.isFinite(price) || price <= 0) {
      onToast('Enter dish name and current menu/selling price');
      return;
    }
    const finalIngs = [...draftIngs];
    const pendingQty = parseFloat(ingQty);
    if (ingSku.trim() && Number.isFinite(pendingQty) && pendingQty > 0) {
      finalIngs.push({ sku: ingSku.trim(), qty: pendingQty, unit: ingUnit });
    }
    if (finalIngs.length === 0) {
      onToast('Add at least one SKU ingredient to track margin ripple');
      return;
    }
    const entry: RecipeEntry = {
      id: `rec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: name.trim(),
      menuPrice: price,
      targetFoodCostPct: target,
      monthlySold: sold,
      ingredients: finalIngs,
    };
    onChange([entry, ...recipes]);
    setName('');
    setMenuPrice('');
    setIngSku('');
    setIngQty('');
    setDraftIngs([]);
    onToast(`Saved "${entry.name}" locally`);
  };

  return (
    <div className="stack">
      <div className="notice teal">
        <Utensils size={17} style={{ flexShrink: 0, marginTop: 1 }} />
        <div>
          <strong>Zero-Setup Menu Ripple:</strong> Unlike MarketMan or MarginEdge (weeks to load 200+ recipes), just add your <strong>top 5–10 best sellers</strong>. Every time you run a price-list audit, UnitWatch instantly shows which dishes lost margin and the exact menu price tweak to fix it.
        </div>
      </div>

      {/* Live Impact Summary when an audit exists */}
      {auditResult && impacts.length > 0 && (
        <section className="card">
          <div className="card-header">
            <h2 className="card-title">Live Dish &amp; Product Margin Ripple</h2>
            <span className={`meta-chip ${totalMonthlyHit > 0 ? 'warn' : 'good'}`}>
              {totalMonthlyHit > 0
                ? `${formatMoney(totalMonthlyHit, auditResult.currency, 0)}/mo profit at risk`
                : 'Margins intact'}
            </span>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Dish / Product</th>
                  <th>Plate Cost (Old → New)</th>
                  <th>Food Cost %</th>
                  <th>Worst Driver SKU</th>
                  <th>Monthly Hit</th>
                  <th>Suggested Menu Price</th>
                </tr>
              </thead>
              <tbody>
                {impacts.map((imp) => (
                  <tr key={imp.recipeId}>
                    <td>
                      <div className="item-name">{imp.name}</div>
                      <div className="item-sku">
                        {formatMoney(imp.menuPrice, imp.currency)} · {imp.monthlySold}/mo · {imp.matchedCount}/{imp.totalIngredients} SKUs matched
                      </div>
                      {imp.missingSkus.length > 0 && (
                        <div className="tag-row">
                          <span className="mini-tag warn">Missing: {imp.missingSkus.join(', ')}</span>
                        </div>
                      )}
                    </td>
                    <td className="price-cell">
                      <div className="price-sub">{formatMoney(imp.oldPlateCost, imp.currency, 2)}</div>
                      <div className="price-main" style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                        <ArrowRight size={12} color="#64748b" />
                        {formatMoney(imp.newPlateCost, imp.currency, 2)}
                      </div>
                    </td>
                    <td className="price-cell">
                      <div className="price-main">
                        {imp.oldFoodCostPct}% → {imp.newFoodCostPct}%
                      </div>
                      <div className={`price-sub ${imp.fcDriftPts > 0 ? 'delta-up' : imp.fcDriftPts < 0 ? 'delta-down' : ''}`}>
                        {imp.fcDriftPts > 0 ? '+' : ''}
                        {imp.fcDriftPts} pts (target {imp.targetFoodCostPct}%)
                      </div>
                    </td>
                    <td>
                      {imp.topDriverSku ? (
                        <>
                          <div className="item-sku" style={{ fontWeight: 600 }}>{imp.topDriverSku}</div>
                          <div className="price-sub">
                            {imp.topDriverDelta > 0 ? '+' : ''}
                            {formatMoney(imp.topDriverDelta, imp.currency, 2)}/plate
                          </div>
                        </>
                      ) : (
                        <span className="price-sub">—</span>
                      )}
                    </td>
                    <td className="price-cell">
                      <div className={`price-main ${imp.monthlyProfitHit > 0 ? 'delta-up' : imp.monthlyProfitHit < 0 ? 'delta-down' : ''}`}>
                        {imp.monthlyProfitHit > 0 ? '-' : imp.monthlyProfitHit < 0 ? '+' : ''}
                        {formatMoney(Math.abs(imp.monthlyProfitHit), imp.currency, 0)}/mo
                      </div>
                      <div className="price-sub">
                        {formatMoney(Math.abs(imp.annualProfitHit), imp.currency, 0)}/yr
                      </div>
                    </td>
                    <td className="price-cell">
                      {imp.suggestedMenuPrice > imp.menuPrice ? (
                        <>
                          <div className="price-main" style={{ color: 'var(--teal)' }}>
                            {formatMoney(imp.suggestedMenuPrice, imp.currency, 2)}
                          </div>
                          <div className="price-sub">
                            +{formatMoney(imp.suggestedMenuPrice - imp.menuPrice, imp.currency, 2)} tweak
                          </div>
                        </>
                      ) : (
                        <span className="meta-chip good">On target</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Add Dish Form */}
      <section className="card">
        <div className="card-header">
          <h2 className="card-title">Quick Hero Dish / Product Setup</h2>
          {!auditResult && (
            <button type="button" className="btn btn-sm" onClick={onLoadSyntheticDemo}>
              Load Synthetic Dishes + Audit
            </button>
          )}
        </div>
        <div className="card-body">
          <form onSubmit={handleSaveRecipe}>
            <div className="field-grid">
              <div className="field">
                <label htmlFor="rec-name">Dish / Product Name *</label>
                <input
                  id="rec-name"
                  className="input"
                  placeholder="House Oat Latte"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="rec-price">Current Menu Price *</label>
                <input
                  id="rec-price"
                  type="number"
                  step="0.01"
                  className="input mono"
                  placeholder="5.50"
                  value={menuPrice}
                  onChange={(e) => setMenuPrice(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="rec-target">Target Cost %</label>
                <input
                  id="rec-target"
                  type="number"
                  step="1"
                  min="5"
                  max="90"
                  className="input mono"
                  value={targetFc}
                  onChange={(e) => setTargetFc(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="rec-sold">Sold / Month</label>
                <input
                  id="rec-sold"
                  type="number"
                  step="1"
                  min="0"
                  className="input mono"
                  value={monthlySold}
                  onChange={(e) => setMonthlySold(e.target.value)}
                />
              </div>
            </div>

            <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
              <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--ink-secondary)', marginBottom: 8 }}>
                Add Key Ingredient SKUs (use qty per 1 serving/unit)
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'flex-end' }}>
                <div className="field" style={{ flex: '1 1 160px' }}>
                  <label htmlFor="ing-sku">Supplier or Internal SKU</label>
                  <input
                    id="ing-sku"
                    className="input mono"
                    placeholder="FLR-25"
                    value={ingSku}
                    onChange={(e) => setIngSku(e.target.value)}
                  />
                </div>
                <div className="field" style={{ flex: '0 1 120px' }}>
                  <label htmlFor="ing-qty">Qty / Dish</label>
                  <input
                    id="ing-qty"
                    type="number"
                    step="0.001"
                    className="input mono"
                    placeholder="0.25"
                    value={ingQty}
                    onChange={(e) => setIngQty(e.target.value)}
                  />
                </div>
                <div className="field" style={{ flex: '0 1 120px' }}>
                  <label htmlFor="ing-unit">Unit</label>
                  <select
                    id="ing-unit"
                    className="select"
                    value={ingUnit}
                    onChange={(e) => setIngUnit(e.target.value as CanonicalUnit | 'pack')}
                  >
                    <option value="kg">kg</option>
                    <option value="L">L</option>
                    <option value="ea">ea</option>
                    <option value="pack">pack</option>
                  </select>
                </div>
                <button type="button" className="btn" onClick={addDraftIngredient}>
                  <Plus size={14} />
                  Add SKU
                </button>
              </div>

              {draftIngs.length > 0 && (
                <div className="tag-row" style={{ marginTop: 10 }}>
                  {draftIngs.map((ing, i) => (
                    <span key={`${ing.sku}-${i}`} className="meta-chip">
                      <span className="mono">{ing.sku}</span> · {ing.qty} {ing.unit}
                      <button
                        type="button"
                        aria-label={`Remove ${ing.sku}`}
                        style={{ border: 'none', background: 'none', padding: 0, marginLeft: 4, color: 'var(--ink-muted)' }}
                        onClick={() => setDraftIngs((prev) => prev.filter((_, idx) => idx !== i))}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div style={{ marginTop: 14, display: 'flex', justifyContent: 'flex-end' }}>
              <button type="submit" className="btn btn-primary">
                <Plus size={15} />
                Save Dish Recipe
              </button>
            </div>
          </form>
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Saved Dish</th>
                <th>Menu Price</th>
                <th>Target Cost %</th>
                <th>Ingredients</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {recipes.length === 0 ? (
                <tr>
                  <td colSpan={5}>
                    <div className="empty-state">
                      <p>No hero dishes added yet. Add 3–5 top sellers above to see live menu cost ripples after every audit.</p>
                    </div>
                  </td>
                </tr>
              ) : (
                recipes.map((rec) => (
                  <tr key={rec.id}>
                    <td>
                      <div className="item-name">{rec.name}</div>
                      <div className="item-sku">{rec.monthlySold} sold / mo</div>
                    </td>
                    <td className="mono" style={{ fontWeight: 600 }}>${rec.menuPrice.toFixed(2)}</td>
                    <td className="mono">{rec.targetFoodCostPct}%</td>
                    <td>
                      <div className="tag-row" style={{ marginTop: 0 }}>
                        {rec.ingredients.map((ing, i) => (
                          <span key={i} className="mini-tag">
                            {ing.sku}: {ing.qty} {ing.unit}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={`Delete recipe ${rec.name}`}
                        onClick={() => onChange(recipes.filter((r) => r.id !== rec.id))}
                      >
                        <Trash2 size={13} />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
