import React, { useMemo } from 'react';
import { CATEGORY_COLORS, CATEGORY_ICONS, formatBytes } from '../utils';

interface RingSegment {
  category: string;
  size: number;
  percent: number;
  color: string;
}

interface StorageHealthRingProps {
  categorySizes: Record<string, number>;
  totalSize: number;
  size?: number;
  strokeWidth?: number;
  label?: string;
}

export function StorageHealthRing({
  categorySizes,
  totalSize,
  size = 220,
  strokeWidth = 28,
  label,
}: StorageHealthRingProps) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const center = size / 2;

  const segments: RingSegment[] = useMemo(() => {
    return Object.entries(categorySizes)
      .map(([category, catSize]) => ({
        category,
        size: catSize,
        percent: totalSize > 0 ? (catSize / totalSize) * 100 : 0,
        color: CATEGORY_COLORS[category] || '#888',
      }))
      .filter(s => s.percent >= 0.5) // hide tiny segments
      .sort((a, b) => b.percent - a.percent);
  }, [categorySizes, totalSize]);

  // Calculate SVG arc offsets
  const arcs = useMemo(() => {
    let offset = 0;
    return segments.map((seg) => {
      const dashLength = (seg.percent / 100) * circumference;
      const gap = circumference - dashLength;
      const arc = {
        ...seg,
        dashArray: `${dashLength} ${gap}`,
        dashOffset: -offset,
      };
      offset += dashLength;
      return arc;
    });
  }, [segments, circumference]);

  // Top 5 for the legend
  const legendItems = segments.slice(0, 6);

  return (
    <div className="health-ring-container">
      <div className="health-ring-svg-wrapper">
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
          {/* Background ring */}
          <circle
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            stroke="var(--wd-bg-elevated)"
            strokeWidth={strokeWidth}
          />
          {/* Category arcs */}
          {arcs.map((arc) => (
            <circle
              key={arc.category}
              cx={center}
              cy={center}
              r={radius}
              fill="none"
              stroke={arc.color}
              strokeWidth={strokeWidth - 2}
              strokeDasharray={arc.dashArray}
              strokeDashoffset={arc.dashOffset}
              strokeLinecap="round"
              transform={`rotate(-90 ${center} ${center})`}
              className="ring-segment"
              opacity={0.85}
            />
          ))}
          {/* Center text */}
          <text
            x={center}
            y={center - 10}
            textAnchor="middle"
            className="ring-center-value"
            fill="var(--wd-text-primary)"
            fontSize="22"
            fontWeight="800"
          >
            {formatBytes(totalSize)}
          </text>
          <text
            x={center}
            y={center + 14}
            textAnchor="middle"
            className="ring-center-label"
            fill="var(--wd-text-muted)"
            fontSize="11"
            fontWeight="500"
          >
            {label || 'Total Size'}
          </text>
        </svg>
      </div>

      {/* Legend */}
      <div className="health-ring-legend">
        {legendItems.map((item) => (
          <div key={item.category} className="ring-legend-row">
            <span className="ring-legend-dot" style={{ backgroundColor: item.color }} />
            <span className="ring-legend-icon">{CATEGORY_ICONS[item.category] || '📁'}</span>
            <span className="ring-legend-cat">{item.category}</span>
            <span className="ring-legend-size">{formatBytes(item.size)}</span>
            <span className="ring-legend-pct">{item.percent.toFixed(1)}%</span>
          </div>
        ))}
        {segments.length > 6 && (
          <div className="ring-legend-row muted">
            <span className="ring-legend-dot" style={{ backgroundColor: '#666' }} />
            <span className="ring-legend-cat">+{segments.length - 6} more</span>
          </div>
        )}
      </div>
    </div>
  );
}
