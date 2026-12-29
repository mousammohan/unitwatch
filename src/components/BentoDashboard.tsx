import { useMemo, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { formatMoney } from '../engine/export';
import type {
  AuditResult,
  AuditRow,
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
  result: AuditResult;
  insight: FixOneThingInsight | null;
  claimPack: CreditClaimPack;
  activeFilter: BentoFilterKey;
  onSelectFilter: (key: BentoFilterKey) => void;
  onOpenCreditMemo: () => void;
  onOpenRecipes: () => void;
}

function buildSmoothPath(pts: Array<{ x: number; y: number }>): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) {
    const prev = pts[i - 1];
    const curr = pts[i];
    const midX = (prev.x + curr.x) / 2;
    d += ` C ${midX.toFixed(1)} ${prev.y.toFixed(1)}, ${midX.toFixed(1)} ${curr.y.toFixed(1)}, ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`;
  }
  return d;
}

export function BentoDashboard({
  result,
  insight,
  claimPack,
  activeFilter,
  onSelectFilter,
  onOpenCreditMemo,
  onOpenRecipes,
}: BentoDashboardProps) {
  const [hoveredCol, setHoveredCol] = useState<number | null>(null);
  const { summary } = result;

  const alertsTotal =
    summary.holdViolated +
    summary.shrinkflation +
    summary.increased +
    summary.needsReview +
    summary.dataWarnings +
    summary.incompatible;

  const safeCount = summary.decreased + summary.unchanged;
  const comparableTotal = Math.max(1, summary.totalRows - summary.added - summary.removed);
  const healthPct = Math.round(Math.min(100, Math.max(0, (safeCount / comparableTotal) * 100)));

  const animHealthPct = useCountUp(healthPct, 480);
  const animAlerts = useCountUp(alertsTotal, 400);
  const animClaim = useCountUp(claimPack.totalClaim, 480);
  const animMonthly = useCountUp(summary.monthlyNetImpact, 480);
  const animShrink = useCountUp(summary.shrinkflation, 380);
  const animHolds = useCountUp(summary.holdViolated, 380);

  // Sharp white/blue spline chart for unit-cost variance across top changed SKUs
  const curveData = useMemo(() => {
    const items = result.rows
      .filter((r) => r.deltaUnitPct !== null)
      .sort((a, b) => (a.deltaUnitPct ?? 0) - (b.deltaUnitPct ?? 0))
      .slice(-7);

    if (items.length < 2) {
      return {
        path: 'M 20 82 L 320 82',
        areaPath: 'M 20 82 L 320 82 L 320 112 L 20 112 Z',
        peak: { x: 240, y: 82, label: '0%', sub: 'Flat' },
        labels: ['Prev', 'Curr'],
        points: [] as Array<{ x: number; y: number }>,
        yTicks: ['+10%', '0%'],
      };
    }

    const vals = items.map((r) => r.deltaUnitPct ?? 0);
    const minV = Math.min(0, ...vals);
    const maxV = Math.max(10, ...vals);
    const span = Math.max(1, maxV - minV);
    const w = 340;
    const padX = 18;
    const topY = 20;
    const botY = 104;

    const pts = items.map((r, i) => {
      const x = padX + (i / (items.length - 1)) * (w - padX * 2);
      const norm = ((r.deltaUnitPct ?? 0) - minV) / span;
      const y = botY - norm * (botY - topY);
      return { x, y, row: r };
    });

    const peakPt = pts.reduce((best, p) => (p.y < best.y ? p : best), pts[0]);
    const path = buildSmoothPath(pts);
    const areaPath = `${path} L ${pts[pts.length - 1].x.toFixed(1)} 114 L ${pts[0].x.toFixed(1)} 114 Z`;

    return {
      path,
      areaPath,
      peak: {
        x: peakPt.x,
        y: peakPt.y,
        label: `${(peakPt.row.deltaUnitPct ?? 0) > 0 ? '+' : ''}${peakPt.row.deltaUnitPct}%`,
        sub: peakPt.row.sku,
      },
      labels: items.map((r) =>
        r.sku.replace(/-NEW$/i, '').slice(0, 7).replace(/[-_\s]+$/, '')
      ),
      points: pts,
      yTicks: [`+${Math.round(maxV)}%`, `${Math.round((maxV + minV) / 2)}%`, `${Math.round(minV)}%`],
    };
  }, [result.rows]);

  const filledCircles = Math.round((healthPct / 100) * 20);

  // Strictly blue, black, and grey dot-matrix distribution columns
  const dotColumns = useMemo(() => {
    const groups: Array<{
      key: BentoFilterKey;
      label: string;
      count: number;
      dotColor: string;
    }> = [
      { key: 'hold_violated', label: 'Holds', count: summary.holdViolated, dotColor: '#0A0A0A' },
      { key: 'shrinkflation', label: 'Shrink', count: summary.shrinkflation, dotColor: '#2563EB' },
      { key: 'increased', label: 'Hikes', count: summary.increased, dotColor: '#2563EB' },
      { key: 'needs_review', label: 'Review', count: summary.needsReview, dotColor: '#52525B' },
      { key: 'warnings', label: 'Warnings', count: summary.dataWarnings + summary.incompatible, dotColor: '#0A0A0A' },
      { key: 'decreased', label: 'Drops', count: summary.decreased, dotColor: '#60A5FA' },
      { key: 'unchanged', label: 'Stable', count: summary.unchanged, dotColor: '#9CA3AF' },
      { key: 'new', label: 'New', count: summary.added, dotColor: '#93C5FD' },
      { key: 'removed', label: 'Removed', count: summary.removed, dotColor: '#71717A' },
    ];
    const maxCount = Math.max(1, ...groups.map((g) => g.count));
    return groups.map((g) => ({
      ...g,
      activeDots: g.count === 0 ? 0 : Math.max(1, Math.round((g.count / maxCount) * 8)),
    }));
  }, [summary]);

  const maxShockRow = useMemo(() => {
    const arr = result.rows.filter((r) => r.deltaUnitPct !== null && r.deltaUnitPct > 0);
    if (arr.length === 0) return null;
    return arr.reduce((best, r) => (Math.abs(r.deltaUnitPct ?? 0) > Math.abs(best.deltaUnitPct ?? 0) ? r : best), arr[0]);
  }, [result.rows]);

  const skuCount = (rows: AuditRow[]) => rows.length;

  return (
    <div className="bento-dashboard">
      {/* Row 1: Stripe-style 4-card KPI Strip (12-col: 3x4) */}
      <div className="kpi-grid-4">
        <button type="button" className="kpi-tile" onClick={() => onSelectFilter('all')}>
          <span className="kpi-tile-label">Monthly Cost Drift</span>
          <span className="kpi-tile-value mono">
            {summary.monthlyNetImpact > 0 ? '+' : ''}
            {formatMoney(Math.round(animMonthly), summary.currency, 0)}
          </span>
          <span className="kpi-tile-sub">
            {summary.hasExplicitQty
              ? `${formatMoney(summary.annualNetImpact, summary.currency, 0)}/yr projected`
              : `${skuCount(result.rows)} lines compared`}
          </span>
        </button>

        <button type="button" className="kpi-tile" onClick={() => onSelectFilter('shrinkflation')}>
          <span className="kpi-tile-label">Shrinkflation Flagged</span>
          <span className="kpi-tile-value mono">
            {Math.round(animShrink)} <span className="kpi-unit">SKUs</span>
          </span>
          <span className="kpi-tile-sub">Smaller pack sizes detected</span>
        </button>

        <button type="button" className="kpi-tile" onClick={() => onSelectFilter('hold_violated')}>
          <span className="kpi-tile-label">Price Hold Breaches</span>
          <span className="kpi-tile-value mono">
            {Math.round(animHolds)} <span className="kpi-unit">active</span>
          </span>
          <span className="kpi-tile-sub">
            {summary.holdExpiringSoon > 0
              ? `${summary.holdExpiringSoon} lock expiring within 30d`
              : 'All other locks honored'}
          </span>
        </button>

        <button type="button" className="kpi-tile" onClick={onOpenCreditMemo}>
          <span className="kpi-tile-label">Recoverable Credits</span>
          <span className="kpi-tile-value mono">
            {formatMoney(Math.round(animClaim), claimPack.currency, 0)}
          </span>
          <span className="kpi-tile-sub">
            {claimPack.lines.length} claim line{claimPack.lines.length === 1 ? '' : 's'} ready
          </span>
        </button>
      </div>

      {/* Row 2: 12-col (5 + 4 + 3) */}
      <div className="bento-row-main">
        {/* Flat White + Blue Line Chart Card */}
        <section className="bento-card chart-card" aria-label="Unit price variance curve">
          <div className="bento-card-head">
            <div>
              <span className="bento-card-title">Unit Price Variance Index</span>
              <div className="bento-card-sub">Highest unit-cost changes across matched SKUs</div>
            </div>
            <div className="peak-callout">
              <span className="peak-callout-val mono">{curveData.peak.label}</span>
              <span className="peak-callout-sku mono">{curveData.peak.sub}</span>
            </div>
          </div>

          <div className="chart-area-wrap">
            <div className="chart-y-axis mono" aria-hidden="true">
              {curveData.yTicks.map((t, i) => (
                <span key={i}>{t}</span>
              ))}
            </div>
            <div className="chart-svg-wrap">
              <svg viewBox="0 0 340 120" className="line-chart-svg" preserveAspectRatio="none">
                <line x1="0" y1="20" x2="340" y2="20" stroke="#F1F5F9" strokeWidth="1" />
                <line x1="0" y1="62" x2="340" y2="62" stroke="#F1F5F9" strokeWidth="1" />
                <line x1="0" y1="104" x2="340" y2="104" stroke="#E5E7EB" strokeWidth="1" />
                <path d={curveData.areaPath} fill="#EFF6FF" />
                <path
                  d={curveData.path}
                  fill="none"
                  stroke="#2563EB"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
                {curveData.points.map((p, idx) => (
                  <circle
                    key={idx}
                    cx={p.x}
                    cy={p.y}
                    r={p.x === curveData.peak.x && p.y === curveData.peak.y ? 4.5 : 3}
                    fill={p.x === curveData.peak.x && p.y === curveData.peak.y ? '#2563EB' : '#FFFFFF'}
                    stroke="#2563EB"
                    strokeWidth="1.8"
                  />
                ))}
              </svg>
              <div className="chart-x-axis mono">
                {curveData.labels.map((lbl, i) => (
                  <span key={`${lbl}-${i}`}>{lbl}</span>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 5x4 Circle Stability Matrix (Blue + Light Grey Hatched) */}
        <section className="bento-card matrix-card" aria-label="SKU volume stability matrix">
          <div className="bento-card-head">
            <span className="bento-card-title">SKU Price Stability</span>
            <span className="bento-mini-meta mono">{safeCount}/{comparableTotal} safe</span>
          </div>

          <div className="circle-matrix" role="img" aria-label={`${healthPct}% stable or cheaper SKUs`}>
            {Array.from({ length: 20 }).map((_, idx) => {
              const isSafe = idx < filledCircles;
              return (
                <span
                  key={idx}
                  className={`matrix-dot ${isSafe ? 'filled' : 'hatched'}`}
                  style={{ animationDelay: `${idx * 18}ms` }}
                />
              );
            })}
          </div>

          <div className="bento-matrix-foot">
            <span className="matrix-pct mono">{Math.round(animHealthPct)}% Stability</span>
            <span className="bento-mini-meta">
              {Math.max(0, comparableTotal - safeCount)} of {comparableTotal} fluctuating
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
                {summary.holdViolated} holds · {summary.shrinkflation} shrink
              </span>
            </div>
            <button
              type="button"
              className="btn-black-pill"
              onClick={() => onSelectFilter(activeFilter === 'alerts' ? 'all' : 'alerts')}
            >
              {activeFilter === 'alerts' ? 'Show All' : 'Review Now'}
            </button>
          </section>

          <section className="bento-card compact-card">
            <div className="compact-copy">
              <span className="bento-card-title">Credit Claimable</span>
              <span className="compact-num mono">
                {formatMoney(Math.round(animClaim), claimPack.currency, 0)}
              </span>
              <span className="bento-mini-meta">
                Identified overcharges
              </span>
            </div>
            <button
              type="button"
              className="btn-black-pill"
              onClick={onOpenCreditMemo}
            >
              Claim Credit
            </button>
          </section>
        </div>
      </div>

      {/* Row 3: 12-col (8 + 4) */}
      <div className="bento-row-sub">
        {/* Flat Blue / Black / Grey Dot-Matrix Distribution Chart */}
        <section className="bento-card dotchart-card" aria-label="SKU change distribution chart">
          <div className="bento-card-head">
            <div>
              <span className="bento-card-title">SKU Variance Distribution</span>
              <div className="bento-card-sub">
                Click any column to filter audited rows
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
                  className={`dotmatrix-col ${isSelected ? 'selected' : ''} ${isDimmed ? 'dimmed' : ''}`}
                  onMouseEnter={() => setHoveredCol(ci)}
                  onMouseLeave={() => setHoveredCol(null)}
                  onClick={() => onSelectFilter(isSelected ? 'all' : col.key)}
                  aria-label={`Filter by ${col.label}: ${col.count}`}
                >
                  <span className="dotmatrix-count mono">{col.count}</span>
                  <span className="dotmatrix-dots" aria-hidden="true">
                    {Array.from({ length: 8 }).map((_, ri) => {
                      const fromBottom = 7 - ri;
                      const isLit = fromBottom < col.activeDots;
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

        {/* Solid Black Action Insight Card with Solid Blue Button (No Gradient) */}
        <section className="bento-card insight-solid-black" aria-label="Top profit fix recommendation">
          <div className="insight-top">
            <span className="insight-kicker">Action Insight</span>
            <h3 className="insight-headline">
              {insight ? insight.headline : 'All Prices Within Threshold'}
            </h3>
            <p className="insight-body">
              {insight
                ? insight.detail
                : 'No price-hold breaches, shrinkflation, or hikes crossed your alert limit in this comparison.'}
            </p>
          </div>

          <div className="insight-foot">
            <button
              type="button"
              className="btn-blue-solid"
              onClick={insight?.source === 'recipe' ? onOpenRecipes : onOpenCreditMemo}
            >
              {insight?.source === 'recipe' ? 'View Menu Ripple' : 'Open Credit Memo'}
              <ArrowRight size={14} />
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
