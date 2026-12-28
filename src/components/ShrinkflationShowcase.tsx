import { useState } from 'react';
import { ArrowRight, Barcode, PackageMinus, Scale } from 'lucide-react';

interface TrapDemo {
  id: string;
  tabLabel: string;
  icon: typeof PackageMinus;
  title: string;
  stickerNote: string;
  oldLabel: string;
  oldPack: string;
  oldSticker: string;
  oldUnit: string;
  oldPct: number; // visual bar width %
  newLabel: string;
  newPack: string;
  newSticker: string;
  newUnit: string;
  newPct: number; // visual bar width %
  badge: string;
  isBarcode?: boolean;
  caption: string;
}

const TRAPS: TrapDemo[] = [
  {
    id: 'case',
    tabLabel: 'Case Shrink',
    icon: PackageMinus,
    title: 'Looks cheaper on the invoice. Costs more per item.',
    stickerNote: 'Sticker dropped -$4.00',
    oldLabel: 'Previous',
    oldPack: 'Case of 12',
    oldSticker: '$42.00',
    oldUnit: '$3.50 / ea',
    oldPct: 78,
    newLabel: 'Current',
    newPack: 'Case of 10',
    newSticker: '$38.00',
    newUnit: '$3.80 / ea',
    newPct: 92,
    badge: '+8.6% REAL HIKE',
    caption: 'UnitWatch normalizes pack counts automatically and flags shrinkflation separately from sticker price.',
  },
  {
    id: 'weight',
    tabLabel: 'Weight Drop',
    icon: Scale,
    title: 'Same supplier code, lighter sack.',
    stickerNote: 'Sticker dropped -$5.00',
    oldLabel: 'Previous',
    oldPack: '25 kg sack',
    oldSticker: '$50.00',
    oldUnit: '$2.00 / kg',
    oldPct: 72,
    newLabel: 'Current',
    newPack: '20 kg bag',
    newSticker: '$45.00',
    newUnit: '$2.25 / kg',
    newPct: 94,
    badge: '+12.5% PER KG',
    caption: 'Works across kg, g, lb, oz, L, ml, gal, qt, pt, and multi-packs like 10 × 1 kg or 6 × 750 ml.',
  },
  {
    id: 'barcode',
    tabLabel: 'Barcode Trap',
    icon: Barcode,
    title: 'Excel silently drops leading zeros.',
    stickerNote: 'SKU lookup breaks',
    oldLabel: 'Original UPC',
    oldPack: 'Text string',
    oldSticker: '004123456789',
    oldUnit: '12 digits intact',
    oldPct: 100,
    newLabel: 'After Excel',
    newPack: 'Number / Sci.',
    newSticker: '4123456789',
    newUnit: 'Leading 00 lost',
    newPct: 76,
    badge: 'AUTO-FLAGGED',
    isBarcode: true,
    caption: 'Flags stripped leading zeros and Excel scientific notation (e.g. 7.11E+10) before imports break your catalog.',
  },
];

export function ShrinkflationShowcase() {
  const [activeId, setActiveId] = useState<string>('case');
  const active = TRAPS.find((t) => t.id === activeId) ?? TRAPS[0];

  return (
    <div className="showcase-wrap" aria-label="Interactive example of traps UnitWatch catches">
      <div className="showcase-head">
        <div>
          <div className="showcase-kicker">Interactive Example · Illustrative Only</div>
          <h3 className="showcase-title">{active.title}</h3>
        </div>
        <div className="showcase-tabs" role="tablist" aria-label="Trap examples">
          {TRAPS.map((trap) => {
            const Icon = trap.icon;
            return (
              <button
                key={trap.id}
                type="button"
                role="tab"
                aria-selected={trap.id === active.id}
                className={`showcase-tab ${trap.id === active.id ? 'active' : ''}`}
                onClick={() => setActiveId(trap.id)}
              >
                <Icon size={13} />
                {trap.tabLabel}
              </button>
            );
          })}
        </div>
      </div>

      <div key={active.id} className="showcase-stage">
        <div className="trap-card">
          <div className="trap-card-top">
            <span className="trap-label">{active.oldLabel}</span>
            <span className="trap-pack">{active.oldPack}</span>
          </div>
          <div className="trap-price mono">{active.oldSticker}</div>
          <div className="trap-bar-track">
            <div className="trap-bar-fill old" style={{ width: `${active.oldPct}%` }} />
          </div>
          <div className="trap-unit mono">{active.oldUnit}</div>
        </div>

        <div className="trap-arrow" aria-hidden="true">
          <ArrowRight size={20} />
          <span>{active.stickerNote}</span>
        </div>

        <div className={`trap-card highlight ${active.isBarcode ? 'warn' : ''}`}>
          <div className="trap-card-top">
            <span className="trap-label">{active.newLabel}</span>
            <span className="trap-pack">{active.newPack}</span>
          </div>
          <div className="trap-price mono">
            {active.isBarcode ? (
              <>
                <span className="zero-lost">00</span>
                {active.newSticker}
              </>
            ) : (
              active.newSticker
            )}
          </div>
          <div className="trap-bar-track">
            <div
              className={`trap-bar-fill ${active.isBarcode ? 'warn' : 'alert'}`}
              style={{ width: `${active.newPct}%` }}
            />
          </div>
          <div className="trap-card-bottom">
            <span className="trap-unit mono">{active.newUnit}</span>
            <span className={`trap-badge ${active.isBarcode ? 'warn' : ''}`}>{active.badge}</span>
          </div>
        </div>
      </div>

      <p className="showcase-caption">{active.caption}</p>
    </div>
  );
}
