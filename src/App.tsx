import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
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
  Search,
  ShieldCheck,
  Store,
  Tag,
  Utensils,
  X,
} from 'lucide-react';
import { BentoDashboard } from './components/BentoDashboard';
import type { BentoFilterKey } from './components/BentoDashboard';
import { CommandPalette } from './components/CommandPalette';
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
  buildCreditClaimPack,
  computeRecipeImpacts,
  getFixOneThingInsight,
} from './engine/recipes';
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

const TAB_META: Record<TabKey, { crumb: string; title: string; subtitle: string }> = {
  audit: {
    crumb: 'Audit Overview',
    title: 'Audit Overview',
    subtitle: 'Browser-local supplier price audit, shrinkflation detection, and credit claims',
  },
  menu: {
    crumb: 'Menu Ripple',
    title: 'Menu Ripple',
    subtitle: 'Measure how ingredient hikes affect your top 5-20 dishes and products',
  },
  skumap: {
    crumb: 'SKU Map & Units',
    title: 'SKU Map & Units',
    subtitle: 'Compare pack sizes side by side and map renamed vendor codes',
  },
  holds: {
    crumb: 'Price Holds',
    title: 'Price Holds',
    subtitle: 'Track contracted maximum prices and upcoming lock expirations',
  },
  history: {
    crumb: 'History & Backup',
    title: 'History & Backup',
    subtitle: 'Manage local snapshots and export or restore your workspace JSON',
  },
  tester: {
    crumb: 'Tester Kit',
    title: 'Tester Kit',
    subtitle: 'Templates, anonymization rules, and synthetic edge-case spreadsheets',
  },
};

export function App() {
  const [tab, setTab] = useState<TabKey>('audit');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);

  const [skuMap, setSkuMap] = useState<SkuMappingEntry[]>(() => loadSkuMap());
  const [priceHolds, setPriceHolds] = useState<PriceHoldEntry[]>(() => loadPriceHolds());
  const [snapshots, setSnapshots] = useState<SavedSnapshot[]>(() => loadSnapshots());
  const [recipes, setRecipes] = useState<RecipeEntry[]>(() => loadRecipes());

  const [prevRaw, setPrevRaw] = useState('');
  const [currRaw, setCurrRaw] = useState('');
  const [prevConfig, setPrevConfig] = useState<FileConfig>(() => makeEmptyFileConfig('Previous'));
  const [currConfig, setCurrConfig] = useState<FileConfig>(() => makeEmptyFileConfig('Current'));

  const [supplierName, setSupplierName] = useState('');
  const [alertThresholdPct, setAlertThresholdPct] = useState(2);
  const [bigJumpPct, setBigJumpPct] = useState(25);
  const [fxRate, setFxRate] = useState(1);
  const [includeDecreasesInNet, setIncludeDecreasesInNet] = useState(true);

  const [result, setResult] = useState<AuditResult | null>(null);
  const [activeFilter, setActiveFilter] = useState<BentoFilterKey>('all');
  const [decisions, setDecisions] = useState<Record<string, ReviewDecision>>({});
  const [confirmedFuzzyIds, setConfirmedFuzzyIds] = useState<string[]>([]);
  const [rejectedFuzzyIds, setRejectedFuzzyIds] = useState<string[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [externalSearch, setExternalSearch] = useState('');
  const [externalModalRequest, setExternalModalRequest] = useState<number>(0);

  const recipeImpacts = useMemo(
    () => (result ? computeRecipeImpacts(result, recipes) : []),
    [result, recipes]
  );

  const insight = useMemo(
    () => (result ? getFixOneThingInsight(result, recipeImpacts) : null),
    [result, recipeImpacts]
  );

  const claimPack = useMemo(
    () => (result ? buildCreditClaimPack(result, decisions) : null),
    [result, decisions]
  );

  const scrollToImport = () => {
    const el = document.getElementById('import-lists');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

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

  // Global Raycast Cmd+K / Ctrl+K shortcut & Escape close for drawer
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      } else if (e.key === 'Escape' && sidebarOpen) {
        setSidebarOpen(false);
      }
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

  const [nowTs] = useState(() => Date.now());

  // Notion Calendar-style Hold Schedule summary
  const holdStats = useMemo(() => {
    let active = 0;
    let expiring = 0;
    for (const h of priceHolds) {
      const target = new Date(`${h.validUntil}T23:59:59`).getTime();
      if (Number.isNaN(target)) continue;
      const days = Math.ceil((target - nowTs) / (1000 * 60 * 60 * 24));
      if (days >= 0) {
        active++;
        if (days <= 30) expiring++;
      }
    }
    return { active, expiring };
  }, [priceHolds, nowTs]);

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
    setActiveFilter('all');
    setExternalSearch('');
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
    showToast('Loaded synthetic test sheets and 3 sample dishes');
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
    showToast('Row split into New and Removed');
  };

  const handleSaveSnapshot = () => {
    if (!result) return;
    const snap: SavedSnapshot = {
      id: `snap-${Date.now()}`,
      createdAt: result.createdAt,
      label: `${result.prevFileName} -> ${result.currFileName}`,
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
    setActiveFilter('all');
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

  const mobileTabs: Array<{ key: TabKey; label: string; icon: typeof GitCompare }> = [
    { key: 'audit', label: 'Audit', icon: GitCompare },
    { key: 'holds', label: 'Holds', icon: Lock },
    { key: 'skumap', label: 'SKUs', icon: Tag },
    { key: 'menu', label: 'Menu', icon: Utensils },
    { key: 'history', label: 'History', icon: Clock },
  ];

  return (
    <div className={`workspace-shell ${sidebarCollapsed ? 'collapsed' : ''}`}>
      {sidebarOpen && (
        <div
          className="sidebar-backdrop"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Linear-style Left Sidebar */}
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
          <>
            <div className="workspace-switcher">
              <Store size={14} className="ws-icon" />
              <span className="ws-name">
                {supplierName.trim() || 'Local Workspace'}
              </span>
            </div>

            {/* Raycast Command Trigger */}
            <button
              type="button"
              className="cmd-trigger"
              onClick={() => setPaletteOpen(true)}
              aria-label="Open command palette"
            >
              <Search size={14} />
              <span className="cmd-trigger-text">Search anything...</span>
              <kbd className="cmd-kbd">⌘K</kbd>
            </button>
          </>
        )}

        {sidebarCollapsed && (
          <button
            type="button"
            className="side-link"
            onClick={() => setPaletteOpen(true)}
            title="Search (Cmd+K)"
            aria-label="Search commands"
          >
            <Search size={16} />
          </button>
        )}

        <div className="sidebar-nav-groups">
          <div className="nav-group">
            {!sidebarCollapsed && <div className="nav-group-label">Audit</div>}
            {coreNav.map((item) => {
              const Icon = item.icon;
              const isActive = tab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  className={`side-link ${isActive ? 'active' : ''}`}
                  onClick={() => selectTab(item.key)}
                  title={item.label}
                >
                  <Icon size={16} strokeWidth={isActive ? 2.2 : 1.75} />
                  {!sidebarCollapsed && (
                    <>
                      <span className="side-link-text">{item.label}</span>
                      {typeof item.count === 'number' && (
                        <span className="side-badge mono">{item.count}</span>
                      )}
                      {isActive && <span className="side-active-dot" aria-hidden="true" />}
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
              const isActive = tab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  className={`side-link ${isActive ? 'active' : ''}`}
                  onClick={() => selectTab(item.key)}
                  title={item.label}
                >
                  <Icon size={16} strokeWidth={isActive ? 2.2 : 1.75} />
                  {!sidebarCollapsed && (
                    <>
                      <span className="side-link-text">{item.label}</span>
                      {typeof item.count === 'number' && (
                        <span className="side-badge mono">{item.count}</span>
                      )}
                      {isActive && <span className="side-active-dot" aria-hidden="true" />}
                    </>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {!sidebarCollapsed && (
          <div className="sidebar-footer-card">
            <div className="sf-top">
              <div className="sf-avatar">
                <ShieldCheck size={15} />
              </div>
              <div className="sf-info">
                <div className="sf-title">Local-First · MIT</div>
                <div className="sf-sub">Zero uploads · Zero trackers</div>
              </div>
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

      {/* Main Content */}
      <div className="workspace-main">
        {/* Vercel + Notion Calendar Clean Topbar */}
        <header className="ws-header">
          <div className="ws-header-left">
            <button
              type="button"
              className="sidebar-collapse-btn mobile-only"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
            >
              <Menu size={17} />
            </button>
            <div className="ws-heading-stack">
              <div className="ws-breadcrumb desktop-only">
                {tab === 'audit' ? 'Dashboard' : 'Workspace'} / <span>{meta.crumb}</span>
              </div>
              <h1 className="ws-title">{meta.title}</h1>
              <p className="ws-subtitle desktop-only">{meta.subtitle}</p>
            </div>
          </div>

          <div className="ws-header-right">
            {/* Notion Calendar-inspired Hold Schedule Timeline Strip */}
            <button
              type="button"
              className="schedule-strip desktop-only"
              onClick={() => selectTab('holds')}
              title="Open Price Hold schedule"
            >
              <Calendar size={13} className="sched-icon" />
              <span className="sched-label">Hold Schedule</span>
              <span className="sched-seg dark mono">
                {holdStats.active} Active
              </span>
              <span className="sched-sep" />
              <span className={`sched-seg mono ${holdStats.expiring > 0 ? 'blue' : 'muted'}`}>
                {holdStats.expiring} Expiring
              </span>
              <span className="sched-sep" />
              <span className="sched-seg muted mono">
                {snapshots.length} Saved
              </span>
            </button>

            <button
              type="button"
              className="sidebar-collapse-btn mobile-only"
              onClick={() => setPaletteOpen(true)}
              aria-label="Search commands"
            >
              <Search size={16} />
            </button>

            <div className="ws-header-actions">
              <button
                type="button"
                className="btn btn-sm desktop-only"
                onClick={() => {
                  triggerDownload(BLANK_CSV_TEMPLATE, 'unitwatch-blank-template.csv');
                  showToast('Blank CSV template downloaded');
                }}
              >
                <Download size={13} />
                Template
              </button>
              <button
                type="button"
                className="btn btn-blue btn-sm"
                onClick={handleLoadSyntheticDemo}
              >
                <FlaskConical size={13} />
                Try Sample
              </button>
            </div>
          </div>
        </header>

        {/* Compact Mobile Hold Schedule Status Bar */}
        <button
          type="button"
          className="mobile-status-bar mobile-only"
          onClick={() => selectTab('holds')}
        >
          <span className="msb-left">
            <Calendar size={13} />
            <span>Hold Schedule: <strong>{holdStats.active} Active</strong></span>
          </span>
          <span className="msb-right mono">
            {holdStats.expiring} expiring · {snapshots.length} saved
          </span>
        </button>

        <main className="ws-body">
          <div key={tab} className="tab-panel">
            {tab === 'audit' && (
              <>
                {errorMsg && (
                  <div className="notice" style={{ marginBottom: 16 }}>
                    <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
                    <div>{errorMsg}</div>
                  </div>
                )}

                {/* Always-visible 12-Column Bento Dashboard */}
                <BentoDashboard
                  result={result}
                  insight={insight}
                  claimPack={claimPack}
                  activeFilter={activeFilter}
                  onSelectFilter={setActiveFilter}
                  onOpenCreditMemo={() => setExternalModalRequest((n) => n + 1)}
                  onOpenRecipes={() => selectTab('menu')}
                  onTrySample={handleLoadSyntheticDemo}
                  onScrollToImport={scrollToImport}
                />

                {/* Full-width Blue-Bordered Notice Strip */}
                <div className="notice-strip" role="note">
                  <div>
                    <strong>Notice:</strong>{' '}
                    {result ? (
                      <>
                        Comparing <strong>{result.prevFileName}</strong> against{' '}
                        <strong>{result.currFileName}</strong> locally in this browser.{' '}
                        <span className="mono">{result.summary.holdViolated}</span> hold breach
                        {result.summary.holdViolated === 1 ? '' : 'es'} and{' '}
                        <span className="mono">{result.summary.shrinkflation}</span> shrinkflation item
                        {result.summary.shrinkflation === 1 ? '' : 's'} detected.
                      </>
                    ) : (
                      <>
                        Your spreadsheets stay 100% in this browser with zero uploads. Upload two
                        price lists below or click <strong>Try Sample</strong> to populate this dashboard.
                      </>
                    )}
                  </div>
                </div>

                {result && claimPack && (
                  <ResultsView
                    result={result}
                    claimPack={claimPack}
                    decisions={decisions}
                    activeFilter={activeFilter}
                    onSelectFilter={setActiveFilter}
                    externalSearch={externalSearch}
                    externalCreditRequest={externalModalRequest}
                    onDecision={(rowId, d) =>
                      setDecisions((prev) => ({ ...prev, [rowId]: d }))
                    }
                    onConfirmFuzzy={handleConfirmFuzzy}
                    onRejectFuzzy={handleRejectFuzzy}
                    onBulkLockPrices={handleBulkLockPrices}
                    onSaveSnapshot={handleSaveSnapshot}
                    onToast={showToast}
                  />
                )}

                {/* Import / Compare Cards */}
                <div id="import-lists" className="import-section" style={{ marginTop: result ? 20 : 0 }}>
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
                        <code className="mono">{prevConfig.currency}</code>, Current list is{' '}
                        <code className="mono">{currConfig.currency}</code>. Enter the exchange rate you were billed.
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
                        <label htmlFor="supplier-name">Supplier Name (report &amp; credit memo)</label>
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
                      <label className="checkbox-inline">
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
                      className="btn btn-dark btn-lg"
                      disabled={!canRun}
                      onClick={() => executeAudit()}
                    >
                      <Play size={15} />
                      Run Audit
                    </button>
                  </section>
                </div>

                {!result && (
                  <section className="card">
                    <div className="empty-state" style={{ paddingTop: 10 }}>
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

        <footer className="app-footer desktop-only">
          <div className="footer-inner">
            <span>
              <strong>UnitWatch</strong> — Open-source (MIT) browser-local supplier price audit.
            </span>
            <span>
              Calculations are informational only; verify before issuing payments or changing retail prices.
            </span>
          </div>
        </footer>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="mobile-bottom-nav mobile-only" aria-label="Mobile navigation">
        {mobileTabs.map((item) => {
          const Icon = item.icon;
          const isActive = tab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              className={`mb-tab ${isActive ? 'active' : ''}`}
              onClick={() => selectTab(item.key)}
            >
              <Icon size={17} strokeWidth={isActive ? 2.2 : 1.75} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Raycast-style Command Palette */}
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        auditResult={result}
        canRunAudit={canRun}
        onNavigate={selectTab}
        onTrySample={handleLoadSyntheticDemo}
        onRunAudit={() => {
          selectTab('audit');
          executeAudit();
        }}
        onOpenCreditMemo={() => {
          selectTab('audit');
          setExternalModalRequest((n) => n + 1);
        }}
        onExportBackup={handleQuickBackup}
        onSearchSku={(sku) => {
          selectTab('audit');
          setActiveFilter('all');
          setExternalSearch(sku);
        }}
      />

      {toastMsg && (
        <div className="toast" role="status" aria-live="polite">
          <CheckCircle2 size={14} />
          {toastMsg}
        </div>
      )}
    </div>
  );
}

export default App;
