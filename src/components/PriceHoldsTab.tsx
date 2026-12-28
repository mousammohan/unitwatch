import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { formatMoney } from '../engine/export';
import { CURRENCY_OPTIONS } from '../engine/types';
import type { CanonicalUnit, CurrencyCode, PriceHoldEntry } from '../engine/types';

interface PriceHoldsTabProps {
  holds: PriceHoldEntry[];
  onChange: (next: PriceHoldEntry[]) => void;
  onToast: (msg: string) => void;
}

function getHoldStatus(validUntil: string): { label: string; cls: string; days: number } {
  const target = new Date(`${validUntil}T23:59:59`);
  if (Number.isNaN(target.getTime())) return { label: 'No date', cls: 'status-unchanged', days: 999 };
  const days = Math.ceil((target.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
  if (days < 0) return { label: `Expired (${Math.abs(days)}d ago)`, cls: 'status-removed', days };
  if (days <= 30) return { label: `Expiring in ${days}d`, cls: 'status-needs_review', days };
  return { label: `Active (${days}d left)`, cls: 'status-decreased', days };
}

export function PriceHoldsTab({ holds, onChange, onToast }: PriceHoldsTabProps) {
  const [supplier, setSupplier] = useState('');
  const [sku, setSku] = useState('');
  const [agreedMaxPrice, setAgreedMaxPrice] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [unit, setUnit] = useState<CanonicalUnit | 'pack'>('pack');
  const [validUntil, setValidUntil] = useState('2027-06-30');
  const [notes, setNotes] = useState('');

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const maxP = parseFloat(agreedMaxPrice);
    if (!sku.trim() || !Number.isFinite(maxP) || maxP <= 0) {
      onToast('Enter SKU and a valid max agreed price');
      return;
    }
    const entry: PriceHoldEntry = {
      id: `hold-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      supplier: supplier.trim() || 'Supplier',
      sku: sku.trim(),
      agreedMaxPrice: maxP,
      currency,
      unit,
      validUntil,
      notes: notes.trim(),
    };
    onChange([entry, ...holds]);
    setSku('');
    setAgreedMaxPrice('');
    setNotes('');
    onToast('Price hold saved locally');
  };

  return (
    <div className="stack">
      <section className="card">
        <div className="card-header">
          <h2 className="card-title">Contracted Price Holds</h2>
          <span className="meta-chip">{holds.length} tracked</span>
        </div>
        <div className="card-body">
          <p style={{ margin: '0 0 14px', color: 'var(--ink-secondary)', fontSize: '0.88rem' }}>
            Record locked supplier pricing agreements here. Every audit automatically flags quotes that break an active price hold, plus holds expiring within 30 days.
          </p>
          <form onSubmit={handleAdd}>
            <div className="field-grid">
              <div className="field">
                <label htmlFor="hold-sku">SKU (Internal or Vendor) *</label>
                <input
                  id="hold-sku"
                  className="input mono"
                  placeholder="SUG-10"
                  value={sku}
                  onChange={(e) => setSku(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="hold-max">Agreed Max Price *</label>
                <input
                  id="hold-max"
                  type="number"
                  step="0.001"
                  className="input mono"
                  placeholder="22.00"
                  value={agreedMaxPrice}
                  onChange={(e) => setAgreedMaxPrice(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="hold-unit">Applies To</label>
                <select
                  id="hold-unit"
                  className="select"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value as CanonicalUnit | 'pack')}
                >
                  <option value="pack">Per pack (listed)</option>
                  <option value="kg">Per kg</option>
                  <option value="L">Per L</option>
                  <option value="ea">Per ea</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="hold-until">Valid Until</label>
                <input
                  id="hold-until"
                  type="date"
                  className="input mono"
                  value={validUntil}
                  onChange={(e) => setValidUntil(e.target.value)}
                />
              </div>
            </div>

            <div className="field-grid-3">
              <div className="field">
                <label htmlFor="hold-currency">Currency</label>
                <select
                  id="hold-currency"
                  className="select"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                >
                  {CURRENCY_OPTIONS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="hold-supplier">Supplier</label>
                <input
                  id="hold-supplier"
                  className="input"
                  placeholder="Distributor name"
                  value={supplier}
                  onChange={(e) => setSupplier(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="hold-notes">Notes</label>
                <input
                  id="hold-notes"
                  className="input"
                  placeholder="Email quote ref #104"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>
            </div>

            <div style={{ marginTop: 12, display: 'flex', justifyContent: 'flex-end' }}>
              <button type="submit" className="btn btn-primary">
                <Plus size={15} />
                Add Price Hold
              </button>
            </div>
          </form>
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>SKU</th>
                <th>Supplier</th>
                <th>Agreed Max</th>
                <th>Valid Until</th>
                <th>Status</th>
                <th>Notes</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {holds.length === 0 ? (
                <tr>
                  <td colSpan={7}>
                    <div className="empty-state">
                      <p>No price holds saved yet. Add your locked rates above to catch silent contract breaches.</p>
                    </div>
                  </td>
                </tr>
              ) : (
                holds.map((h) => {
                  const st = getHoldStatus(h.validUntil);
                  return (
                    <tr key={h.id}>
                      <td className="mono" style={{ fontWeight: 600 }}>{h.sku}</td>
                      <td>{h.supplier}</td>
                      <td className="mono" style={{ fontWeight: 600 }}>
                        {formatMoney(h.agreedMaxPrice, h.currency, 3)} / {h.unit}
                      </td>
                      <td className="mono">{h.validUntil}</td>
                      <td>
                        <span className={`status-badge ${st.cls}`}>{st.label}</span>
                      </td>
                      <td style={{ color: 'var(--ink-secondary)' }}>{h.notes || '—'}</td>
                      <td style={{ textAlign: 'right' }}>
                        <button
                          type="button"
                          className="icon-btn"
                          aria-label={`Delete hold ${h.sku}`}
                          onClick={() => onChange(holds.filter((x) => x.id !== h.id))}
                        >
                          <Trash2 size={13} />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
