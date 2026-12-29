import { useMemo, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { formatMoney } from '../engine/export';
import type {
  AuditResult,
  CreditClaimPack,
  FixOneThingInsight,
} from '../engine/types';
import { useCountUp } from '../hooks/useCountUp';

export type BentoFilterKey =
  | 'all'
  | 'alerts'
  | 'hold_violated'
  | 'shrinkflation'
  | 'increased'
  | 'needs_review'
  | 'warnings'
  | 'decreased'
  | 'new'
  | 'removed'
  | 'unchanged';

interface BentoDashboardProps {
  result: AuditResult | null;
  insight: FixOneThingInsight | null;
  claimPack: CreditClaimPack | null;
  activeFilter: BentoFilterKey;
  onSelectFilter: (key: BentoFilterKey) => void;
  onOpenCreditMemo: () => void;
  onOpenRecipes: () => void;
  onTrySample: () => void;
  onScrollToImport: () => void;
}

export function BentoDashboard({
  result,
  insight,
  claimPack,
  activeFilter,
  onSelectFilter,
  onOpenCreditMemo,
  onOpenRecipes,
  onTrySample,
  onScrollToImport,
}: BentoDashboardProps) {
  const [hoveredCol, setHoveredCol] = useState<number | null>(null);
  const summary = result?.summary ?? null;

  const alertsTotal = summary
    ? summary.holdViolated +
      summary.shrinkflation +
      summary.increased +
      summary.needsReview +
      summary.dataWarnings +
      summary.incompatible
    : 0;

  const safeCount = summary ? summary.decreased + summary.unchanged : 0;
  const comparableTotal = summary
    ? Math.max(1, summary.totalRows - summary.added - summary.removed)
    : 0;
  const healthPct = summary
    ? Math.round(Math.min(100, Math.max(0, (safeCount / comparableTotal) * 100)))
    : 0;
  const fluctuatingCount = summary ? Math.max(0, comparableTotal - safeCount) : 0;

  const animHealthPct = useCountUp(healthPct, 420);
  const animAlerts = useCountUp(alertsTotal, 380);
  const animClaim = useCountUp(claimPack?.totalClaim ?? 0, 420);
  const animMonthly = useCountUp(summary?.monthlyNetImpact ?? 0, 420);
  const animShrink = useCountUp(summary?.shrinkflation ?? 0, 340);
  const animHolds = useCountUp(summary?.holdViolated ?? 0, 340);

  // Clean crisp straight-segment polyline (matches reference mockup closely)
  const chartData = useMemo(() => {
    if (!result) {
      return {
        polyline: '14,76 68,76 122,76 176,76 230,76 284,76 338,76',
        areaPath: 'M 14 76 L 338 76 L 338 106 L 14 106 Z',
        peak: { label: '—', sub: 'No audit yet' },
        labels: ['Start', 'Pack', 'SKU', 'Hold', 'Margin', 'Export'],
        yTicks: ['+100%', '+50%', '0%'],
        hasData: false,
      };
    }

    const items = result.rows
      .filter((r) => r.deltaUnitPct !== null)
      .sort((a, b) => (a.deltaUnitPct ?? 0) - (b.deltaUnitPct ?? 0))
      .slice(-6);

    if (items.length < 2) {
      return {
        polyline: '14,92 338,92',
        areaPath: 'M 14 92 L 338 92 L 338 106 L 14 106 Z',
        peak: { label: '0%', sub: 'Flat' },
        labels: ['Prev', 'Curr'],
        yTicks: ['+10%', '+5%', '0%'],
        hasData: true,
      };
    }

    const vals = items.map((r) => r.deltaUnitPct ?? 0);
    const minV = Math.min(0, ...vals);
    const maxV = Math.max(10, ...vals);
    const span = Math.max(1, maxV - minV);
    const w = 340;
    const padX = 14;
    const topY = 16;
    const botY = 104;

    const pts = items.map((r, i) => {
      const x = padX + (i / (items.length - 1)) * (w - padX * 2);
      const norm = ((r.deltaUnitPct ?? 0) - minV) / span;
      const y = botY - norm * (botY - topY);
      return { x, y, row: r };
    });

    const peakPt = pts.reduce((best, p) => (p.y < best.y ? p : best), pts[0]);
    const polyline = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    const areaPath = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)} ${pts
      .slice(1)
      .map((p) => `L ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(' ')} L ${pts[pts.length - 1].x.toFixed(1)} 106 L ${pts[0].x.toFixed(1)} 106 Z`;

    return {
      polyline,
      areaPath,
      peak: {
        label: `${(peakPt.row.deltaUnitPct ?? 0) > 0 ? '+' : ''}${peakPt.row.deltaUnitPct}%`,
        sub: peakPt.row.sku,
      },
      labels: items.map((r) =>
        r.sku.replace(/-NEW$/i, '').slice(0, 7).replace(/[-_\s]+$/, '')
      ),
      yTicks: [
        `+${Math.round(maxV)}%`,
        `${Math.round((maxV + minV) / 2)}%`,
        `${Math.round(minV)}%`,
      ],
      hasData: true,
    };
  }, [result]);

  // 10 x 3 = 30 crisp circles (1:1 visual rhythm with the desktop mockup!)
  const totalCircles = 30;
  const filledCircles = summary ? Math.round((healthPct / 100) * totalCircles) : 0;

  // 9 flat blue/black/grey dot-matrix category columns (always visible!)
  const dotColumns = useMemo(() => {
    const groups: Array<{
      key: BentoFilterKey;
      label: string;
      count: number;
      dotColor: string;
    }> = [
      { key: 'hold_violated', label: 'Holds', count: summary?.holdViolated ?? 0, dotColor: '#0A0A0A' },
      { key: 'shrinkflation', label: 'Shrink', count: summary?.shrinkflation ?? 0, dotColor: '#2563EB' },
      { key: 'increased', label: 'Hikes', count: summary?.increased ?? 0, dotColor: '#2563EB' },
      { key: 'needs_review', label: 'Review', count: summary?.needsReview ?? 0, dotColor: '#52525B' },
      {
        key: 'warnings',
        label: 'Warnings',
        count: summary ? summary.dataWarnings + summary.incompatible : 0,
        dotColor: '#0A0A0A',
      },
      { key: 'decreased', label: 'Drops', count: summary?.decreased ?? 0, dotColor: '#60A5FA' },
      { key: 'unchanged', label: 'Stable', count: summary?.unchanged ?? 0, dotColor: '#9CA3AF' },
      { key: 'new', label: 'New', count: summary?.added ?? 0, dotColor: '#93C5FD' },
      { key: 'removed', label: 'Removed', count: summary?.removed ?? 0, dotColor: '#71717A' },
    ];
    const maxCount = Math.max(1, ...groups.map((g) => g.count));
    return groups.map((g) => ({
      ...g,
      activeDots: g.count === 0 ? 0 : Math.max(1, Math.round((g.count / maxCount) * 6)),
    }));
  }, [summary]);

  const maxShockRow = useMemo(() => {
    if (!result) return null;
    const arr = result.rows.filter((r) => r.deltaUnitPct !== null && r.deltaUnitPct > 0);
    if (arr.length === 0) return null;
    return arr.reduce(
      (best, r) => (Math.abs(r.deltaUnitPct ?? 0) > Math.abs(best.deltaUnitPct ?? 0) ? r : best),
      arr[0]
    );
  }, [result]);

  return (
    <div className="bento-dashboard">
      {/* Row 1: Stripe 4-Card KPI Strip (12-col: 3x4) */}
      <div className="kpi-grid-4">
        <button
          type="button"
          className="kpi-tile"
          onClick={() => (result ? onSelectFilter('all') : onScrollToImport())}
        >
          <span className="kpi-tile-label">Monthly Cost Drift</span>
          <span className="kpi-tile-value mono">
            {summary
              ? `${summary.monthlyNetImpact > 0 ? '+' : ''}${formatMoney(Math.round(animMonthly), summary.currency, 0)}`
              : '—'}
          </span>
          <span className="kpi-tile-sub">
            {summary
              ? summary.hasExplicitQty
                ? `${formatMoney(summary.annualNetImpact, summary.currency, 0)}/yr projected`
                : `${result!.rows.length} lines compared`
              : 'Upload two sheets to calculate'}
          </span>
        </button>

        <button
          type="button"
          className="kpi-tile"
          onClick={() => (result ? onSelectFilter('shrinkflation') : onScrollToImport())}
        >
          <span className="kpi-tile-label">Shrinkflation Flagged</span>
          <span className="kpi-tile-value mono">
            {Math.round(animShrink)} <span className="kpi-unit">SKUs</span>
          </span>
          <span className="kpi-tile-sub">
            {summary ? 'Smaller pack sizes detected' : 'Ready to inspect pack sizes'}
          </span>
        </button>

        <button
          type="button"
          className="kpi-tile"
          onClick={() => (result ? onSelectFilter('hold_violated') : onScrollToImport())}
        >
          <span className="kpi-tile-label">Price Hold Breaches</span>
          <span className="kpi-tile-value mono">
            {Math.round(animHolds)} <span className="kpi-unit">active</span>
          </span>
          <span className="kpi-tile-sub">
            {summary
              ? summary.holdExpiringSoon > 0
                ? `${summary.holdExpiringSoon} lock expiring within 30d`
                : 'All other locks honored'
              : 'No active audit loaded'}
          </span>
        </button>

        <button
          type="button"
          className="kpi-tile"
          onClick={() => (result ? onOpenCreditMemo() : onTrySample())}
        >
          <span className="kpi-tile-label">Recoverable Credits</span>
          <span className="kpi-tile-value mono">
            {formatMoney(Math.round(animClaim), claimPack?.currency ?? 'USD', 0)}
          </span>
          <span className="kpi-tile-sub">
            {claimPack
              ? `${claimPack.lines.length} claim line${claimPack.lines.length === 1 ? '' : 's'} ready`
              : 'Auto-calculated from breaches'}
          </span>
        </button>
      </div>

      {/* Row 2: 12-col (5 + 4 + 3) */}
      <div className="bento-row-main">
        {/* Flat White + Sharp Blue Line Chart */}
        <section className="bento-card chart-card" aria-label="Unit price variance curve">
          <div className="bento-card-head">
            <div>
              <span className="bento-card-title">Unit Price Index vs Base Weight</span>
              <div className="bento-card-sub">
                {result
                  ? 'Highest unit-cost variance across matched SKUs'
                  : 'Baseline ready — upload two price lists or load sample'}
              </div>
            </div>
            <div className="peak-callout">
              <span className="peak-callout-val mono">{chartData.peak.label}</span>
              <span className="peak-callout-sku">{chartData.peak.sub}</span>
            </div>
          </div>

          <div className="chart-area-wrap">
            <div className="chart-y-axis mono" aria-hidden="true">
              {chartData.yTicks.map((t, i) => (
                <span key={i}>{t}</span>
              ))}
            </div>
            <div className="chart-svg-wrap">
              <svg viewBox="0 0 340 116" className="line-chart-svg" preserveAspectRatio="none">
                <line x1="0" y1="16" x2="340" y2="16" stroke="#F3F4F6" strokeWidth="1" />
                <line x1="0" y1="60" x2="340" y2="60" stroke="#F3F4F6" strokeWidth="1" />
                <line x1="0" y1="104" x2="340" y2="104" stroke="#E5E7EB" strokeWidth="1" />
                <path d={chartData.areaPath} fill={chartData.hasData ? '#EFF6FF' : '#FAFAFA'} />
                <polyline
                  points={chartData.polyline}
                  fill="none"
                  stroke={chartData.hasData ? '#2563EB' : '#D1D5DB'}
                  strokeWidth="2"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  strokeDasharray={chartData.hasData ? undefined : '4 4'}
                />
              </svg>
              <div className="chart-x-axis mono">
                {chartData.labels.map((lbl, i) => (
                  <span key={`${lbl}-${i}`}>{lbl}</span>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 10 x 3 = 30 Circle Matrix (1:1 Mockup Rhythm!) */}
        <section className="bento-card matrix-card" aria-label="SKU volume stability matrix">
          <div className="bento-card-head">
            <span className="bento-card-title">SKU Volume Stability</span>
            <span className="bento-mini-meta mono">
              {summary ? `${safeCount}/${comparableTotal} safe` : '0 loaded'}
            </span>
          </div>

          <div
            className="circle-matrix-10"
            role="img"
            aria-label={summary ? `${healthPct}% stable or cheaper SKUs` : 'Awaiting price audit'}
          >
            {Array.from({ length: totalCircles }).map((_, idx) => {
              const isSafe = summary !== null && idx < filledCircles;
              const isEmpty = summary === null;
              return (
                <span
                  key={idx}
                  className={`matrix-dot ${isSafe ? 'filled' : isEmpty ? 'placeholder' : 'hatched'}`}
                />
              );
            })}
          </div>

          <div className="bento-matrix-foot">
            <span className="matrix-pct mono">
              {summary ? `${Math.round(animHealthPct)}% Stability` : '— Stability'}
            </span>
            <span className="bento-mini-meta">
              {summary
                ? `${fluctuatingCount} of ${comparableTotal} fluctuating`
                : 'Awaiting comparison'}
            </span>
          </div>
        </section>

        {/* Stacked Compact Action Cards with Solid Black Pill Buttons */}
        <div className="bento-stack-col">
          <section className="bento-card compact-card">
            <div className="compact-copy">
              <span className="bento-card-title">Action Needed</span>
              <span className="compact-num mono">{Math.round(animAlerts)}</span>
              <span className="bento-mini-meta">
                {summary
                  ? `${summary.holdViolated} holds · ${summary.shrinkflation} shrink`
                  : 'Pending review'}
              </span>
            </div>
            <button
              type="button"
              className="btn-black-pill"
              onClick={() =>
                result
                  ? onSelectFilter(activeFilter === 'alerts' ? 'all' : 'alerts')
                  : onScrollToImport()
              }
            >
              {result ? (activeFilter === 'alerts' ? 'Show All' : 'Review Now') : 'Upload CSV'}
            </button>
          </section>

          <section className="bento-card compact-card">
            <div className="compact-copy">
              <span className="bento-card-title">Credit Claimable</span>
              <span className="compact-num mono">
                {formatMoney(Math.round(animClaim), claimPack?.currency ?? 'USD', 0)}
              </span>
              <span className="bento-mini-meta">Identified overcharge</span>
            </div>
            <button
              type="button"
              className="btn-black-pill"
              onClick={() => (result ? onOpenCreditMemo() : onTrySample())}
            >
              {result ? 'Claim Credit' : 'Try Sample'}
            </button>
          </section>
        </div>
      </div>

      {/* Row 3: 12-col (8 + 4) */}
      <div className="bento-row-sub">
        {/* Flat Blue / Black / Grey Dot-Matrix Distribution Chart (Always Visible) */}
        <section className="bento-card dotchart-card" aria-label="SKU change distribution chart">
          <div className="bento-card-head">
            <div>
              <span className="bento-card-title">SKU Price-to-Weight Distribution</span>
              <div className="bento-card-sub">
                {result
                  ? 'Click any column to filter audited rows'
                  : '9 audit buckets ready to populate locally'}
              </div>
            </div>
            {maxShockRow && (
              <span className="status-badge status-increased mono">
                Max spike +{maxShockRow.deltaUnitPct}% ({maxShockRow.sku})
              </span>
            )}
          </div>

          <div className="dotmatrix-chart">
            {dotColumns.map((col, ci) => {
              const isSelected = activeFilter === col.key;
              const isDimmed = hoveredCol !== null && hoveredCol !== ci;
              return (
                <button
                  key={col.key}
                  type="button"
                  disabled={!result}
                  className={`dotmatrix-col ${isSelected ? 'selected' : ''} ${isDimmed ? 'dimmed' : ''}`}
                  onMouseEnter={() => result && setHoveredCol(ci)}
                  onMouseLeave={() => setHoveredCol(null)}
                  onClick={() => result && onSelectFilter(isSelected ? 'all' : col.key)}
                  aria-label={`Filter by ${col.label}: ${col.count}`}
                >
                  <span className="dotmatrix-count mono">{col.count}</span>
                  <span className="dotmatrix-dots" aria-hidden="true">
                    {Array.from({ length: 6 }).map((_, ri) => {
                      const fromBottom = 5 - ri;
                      const isLit = result !== null && fromBottom < col.activeDots;
                      return (
                        <span
                          key={ri}
                          className={`dm-dot ${isLit ? 'lit' : ''}`}
                          style={{
                            backgroundColor: isLit ? col.dotColor : undefined,
                          }}
                        />
                      );
                    })}
                  </span>
                  <span className="dotmatrix-label">{col.label}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Solid Black Action Insight Card with Solid Blue Button */}
        <section className="bento-card insight-solid-black" aria-label="Action insight">
          <div className="insight-top">
            <span className="insight-kicker">Action Insight</span>
            <h3 className="insight-headline">
              {!result
                ? 'Load Two Supplier Sheets'
                : insight
                  ? insight.headline
                  : 'All Prices Within Threshold'}
            </h3>
            <p className="insight-body">
              {!result
                ? 'Upload your previous and current CSV/TSV lists below, or preview UnitWatch immediately with synthetic test data.'
                : insight
                  ? insight.detail
                  : 'No price-hold breaches, shrinkflation, or hikes crossed your alert limit in this comparison.'}
            </p>
          </div>

          <div className="insight-foot">
            <button
              type="button"
              className="btn-blue-solid"
              onClick={() => {
                if (!result) onTrySample();
                else if (insight?.source === 'recipe') onOpenRecipes();
                else onOpenCreditMemo();
              }}
            >
              {!result
                ? 'Load Sample Data'
                : insight?.source === 'recipe'
                  ? 'View Menu Ripple'
                  : 'Open Credit Memo'}
              <ArrowRight size={14} />
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
