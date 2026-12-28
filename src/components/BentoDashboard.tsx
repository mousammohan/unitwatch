import { useMemo, useState } from 'react';
import { ArrowRight, Sparkles } from 'lucide-react';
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

/**
 * Generates a smooth SVG path through points using Catmull-Rom / quadratic midpoints.
 */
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
  const animHealthPct = useCountUp(healthPct, 520);
  const animAlerts = useCountUp(alertsTotal, 420);
  const animClaim = useCountUp(claimPack.totalClaim, 520);
  const animMonthly = useCountUp(summary.monthlyNetImpact, 520);

  // CoreFlow Card 1: Sage-green spline curve (shows unit-cost delta % across top changed SKUs)
  const curveData = useMemo(() => {
    const items = result.rows
      .filter((r) => r.deltaUnitPct !== null)
      .sort((a, b) => (a.deltaUnitPct ?? 0) - (b.deltaUnitPct ?? 0))
      .slice(-8);

    if (items.length < 2) {
      return {
        path: 'M 10 88 C 80 88, 130 62, 195 66 C 250 70, 290 48, 340 52',
        areaPath: 'M 10 88 C 80 88, 130 62, 195 66 C 250 70, 290 48, 340 52 L 340 120 L 10 120 Z',
        peak: { x: 290, y: 48, label: 'Ready', sub: 'Add qty for curve' },
        labels: ['Prev', 'Curr'],
        points: [] as Array<{ x: number; y: number }>,
      };
    }

    const vals = items.map((r) => r.deltaUnitPct ?? 0);
    const minV = Math.min(0, ...vals);
    const maxV = Math.max(10, ...vals);
    const span = Math.max(1, maxV - minV);
    const w = 320;
    const padX = 14;
    const topY = 26;
    const botY = 98;

    const pts = items.map((r, i) => {
      const x = padX + (i / (items.length - 1)) * (w - padX * 2);
      const norm = ((r.deltaUnitPct ?? 0) - minV) / span;
      const y = botY - norm * (botY - topY);
      return { x, y, row: r };
    });

    const peakPt = pts.reduce((best, p) => (p.y < best.y ? p : best), pts[0]);
    const path = buildSmoothPath(pts);
    const areaPath = `${path} L ${pts[pts.length - 1].x.toFixed(1)} 118 L ${pts[0].x.toFixed(1)} 118 Z`;

    return {
      path,
      areaPath,
      peak: {
        x: peakPt.x,
        y: peakPt.y,
        label: `${(peakPt.row.deltaUnitPct ?? 0) > 0 ? '+' : ''}${peakPt.row.deltaUnitPct}%`,
        sub: peakPt.row.sku,
      },
      labels: items.slice(0, 6).map((r) => r.sku.replace(/-NEW$/i, '').slice(0, 7).replace(/[-_\s]+$/, '')),
      points: pts,
    };
  }, [result.rows]);

  // CoreFlow Card 2: 5 x 4 = 20 circles health matrix
  const filledCircles = Math.round((healthPct / 100) * 20);
  const circleShades = ['#3d7a47', '#539459', '#6fab70', '#97c794', '#3d7a47'];

  // Merivo Row 2 Left: Multi-color dot-matrix category/SKU chart
  const dotColumns = useMemo(() => {
    const groups: Array<{
      key: BentoFilterKey;
      label: string;
      count: number;
      color: string;
      tier: 'good' | 'warn' | 'bad' | 'neutral';
    }> = [
      { key: 'hold_violated', label: 'Holds', count: summary.holdViolated, color: '#dc2626', tier: 'bad' },
      { key: 'shrinkflation', label: 'Shrink', count: summary.shrinkflation, color: '#ea580c', tier: 'bad' },
      { key: 'increased', label: 'Hikes', count: summary.increased, color: '#f97316', tier: 'warn' },
      { key: 'needs_review', label: 'Review', count: summary.needsReview, color: '#f59e0b', tier: 'warn' },
      { key: 'warnings', label: 'Warnings', count: summary.dataWarnings + summary.incompatible, color: '#eab308', tier: 'warn' },
      { key: 'decreased', label: 'Drops', count: summary.decreased, color: '#16a34a', tier: 'good' },
      { key: 'unchanged', label: 'Stable', count: summary.unchanged, color: '#22c55e', tier: 'good' },
      { key: 'new', label: 'New', count: summary.added, color: '#3b82f6', tier: 'neutral' },
      { key: 'removed', label: 'Removed', count: summary.removed, color: '#94a3b8', tier: 'neutral' },
    ];
    const maxCount = Math.max(1, ...groups.map((g) => g.count));
    return groups.map((g) => ({
      ...g,
      activeDots: g.count === 0 ? 0 : Math.max(1, Math.round((g.count / maxCount) * 8)),
    }));
  }, [summary]);

  // Also show top 6 SKUs in mini dot sparkline
  const topSkuCount = (row: AuditRow) => Math.abs(row.deltaUnitPct ?? 0);
  const maxShockRow = useMemo(() => {
    const arr = result.rows.filter((r) => r.deltaUnitPct !== null && r.deltaUnitPct > 0);
    if (arr.length === 0) return null;
    return arr.reduce((best, r) => (topSkuCount(r) > topSkuCount(best) ? r : best), arr[0]);
  }, [result.rows]);

  return (
    <div className="bento-dashboard">
      {/* Row 1: CoreFlow 3-column Bento */}
      <div className="bento-top-grid">
        {/* Card 1: Sage-green smooth curve card */}
        <section className="bento-card bento-sage" aria-label="Monthly impact trend">
          <div className="bento-sage-head">
            <div>
              <div className="bento-sage-val mono">
                {summary.monthlyNetImpact > 0 ? '+' : ''}
                {formatMoney(Math.round(animMonthly), summary.currency, 0)}
                <span className="bento-sage-unit">/mo</span>
              </div>
              <div className="bento-sage-sub">
                {summary.hasExplicitQty
                  ? `${formatMoney(summary.annualNetImpact, summary.currency, 0)}/yr projected drift`
                  : 'Unit-cost drift across matched SKUs'}
              </div>
            </div>
            <div className="bento-peak-pill">
              <div className="bento-peak-val mono">{curveData.peak.label}</div>
              <div className="bento-peak-sub">{curveData.peak.sub}</div>
            </div>
          </div>

          <svg viewBox="0 0 320 120" className="bento-sage-svg" preserveAspectRatio="none">
            <defs>
              <linearGradient id="sageAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="rgba(255,255,255,0.42)" />
                <stop offset="100%" stopColor="rgba(255,255,255,0.02)" />
              </linearGradient>
            </defs>
            <path d={curveData.areaPath} fill="url(#sageAreaGrad)" className="sage-area" />
            <path
              d={curveData.path}
              fill="none"
              stroke="rgba(255,255,255,0.92)"
              strokeWidth="2.6"
              strokeLinecap="round"
              className="sage-line"
            />
            {curveData.peak && curveData.points.length > 0 && (
              <>
                <line
                  x1={curveData.peak.x}
                  y1={curveData.peak.y}
                  x2={curveData.peak.x}
                  y2={116}
                  stroke="rgba(255,255,255,0.55)"
                  strokeDasharray="3 3"
                  strokeWidth="1.2"
                />
                <circle
                  cx={curveData.peak.x}
                  cy={curveData.peak.y}
                  r="4.5"
                  fill="#ffffff"
                  stroke="#3b6e41"
                  strokeWidth="2"
                />
              </>
            )}
          </svg>

          <div className="bento-sage-axis">
            {curveData.labels.map((lbl, i) => (
              <span key={`${lbl}-${i}`}>{lbl}</span>
            ))}
          </div>
        </section>

        {/* Card 2: CoreFlow 5x4 Circle Matrix Health Score */}
        <section className="bento-card bento-matrix-card" aria-label="Price list stability score">
          <div className="bento-card-head">
            <span className="bento-card-title">Price Stability Score</span>
            <span className="bento-mini-meta">{safeCount}/{comparableTotal} safe</span>
          </div>

          <div className="circle-matrix" role="img" aria-label={`${healthPct}% stable or cheaper SKUs`}>
            {Array.from({ length: 20 }).map((_, idx) => {
              const isSafe = idx < filledCircles;
              const shade = circleShades[idx % circleShades.length];
              return (
                <span
                  key={idx}
                  className={`matrix-dot ${isSafe ? 'filled' : 'hatched'}`}
                  style={{
                    backgroundColor: isSafe ? shade : undefined,
                    animationDelay: `${idx * 22}ms`,
                  }}
                />
              );
            })}
          </div>

          <div className="bento-matrix-foot">
            <span className="bento-big-num mono">{Math.round(animHealthPct)}%</span>
            <span className="bento-matrix-delta">
              {summary.decreased > 0 ? `+${summary.decreased} cheaper` : `${alertsTotal} need action`}
            </span>
          </div>
        </section>

        {/* Card 3: CoreFlow Stacked Compact Cards with Black Pill Buttons */}
        <div className="bento-stack-col">
          <section className="bento-card bento-compact">
            <div className="bento-compact-top">
              <span className="bento-card-title">Action Needed</span>
              <span className="bento-mini-meta">
                {summary.holdViolated} holds · {summary.shrinkflation} shrink
              </span>
            </div>
            <div className="bento-compact-bottom">
              <span className="bento-big-num mono">{Math.round(animAlerts)}</span>
              <button
                type="button"
                className="pill-btn-dark"
                onClick={() => onSelectFilter(activeFilter === 'alerts' ? 'all' : 'alerts')}
              >
                {activeFilter === 'alerts' ? 'Show all' : 'See more'}
              </button>
            </div>
          </section>

          <section className="bento-card bento-compact">
            <div className="bento-compact-top">
              <span className="bento-card-title">Credit Claimable</span>
              <span className="bento-mini-meta">
                {claimPack.lines.length} claim line{claimPack.lines.length === 1 ? '' : 's'}
              </span>
            </div>
            <div className="bento-compact-bottom">
              <span className="bento-big-num mono">
                {formatMoney(Math.round(animClaim), claimPack.currency, 0)}
              </span>
              <button
                type="button"
                className="pill-btn-dark"
                onClick={onOpenCreditMemo}
              >
                Open memo
              </button>
            </div>
          </section>
        </div>
      </div>

      {/* Row 2: Merivo Dot-Matrix Column Chart + CoreFlow Coral-Orange Highlight Card */}
      <div className="bento-mid-grid">
        {/* Merivo-style Dot-Matrix Breakdown Chart */}
        <section className="bento-card bento-dotchart-card" aria-label="SKU change distribution chart">
          <div className="bento-dotchart-head">
            <div>
              <div className="bento-card-title">Unit-Cost Distribution</div>
              <div className="bento-dotchart-sub">
                {summary.totalRows} rows audited · click any column to filter
              </div>
            </div>
            <div className="bento-dotchart-badges">
              {maxShockRow && (
                <span className="bento-soft-pill warn">
                  Max spike <strong>+{maxShockRow.deltaUnitPct}%</strong> ({maxShockRow.sku})
                </span>
              )}
              <div className="bento-dot-legend">
                <span><i style={{ background: '#16a34a' }} />Safe</span>
                <span><i style={{ background: '#f59e0b' }} />Review</span>
                <span><i style={{ background: '#ea580c' }} />Alert</span>
              </div>
            </div>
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
                      const dotIdxFromBottom = 7 - ri;
                      const isLit = dotIdxFromBottom < col.activeDots;
                      return (
                        <span
                          key={ri}
                          className={`dm-dot ${isLit ? 'lit' : ''}`}
                          style={{
                            backgroundColor: isLit ? col.color : undefined,
                            transitionDelay: `${ri * 14}ms`,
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

        {/* CoreFlow Coral-Orange Gradient Highlight Card (Zero-AI Fix 1 Thing!) */}
        <section className="bento-card bento-coral" aria-label="Top profit fix recommendation">
          <div className="bento-coral-top">
            <span className="bento-coral-kicker">
              <Sparkles size={13} />
              Zero-AI Action Insight
            </span>
            <h3 className="bento-coral-title">
              {insight ? insight.headline : 'All Prices Look Clean'}
            </h3>
            <p className="bento-coral-body">
              {insight
                ? insight.detail
                : 'No urgent price-hold breaches, shrinkflation, or hikes crossed your threshold in this comparison.'}
            </p>
          </div>

          <div className="bento-coral-bottom">
            {insight && (
              <div className="bento-coral-metric mono">
                {formatMoney(insight.savingsMonthly, insight.currency, 0)}/mo
                <span>{formatMoney(insight.savingsAnnual, insight.currency, 0)}/yr</span>
              </div>
            )}
            <button
              type="button"
              className="bento-coral-btn"
              onClick={
                insight?.source === 'recipe' ? onOpenRecipes : onOpenCreditMemo
              }
            >
              {insight?.source === 'recipe' ? 'View Menu Ripple' : 'Open Credit Memo'}
              <ArrowRight size={15} />
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
