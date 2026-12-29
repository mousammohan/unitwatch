import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  Check,
  Copy,
  Download,
  EyeOff,
  FileText,
  Flag,
  LayoutGrid,
  List,
  Lock,
  Mail,
  MessageSquare,
  Printer,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  buildCustomerPriceNotice,
  buildSupplierDisputeMessage,
  exportFullAuditCsv,
  exportSafeCostOnlyCsv,
  formatMoney,
  triggerDownload,
} from '../engine/export';
import type {
  AuditResult,
  AuditRow,
  AuditStatus,
  CreditClaimPack,
  ReviewDecision,
} from '../engine/types';
import type { BentoFilterKey } from './BentoDashboard';

interface ResultsViewProps {
  result: AuditResult;
  claimPack: CreditClaimPack;
  decisions: Record<string, ReviewDecision>;
  activeFilter: BentoFilterKey;
  onSelectFilter: (key: BentoFilterKey) => void;
  externalSearch?: string;
  externalCreditRequest?: number;
  onDecision: (rowId: string, decision: ReviewDecision) => void;
  onConfirmFuzzy: (fuzzyId: string) => void;
  onRejectFuzzy: (fuzzyId: string) => void;
  onBulkLockPrices: (rows: AuditRow[]) => void;
  onSaveSnapshot: () => void;
  onToast: (msg: string) => void;
}

const STATUS_LABELS: Record<AuditStatus, string> = {
  hold_violated: 'Hold Breached',
  shrinkflation: 'Shrinkflation',
  increased: 'Increased',
  needs_review: 'Needs Review',
  data_warning: 'Data Warning',
  incompatible: 'Incompatible',
  new: 'New Item',
  removed: 'Removed',
  decreased: 'Decreased',
  unchanged: 'Unchanged',
};

export function ResultsView({
  result,
  claimPack,
  decisions,
  activeFilter: filter,
  onSelectFilter: setFilter,
  externalSearch = '',
  externalCreditRequest = 0,
  onDecision,
  onConfirmFuzzy,
  onRejectFuzzy,
  onBulkLockPrices,
  onSaveSnapshot,
  onToast,
}: ResultsViewProps) {
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [localQuery, setLocalQuery] = useState('');
  const [lastExtSearch, setLastExtSearch] = useState('');
  const [modalMode, setModalMode] = useState<'dispute' | 'customer' | 'credit' | null>(null);
  const [lastExtCredit, setLastExtCredit] = useState(0);

  // Sync external Raycast Command Palette triggers without effects
  if (externalSearch !== lastExtSearch) {
    setLastExtSearch(externalSearch);
    if (externalSearch) {
      setLocalQuery(externalSearch);
    }
  }
  if (externalCreditRequest !== lastExtCredit) {
    setLastExtCredit(externalCreditRequest);
    if (externalCreditRequest > 0) {
      setModalMode('credit');
    }
  }
  const query = localQuery;
  const setQuery = setLocalQuery;

  const enrichedRows = useMemo(
    () => result.rows.map((r) => ({ ...r, decision: decisions[r.id] ?? r.decision })),
    [result.rows, decisions]
  );

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return enrichedRows.filter((r) => {
      if (filter === 'alerts') {
        if (
          r.status !== 'hold_violated' &&
          r.status !== 'shrinkflation' &&
          r.status !== 'increased' &&
          r.status !== 'needs_review' &&
          r.status !== 'data_warning' &&
          r.status !== 'incompatible' &&
          r.warnings.length === 0
        ) {
          return false;
        }
      } else if (filter === 'warnings') {
        if (r.status !== 'data_warning' && r.status !== 'incompatible' && r.warnings.length === 0) {
          return false;
        }
      } else if (filter !== 'all' && r.status !== filter) {
        return false;
      }

      if (!q) return true;
      return (
        r.sku.toLowerCase().includes(q) ||
        r.internalSku.toLowerCase().includes(q) ||
        r.name.toLowerCase().includes(q) ||
        r.vendorSkuCurr.toLowerCase().includes(q) ||
        r.barcodeCurr.toLowerCase().includes(q) ||
        r.flags.some((f) => f.toLowerCase().includes(q)) ||
        r.warnings.some((w) => w.toLowerCase().includes(q))
      );
    });
  }, [enrichedRows, filter, query]);

  const { summary } = result;
  const alertsTotal =
    summary.holdViolated +
    summary.shrinkflation +
    summary.increased +
    summary.needsReview +
    summary.dataWarnings +
    summary.incompatible;

  const modalText =
    modalMode === 'dispute'
      ? buildSupplierDisputeMessage(result, enrichedRows)
      : modalMode === 'customer'
        ? buildCustomerPriceNotice(result, enrichedRows)
        : modalMode === 'credit'
          ? claimPack.memoText
          : '';

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onToast(`${label} copied to clipboard`);
    } catch {
      onToast('Copy failed — select text manually');
    }
  };

  const renderDelta = (r: AuditRow) => {
    if (r.deltaUnitPct === null) return <span className="price-sub">—</span>;
    const sign = r.deltaUnitPct > 0 ? '+' : '';
    const cls = r.deltaUnitPct > 0 ? 'delta-up' : r.deltaUnitPct < 0 ? 'delta-down' : '';
    const barPct = Math.min(100, Math.max(4, Math.abs(r.deltaUnitPct) * 2.5));
    const barTone =
      r.status === 'hold_violated'
        ? 'dark'
        : r.deltaUnitPct > 0
          ? 'blue'
          : 'muted';
    return (
      <div className="price-cell delta-cell">
        <div className={`price-main ${cls}`}>
          {sign}
          {r.deltaUnitPct}%
        </div>
        {r.deltaUnitPct !== 0 && (
          <div className="delta-track" aria-hidden="true">
            <span
              className={`delta-bar ${barTone}`}
              style={{ width: `${barPct}%` }}
            />
          </div>
        )}
        {r.deltaUnitAbs !== null && (
          <div className="price-sub">
            {r.deltaUnitAbs > 0 ? '+' : ''}
            {formatMoney(r.deltaUnitAbs, r.currency, 3)}
          </div>
        )}
      </div>
    );
  };

  const filterChips: Array<{ key: BentoFilterKey; label: string; count: number }> = [
    { key: 'all', label: 'All', count: summary.totalRows },
    { key: 'alerts', label: 'Action Needed', count: alertsTotal },
    { key: 'hold_violated', label: 'Hold Breached', count: summary.holdViolated },
    { key: 'shrinkflation', label: 'Shrinkflation', count: summary.shrinkflation },
    { key: 'increased', label: 'Increased', count: summary.increased },
    { key: 'needs_review', label: 'Needs Review', count: summary.needsReview },
    { key: 'warnings', label: 'Data Warnings', count: summary.dataWarnings + summary.incompatible },
    { key: 'decreased', label: 'Decreased', count: summary.decreased },
    { key: 'new', label: 'New', count: summary.added },
    { key: 'removed', label: 'Removed', count: summary.removed },
    { key: 'unchanged', label: 'Unchanged', count: summary.unchanged },
  ];

  return (
    <div id="audit-results">
      {/* Results Surface */}
      <section className="card">
        <div className="results-toolbar">
          <div className="toolbar-row">
            <div className="toolbar-left">
              <h2 className="section-heading">Audit Breakdown</h2>
              <div className="search-wrap">
                <Search size={15} />
                <input
                  type="search"
                  className="input"
                  placeholder="Search SKU, item, barcode..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  aria-label="Search audit results"
                />
              </div>
              <div className="view-toggle" role="group" aria-label="Switch result layout">
                <button
                  type="button"
                  className={`view-btn ${viewMode === 'table' ? 'active' : ''}`}
                  onClick={() => setViewMode('table')}
                  title="Table view"
                  aria-label="Table view"
                >
                  <List size={15} />
                </button>
                <button
                  type="button"
                  className={`view-btn ${viewMode === 'cards' ? 'active' : ''}`}
                  onClick={() => setViewMode('cards')}
                  title="Cards view"
                  aria-label="Cards view"
                >
                  <LayoutGrid size={15} />
                </button>
              </div>
            </div>

            <div className="export-actions">
              <button
                type="button"
                className="btn btn-sm"
                title="Create 90-day price holds for all valid rows in one click"
                onClick={() => onBulkLockPrices(enrichedRows)}
              >
                <Lock size={14} />
                Bulk Lock
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setModalMode('credit')}
              >
                <FileText size={14} />
                Credit Memo
                {claimPack.totalClaim > 0 ? ` (${formatMoney(claimPack.totalClaim, result.currency, 0)})` : ''}
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setModalMode('dispute')}
              >
                <MessageSquare size={14} />
                Dispute
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setModalMode('customer')}
              >
                <Mail size={14} />
                Notice
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={onSaveSnapshot}
              >
                <BookmarkPlus size={14} />
                Save
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  const csv = exportFullAuditCsv(result, filteredRows);
                  triggerDownload(csv, `unitwatch-audit-${result.supplierName.toLowerCase().replace(/\W+/g, '-')}.csv`);
                  onToast('Full audit CSV exported (formula-safe)');
                }}
              >
                <Download size={14} />
                Audit CSV
              </button>
              <button
                type="button"
                className="btn btn-dark btn-sm"
                onClick={() => {
                  const csv = exportSafeCostOnlyCsv(result, enrichedRows);
                  triggerDownload(csv, `unitwatch-cost-only-${result.supplierName.toLowerCase().replace(/\W+/g, '-')}.csv`);
                  onToast('Safe cost-only CSV exported (no stock/retail columns)');
                }}
              >
                <ShieldCheck size={14} />
                Cost-Only CSV
              </button>
            </div>
          </div>

          <div className="filter-pills" role="tablist" aria-label="Filter results by status">
            {filterChips
              .filter((c) => c.key === 'all' || c.key === 'alerts' || c.count > 0 || filter === c.key)
              .map((c) => (
                <button
                  key={c.key}
                  type="button"
                  role="tab"
                  aria-selected={filter === c.key}
                  className={`pill ${filter === c.key ? 'active' : ''}`}
                  onClick={() => setFilter(c.key)}
                >
                  {c.label}
                  <span style={{ opacity: 0.7 }}>{c.count}</span>
                </button>
              ))}
          </div>
        </div>

        {viewMode === 'table' ? (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Item &amp; SKU</th>
                  <th>Status</th>
                  <th>Pack Change</th>
                  <th>Unit Cost (Prev → Curr)</th>
                  <th>Unit Δ</th>
                  <th>Margin / Impact</th>
                  <th>Decision</th>
                </tr>
              </thead>
              <tbody>
                {filteredRows.length === 0 ? (
                  <tr>
                    <td colSpan={7}>
                      <div className="empty-state">
                        <p>No rows match your current filter or search.</p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredRows.map((r, idx) => (
                    <tr
                      key={r.id}
                      className={`row-anim ${r.decision === 'ignored' ? 'row-ignored' : ''}`}
                      style={{ animationDelay: `${Math.min(idx, 16) * 24}ms` }}
                    >
                      <td>
                        <div className="item-name">{r.name}</div>
                        <div className="item-sku">
                          {r.sku}
                          {r.barcodeCurr && ` · UPC ${r.barcodeCurr}`}
                        </div>
                        {(r.flags.length > 0 || r.warnings.length > 0) && (
                          <div className="tag-row">
                            {r.warnings.map((w, i) => (
                              <span key={`w-${i}`} className="mini-tag warn">
                                <AlertTriangle size={10} style={{ verticalAlign: -1, marginRight: 3 }} />
                                {w}
                              </span>
                            ))}
                            {r.flags.map((f, i) => {
                              const cls = f.includes('breached')
                                ? 'danger'
                                : f.includes('shrank') || f.includes('Big jump')
                                  ? 'orange'
                                  : f.includes('Mapped') || f.includes('grew')
                                    ? 'teal'
                                    : '';
                              return (
                                <span key={`f-${i}`} className={`mini-tag ${cls}`}>
                                  {f}
                                </span>
                              );
                            })}
                          </div>
                        )}
                      </td>

                      <td>
                        <span className={`status-badge status-${r.status}`}>
                          {STATUS_LABELS[r.status]}
                        </span>
                        {r.status === 'needs_review' && (
                          <div style={{ display: 'flex', gap: 5, marginTop: 6 }}>
                            <button
                              type="button"
                              className="btn btn-sm"
                              style={{ padding: '2px 7px', fontSize: '0.72rem' }}
                              onClick={() => onConfirmFuzzy(r.id)}
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm"
                              style={{ padding: '2px 7px', fontSize: '0.72rem' }}
                              onClick={() => onRejectFuzzy(r.id)}
                            >
                              Split
                            </button>
                          </div>
                        )}
                      </td>

                      <td>
                        {r.packPrevRaw && r.packCurrRaw ? (
                          <div>
                            <div className="price-sub">{r.packPrevRaw}</div>
                            <div style={{ fontWeight: 600, fontSize: '0.82rem' }}>→ {r.packCurrRaw}</div>
                          </div>
                        ) : (
                          <span className="price-sub">{r.packCurrRaw || r.packPrevRaw || '—'}</span>
                        )}
                      </td>

                      <td className="price-cell">
                        <div className="price-sub">
                          {formatMoney(r.prevUnitCost, r.currency, 3)} →
                        </div>
                        <div className="price-main">
                          {formatMoney(r.currUnitCost, r.currency, 3)}{' '}
                          <span style={{ fontWeight: 400, color: 'var(--ink-muted)', fontSize: '0.72rem' }}>
                            {r.unitLabel}
                          </span>
                        </div>
                        <div className="price-sub">
                          Pack: {formatMoney(r.prevPackCost, r.currency, 2)} → {formatMoney(r.currPackCost, r.currency, 2)}
                        </div>
                      </td>

                      <td>{renderDelta(r)}</td>

                      <td className="price-cell">
                        {r.newMarginPct !== null ? (
                          <>
                            <div className="price-main">
                              {r.newMarginPct}% GM
                              {r.marginDropPts !== null && r.marginDropPts !== 0 && (
                                <span
                                  className={r.marginDropPts < 0 ? 'delta-up' : 'delta-down'}
                                  style={{ fontSize: '0.75rem', marginLeft: 5 }}
                                >
                                  ({r.marginDropPts > 0 ? '+' : ''}
                                  {r.marginDropPts} pts)
                                </span>
                              )}
                            </div>
                            {r.targetSellingPrice !== null && (
                              <div className="price-sub">
                                Keep GM: {formatMoney(r.targetSellingPrice, r.currency, 2)}
                              </div>
                            )}
                          </>
                        ) : (
                          <span className="price-sub">No sell price</span>
                        )}
                        {r.monthlyImpact !== null && r.monthlyImpact !== 0 && (
                          <div className="price-sub">
                            {r.hasExplicitQty ? 'Mo: ' : '1x: '}
                            {r.monthlyImpact > 0 ? '+' : ''}
                            {formatMoney(r.monthlyImpact, r.currency, 2)}
                          </div>
                        )}
                      </td>

                      <td>
                        <div className="decision-group" role="group" aria-label={`Decision for ${r.sku}`}>
                          <button
                            type="button"
                            className={`icon-btn ${r.decision === 'approved' ? 'active-approve' : ''}`}
                            title="Approve for cost-only export"
                            aria-label={`Approve ${r.sku}`}
                            onClick={() =>
                              onDecision(r.id, r.decision === 'approved' ? 'pending' : 'approved')
                            }
                          >
                            <Check size={14} />
                          </button>
                          <button
                            type="button"
                            className={`icon-btn ${r.decision === 'flagged' ? 'active-flag' : ''}`}
                            title="Flag for supplier dispute"
                            aria-label={`Flag ${r.sku}`}
                            onClick={() =>
                              onDecision(r.id, r.decision === 'flagged' ? 'pending' : 'flagged')
                            }
                          >
                            <Flag size={13} />
                          </button>
                          <button
                            type="button"
                            className={`icon-btn ${r.decision === 'ignored' ? 'active-ignore' : ''}`}
                            title="Ignore row"
                            aria-label={`Ignore ${r.sku}`}
                            onClick={() =>
                              onDecision(r.id, r.decision === 'ignored' ? 'pending' : 'ignored')
                            }
                          >
                            <EyeOff size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : (
          /* CoreFlow-style Clean Rounded Cards View */
          <div className="audit-cards-grid">
            {filteredRows.length === 0 ? (
              <div className="empty-state" style={{ gridColumn: '1 / -1' }}>
                <p>No rows match your current filter or search.</p>
              </div>
            ) : (
              filteredRows.map((r, idx) => (
                <article
                  key={r.id}
                  className={`alert-item-card row-anim ${r.decision === 'ignored' ? 'row-ignored' : ''}`}
                  style={{ animationDelay: `${Math.min(idx, 12) * 24}ms` }}
                >
                  <div className="alert-card-top">
                    <span className={`status-badge status-${r.status}`}>
                      {STATUS_LABELS[r.status]}
                    </span>
                    <div className="decision-group">
                      <button
                        type="button"
                        className={`icon-btn ${r.decision === 'approved' ? 'active-approve' : ''}`}
                        aria-label={`Approve ${r.sku}`}
                        onClick={() =>
                          onDecision(r.id, r.decision === 'approved' ? 'pending' : 'approved')
                        }
                      >
                        <Check size={13} />
                      </button>
                      <button
                        type="button"
                        className={`icon-btn ${r.decision === 'flagged' ? 'active-flag' : ''}`}
                        aria-label={`Flag ${r.sku}`}
                        onClick={() =>
                          onDecision(r.id, r.decision === 'flagged' ? 'pending' : 'flagged')
                        }
                      >
                        <Flag size={12} />
                      </button>
                      <button
                        type="button"
                        className={`icon-btn ${r.decision === 'ignored' ? 'active-ignore' : ''}`}
                        aria-label={`Ignore ${r.sku}`}
                        onClick={() =>
                          onDecision(r.id, r.decision === 'ignored' ? 'pending' : 'ignored')
                        }
                      >
                        <EyeOff size={12} />
                      </button>
                    </div>
                  </div>

                  <h3 className="alert-card-title">{r.name}</h3>
                  <div className="item-sku">
                    {r.sku}
                    {r.packPrevRaw && r.packCurrRaw ? ` · ${r.packPrevRaw} → ${r.packCurrRaw}` : ''}
                  </div>

                  {(r.flags.length > 0 || r.warnings.length > 0) && (
                    <div className="tag-row">
                      {r.warnings.map((w, i) => (
                        <span key={`w-${i}`} className="mini-tag warn">
                          <AlertTriangle size={10} style={{ verticalAlign: -1, marginRight: 3 }} />
                          {w}
                        </span>
                      ))}
                      {r.flags.slice(0, 2).map((f, i) => (
                        <span key={`f-${i}`} className={`mini-tag ${f.includes('breached') ? 'danger' : f.includes('shrank') ? 'orange' : ''}`}>
                          {f}
                        </span>
                      ))}
                    </div>
                  )}

                  {r.status === 'needs_review' && (
                    <div style={{ display: 'flex', gap: 6, marginTop: 10 }}>
                      <button type="button" className="btn btn-sm" onClick={() => onConfirmFuzzy(r.id)}>
                        Confirm Match
                      </button>
                      <button type="button" className="btn btn-sm" onClick={() => onRejectFuzzy(r.id)}>
                        Split
                      </button>
                    </div>
                  )}

                  <div className="alert-card-foot">
                    <div>
                      <div className="price-main">
                        {formatMoney(r.currUnitCost, r.currency, 3)}{' '}
                        <span style={{ fontWeight: 400, fontSize: '0.72rem', color: 'var(--ink-muted)' }}>
                          {r.unitLabel}
                        </span>
                      </div>
                      <div className="price-sub">
                        was {formatMoney(r.prevUnitCost, r.currency, 3)}
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      {r.deltaUnitPct !== null ? (
                        <div className={`price-main ${r.deltaUnitPct > 0 ? 'delta-up' : r.deltaUnitPct < 0 ? 'delta-down' : ''}`}>
                          {r.deltaUnitPct > 0 ? '+' : ''}
                          {r.deltaUnitPct}%
                        </div>
                      ) : (
                        <span className="price-sub">—</span>
                      )}
                      {r.monthlyImpact !== null && r.monthlyImpact !== 0 && (
                        <div className="price-sub">
                          {r.monthlyImpact > 0 ? '+' : ''}
                          {formatMoney(r.monthlyImpact, r.currency, 0)}/mo
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              ))
            )}
          </div>
        )}
        <div className="table-footer">
          <span className="mono">
            Showing <strong>{filteredRows.length}</strong> of <strong>{summary.totalRows}</strong> audited rows
          </span>
          <div className="table-footer-actions">
            {(filter !== 'all' || query.trim() !== '') && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  setFilter('all');
                  setQuery('');
                }}
              >
                Reset filters
              </button>
            )}
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setViewMode(viewMode === 'table' ? 'cards' : 'table')}
            >
              {viewMode === 'table' ? 'Cards view' : 'Table view'}
            </button>
          </div>
        </div>
      </section>

      {/* Dispute / Customer Notice / Credit Memo Modal */}
      {modalMode && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={
            modalMode === 'credit'
              ? 'Vendor credit claim memo'
              : modalMode === 'dispute'
                ? 'Supplier dispute message'
                : 'Customer price notice'
          }
          onClick={() => setModalMode(null)}
        >
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>
                {modalMode === 'credit'
                  ? `Vendor Credit Claim Memo (${claimPack.claimRef})`
                  : modalMode === 'dispute'
                    ? 'Copy-Ready Supplier Dispute Message'
                    : 'Copy-Ready Customer Price Notice'}
              </h2>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setModalMode(null)}
                aria-label="Close modal"
              >
                <X size={15} />
              </button>
            </div>
            <div className="modal-body">
              <pre className="code-preview">{modalText}</pre>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn" onClick={() => setModalMode(null)}>
                Close
              </button>
              {modalMode === 'credit' && (
                <button
                  type="button"
                  className="btn"
                  onClick={() => window.print()}
                >
                  <Printer size={14} />
                  Print / Save PDF
                </button>
              )}
              <button
                type="button"
                className="btn btn-dark"
                onClick={() =>
                  void copyText(
                    modalText,
                    modalMode === 'credit'
                      ? 'Credit memo'
                      : modalMode === 'dispute'
                        ? 'Dispute message'
                        : 'Customer notice'
                  )
                }
              >
                <Copy size={14} />
                Copy Text
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
