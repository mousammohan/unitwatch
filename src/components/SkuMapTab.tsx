import { useMemo, useState } from 'react';
import { ArrowRight, Plus, Trash2 } from 'lucide-react';
import { parsePackSize } from '../engine/units';
import { formatMoney } from '../engine/export';
import type { SkuMappingEntry } from '../engine/types';

interface SkuMapTabProps {
  skuMap: SkuMappingEntry[];
  onChange: (next: SkuMappingEntry[]) => void;
  onToast: (msg: string) => void;
}

export function SkuMapTab({ skuMap, onChange, onToast }: SkuMapTabProps) {
  const [supplier, setSupplier] = useState('');
  const [vendorSku, setVendorSku] = useState('');
  const [internalSku, setInternalSku] = useState('');
  const [packOverride, setPackOverride] = useState('');
  const [notes, setNotes] = useState('');

  // Quick inline unit-price comparator
  const [oldPrice, setOldPrice] = useState('42');
  const [oldPack, setOldPack] = useState('case of 12');
  const [newPrice, setNewPrice] = useState('38');
  const [newPack, setNewPack] = useState('case of 10');

  const quickDiff = useMemo(() => {
    const p1 = parseFloat(oldPrice);
    const p2 = parseFloat(newPrice);
    const pk1 = parsePackSize(oldPack);
    const pk2 = parsePackSize(newPack);
    if (!Number.isFinite(p1) || !Number.isFinite(p2) || p1 <= 0 || p2 <= 0) return null;
    if (pk1.dimension === 'unknown' || pk2.dimension === 'unknown') return { error: 'Enter pack sizes like "25 kg", "case of 12", or "6 x 750 ml".' };
    if (pk1.dimension !== pk2.dimension) return { error: `Cannot compare ${pk1.baseUnit} with ${pk2.baseUnit}.` };

    const u1 = p1 / pk1.baseQty;
    const u2 = p2 / pk2.baseQty;
    const pct = ((u2 - u1) / u1) * 100;
    const shrank = pk2.baseQty < pk1.baseQty - 0.0001;
    return {
      error: null,
      unit: pk1.baseUnit,
      u1,
      u2,
      pct,
      shrank,
      pk1Label: pk1.itemLabel,
      pk2Label: pk2.itemLabel,
    };
  }, [oldPrice, oldPack, newPrice, newPack]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!vendorSku.trim() || !internalSku.trim()) {
      onToast('Enter both Vendor SKU and Internal SKU');
      return;
    }
    const entry: SkuMappingEntry = {
      id: `map-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      supplier: supplier.trim(),
      vendorSku: vendorSku.trim(),
      internalSku: internalSku.trim(),
      packOverride: packOverride.trim(),
      notes: notes.trim(),
    };
    onChange([entry, ...skuMap]);
    setVendorSku('');
    setInternalSku('');
    setPackOverride('');
    setNotes('');
    onToast('SKU mapping saved locally');
  };

  return (
    <div className="stack">
      {/* Quick Unit-Price & Shrinkflation Comparator */}
      <section className="card">
        <div className="card-header">
          <h2 className="card-title">Quick Unit-Price Comparator</h2>
          <span className="meta-chip good">Deterministic math · No AI</span>
        </div>
        <div className="card-body">
          <div className="converter-grid">
            <div className="converter-box">
              <div className="field-grid-2">
                <div className="field">
                  <label htmlFor="qc-old-price">Old Pack Price</label>
                  <input
                    id="qc-old-price"
                    type="number"
                    step="0.01"
                    className="input mono"
                    value={oldPrice}
                    onChange={(e) => setOldPrice(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="qc-old-pack">Old Pack Size</label>
                  <input
                    id="qc-old-pack"
                    type="text"
                    className="input"
                    value={oldPack}
                    placeholder="e.g. 25 kg sack"
                    onChange={(e) => setOldPack(e.target.value)}
                  />
                </div>
              </div>
            </div>

            <div className="converter-box">
              <div className="field-grid-2">
                <div className="field">
                  <label htmlFor="qc-new-price">New Pack Price</label>
                  <input
                    id="qc-new-price"
                    type="number"
                    step="0.01"
                    className="input mono"
                    value={newPrice}
                    onChange={(e) => setNewPrice(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="qc-new-pack">New Pack Size</label>
                  <input
                    id="qc-new-pack"
                    type="text"
                    className="input"
                    value={newPack}
                    placeholder="e.g. 20 kg bag"
                    onChange={(e) => setNewPack(e.target.value)}
                  />
                </div>
              </div>
            </div>
          </div>

          {quickDiff && quickDiff.error && (
            <div className="notice amber" style={{ marginTop: 12 }}>
              {quickDiff.error}
            </div>
          )}

          {quickDiff && !quickDiff.error && (
            <div className="converter-result">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <span className="mono" style={{ fontSize: '0.96rem', fontWeight: 600 }}>
                  {formatMoney(quickDiff.u1!, 'USD', 3)}/{quickDiff.unit}
                </span>
                <ArrowRight size={15} color="#64748b" />
                <span className="mono" style={{ fontSize: '0.96rem', fontWeight: 700 }}>
                  {formatMoney(quickDiff.u2!, 'USD', 3)}/{quickDiff.unit}
                </span>
                <span className="meta-chip">
                  {quickDiff.pk1Label} → {quickDiff.pk2Label}
                </span>
                {quickDiff.shrank && (
                  <span className="status-badge status-shrinkflation">Shrinkflation</span>
                )}
              </div>
              <div
                className={`mono ${quickDiff.pct! > 0.01 ? 'delta-up' : quickDiff.pct! < -0.01 ? 'delta-down' : ''}`}
                style={{ fontSize: '1.15rem', fontWeight: 700 }}
              >
                {quickDiff.pct! > 0 ? '+' : ''}
                {quickDiff.pct!.toFixed(1)}% real unit cost
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Persistent SKU Mapping Form + Table */}
      <section className="card">
        <div className="card-header">
          <h2 className="card-title">Persistent Vendor-SKU → Internal-SKU Map</h2>
          <span className="meta-chip">{skuMap.length} saved</span>
        </div>
        <div className="card-body">
          <p style={{ margin: '0 0 14px', color: 'var(--ink-secondary)', fontSize: '0.88rem' }}>
            When a supplier renames an item code or forgets to write the pack size cleanly, save a rule here once. Future audits apply it automatically in your browser.
          </p>
          <form onSubmit={handleAdd}>
            <div className="field-grid">
              <div className="field">
                <label htmlFor="map-vendor">Vendor SKU *</label>
                <input
                  id="map-vendor"
                  className="input mono"
                  placeholder="COF-10-V2"
                  value={vendorSku}
                  onChange={(e) => setVendorSku(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="map-internal">Internal SKU *</label>
                <input
                  id="map-internal"
                  className="input mono"
                  placeholder="COF-10"
                  value={internalSku}
                  onChange={(e) => setInternalSku(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="map-pack">Pack Override (optional)</label>
                <input
                  id="map-pack"
                  className="input"
                  placeholder="e.g. 10 x 1 kg"
                  value={packOverride}
                  onChange={(e) => setPackOverride(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="map-supplier">Supplier (optional)</label>
                <input
                  id="map-supplier"
                  className="input"
                  placeholder="Distributor name"
                  value={supplier}
                  onChange={(e) => setSupplier(e.target.value)}
                />
              </div>
            </div>
            <div style={{ display: 'flex', gap: 10, marginTop: 10, flexWrap: 'wrap' }}>
              <input
                className="input"
                style={{ flex: '1 1 240px' }}
                placeholder="Notes (optional, e.g. renamed for Q4 packaging)"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
              <button type="submit" className="btn btn-primary">
                <Plus size={15} />
                Add Mapping Rule
              </button>
            </div>
          </form>
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Vendor SKU</th>
                <th>Internal SKU</th>
                <th>Pack Override</th>
                <th>Supplier</th>
                <th>Notes</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {skuMap.length === 0 ? (
                <tr>
                  <td colSpan={6}>
                    <div className="empty-state">
                      <p>No SKU mappings yet. Add one above when a supplier renames a code.</p>
                    </div>
                  </td>
                </tr>
              ) : (
                skuMap.map((entry) => (
                  <tr key={entry.id}>
                    <td className="mono" style={{ fontWeight: 600 }}>{entry.vendorSku}</td>
                    <td className="mono">{entry.internalSku}</td>
                    <td>{entry.packOverride || '—'}</td>
                    <td>{entry.supplier || '—'}</td>
                    <td style={{ color: 'var(--ink-secondary)' }}>{entry.notes || '—'}</td>
                    <td style={{ textAlign: 'right' }}>
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={`Delete mapping ${entry.vendorSku}`}
                        onClick={() => onChange(skuMap.filter((x) => x.id !== entry.id))}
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
