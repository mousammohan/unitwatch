import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  FlaskConical,
  GitCompare,
  Lock,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Play,
  ShieldCheck,
  Store,
  Tag,
  Utensils,
  X,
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
  createWorkspaceBackup,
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

const TAB_META: Record<TabKey, { title: string; subtitle: string }> = {
  audit: {
    title: 'Price Audit Overview',
    subtitle: 'Compare old vs new supplier lists privately in your browser',
  },
  menu: {
    title: 'Menu & Recipe Ripple',
    subtitle: 'Track how ingredient hikes hit your top 5–20 dishes',
  },
  skumap: {
    title: 'SKU Map & Units',
    subtitle: 'Test pack sizes side by side & map renamed vendor codes',
  },
  holds: {
    title: 'Price Holds & Locks',
    subtitle: 'Protect agreed rates and get alerted before holds expire',
  },
  history: {
    title: 'History & Backup',
    subtitle: 'Saved snapshots & full JSON export stored only on your device',
  },
  tester: {
    title: 'Step 2 Tester Kit',
    subtitle: 'Templates, anonymization guide & synthetic test sheets',
  },
};

export function App() {
  const [tab, setTab] = useState<TabKey>('audit');
  const [sidebarOpen, setSidebarOpen] = useState(false); // mobile drawer
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false); // desktop compact rail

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

  const showToast = (msg: string) => setToastMsg(msg);

  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToastMsg(null), 2800);
    return () => clearTimeout(t);
  }, [toastMsg]);

  useEffect(() => {
    if (!sidebarOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSidebarOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sidebarOpen]);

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

  const selectTab = (next: TabKey) => {
    setTab(next);
    setSidebarOpen(false);
  };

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
    setSidebarOpen(false);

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
    setPriceHolds([...added, ...priceHolds]);
    showToast(`Bulk-locked ${added.length} SKUs for 90 days`);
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
    showToast('Snapshot saved locally');
  };

  const handleQuickBackup = () => {
    const backup = createWorkspaceBackup(skuMap, priceHolds, snapshots, recipes);
    triggerDownload(
      JSON.stringify(backup, null, 2),
      `unitwatch-backup-${new Date().toISOString().slice(0, 10)}.json`,
      'application/json'
    );
    showToast('Workspace JSON backup downloaded');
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

  const meta = TAB_META[tab];
  const coreNav: Array<{ key: TabKey; label: string; icon: typeof GitCompare; count?: number }> = [
    { key: 'audit', label: 'Audit Overview', icon: GitCompare },
    { key: 'menu', label: 'Menu Ripple', icon: Utensils, count: recipes.length },
    { key: 'skumap', label: 'SKU Map & Units', icon: Tag, count: skuMap.length },
    { key: 'holds', label: 'Price Holds', icon: Lock, count: priceHolds.length },
  ];
  const toolsNav: Array<{ key: TabKey; label: string; icon: typeof Clock; count?: number }> = [
    { key: 'history', label: 'History & Backup', icon: Clock, count: snapshots.length },
    { key: 'tester', label: 'Tester Kit', icon: FlaskConical },
  ];

  return (
    <div className={`workspace-shell ${sidebarCollapsed ? 'collapsed' : ''}`}>
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="sidebar-backdrop"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Merivo-style Left Sidebar */}
      <aside
        className={`sidebar ${sidebarOpen ? 'open' : ''}`}
        aria-label="UnitWatch navigation"
      >
        <div className="sidebar-brand-row">
          <button
            type="button"
            className="brand-btn"
            onClick={() => selectTab('audit')}
          >
            <img src="./favicon.svg" alt="" className="brand-mark" />
            {!sidebarCollapsed && <span className="brand-name">UnitWatch</span>}
          </button>
          <button
            type="button"
            className="sidebar-collapse-btn desktop-only"
            onClick={() => setSidebarCollapsed((v) => !v)}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {sidebarCollapsed ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
          </button>
          <button
            type="button"
            className="sidebar-collapse-btn mobile-only"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation"
          >
            <X size={16} />
          </button>
        </div>

        {!sidebarCollapsed && (
          <div className="workspace-switcher">
            <Store size={15} className="ws-icon" />
            <span className="ws-name">
              {supplierName.trim() || 'Local Workspace'}
            </span>
          </div>
        )}

        <div className="sidebar-nav-groups">
          <div className="nav-group">
            {!sidebarCollapsed && <div className="nav-group-label">Audit</div>}
            {coreNav.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.key}
                  type="button"
                  className={`side-link ${tab === item.key ? 'active' : ''}`}
                  onClick={() => selectTab(item.key)}
                  title={item.label}
                >
                  <Icon size={17} strokeWidth={tab === item.key ? 2.2 : 1.8} />
                  {!sidebarCollapsed && (
                    <>
                      <span className="side-link-text">{item.label}</span>
                      {typeof item.count === 'number' && (
                        <span className="side-badge">{item.count}</span>
                      )}
                    </>
                  )}
                </button>
              );
            })}
          </div>

          <div className="nav-group">
            {!sidebarCollapsed && <div className="nav-group-label">Workspace</div>}
            {toolsNav.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.key}
                  type="button"
                  className={`side-link ${tab === item.key ? 'active' : ''}`}
                  onClick={() => selectTab(item.key)}
                  title={item.label}
                >
                  <Icon size={17} strokeWidth={tab === item.key ? 2.2 : 1.8} />
                  {!sidebarCollapsed && (
                    <>
                      <span className="side-link-text">{item.label}</span>
                      {typeof item.count === 'number' && (
                        <span className="side-badge">{item.count}</span>
                      )}
                    </>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Bottom Local-First Status Card (Merivo style) */}
        {!sidebarCollapsed && (
          <div className="sidebar-footer-card">
            <div className="sf-top">
              <div className="sf-avatar">
                <ShieldCheck size={16} />
              </div>
              <div className="sf-info">
                <div className="sf-title">Local-First Mode</div>
                <div className="sf-sub">MIT Free · Zero uploads</div>
              </div>
              <span className="privacy-dot" aria-hidden="true" />
            </div>
            <button
              type="button"
              className="sf-action"
              onClick={handleQuickBackup}
            >
              <Download size={13} />
              Export JSON Backup
            </button>
          </div>
        )}
      </aside>

      {/* Main Content Area */}
      <div className="workspace-main">
        {/* Clean CoreFlow/Merivo Top Header */}
        <header className="ws-header">
          <div className="ws-header-left">
            <button
              type="button"
              className="sidebar-collapse-btn mobile-only"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
            >
              <Menu size={18} />
            </button>
            <div>
              <h1 className="ws-title">{meta.title}</h1>
              <p className="ws-subtitle">{meta.subtitle}</p>
            </div>
          </div>

          <div className="ws-header-right">
            <div className="header-pill-nav desktop-only" role="tablist" aria-label="Quick views">
              {(['audit', 'menu', 'holds', 'history'] as TabKey[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  role="tab"
                  aria-selected={tab === k}
                  className={`hp-pill ${tab === k ? 'active' : ''}`}
                  onClick={() => selectTab(k)}
                >
                  {k === 'audit' ? 'Overview' : k === 'menu' ? 'Menu' : k === 'holds' ? 'Holds' : 'History'}
                </button>
              ))}
            </div>

            {tab === 'audit' && (
              <div className="ws-header-actions">
                <button
                  type="button"
                  className="btn btn-sm pill-shape"
                  onClick={() => {
                    triggerDownload(BLANK_CSV_TEMPLATE, 'unitwatch-blank-template.csv');
                    showToast('Blank CSV template downloaded');
                  }}
                >
                  <Download size={14} />
                  Template
                </button>
                <button
                  type="button"
                  className="btn btn-dark btn-sm pill-shape"
                  onClick={handleLoadSyntheticDemo}
                >
                  <FlaskConical size={14} />
                  Try Sample
                </button>
              </div>
            )}
          </div>
        </header>

        <main className="ws-body">
          <div key={tab} className="tab-panel">
            {tab === 'audit' && (
              <>
                {errorMsg && (
                  <div className="notice red" style={{ marginBottom: 16 }}>
                    <AlertCircle size={17} style={{ flexShrink: 0, marginTop: 1 }} />
                    <div>{errorMsg}</div>
                  </div>
                )}

                {result && (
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
                    onOpenRecipes={() => selectTab('menu')}
                    onSaveSnapshot={handleSaveSnapshot}
                    onToast={showToast}
                  />
                )}

                {/* Import / Compare Workspace Cards */}
                <div className="import-section" style={{ marginTop: result ? 22 : 0 }}>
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
                        <code>{currConfig.currency}</code>. Enter the exchange rate you were billed.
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
                        <label htmlFor="supplier-name">Supplier Name (for report &amp; credit memo)</label>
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
                      className="btn btn-dark btn-lg pill-shape"
                      disabled={!canRun}
                      onClick={() => executeAudit()}
                    >
                      <Play size={16} />
                      Run Audit
                    </button>
                  </section>
                </div>

                {!result && (
                  <section className="card">
                    <div className="empty-state">
                      <GitCompare size={28} color="#3d7a47" />
                      <h3>Ready for your first comparison</h3>
                      <p>
                        Paste or upload two price lists above to unlock the live Bento dashboard, health score matrix, Menu Ripple, and Vendor Credit Memo. Zero uploads, zero fake data.
                      </p>
                      <button
                        type="button"
                        className="btn btn-dark pill-shape"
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
              <MenuRippleTab
                recipes={recipes}
                auditResult={result}
                onChange={setRecipes}
                onLoadSyntheticDemo={handleLoadSyntheticDemo}
                onToast={showToast}
              />
            )}

            {tab === 'skumap' && (
              <SkuMapTab skuMap={skuMap} onChange={setSkuMap} onToast={showToast} />
            )}

            {tab === 'holds' && (
              <PriceHoldsTab holds={priceHolds} onChange={setPriceHolds} onToast={showToast} />
            )}

            {tab === 'history' && (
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
            )}

            {tab === 'tester' && (
              <TesterKitTab
                onLoadSyntheticDemo={handleLoadSyntheticDemo}
                onToast={showToast}
              />
            )}
          </div>
        </main>

        <footer className="app-footer">
          <div className="footer-inner">
            <span>
              <strong>UnitWatch</strong> — Open-source (MIT) local-first supplier price-creep &amp; shrinkflation dashboard.
            </span>
            <span>
              Calculations are informational only; verify before issuing payments or changing retail prices.
            </span>
          </div>
        </footer>
      </div>

      {toastMsg && (
        <div className="toast" role="status" aria-live="polite">
          <CheckCircle2 size={15} color="#4ade80" />
          {toastMsg}
        </div>
      )}
    </div>
  );
}

export default App;
