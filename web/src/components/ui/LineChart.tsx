import { useState } from "react";

export interface ChartPoint {
  label: string;
  value: number;
}

export function LineChart({
  points,
  unit,
  color = "#B7F34A",
  emptyTitle = "No entries yet",
  emptyHint = "Log at least two sessions to see your trend.",
}: {
  points: ChartPoint[];
  unit: string;
  color?: string;
  emptyTitle?: string;
  emptyHint?: string;
}) {
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  if (points.length < 2) {
    return (
      <div className="fc-chart-empty">
        <strong>{emptyTitle}</strong>
        <span>{emptyHint}</span>
      </div>
    );
  }

  const values = points.map((p) => p.value);
  const rawMax = Math.max(...values);
  const rawMin = Math.min(...values);
  const span = rawMax - rawMin || Math.max(1, rawMax * 0.1);
  const padMin = rawMin - span * 0.1;
  const padMax = rawMax + span * 0.1;
  const totalSpan = padMax - padMin || 1;

  const w = 340;
  const h = 136;
  const left = 10;
  const right = 330;
  const top = 18;
  const bottom = 108;

  const coords = points.map((p, idx) => {
    const x = left + (idx / (points.length - 1)) * (right - left);
    const y = bottom - ((p.value - padMin) / totalSpan) * (bottom - top);
    return { x, y, ...p };
  });

  const linePoints = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
  const areaPoints = `${coords[0].x.toFixed(1)},${bottom} ${linePoints} ${coords[coords.length - 1].x.toFixed(1)},${bottom}`;
  const gradId = `fc-grad-${unit.replace(/[^a-zA-Z0-9]/g, "")}-${color.replace(/[^a-zA-Z0-9]/g, "")}`;
  const selected = activeIdx !== null ? coords[activeIdx] : coords[coords.length - 1];

  return (
    <div className="fc-chart-box">
      <div className="fc-chart-tooltip-bar">
        <span className="fc-muted-sm">
          {points[0].label} — {points[points.length - 1].label}
        </span>
        <span className="fc-chart-active-val tabular" key={selected.label}>
          {selected.label}: <strong>{Math.round(selected.value * 10) / 10} {unit}</strong>
        </span>
      </div>

      <svg viewBox={`0 0 ${w} ${h}`} className="fc-chart-svg" role="img" aria-label={`Trend chart in ${unit}`}>
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.26" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>

        {[0.25, 0.5, 0.75, 1].map((frac) => {
          const gy = top + (1 - frac) * (bottom - top);
          return (
            <line
              key={frac}
              x1={left}
              x2={right}
              y1={gy}
              y2={gy}
              stroke="rgba(255,255,255,0.06)"
              strokeDasharray="3 3"
            />
          );
        })}

        <polygon points={areaPoints} fill={`url(#${gradId})`} className="fc-chart-area" />
        <polyline
          points={linePoints}
          fill="none"
          stroke={color}
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          pathLength={1000}
          className="fc-chart-line"
        />

        {coords.map((c, idx) => {
          const isSelected = (activeIdx ?? coords.length - 1) === idx;
          return (
            <g key={idx}>
              <circle
                cx={c.x}
                cy={c.y}
                r={isSelected ? 4.5 : 2.5}
                fill={isSelected ? "#090B09" : color}
                stroke={color}
                strokeWidth={isSelected ? 2.5 : 0}
                style={{ transition: "r 140ms ease, stroke-width 140ms ease" }}
              />
              <circle
                cx={c.x}
                cy={c.y}
                r={14}
                fill="transparent"
                style={{ cursor: "pointer" }}
                onMouseEnter={() => setActiveIdx(idx)}
                onClick={() => setActiveIdx(idx)}
              />
            </g>
          );
        })}

        <text x={left} y={13} fill="#929A8E" fontSize="9.5">
          {Math.round(rawMax * 10) / 10} {unit}
        </text>
        <text x={left} y={128} fill="#626B60" fontSize="9.5">
          {Math.round(rawMin * 10) / 10} {unit}
        </text>
        <text x={right} y={128} fill="#929A8E" fontSize="9.5" textAnchor="end">
          {points[points.length - 1].label}
        </text>
      </svg>
    </div>
  );
}
