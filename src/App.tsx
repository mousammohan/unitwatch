import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  FlaskConical,
  GitCompare,
  Lock,
  Play,
  ShieldCheck,
  Tag,
  Utensils,
} from 'lucide-react';
import { FileInputCard } from './components/FileInputCard';
import { HistoryTab } from './components/HistoryTab';
import { MenuRippleTab } from './components/MenuRippleTab';
import { PriceHoldsTab } from './components/PriceHoldsTab';
import { ResultsView } from './components/ResultsView';
import { ShrinkflationShowcase } from './components/ShrinkflationShowcase';
import { SkuMapTab } from './components/SkuMapTab';
import { TesterKitTab } from './components/TesterKitTab';
import { runAudit } from './engine/audit';
import { triggerDownload } from './engine/export';
import { autoMapColumns, parseSheet } from './engine/parser';
import {
  BLANK_CSV_TEMPLATE,
  SYNTHETIC_CURR_CSV,
  SYNTHETIC_PREV_CSV,
  SYNTHETIC_PRICE_HOLDS,
  SYNTHETIC_RECIPES,
  SYNTHETIC_SKU_MAP,
} from './engine/samples';
import {
  loadPriceHolds,
  loadRecipes,
  loadSkuMap,
  loadSnapshots,
  savePriceHolds,
  saveRecipes,
  saveSkuMap,
  saveSnapshots,
} from './engine/storage';
import type {
  AuditResult,
  AuditRow,
  FileConfig,
  PriceHoldEntry,
  RecipeEntry,
  ReviewDecision,
  SavedSnapshot,
  SkuMappingEntry,
} from './engine/types';

type TabKey = 'audit' | 'menu' | 'skumap' | 'holds' | 'history' | 'tester';

const EMPTY_MAPPING = {
  sku: -1,
  barcode: -1,
  name: -1,
  cost: -1,
  pack: -1,
  currency: -1,
  sellingPrice: -1,
  monthlyQty: -1,
};

function makeEmptyFileConfig(label: string): FileConfig {
  return {
    label,
    sheet: null,
    mapping: { ...EMPTY_MAPPING },
    locale: 'auto',
    currency: 'USD',
    taxBasis: 'excl',
    taxRate: 10,
  };
}

export function App() {
  const [tab, setTab] = useState<TabKey>('audit');

  // Persisted local workspace data
  const [skuMap, setSkuMap] = useState<SkuMappingEntry[]>(() => loadSkuMap());
  const [priceHolds, setPriceHolds] = useState<PriceHoldEntry[]>(() => loadPriceHolds());
  const [snapshots, setSnapshots] = useState<SavedSnapshot[]>(() => loadSnapshots());
  const [recipes, setRecipes] = useState<RecipeEntry[]>(() => loadRecipes());

  // Audit inputs (strictly empty on first load — zero fake pre-filled data!)
  const [prevRaw, setPrevRaw] = useState('');
  const [currRaw, setCurrRaw] = useState('');
  const [prevConfig, setPrevConfig] = useState<FileConfig>(() => makeEmptyFileConfig('Previous'));
  const [currConfig, setCurrConfig] = useState<FileConfig>(() => makeEmptyFileConfig('Current'));

  // Audit settings
  const [supplierName, setSupplierName] = useState('');
  const [alertThresholdPct, setAlertThresholdPct] = useState(2);
  const [bigJumpPct, setBigJumpPct] = useState(25);
  const [fxRate, setFxRate] = useState(1);
  const [includeDecreasesInNet, setIncludeDecreasesInNet] = useState(true);

  // Audit state
  const [result, setResult] = useState<AuditResult | null>(null);
  const [decisions, setDecisions] = useState<Record<string, ReviewDecision>>({});
  const [confirmedFuzzyIds, setConfirmedFuzzyIds] = useState<string[]>([]);
  const [rejectedFuzzyIds, setRejectedFuzzyIds] = useState<string[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  useEffect(() => {
    saveSkuMap(skuMap);
  }, [skuMap]);

  useEffect(() => {
    savePriceHolds(priceHolds);
  }, [priceHolds]);

  useEffect(() => {
    saveSnapshots(snapshots);
  }, [snapshots]);

  useEffect(() => {
    saveRecipes(recipes);
  }, [recipes]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
  };

  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToastMsg(null), 2800);
    return () => clearTimeout(t);
  }, [toastMsg]);

  const currencyDiffers = prevConfig.currency !== currConfig.currency;

  const canRun = useMemo(
    () =>
      Boolean(
        prevConfig.sheet &&
          currConfig.sheet &&
          prevConfig.mapping.sku !== -1 &&
          prevConfig.mapping.cost !== -1 &&
          currConfig.mapping.sku !== -1 &&
          currConfig.mapping.cost !== -1
      ),
    [prevConfig, currConfig]
  );

  const executeAudit = (
    overrides?: Partial<{
      prev: FileConfig;
      curr: FileConfig;
      map: SkuMappingEntry[];
      holds: PriceHoldEntry[];
      confirmed: string[];
      rejected: string[];
      supplier: string;
    }>
  ) => {
    setErrorMsg(null);
    const p = overrides?.prev ?? prevConfig;
    const c = overrides?.curr ?? currConfig;
    if (!p.sheet || !c.sheet) {
      setErrorMsg('Add both a Previous List and a Current List before running the audit.');
      return;
    }
    if (p.mapping.sku === -1 || p.mapping.cost === -1 || c.mapping.sku === -1 || c.mapping.cost === -1) {
      setErrorMsg('Map both SKU and Cost columns on each list before running the audit.');
      return;
    }
    const res = runAudit(
      p,
      c,
      overrides?.map ?? skuMap,
      overrides?.holds ?? priceHolds,
      {
        alertThresholdPct: Math.max(0, alertThresholdPct),
        bigJumpPct: Math.max(5, bigJumpPct),
        defaultCurrency: c.currency,
        fxRatePrevToCurr: fxRate,
        supplierName: overrides?.supplier ?? supplierName,
        includeDecreasesInNet,
        confirmedFuzzyIds: overrides?.confirmed ?? confirmedFuzzyIds,
        rejectedFuzzyIds: overrides?.rejected ?? rejectedFuzzyIds,
      }
    );
    setResult(res);
  };

  const handleLoadSyntheticDemo = () => {
    const prevSheet = parseSheet(SYNTHETIC_PREV_CSV, 'synthetic-old-list.csv');
    const currSheet = parseSheet(SYNTHETIC_CURR_CSV, 'synthetic-new-list.csv');
    const nextPrev: FileConfig = {
      ...prevConfig,
      sheet: prevSheet,
      mapping: autoMapColumns(prevSheet.headers),
      currency: 'USD',
      taxBasis: 'excl',
    };
    const nextCurr: FileConfig = {
      ...currConfig,
      sheet: currSheet,
      mapping: autoMapColumns(currSheet.headers),
      currency: 'USD',
      taxBasis: 'excl',
    };

    // Merge synthetic rules only if missing (non-destructive)
    const nextMap = [...skuMap];
    for (const s of SYNTHETIC_SKU_MAP) {
      if (!nextMap.some((m) => m.vendorSku === s.vendorSku)) nextMap.push(s);
    }
    const nextHolds = [...priceHolds];
    for (const h of SYNTHETIC_PRICE_HOLDS) {
      if (!nextHolds.some((x) => x.sku === h.sku)) nextHolds.push(h);
    }
    const nextRecipes = [...recipes];
    for (const rec of SYNTHETIC_RECIPES) {
      if (!nextRecipes.some((x) => x.name === rec.name)) nextRecipes.push(rec);
    }

    setPrevRaw(SYNTHETIC_PREV_CSV);
    setCurrRaw(SYNTHETIC_CURR_CSV);
    setPrevConfig(nextPrev);
    setCurrConfig(nextCurr);
    setSkuMap(nextMap);
    setPriceHolds(nextHolds);
    setRecipes(nextRecipes);
    setSupplierName('Synthetic Foods Co');
    setConfirmedFuzzyIds([]);
    setRejectedFuzzyIds([]);
    setDecisions({});
    setTab('audit');

    executeAudit({
      prev: nextPrev,
      curr: nextCurr,
      map: nextMap,
      holds: nextHolds,
      confirmed: [],
      rejected: [],
      supplier: 'Synthetic Foods Co',
    });
    showToast('Loaded synthetic test sheets + 3 sample dishes');
  };

  const handleBulkLockPrices = (rows: AuditRow[]) => {
    const validUntilDate = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
    const existing = new Set(priceHolds.map((h) => h.sku.trim().toUpperCase()));
    const added: PriceHoldEntry[] = [];

    for (const r of rows) {
      const skuKey = (r.internalSku || r.sku).trim();
      if (
        !skuKey ||
        existing.has(skuKey.toUpperCase()) ||
        r.currPackCost === null ||
        r.currPackCost <= 0 ||
        r.status === 'removed' ||
        r.status === 'needs_review' ||
        r.status === 'incompatible' ||
        r.decision === 'ignored'
      ) {
        continue;
      }
      existing.add(skuKey.toUpperCase());
      added.push({
        id: `bulk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        supplier: result?.supplierName || 'Supplier',
        sku: skuKey,
        agreedMaxPrice: r.currPackCost,
        currency: r.currency,
        unit: 'pack',
        validUntil: validUntilDate,
        notes: 'Bulk locked from audit (90 days)',
      });
    }

    if (added.length === 0) {
      showToast('All eligible SKUs already have price holds');
      return;
    }
    const nextHolds = [...added, ...priceHolds];
    setPriceHolds(nextHolds);
    showToast(`Bulk-locked ${added.length} SKUs for 90 days (Price Holds tab)`);
  };

  const handleConfirmFuzzy = (id: string) => {
    const next = [...confirmedFuzzyIds, id];
    setConfirmedFuzzyIds(next);
    executeAudit({ confirmed: next });
    showToast('Fuzzy match confirmed');
  };

  const handleRejectFuzzy = (id: string) => {
    const next = [...rejectedFuzzyIds, id];
    setRejectedFuzzyIds(next);
    executeAudit({ rejected: next });
    showToast('Row split into New + Removed');
  };

  const handleSaveSnapshot = () => {
    if (!result) return;
    const snap: SavedSnapshot = {
      id: `snap-${Date.now()}`,
      createdAt: result.createdAt,
      label: `${result.prevFileName} → ${result.currFileName}`,
      supplierName: result.supplierName,
      prevFileName: result.prevFileName,
      currFileName: result.currFileName,
      currency: result.currency,
      summary: result.summary,
      topChanges: result.rows
        .filter(
          (r) =>
            r.status === 'hold_violated' ||
            r.status === 'shrinkflation' ||
            r.status === 'increased' ||
            r.status === 'decreased'
        )
        .slice(0, 6)
        .map((r) => ({
          sku: r.sku,
          name: r.name,
          status: r.status,
          deltaUnitPct: r.deltaUnitPct,
          prevUnitCost: r.prevUnitCost,
          currUnitCost: r.currUnitCost,
          unitLabel: r.unitLabel,
        })),
    };
    setSnapshots((prev) => [snap, ...prev].slice(0, 50));
    showToast('Snapshot saved locally in this browser');
  };

  const handleClearAllLocal = () => {
    setSkuMap([]);
    setPriceHolds([]);
    setSnapshots([]);
    setRecipes([]);
    setResult(null);
    setPrevRaw('');
    setCurrRaw('');
    setPrevConfig(makeEmptyFileConfig('Previous'));
    setCurrConfig(makeEmptyFileConfig('Current'));
    setDecisions({});
    setConfirmedFuzzyIds([]);
    setRejectedFuzzyIds([]);
    localStorage.clear();
    showToast('All local browser data deleted');
  };

  return (
    <div className="app-shell">
      {/* Top Bar */}
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <img src="./favicon.svg" alt="" className="brand-mark" />
            <span>UnitWatch</span>
            <span className="meta-chip" style={{ fontSize: '0.7rem', padding: '1px 7px' }}>
              MIT Local MVP
            </span>
          </div>
          <div className="privacy-tag">
            <span className="privacy-dot" aria-hidden="true" />
            <ShieldCheck size={14} />
            100% browser-local · Zero uploads · Zero trackers
          </div>
        </div>
      </header>

      {/* Primary Navigation */}
      <nav className="nav-strip" aria-label="UnitWatch sections">
        <div className="nav-inner">
          <button
            type="button"
            className={`nav-tab ${tab === 'audit' ? 'active' : ''}`}
            onClick={() => setTab('audit')}
          >
            <GitCompare size={15} />
            Audit
          </button>
          <button
            type="button"
            className={`nav-tab ${tab === 'menu' ? 'active' : ''}`}
            onClick={() => setTab('menu')}
          >
            <Utensils size={15} />
            Menu Ripple
            <span className="nav-count">{recipes.length}</span>
          </button>
          <button
            type="button"
            className={`nav-tab ${tab === 'skumap' ? 'active' : ''}`}
            onClick={() => setTab('skumap')}
          >
            <Tag size={15} />
            SKU Map &amp; Units
            <span className="nav-count">{skuMap.length}</span>
          </button>
          <button
            type="button"
            className={`nav-tab ${tab === 'holds' ? 'active' : ''}`}
            onClick={() => setTab('holds')}
          >
            <Lock size={15} />
            Price Holds
            <span className="nav-count">{priceHolds.length}</span>
          </button>
          <button
            type="button"
            className={`nav-tab ${tab === 'history' ? 'active' : ''}`}
            onClick={() => setTab('history')}
          >
            <Clock size={15} />
            History
            <span className="nav-count">{snapshots.length}</span>
          </button>
          <button
            type="button"
            className={`nav-tab ${tab === 'tester' ? 'active' : ''}`}
            onClick={() => setTab('tester')}
          >
            <FlaskConical size={15} />
            Tester Kit
          </button>
        </div>
      </nav>

      {/* Main Content */}
      <main className="main-content">
        <div key={tab} className="tab-panel">
        {tab === 'audit' && (
          <>
            <div className="page-intro">
              <div>
                <h1>Catch hidden supplier price hikes before you order</h1>
                <p>
                  Compare an old and new CSV, TSV, or Excel paste right in your browser. Converts mixed pack sizes to unit cost, spots silent shrinkflation, guards barcodes, and exports a safe cost-only CSV.
                </p>
              </div>
              <div className="intro-actions">
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    triggerDownload(BLANK_CSV_TEMPLATE, 'unitwatch-blank-template.csv');
                    showToast('Blank CSV template downloaded');
                  }}
                >
                  <Download size={14} />
                  Blank Template
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setTab('tester')}
                >
                  <FlaskConical size={14} />
                  Tester Kit
                </button>
              </div>
            </div>

            {errorMsg && (
              <div className="notice red" style={{ marginBottom: 16 }}>
                <AlertCircle size={17} style={{ flexShrink: 0, marginTop: 1 }} />
                <div>{errorMsg}</div>
              </div>
            )}

            <div className="dual-grid">
              <FileInputCard
                stepNumber={1}
                title="Previous Price List"
                subtitle="Baseline sheet you last bought against"
                config={prevConfig}
                rawText={prevRaw}
                onRawTextChange={(text) => setPrevRaw(text)}
                onConfigChange={setPrevConfig}
                onClear={() => {
                  setPrevRaw('');
                  setPrevConfig(makeEmptyFileConfig('Previous'));
                  setResult(null);
                }}
                onError={(msg) => setErrorMsg(msg)}
              />

              <FileInputCard
                stepNumber={2}
                title="Current Price List"
                subtitle="New sheet from the same supplier"
                config={currConfig}
                rawText={currRaw}
                onRawTextChange={(text) => setCurrRaw(text)}
                onConfigChange={setCurrConfig}
                onClear={() => {
                  setCurrRaw('');
                  setCurrConfig(makeEmptyFileConfig('Current'));
                  setResult(null);
                }}
                onError={(msg) => setErrorMsg(msg)}
              />
            </div>

            {currencyDiffers && (
              <div className="fx-banner">
                <div>
                  <strong>Currency switch detected:</strong> Previous list is{' '}
                  <code>{prevConfig.currency}</code>, Current list is{' '}
                  <code>{currConfig.currency}</code>. Enter the exchange rate you were billed so FX moves aren’t misread as hikes.
                </div>
                <div className="fx-inline">
                  <span className="mono" style={{ fontSize: '0.8rem' }}>
                    1 {prevConfig.currency} =
                  </span>
                  <input
                    type="number"
                    className="input mono"
                    step="0.0001"
                    min="0.0001"
                    value={fxRate}
                    aria-label="Exchange rate from previous currency to current currency"
                    onChange={(e) => setFxRate(parseFloat(e.target.value) || 0)}
                  />
                  <span className="mono" style={{ fontSize: '0.8rem' }}>
                    {currConfig.currency}
                  </span>
                </div>
              </div>
            )}

            <section className="card run-bar" aria-label="Audit controls">
              <div className="run-controls">
                <div className="field wide">
                  <label htmlFor="supplier-name">Supplier Name (for report &amp; letter)</label>
                  <input
                    id="supplier-name"
                    type="text"
                    className="input"
                    placeholder="e.g. Valley Foods Wholesale"
                    value={supplierName}
                    onChange={(e) => setSupplierName(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="alert-pct">Alert Threshold %</label>
                  <input
                    id="alert-pct"
                    type="number"
                    step="0.5"
                    min="0"
                    className="input mono"
                    value={alertThresholdPct}
                    onChange={(e) => setAlertThresholdPct(parseFloat(e.target.value) || 0)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="big-jump-pct">Big-Jump Check %</label>
                  <input
                    id="big-jump-pct"
                    type="number"
                    step="5"
                    min="5"
                    className="input mono"
                    value={bigJumpPct}
                    onChange={(e) => setBigJumpPct(parseFloat(e.target.value) || 25)}
                  />
                </div>
                <label
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: '0.8rem',
                    color: 'var(--ink-secondary)',
                    paddingBottom: 7,
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={includeDecreasesInNet}
                    onChange={(e) => setIncludeDecreasesInNet(e.target.checked)}
                  />
                  Offset net with decreases
                </label>
              </div>

              <button
                id="run-audit-btn"
                type="button"
                className="btn btn-primary btn-lg"
                disabled={!canRun}
                onClick={() => executeAudit()}
              >
                <Play size={16} />
                Run Audit
              </button>
            </section>

            {result ? (
              <ResultsView
                result={result}
                recipes={recipes}
                decisions={decisions}
                onDecision={(rowId, d) =>
                  setDecisions((prev) => ({ ...prev, [rowId]: d }))
                }
                onConfirmFuzzy={handleConfirmFuzzy}
                onRejectFuzzy={handleRejectFuzzy}
                onBulkLockPrices={handleBulkLockPrices}
                onOpenRecipes={() => setTab('menu')}
                onSaveSnapshot={handleSaveSnapshot}
                onToast={showToast}
              />
            ) : (
              <section className="card">
                <div className="empty-state">
                  <GitCompare size={28} color="#0d7a6e" />
                  <h3>Ready for your first comparison</h3>
                  <p>
                    Paste or upload two price lists above to see every price increase, shrinkflation swap, broken price hold, barcode error, and margin impact. Nothing leaves your browser.
                  </p>
                  <button
                    type="button"
                    className="btn"
                    onClick={handleLoadSyntheticDemo}
                  >
                    <FlaskConical size={15} />
                    Try with Synthetic Test Sheets
                  </button>
                  <ShrinkflationShowcase />
                </div>
              </section>
            )}
          </>
        )}

        {tab === 'menu' && (
          <>
            <div className="page-intro">
              <div>
                <h1>Menu &amp; Recipe Margin Ripple</h1>
                <p>
                  Link your top 5–20 dishes to supplier SKUs. Every audit instantly updates plate costs, food-cost %, monthly profit hit, and the exact menu price tweak to stay profitable.
                </p>
              </div>
            </div>
            <MenuRippleTab
              recipes={recipes}
              auditResult={result}
              onChange={setRecipes}
              onLoadSyntheticDemo={handleLoadSyntheticDemo}
              onToast={showToast}
            />
          </>
        )}

        {tab === 'skumap' && (
          <>
            <div className="page-intro">
              <div>
                <h1>SKU Map &amp; Unit Converter</h1>
                <p>
                  Test any two pack sizes side by side or save permanent Vendor-SKU → Internal-SKU rules so renamed supplier codes never break your monthly audit.
                </p>
              </div>
            </div>
            <SkuMapTab skuMap={skuMap} onChange={setSkuMap} onToast={showToast} />
          </>
        )}

        {tab === 'holds' && (
          <>
            <div className="page-intro">
              <div>
                <h1>Price Holds &amp; Contract Locks</h1>
                <p>
                  Track agreed maximum prices and expiry dates. UnitWatch alerts you automatically whenever a new sheet breaks an active hold.
                </p>
              </div>
            </div>
            <PriceHoldsTab holds={priceHolds} onChange={setPriceHolds} onToast={showToast} />
          </>
        )}

        {tab === 'history' && (
          <>
            <div className="page-intro">
              <div>
                <h1>Saved History &amp; Backup</h1>
                <p>
                  Snapshots, recipes, SKU maps, and price holds live strictly in your browser. Export a JSON backup anytime or clear everything in one click.
                </p>
              </div>
            </div>
            <HistoryTab
              snapshots={snapshots}
              skuMap={skuMap}
              priceHolds={priceHolds}
              recipes={recipes}
              onDeleteSnapshot={(id) =>
                setSnapshots((prev) => prev.filter((s) => s.id !== id))
              }
              onImportBackup={(data) => {
                setSkuMap(data.skuMap);
                setPriceHolds(data.priceHolds);
                setSnapshots(data.snapshots);
                setRecipes(data.recipes);
              }}
              onClearAll={handleClearAllLocal}
              onToast={showToast}
            />
          </>
        )}

        {tab === 'tester' && (
          <>
            <div className="page-intro">
              <div>
                <h1>Step 2: Real-World Tester Kit</h1>
                <p>
                  Everything needed to safely gather anonymized messy spreadsheets from your first 5–50 testers and stress-test UnitWatch edge cases.
                </p>
              </div>
            </div>
            <TesterKitTab
              onLoadSyntheticDemo={handleLoadSyntheticDemo}
              onToast={showToast}
            />
          </>
        )}
        </div>
      </main>

      <footer className="app-footer">
        <div className="footer-inner">
          <div>
            <strong>UnitWatch</strong> — Open-source (MIT) local-first supplier price-creep &amp; shrinkflation auditor.
          </div>
          <div>
            Disclaimer: Calculations are informational only; verify before issuing payments or changing retail prices.
          </div>
        </div>
      </footer>

      {toastMsg && (
        <div className="toast" role="status" aria-live="polite">
          <CheckCircle2 size={15} color="#14b8a6" />
          {toastMsg}
        </div>
      )}
    </div>
  );
}

export default App;
