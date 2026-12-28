import { CheckCircle2, Copy, Download, FlaskConical, ShieldCheck } from 'lucide-react';
import { triggerDownload } from '../engine/export';
import {
  BLANK_CSV_TEMPLATE,
  SYNTHETIC_CURR_CSV,
  SYNTHETIC_PREV_CSV,
} from '../engine/samples';

interface TesterKitTabProps {
  onLoadSyntheticDemo: () => void;
  onToast: (msg: string) => void;
}

const FREE_AUDIT_REPLY = `Thanks for replying. If you want to test UnitWatch on a real supplier update, send me one old list and one new list (CSV or Excel copy-paste) with your supplier name, logo, and private account number removed — or run it yourself right in the browser (nothing uploads anywhere).

I'll flag every hidden unit-cost hike, pack-size shrink (like 12 → 10 or 25 kg → 20 kg), broken barcode leading zero, and price-hold violation, and send back a clean summary for free.`;

const COLD_DM = `Hi [Name] — quick question. When your supplier sends an updated price list with mixed pack sizes (like 25 kg vs 20 kg or case of 12 → 10), how do you currently catch small 3–5% unit-cost hikes?

I built a free, browser-only tool called UnitWatch — your spreadsheets never upload to any server. It converts pack sizes to unit cost, flags shrinkflation and broken price holds, and writes a polite supplier dispute email in seconds.

Happy to send the link if you want to try it on one old/new sheet.`;

const FEEDBACK_QUESTIONS = `1. What kind of business do you run, and how many supplier price lists do you check per month?
2. Did UnitWatch catch a real hike, shrinkflation, or broken barcode? Did any file format fail?
3. Would you use this again next time a supplier sends a new price list? (Yes / Maybe / No)
4. If we later add optional cloud history, email price-hold reminders, and PDF/photo invoice reading, would $19/mo (solo) or $49/mo (team) feel fair?`;

export function TesterKitTab({ onLoadSyntheticDemo, onToast }: TesterKitTabProps) {
  const copy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onToast(`${label} copied`);
    } catch {
      onToast('Copy failed — select text manually');
    }
  };

  return (
    <div className="stack">
      <div className="notice teal">
        <ShieldCheck size={18} style={{ flexShrink: 0, marginTop: 1 }} />
        <div>
          <strong>Step 2 Tester Kit (Built for your first 5–50 testers).</strong> The Audit tab always starts empty with zero fake data. Use the buttons below only when you want to test edge cases or share templates with early users.
        </div>
      </div>

      {/* Download / Load Test Files */}
      <section className="card">
        <div className="card-header">
          <h2 className="card-title">
            <FlaskConical size={17} />
            CSV Templates &amp; Synthetic Edge-Case Test Sheets
          </h2>
          <span className="meta-chip warn">100% fictional test data</span>
        </div>
        <div className="card-body">
          <p style={{ margin: '0 0 14px', color: 'var(--ink-secondary)', fontSize: '0.88rem' }}>
            Synthetic test sheets intentionally include: <strong>25 kg → 20 kg</strong> &amp; <strong>12 → 10</strong> shrinkflation, a renamed vendor SKU (<code>COF-10-V2</code>), a <strong>price-hold breach</strong> (<code>SUG-10</code>), a stripped leading-zero barcode, Excel <code>7.11E+10</code> scientific notation, a duplicate SKU, a <code>+100%</code> big jump, a fuzzy name match, a skipped <code>Total</code> footer, and a <code>=SUM(1,2)</code> formula-injection test.
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={onLoadSyntheticDemo}
            >
              <FlaskConical size={15} />
              Load Synthetic Test Sheets into Audit
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => {
                triggerDownload(SYNTHETIC_PREV_CSV, 'synthetic-old-list.csv');
                triggerDownload(SYNTHETIC_CURR_CSV, 'synthetic-new-list.csv');
                onToast('Downloaded synthetic old & new CSVs');
              }}
            >
              <Download size={15} />
              Download Synthetic Old + New CSVs
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => {
                triggerDownload(BLANK_CSV_TEMPLATE, 'unitwatch-blank-template.csv');
                onToast('Blank CSV template downloaded');
              }}
            >
              <Download size={15} />
              Download Blank CSV Template
            </button>
          </div>
        </div>
      </section>

      <div className="kit-grid">
        <section className="card">
          <div className="card-header">
            <h2 className="card-title">60-Second Anonymization Rules</h2>
          </div>
          <div className="card-body">
            <ul className="checklist">
              <li>
                <CheckCircle2 size={15} color="#0d7a6e" style={{ flexShrink: 0, marginTop: 2 }} />
                <span><strong>Delete</strong> supplier name, logo, email, phone, and account number before sending.</span>
              </li>
              <li>
                <CheckCircle2 size={15} color="#0d7a6e" style={{ flexShrink: 0, marginTop: 2 }} />
                <span><strong>Rename</strong> files to <code>old-list.csv</code> and <code>new-list.csv</code>.</span>
              </li>
              <li>
                <CheckCircle2 size={15} color="#0d7a6e" style={{ flexShrink: 0, marginTop: 2 }} />
                <span><strong>Keep only:</strong> SKU, Barcode, Item Name, Pack Size, Cost, Currency, Selling Price, Monthly Qty.</span>
              </li>
              <li>
                <CheckCircle2 size={15} color="#0d7a6e" style={{ flexShrink: 0, marginTop: 2 }} />
                <span><strong>Never share</strong> passwords, tax IDs, customer data, or bank details.</span>
              </li>
            </ul>
          </div>
        </section>

        <section className="card">
          <div className="card-header">
            <h2 className="card-title">4-Question Feedback Form</h2>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => void copy(FEEDBACK_QUESTIONS, 'Feedback questions')}
            >
              <Copy size={13} />
              Copy
            </button>
          </div>
          <div className="card-body">
            <pre className="code-preview">{FEEDBACK_QUESTIONS}</pre>
          </div>
        </section>

        <section className="card">
          <div className="card-header">
            <h2 className="card-title">Free-Audit Offer Reply (Reddit / LinkedIn)</h2>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => void copy(FREE_AUDIT_REPLY, 'Free-audit reply')}
            >
              <Copy size={13} />
              Copy
            </button>
          </div>
          <div className="card-body">
            <pre className="code-preview">{FREE_AUDIT_REPLY}</pre>
          </div>
        </section>

        <section className="card">
          <div className="card-header">
            <h2 className="card-title">Cold DM Script (No Hype)</h2>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => void copy(COLD_DM, 'Cold DM script')}
            >
              <Copy size={13} />
              Copy
            </button>
          </div>
          <div className="card-body">
            <pre className="code-preview">{COLD_DM}</pre>
          </div>
        </section>
      </div>
    </div>
  );
}
