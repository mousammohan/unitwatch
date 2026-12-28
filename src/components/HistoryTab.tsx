import { useRef, useState } from 'react';
import { Download, Trash2, Upload } from 'lucide-react';
import { formatMoney, triggerDownload } from '../engine/export';
import { createWorkspaceBackup, parseWorkspaceBackup } from '../engine/storage';
import type { PriceHoldEntry, RecipeEntry, SavedSnapshot, SkuMappingEntry } from '../engine/types';

interface HistoryTabProps {
  snapshots: SavedSnapshot[];
  skuMap: SkuMappingEntry[];
  priceHolds: PriceHoldEntry[];
  recipes: RecipeEntry[];
  onDeleteSnapshot: (id: string) => void;
  onImportBackup: (data: {
    skuMap: SkuMappingEntry[];
    priceHolds: PriceHoldEntry[];
    snapshots: SavedSnapshot[];
    recipes: RecipeEntry[];
  }) => void;
  onClearAll: () => void;
  onToast: (msg: string) => void;
}

export function HistoryTab({
  snapshots,
  skuMap,
  priceHolds,
  recipes,
  onDeleteSnapshot,
  onImportBackup,
  onClearAll,
  onToast,
}: HistoryTabProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const exportBackup = () => {
    const backup = createWorkspaceBackup(skuMap, priceHolds, snapshots, recipes);
    triggerDownload(
      JSON.stringify(backup, null, 2),
      `unitwatch-backup-${new Date().toISOString().slice(0, 10)}.json`,
      'application/json'
    );
    onToast('Workspace backup exported (JSON)');
  };

  const handleImport = async (file: File) => {
    try {
      const raw = await file.text();
      const parsed = parseWorkspaceBackup(raw);
      onImportBackup({
        skuMap: parsed.skuMap,
        priceHolds: parsed.priceHolds,
        snapshots: parsed.snapshots,
        recipes: parsed.recipes ?? [],
      });
      onToast(
        `Restored ${parsed.skuMap.length} maps, ${parsed.priceHolds.length} holds, ${(parsed.recipes ?? []).length} recipes, ${parsed.snapshots.length} snapshots`
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Invalid backup JSON file');
    }
  };

  return (
    <div className="stack">
      <section className="card">
        <div className="card-header">
          <h2 className="card-title">Backup &amp; Local Privacy Controls</h2>
          <span className="meta-chip good">Stored only in this browser</span>
        </div>
        <div className="card-body" style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ fontSize: '0.88rem', color: 'var(--ink-secondary)' }}>
            Currently saved locally: <strong>{skuMap.length}</strong> SKU maps ·{' '}
            <strong>{priceHolds.length}</strong> holds ·{' '}
            <strong>{recipes.length}</strong> recipes ·{' '}
            <strong>{snapshots.length}</strong> snapshots.
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleImport(file);
                e.target.value = '';
              }}
            />
            <button type="button" className="btn btn-sm" onClick={() => fileRef.current?.click()}>
              <Upload size={14} />
              Import JSON Backup
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={exportBackup}>
              <Download size={14} />
              Export JSON Backup
            </button>
            {!confirmClear ? (
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={() => setConfirmClear(true)}
              >
                <Trash2 size={14} />
                Delete All Local Data
              </button>
            ) : (
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={() => {
                    onClearAll();
                    setConfirmClear(false);
                  }}
                >
                  Confirm Delete
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setConfirmClear(false)}
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="card">
        <div className="card-header">
          <h2 className="card-title">Saved Audit Snapshots</h2>
          <span className="meta-chip">{snapshots.length} / 50 max</span>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Supplier / Label</th>
                <th>Files</th>
                <th>Alerts</th>
                <th>Impact</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {snapshots.length === 0 ? (
                <tr>
                  <td colSpan={6}>
                    <div className="empty-state">
                      <p>No snapshots saved yet. Run an audit and click <strong>Save Snapshot</strong> to track price drift over time.</p>
                    </div>
                  </td>
                </tr>
              ) : (
                snapshots.map((snap) => (
                  <>
                    <tr
                      key={snap.id}
                      style={{ cursor: 'pointer' }}
                      onClick={() => setExpandedId(expandedId === snap.id ? null : snap.id)}
                    >
                      <td className="mono" style={{ fontSize: '0.78rem', whiteSpace: 'nowrap' }}>
                        {new Date(snap.createdAt).toLocaleDateString()}
                      </td>
                      <td>
                        <div className="item-name">{snap.supplierName}</div>
                        <div className="item-sku">{snap.summary.totalRows} items audited</div>
                      </td>
                      <td style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)' }}>
                        {snap.prevFileName} → {snap.currFileName}
                      </td>
                      <td>
                        <div className="tag-row" style={{ marginTop: 0 }}>
                          {snap.summary.holdViolated > 0 && (
                            <span className="mini-tag danger">{snap.summary.holdViolated} holds</span>
                          )}
                          {snap.summary.shrinkflation > 0 && (
                            <span className="mini-tag orange">{snap.summary.shrinkflation} shrink</span>
                          )}
                          {snap.summary.increased > 0 && (
                            <span className="mini-tag orange">{snap.summary.increased} up</span>
                          )}
                          {snap.summary.decreased > 0 && (
                            <span className="mini-tag teal">{snap.summary.decreased} down</span>
                          )}
                        </div>
                      </td>
                      <td className="mono" style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>
                        {snap.summary.monthlyNetImpact > 0 ? '+' : ''}
                        {formatMoney(snap.summary.monthlyNetImpact, snap.currency, 0)}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <button
                          type="button"
                          className="icon-btn"
                          aria-label={`Delete snapshot ${snap.label}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteSnapshot(snap.id);
                          }}
                        >
                          <Trash2 size={13} />
                        </button>
                      </td>
                    </tr>
                    {expandedId === snap.id && snap.topChanges.length > 0 && (
                      <tr key={`${snap.id}-detail`}>
                        <td colSpan={6} style={{ background: 'var(--bg)' }}>
                          <div style={{ fontSize: '0.8rem', fontWeight: 600, marginBottom: 6 }}>
                            Top changes recorded in this snapshot:
                          </div>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                            {snap.topChanges.map((tc, i) => (
                              <div key={i} className="mono" style={{ fontSize: '0.77rem', color: 'var(--ink-secondary)' }}>
                                <strong>{tc.sku}</strong> — {tc.name}:{' '}
                                {formatMoney(tc.prevUnitCost, snap.currency, 3)} →{' '}
                                {formatMoney(tc.currUnitCost, snap.currency, 3)} {tc.unitLabel}{' '}
                                {tc.deltaUnitPct !== null && (
                                  <span className={tc.deltaUnitPct > 0 ? 'delta-up' : 'delta-down'}>
                                    ({tc.deltaUnitPct > 0 ? '+' : ''}{tc.deltaUnitPct}%)
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>
                        </td>
                      </tr>
                    )}
                  </>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
