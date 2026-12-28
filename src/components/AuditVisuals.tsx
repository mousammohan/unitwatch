import { useState } from 'react';
import type { AuditSummary } from '../engine/types';

export type VisualFilterKey =
  | 'all'
  | 'hold_violated'
  | 'shrinkflation'
  | 'increased'
  | 'needs_review'
  | 'warnings'
  | 'decreased'
  | 'new'
  | 'removed'
  | 'unchanged';

interface Segment {
  key: VisualFilterKey;
  label: string;
  count: number;
  color: string;
}

interface AuditVisualBreakdownProps {
  summary: AuditSummary;
  activeFilter: string;
  onSelectFilter: (key: VisualFilterKey) => void;
}

export function AuditVisualBreakdown({
  summary,
  activeFilter,
  onSelectFilter,
}: AuditVisualBreakdownProps) {
  const [hovered, setHovered] = useState<string | null>(null);

  const allSegments: Segment[] = [
    { key: 'hold_violated', label: 'Hold Breached', count: summary.holdViolated, color: '#b91c1c' },
    { key: 'shrinkflation', label: 'Shrinkflation', count: summary.shrinkflation, color: '#ea580c' },
    { key: 'increased', label: 'Increased', count: summary.increased, color: '#c2410c' },
    { key: 'needs_review', label: 'Needs Review', count: summary.needsReview, color: '#d97706' },
    {
      key: 'warnings',
      label: 'Warnings / Unit',
      count: summary.dataWarnings + summary.incompatible,
      color: '#b45309',
    },
    { key: 'new', label: 'New', count: summary.added, color: '#2563eb' },
    { key: 'removed', label: 'Removed', count: summary.removed, color: '#64748b' },
    { key: 'decreased', label: 'Decreased', count: summary.decreased, color: '#0d7a6e' },
    { key: 'unchanged', label: 'Unchanged', count: summary.unchanged, color: '#cbd5e1' },
  ];
  const rawSegments = allSegments.filter((s) => s.count > 0);

  const total = rawSegments.reduce((acc, s) => acc + s.count, 0) || 1;
  const radius = 42;
  const circumference = 2 * Math.PI * radius;

  const SHORT_CENTER: Record<string, string> = {
    hold_violated: 'Holds',
    shrinkflation: 'Shrink',
    increased: 'Up',
    needs_review: 'Review',
    warnings: 'Warnings',
    new: 'New',
    removed: 'Removed',
    decreased: 'Down',
    unchanged: 'Same',
  };

  let offsetAcc = 0;
  const donutSlices = rawSegments.map((s) => {
    const frac = s.count / total;
    const len = frac * circumference;
    const dashOffset = -offsetAcc;
    offsetAcc += len;
    return { ...s, len, dashOffset, pct: Math.round(frac * 100) };
  });

  const activeSeg = rawSegments.find((s) => s.key === hovered || s.key === activeFilter);
  const displayCenterCount = activeSeg ? activeSeg.count : summary.totalRows;
  const displayCenterLabel = activeSeg ? (SHORT_CENTER[activeSeg.key] ?? activeSeg.label) : 'Total rows';

  return (
    <section className="visual-strip card" aria-label="Audit breakdown chart">
      <div className="visual-donut-wrap">
        <svg viewBox="0 0 112 112" className="visual-donut" role="img" aria-label="Status breakdown donut chart">
          <circle
            cx="56"
            cy="56"
            r={radius}
            fill="none"
            stroke="#ecece6"
            strokeWidth="12"
          />
          {donutSlices.map((slice) => {
            const isActive = hovered === slice.key || activeFilter === slice.key;
            return (
              <circle
                key={slice.key}
                cx="56"
                cy="56"
                r={radius}
                fill="none"
                stroke={slice.color}
                strokeWidth={isActive ? 15 : 12}
                strokeDasharray={`${Math.max(slice.len - 1.5, 1)} ${circumference}`}
                strokeDashoffset={slice.dashOffset}
                transform="rotate(-90 56 56)"
                className="donut-slice"
                onMouseEnter={() => setHovered(slice.key)}
                onMouseLeave={() => setHovered(null)}
                onClick={() =>
                  onSelectFilter(activeFilter === slice.key ? 'all' : slice.key)
                }
              />
            );
          })}
        </svg>
        <div className="donut-center">
          <span className="donut-num mono">{displayCenterCount}</span>
          <span className="donut-sub">{displayCenterLabel}</span>
        </div>
      </div>

      <div className="visual-right">
        <div className="visual-head">
          <span className="visual-title">Price List Health Mix</span>
          <span className="visual-hint">Click any bar or slice to filter table</span>
        </div>

        <div className="stacked-bar" role="group" aria-label="Proportional status bar">
          {donutSlices.map((slice) => {
            const isDimmed = hovered !== null && hovered !== slice.key;
            return (
              <button
                key={slice.key}
                type="button"
                className={`stacked-seg ${isDimmed ? 'dimmed' : ''}`}
                style={{
                  width: `${(slice.count / total) * 100}%`,
                  background: slice.color,
                }}
                title={`${slice.label}: ${slice.count} (${slice.pct}%)`}
                aria-label={`Filter by ${slice.label}: ${slice.count}`}
                onMouseEnter={() => setHovered(slice.key)}
                onMouseLeave={() => setHovered(null)}
                onClick={() =>
                  onSelectFilter(activeFilter === slice.key ? 'all' : slice.key)
                }
              />
            );
          })}
        </div>

        <div className="visual-legend">
          {donutSlices.map((slice) => {
            const isActive = activeFilter === slice.key;
            return (
              <button
                key={slice.key}
                type="button"
                className={`legend-chip ${isActive ? 'active' : ''}`}
                onMouseEnter={() => setHovered(slice.key)}
                onMouseLeave={() => setHovered(null)}
                onClick={() =>
                  onSelectFilter(activeFilter === slice.key ? 'all' : slice.key)
                }
              >
                <span className="legend-dot" style={{ background: slice.color }} />
                <span>{slice.label}</span>
                <strong className="mono">{slice.count}</strong>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
