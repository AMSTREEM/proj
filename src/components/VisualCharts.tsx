import React, { useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import {
  AgencyClient,
  ClientStage,
  CurrencyCode,
  HabitItem,
  ProjectOrGoal,
  TaskItem,
} from '../types/os';
import {
  addDaysIso,
  buildConstellationGraph,
  ConstellationDomain,
  ConstellationNode,
  formatCurrency,
  getCurrencyMeta,
  getMonthDaysIso,
  getSolarWindowInfo,
  SOLAR_MAX_HOUR,
  SOLAR_MIN_HOUR,
  solarAngleToTime,
  solarTimeToAngle,
  toLocalIsoDate,
} from '../utils/osLogic';

export interface RadarPoint {
  label: string;
  score: number; // 0..100
}

// ============================================================================
// 1. OVERVIEW — MINIMALIST LIVE LIFE CONSTELLATION
// ============================================================================
export const LifeConstellationMap: React.FC<{
  projects: ProjectOrGoal[];
  tasks: TaskItem[];
  activeDomainFilter: ConstellationDomain | null;
  onSelectDomainFilter: (domain: ConstellationDomain | null) => void;
}> = ({ projects, tasks, activeDomainFilter, onSelectDomainFilter }) => {
  const [hoveredNode, setHoveredNode] = useState<ConstellationNode | null>(null);
  const graph = useMemo(() => buildConstellationGraph(projects, tasks), [projects, tasks]);

  const totalItems = projects.length + tasks.length;

  return (
    <div className="space-y-2">
      <div className="relative bg-zinc-50 dark:bg-[#000000] border border-zinc-200 dark:border-[#141416] rounded-[2px]">
        <svg
          viewBox={`0 0 ${graph.width} ${graph.height}`}
          className="w-full h-[196px] block select-none"
          role="img"
          aria-label="Live Life Constellation mapping Goals, Projects, and Tasks across Personal, Academics, and Agency"
        >
          <defs>
            <filter id="crimsonMicroGlow" x="-40%" y="-40%" width="180%" height="180%">
              <feDropShadow dx="0" dy="0" stdDeviation="2.5" floodColor="#EF4444" floodOpacity="0.45" />
            </filter>
          </defs>

          {/* Subtle crosshair calibration ticks */}
          <line
            x1={graph.width / 2}
            y1="8"
            x2={graph.width / 2}
            y2={graph.height - 8}
            stroke="currentColor"
            strokeWidth="0.5"
            strokeDasharray="2 4"
            className="text-zinc-200 dark:text-[#141416]"
          />
          <line
            x1="12"
            y1={graph.height / 2}
            x2={graph.width - 12}
            y2={graph.height / 2}
            stroke="currentColor"
            strokeWidth="0.5"
            strokeDasharray="2 4"
            className="text-zinc-200 dark:text-[#141416]"
          />

          {/* Hairline 0.75px filaments */}
          {graph.edges.map((edge) => {
            const dimmed = activeDomainFilter !== null && edge.domain !== activeDomainFilter;
            const isTriad = edge.id.startsWith('triad-');
            return (
              <line
                key={edge.id}
                x1={edge.x1}
                y1={edge.y1}
                x2={edge.x2}
                y2={edge.y2}
                stroke="currentColor"
                strokeWidth="0.75"
                strokeDasharray={isTriad ? '2 3' : undefined}
                className={`transition-opacity duration-200 ${
                  dimmed
                    ? 'text-zinc-200/40 dark:text-[#1C1C1F]/40'
                    : isTriad
                      ? 'text-zinc-300/70 dark:text-[#18181B]'
                      : 'text-zinc-300 dark:text-[#1C1C1F]'
                }`}
              />
            );
          })}

          {/* Nodes: Tasks (1.5px), Projects (2.5px white), Goals (4px crimson) */}
          {graph.nodes.map((node) => {
            const dimmed = activeDomainFilter !== null && node.domain !== activeDomainFilter;
            const isHovered = hoveredNode?.id === node.id;
            const isGoal = node.kind === 'goal';
            const isProject = node.kind === 'project';
            return (
              <g
                key={node.id}
                onMouseEnter={() => setHoveredNode(node)}
                onMouseLeave={() => setHoveredNode(null)}
                onClick={() =>
                  onSelectDomainFilter(activeDomainFilter === node.domain ? null : node.domain)
                }
                className="cursor-pointer"
                style={{ opacity: dimmed ? 0.25 : node.done ? 0.45 : 1 }}
              >
                <circle cx={node.x} cy={node.y} r={9} fill="transparent" />
                {isGoal ? (
                  <circle
                    cx={node.x}
                    cy={node.y}
                    r={isHovered ? 5.2 : 4}
                    fill="#EF4444"
                    filter="url(#crimsonMicroGlow)"
                    className="transition-all duration-150"
                  />
                ) : isProject ? (
                  <circle
                    cx={node.x}
                    cy={node.y}
                    r={isHovered ? 3.8 : 2.5}
                    className="fill-zinc-900 dark:fill-[#FAFAFA] transition-all duration-150"
                  />
                ) : (
                  <circle
                    cx={node.x}
                    cy={node.y}
                    r={isHovered ? 2.6 : 1.5}
                    className="fill-zinc-500 dark:fill-[#52525B] transition-all duration-150"
                  />
                )}
              </g>
            );
          })}

          {/* Domain Anchor Stars */}
          {graph.anchors.map((anchor) => {
            const isActive = activeDomainFilter === anchor.domain;
            const labelY = anchor.domain === 'student' ? anchor.y - 16 : anchor.y + 20;
            return (
              <g
                key={anchor.domain}
                onClick={() =>
                  onSelectDomainFilter(activeDomainFilter === anchor.domain ? null : anchor.domain)
                }
                className="cursor-pointer group"
              >
                <circle
                  cx={anchor.x}
                  cy={anchor.y}
                  r={7}
                  fill="none"
                  stroke={isActive ? '#EF4444' : 'currentColor'}
                  strokeWidth="0.75"
                  className={isActive ? '' : 'text-zinc-300 dark:text-[#27272A]'}
                />
                <circle
                  cx={anchor.x}
                  cy={anchor.y}
                  r={2}
                  fill={isActive ? '#EF4444' : 'currentColor'}
                  className={isActive ? '' : 'text-zinc-800 dark:text-[#FAFAFA]'}
                />
                <text
                  x={anchor.x}
                  y={labelY}
                  textAnchor="middle"
                  fontSize="9"
                  className={`font-mono tracking-[0.1em] uppercase transition-colors ${
                    isActive
                      ? 'fill-[#EF4444] font-semibold'
                      : 'fill-zinc-500 dark:fill-[#71717A]'
                  }`}
                >
                  {anchor.label} · {anchor.openTasks}
                </text>
              </g>
            );
          })}
        </svg>

        {totalItems === 0 && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-zinc-500 dark:text-[#52525B]">
              No active nodes plotted
            </span>
          </div>
        )}
      </div>

      {/* Monospace Telemetry Readout Footer */}
      <div className="flex items-center justify-between gap-2 min-h-[18px] text-[10px] font-mono tabular-nums">
        {hoveredNode ? (
          <span className="truncate text-zinc-900 dark:text-[#FAFAFA]">
            <span className={hoveredNode.kind === 'goal' ? 'text-[#EF4444]' : 'text-zinc-500 dark:text-[#71717A]'}>
              [{hoveredNode.kind.toUpperCase()}]
            </span>{' '}
            {hoveredNode.title} · <span className="text-zinc-500 dark:text-[#71717A]">{hoveredNode.meta}</span>
          </span>
        ) : (
          <span className="text-zinc-500 dark:text-[#71717A] uppercase tracking-[0.06em]">
            Click anchor to filter queue · <span className="text-[#EF4444]">●</span> Goal · ○ Project
          </span>
        )}
        {activeDomainFilter && (
          <button
            type="button"
            onClick={() => onSelectDomainFilter(null)}
            className="text-[#EF4444] hover:underline uppercase tracking-[0.06em] shrink-0"
          >
            Reset
          </button>
        )}
      </div>
    </div>
  );
};

// ============================================================================
// 2. PRECISION SEMICIRCLE SOLAR / ECLIPSE TIMELINE ARC
// ============================================================================
export const SemicircleSolarArc: React.FC<{
  hourValue: number;
  onChangeHour: (nextHour: number) => void;
  onResetToNow: () => void;
}> = ({ hourValue, onChangeHour, onResetToNow }) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const [dragging, setDragging] = useState(false);

  const width = 260;
  const height = 104;
  const cx = width / 2;
  const cy = 88;
  const radius = 72;

  const angleDeg = solarTimeToAngle(hourValue);
  const rad = (angleDeg * Math.PI) / 180;
  const sunX = cx + radius * Math.cos(rad);
  const sunY = cy - radius * Math.sin(rad);

  const info = getSolarWindowInfo(hourValue);

  const updateFromPointer = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const scaleX = width / rect.width;
    const scaleY = height / rect.height;
    const x = (clientX - rect.left) * scaleX - cx;
    const y = cy - (clientY - rect.top) * scaleY;
    // Clamp y >= 0 for upper semicircle
    const clampedY = Math.max(0, y);
    const deg = (Math.atan2(clampedY, x) * 180) / Math.PI;
    onChangeHour(solarAngleToTime(deg));
  };

  const ticks = [6, 9, 12, 15, 18, 21, 24];

  return (
    <div className="space-y-2 pt-2 border-t border-zinc-200 dark:border-[#141416]">
      <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-[0.08em]">
        <span className="text-zinc-500 dark:text-[#71717A]">Solar Arc · 06–24</span>
        <span className="text-zinc-900 dark:text-[#FAFAFA] tabular-nums">
          {info.timeLabel} · <span className="text-[#EF4444]">{info.windowLabel}</span>
        </span>
      </div>

      <svg
        ref={svgRef}
        viewBox={`0 0 ${width} ${height}`}
        onDoubleClick={onResetToNow}
        onPointerDown={(e) => {
          setDragging(true);
          e.currentTarget.setPointerCapture(e.pointerId);
          updateFromPointer(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (!dragging) return;
          updateFromPointer(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          if (dragging) {
            setDragging(false);
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        }}
        className="w-full h-[94px] cursor-ew-resize touch-none select-none overflow-visible"
        role="slider"
        aria-label="Solar execution timeline scrubber from 06:00 to 24:00"
        aria-valuemin={SOLAR_MIN_HOUR}
        aria-valuemax={SOLAR_MAX_HOUR}
        aria-valuenow={hourValue}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
            e.preventDefault();
            onChangeHour(Math.min(SOLAR_MAX_HOUR, hourValue + 0.5));
          } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
            e.preventDefault();
            onChangeHour(Math.max(SOLAR_MIN_HOUR, hourValue - 0.5));
          }
        }}
      >
        {/* Horizon Baseline */}
        <line
          x1={cx - radius - 10}
          y1={cy}
          x2={cx + radius + 10}
          y2={cy}
          stroke="currentColor"
          strokeWidth="0.75"
          className="text-zinc-200 dark:text-[#18181B]"
        />

        {/* 180° Hairline Track */}
        <path
          d={`M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`}
          fill="none"
          stroke="currentColor"
          strokeWidth="0.75"
          className="text-zinc-300 dark:text-[#27272A]"
        />

        {/* Elapsed Progress Arc in Subtle Crimson */}
        <path
          d={`M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${sunX.toFixed(1)} ${sunY.toFixed(1)}`}
          fill="none"
          stroke="#EF4444"
          strokeWidth="1"
          strokeOpacity="0.65"
        />

        {/* 3-Hour Precision Tick Marks */}
        {ticks.map((hr) => {
          const tDeg = solarTimeToAngle(hr);
          const tRad = (tDeg * Math.PI) / 180;
          const x1 = cx + (radius - 3) * Math.cos(tRad);
          const y1 = cy - (radius - 3) * Math.sin(tRad);
          const x2 = cx + (radius + 3) * Math.cos(tRad);
          const y2 = cy - (radius + 3) * Math.sin(tRad);
          const lx = cx + (radius + 12) * Math.cos(tRad);
          const ly = cy - (radius + 11) * Math.sin(tRad);
          return (
            <g key={hr}>
              <line
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke="currentColor"
                strokeWidth="0.75"
                className="text-zinc-400 dark:text-[#3F3F46]"
              />
              <text
                x={lx}
                y={ly}
                textAnchor="middle"
                dominantBaseline="middle"
                fontSize="8"
                className="font-mono fill-zinc-400 dark:fill-[#52525B]"
              >
                {String(hr).padStart(2, '0')}
              </text>
            </g>
          );
        })}

        {/* Vertical Zenith Drop Indicator */}
        <line
          x1={sunX}
          y1={sunY}
          x2={sunX}
          y2={cy}
          stroke="#EF4444"
          strokeWidth="0.75"
          strokeDasharray="2 2"
          strokeOpacity="0.4"
        />

        {/* Draggable 6px Hollow Crimson Sun Ring */}
        <circle
          cx={sunX}
          cy={sunY}
          r={4}
          fill="#000000"
          stroke="#EF4444"
          strokeWidth="1.5"
          style={{ filter: 'drop-shadow(0 0 6px rgba(239,68,68,0.45))' }}
        />
      </svg>

      <div className="flex items-center justify-between text-[10px] font-mono text-zinc-400 dark:text-[#52525B]">
        <span>Drag arc to preview window</span>
        <button
          type="button"
          onClick={onResetToNow}
          className="hover:text-zinc-900 dark:hover:text-[#FAFAFA] transition-colors"
        >
          Snap Now
        </button>
      </div>
    </div>
  );
};

// ============================================================================
// 3. WHEEL OF LIFE RADAR (MINIMALIST 1PX CONCENTRIC WEB)
// ============================================================================
export const WheelOfLifeRadar: React.FC<{ points: RadarPoint[]; compact?: boolean }> = ({
  points,
  compact = false,
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const size = 250;
  const cx = size / 2;
  const cy = size / 2;
  const maxR = 80;
  const rings = [25, 50, 75, 100];

  const getCoord = (idx: number, value: number) => {
    const angle = (Math.PI * 2 * idx) / points.length - Math.PI / 2;
    const r = (Math.max(12, Math.min(100, value)) / 100) * maxR;
    return {
      x: cx + r * Math.cos(angle),
      y: cy + r * Math.sin(angle),
    };
  };

  const polygonPoints = points
    .map((p, idx) => {
      const { x, y } = getCoord(idx, p.score);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div className="flex flex-col items-center space-y-2">
      <svg
        viewBox={`0 0 ${size} ${size}`}
        className={`w-full overflow-visible ${compact ? 'max-w-[205px]' : 'max-w-[248px]'}`}
        role="img"
        aria-label="Wheel of Life balance radar chart"
      >
        {rings.map((ring) => {
          const ringPts = points
            .map((_, idx) => {
              const angle = (Math.PI * 2 * idx) / points.length - Math.PI / 2;
              const r = (ring / 100) * maxR;
              return `${(cx + r * Math.cos(angle)).toFixed(1)},${(cy + r * Math.sin(angle)).toFixed(1)}`;
            })
            .join(' ');
          return (
            <polygon
              key={ring}
              points={ringPts}
              fill="none"
              stroke="currentColor"
              strokeWidth="0.75"
              className="text-zinc-200 dark:text-[#18181B]"
            />
          );
        })}

        {points.map((p, idx) => {
          const angle = (Math.PI * 2 * idx) / points.length - Math.PI / 2;
          const x2 = cx + maxR * Math.cos(angle);
          const y2 = cy + maxR * Math.sin(angle);
          const lx = cx + (maxR + 22) * Math.cos(angle);
          const ly = cy + (maxR + 18) * Math.sin(angle);
          const isHovered = hoveredIdx === idx;
          return (
            <g key={p.label}>
              <line
                x1={cx}
                y1={cy}
                x2={x2}
                y2={y2}
                stroke="currentColor"
                strokeWidth={isHovered ? '1' : '0.75'}
                className={
                  isHovered ? 'text-[#EF4444]' : 'text-zinc-200 dark:text-[#18181B]'
                }
              />
              <text
                x={lx}
                y={ly}
                textAnchor="middle"
                dominantBaseline="middle"
                fontSize="9"
                className={`font-mono uppercase tracking-[0.06em] transition-colors ${
                  isHovered
                    ? 'fill-[#EF4444]'
                    : 'fill-zinc-500 dark:fill-[#71717A]'
                }`}
              >
                {p.label}
              </text>
            </g>
          );
        })}

        <polygon
          points={polygonPoints}
          fill="#EF4444"
          fillOpacity="0.09"
          stroke="#EF4444"
          strokeWidth="1.25"
          className="transition-all duration-300"
        />

        {points.map((p, idx) => {
          const { x, y } = getCoord(idx, p.score);
          const isHovered = hoveredIdx === idx;
          return (
            <circle
              key={p.label}
              cx={x}
              cy={y}
              r={isHovered ? 4 : 2.5}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="fill-[#EF4444] stroke-white dark:stroke-[#000000] cursor-pointer transition-all"
              strokeWidth="1.25"
            />
          );
        })}
      </svg>

      <div className="h-4 text-center">
        {hoveredIdx !== null ? (
          <span className="font-mono text-[10px] tabular-nums text-[#EF4444] uppercase tracking-[0.06em]">
            {points[hoveredIdx].label}: {points[hoveredIdx].score}/100
          </span>
        ) : (
          <span className="font-mono text-[10px] text-zinc-400 dark:text-[#52525B] uppercase tracking-[0.06em]">
            Hover axis to inspect score
          </span>
        )}
      </div>
    </div>
  );
};

// ============================================================================
// 4. NET WORTH TRAJECTORY WAVEFORM (MONOCHROME + CRIMSON CURSOR)
// ============================================================================
export const FinanceAreaChart: React.FC<{
  currentBalance: number;
  monthlyIncome: number;
  monthlyExpense: number;
  currencyCode: CurrencyCode;
}> = ({ currentBalance, monthlyIncome, monthlyExpense, currencyCode }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const currencyMeta = getCurrencyMeta(currencyCode);

  const series = useMemo(() => {
    const netStep = Math.max(100, Math.round((monthlyIncome - monthlyExpense) * 0.68));
    const base = Math.max(0, currentBalance - netStep * 5);
    const months = ['JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
    const multipliers = [0, 0.9, 1.85, 2.7, 3.85, 5];
    return months.map((m, idx) => ({
      month: m,
      value: idx === 5 ? Math.round(currentBalance) : Math.round(base + netStep * multipliers[idx]),
    }));
  }, [currentBalance, monthlyIncome, monthlyExpense]);

  const width = 640;
  const height = 176;
  const padX = 40;
  const padTop = 22;
  const padBottom = 24;
  const chartW = width - padX * 2;
  const chartH = height - padTop - padBottom;

  const minVal = Math.min(...series.map((s) => s.value)) * 0.85;
  const maxVal = Math.max(...series.map((s) => s.value), 1) * 1.08;
  const span = Math.max(1, maxVal - minVal);

  const coords = series.map((s, idx) => ({
    x: padX + (idx / (series.length - 1)) * chartW,
    y: padTop + chartH - ((s.value - minVal) / span) * chartH,
    ...s,
  }));

  const polylinePoints = coords.map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(' ');
  const areaPath = `M ${coords[0].x} ${height - padBottom} ${coords
    .map((pt) => `L ${pt.x} ${pt.y}`)
    .join(' ')} L ${coords[coords.length - 1].x} ${height - padBottom} Z`;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-[0.06em] text-zinc-900 dark:text-[#FAFAFA]">
            Net Worth Trajectory ({currencyMeta.code})
          </h3>
          <p className="text-[11px] font-mono text-zinc-500 dark:text-[#71717A] mt-0.5">
            6-month accumulation waveform across accounts
          </p>
        </div>
        {hoveredIdx !== null ? (
          <div className="text-right">
            <span className="font-mono text-sm font-semibold tabular-nums text-[#EF4444]">
              {formatCurrency(coords[hoveredIdx].value, currencyCode)}
            </span>
            <p className="font-mono text-[10px] text-zinc-500 dark:text-[#71717A]">
              {coords[hoveredIdx].month}
            </p>
          </div>
        ) : (
          <div className="text-right">
            <span className="font-mono text-sm font-semibold tabular-nums text-zinc-950 dark:text-[#FAFAFA]">
              {formatCurrency(currentBalance, currencyCode)}
            </span>
            <p className="font-mono text-[10px] text-zinc-500 dark:text-[#71717A] uppercase">
              Current Net
            </p>
          </div>
        )}
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-40 overflow-visible"
        role="img"
        aria-label="Net worth trajectory area chart"
      >
        <defs>
          <linearGradient id="netWorthObsidianGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#EF4444" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#EF4444" stopOpacity="0.0" />
          </linearGradient>
        </defs>

        {[0, 0.33, 0.66, 1].map((t) => {
          const y = padTop + chartH * t;
          return (
            <line
              key={t}
              x1={padX}
              y1={y}
              x2={width - padX}
              y2={y}
              stroke="currentColor"
              strokeDasharray="2 4"
              strokeWidth="0.75"
              className="text-zinc-200 dark:text-[#161618]"
            />
          );
        })}

        <path d={areaPath} fill="url(#netWorthObsidianGrad)" />
        <polyline
          points={polylinePoints}
          fill="none"
          stroke="#EF4444"
          strokeWidth="1.5"
          style={{ filter: 'drop-shadow(0 0 4px rgba(239,68,68,0.28))' }}
        />

        {hoveredIdx !== null && (
          <line
            x1={coords[hoveredIdx].x}
            y1={padTop}
            x2={coords[hoveredIdx].x}
            y2={height - padBottom}
            stroke="#EF4444"
            strokeWidth="0.75"
            strokeDasharray="2 2"
            strokeOpacity="0.7"
          />
        )}

        {coords.map((pt, idx) => (
          <g key={pt.month}>
            <circle
              cx={pt.x}
              cy={pt.y}
              r={hoveredIdx === idx ? 4.5 : 2.5}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="fill-white dark:fill-[#000000] stroke-[#EF4444] cursor-pointer transition-all"
              strokeWidth="1.5"
            />
            <text
              x={pt.x}
              y={pt.y - 10}
              textAnchor="middle"
              fontSize="9"
              className="font-mono fill-zinc-600 dark:fill-[#A1A1AA]"
            >
              {formatCurrency(pt.value, currencyCode, { compact: true })}
            </text>
            <text
              x={pt.x}
              y={height - 6}
              textAnchor="middle"
              fontSize="9.5"
              className="font-mono fill-zinc-500 dark:fill-[#71717A]"
            >
              {pt.month}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
};

// ============================================================================
// 5. 14-DAY EXECUTION MOMENTUM — PRECISION LASER OSCILLOSCOPE
// ============================================================================
export const ExecutionMomentumChart: React.FC<{
  habits: HabitItem[];
  tasks: TaskItem[];
  daysCount?: number;
}> = ({ habits, tasks, daysCount = 14 }) => {
  const todayIso = toLocalIsoDate();
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const series = useMemo(() => {
    const goodHabits = habits.filter((h) => h.polarity === 'good');
    const items = [];
    for (let i = daysCount - 1; i >= 0; i -= 1) {
      const iso = addDaysIso(todayIso, -i);
      const habitDone = goodHabits.filter((h) => h.completedDates.includes(iso)).length;
      const habitPct = goodHabits.length === 0 ? 0 : Math.round((habitDone / goodHabits.length) * 100);
      const dayTasks = tasks.filter((t) => t.dueDate === iso);
      const tasksDone = dayTasks.filter((t) => t.status === 'done').length;
      const tasksTotal = dayTasks.length;
      items.push({
        iso,
        label: iso.slice(5),
        habitPct,
        habitDone,
        tasksDone,
        tasksTotal,
      });
    }
    return items;
  }, [habits, tasks, daysCount, todayIso]);

  const width = 580;
  const height = 152;
  const padX = 18;
  const padTop = 16;
  const padBottom = 22;
  const chartW = width - padX * 2;
  const chartH = height - padTop - padBottom;

  const coords = series.map((pt, idx) => ({
    ...pt,
    x: padX + (idx / Math.max(1, series.length - 1)) * chartW,
    y: padTop + chartH - (pt.habitPct / 100) * chartH,
  }));

  const polylinePoints = coords.map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(' ');
  const areaPath = `M ${coords[0].x} ${height - padBottom} ${coords
    .map((pt) => `L ${pt.x} ${pt.y}`)
    .join(' ')} L ${coords[coords.length - 1].x} ${height - padBottom} Z`;

  const avgHabitPct = Math.round(
    series.reduce((sum, s) => sum + s.habitPct, 0) / Math.max(1, series.length),
  );
  const activePoint = hoveredIdx !== null ? coords[hoveredIdx] : coords[coords.length - 1];

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-[0.06em] text-zinc-900 dark:text-[#FAFAFA]">
            14-Day Execution Momentum
          </h3>
          <p className="text-[11px] font-mono text-zinc-500 dark:text-[#71717A] mt-0.5">
            Laser oscilloscope · Habit rate &amp; task throughput
          </p>
        </div>
        <div className="text-right">
          <p className="font-mono text-xs font-semibold tabular-nums text-[#EF4444]">
            {activePoint.label} · {activePoint.habitPct}%
          </p>
          <p className="font-mono text-[10px] tabular-nums text-zinc-500 dark:text-[#71717A]">
            {activePoint.tasksDone}/{activePoint.tasksTotal} tasks · {avgHabitPct}% avg
          </p>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-[142px] overflow-visible select-none"
        role="img"
        aria-label="14-day execution momentum oscilloscope"
        onMouseLeave={() => setHoveredIdx(null)}
      >
        <defs>
          <linearGradient id="laserCrimsonFade" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#EF4444" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#EF4444" stopOpacity="0.0" />
          </linearGradient>
        </defs>

        {[0, 0.5, 1].map((t) => {
          const y = padTop + chartH * t;
          return (
            <line
              key={t}
              x1={padX}
              y1={y}
              x2={width - padX}
              y2={y}
              stroke="currentColor"
              strokeDasharray="2 4"
              strokeWidth="0.75"
              className="text-zinc-200 dark:text-[#141416]"
            />
          );
        })}

        {/* Baseline micro task density markers */}
        {coords.map((pt) => {
          const barH = Math.min(28, pt.tasksTotal * 6);
          const doneH = Math.min(barH, pt.tasksDone * 6);
          return (
            <g key={`bar_${pt.iso}`}>
              {barH > 0 && (
                <rect
                  x={pt.x - 1.5}
                  y={height - padBottom - barH}
                  width="3"
                  height={barH}
                  className="fill-zinc-200 dark:fill-[#18181B]"
                />
              )}
              {doneH > 0 && (
                <rect
                  x={pt.x - 1.5}
                  y={height - padBottom - doneH}
                  width="3"
                  height={doneH}
                  className="fill-zinc-500 dark:fill-[#52525B]"
                />
              )}
            </g>
          );
        })}

        <path d={areaPath} fill="url(#laserCrimsonFade)" />
        <polyline
          points={polylinePoints}
          fill="none"
          stroke="#EF4444"
          strokeWidth="1.5"
          style={{ filter: 'drop-shadow(0 0 4px rgba(239,68,68,0.35))' }}
        />

        {/* Vertical Laser Crosshair Scrub Line */}
        {hoveredIdx !== null && (
          <g>
            <line
              x1={coords[hoveredIdx].x}
              y1={padTop}
              x2={coords[hoveredIdx].x}
              y2={height - padBottom}
              stroke="#EF4444"
              strokeWidth="0.75"
              strokeDasharray="2 2"
              strokeOpacity="0.8"
            />
            <line
              x1={padX}
              y1={coords[hoveredIdx].y}
              x2={width - padX}
              y2={coords[hoveredIdx].y}
              stroke="#EF4444"
              strokeWidth="0.5"
              strokeDasharray="2 4"
              strokeOpacity="0.4"
            />
          </g>
        )}

        {coords.map((pt, idx) => {
          const isHovered = hoveredIdx === idx;
          return (
            <g key={pt.iso}>
              <rect
                x={pt.x - chartW / Math.max(2, coords.length * 2)}
                y={padTop}
                width={chartW / Math.max(1, coords.length - 1)}
                height={chartH}
                fill="transparent"
                onMouseEnter={() => setHoveredIdx(idx)}
                className="cursor-crosshair"
              />
              <circle
                cx={pt.x}
                cy={pt.y}
                r={isHovered ? 4 : 2}
                className={`pointer-events-none transition-all ${
                  isHovered ? 'fill-[#EF4444] stroke-[#FAFAFA]' : 'fill-[#000000] stroke-[#EF4444]'
                }`}
                strokeWidth="1.25"
              />
              {(idx % 3 === 0 || idx === coords.length - 1) && (
                <text
                  x={pt.x}
                  y={height - 6}
                  textAnchor="middle"
                  fontSize="9"
                  className="font-mono fill-zinc-400 dark:fill-[#52525B]"
                >
                  {pt.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
};

// ============================================================================
// 6. 28-DAY CONSISTENCY HEATMAP (MONOCHROME -> CRIMSON SCALE)
// ============================================================================
export const ConsistencyHeatmap: React.FC<{
  habits: HabitItem[];
  tasks: TaskItem[];
}> = ({ habits, tasks }) => {
  const todayIso = toLocalIsoDate();
  const [hoveredIso, setHoveredIso] = useState<string | null>(null);

  const cells = useMemo(() => {
    const goodHabits = habits.filter((h) => h.polarity === 'good');
    const maxScore = Math.max(1, goodHabits.length + 2);
    const list = [];
    for (let i = 27; i >= 0; i -= 1) {
      const iso = addDaysIso(todayIso, -i);
      const habitCount = goodHabits.filter((h) => h.completedDates.includes(iso)).length;
      const taskDoneCount = tasks.filter((t) => t.dueDate === iso && t.status === 'done').length;
      const total = habitCount + taskDoneCount;
      const ratio = total / maxScore;
      let level = 0;
      if (total > 0 && ratio < 0.25) level = 1;
      else if (ratio >= 0.25 && ratio < 0.5) level = 2;
      else if (ratio >= 0.5 && ratio < 0.75) level = 3;
      else if (ratio >= 0.75) level = 4;
      list.push({ iso, habitCount, taskDoneCount, total, level });
    }
    return list;
  }, [habits, tasks, todayIso]);

  const activeCell = cells.find((c) => c.iso === hoveredIso) ?? cells[cells.length - 1];

  const levelClass = (level: number) => {
    switch (level) {
      case 1:
        return 'bg-zinc-200 dark:bg-[#141416] border-zinc-300 dark:border-[#27272A]';
      case 2:
        return 'bg-zinc-400 dark:bg-[#27272A] border-zinc-500 dark:border-[#3F3F46]';
      case 3:
        return 'bg-zinc-700 dark:bg-[#52525B] border-zinc-800 dark:border-[#71717A]';
      case 4:
        return 'bg-[#EF4444]/90 border-[#EF4444] shadow-[0_0_8px_rgba(239,68,68,0.25)]';
      default:
        return 'bg-zinc-50 dark:bg-[#050505] border-zinc-200 dark:border-[#141416]';
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-[0.06em] text-zinc-900 dark:text-[#FAFAFA]">
            28-Day Discipline Matrix
          </h3>
          <p className="text-[11px] font-mono text-zinc-500 dark:text-[#71717A] mt-0.5">
            Combined habit check-offs &amp; completed tasks
          </p>
        </div>
        <span className="font-mono text-[10px] tabular-nums text-zinc-600 dark:text-[#A1A1AA]">
          {activeCell.iso}: {activeCell.habitCount}H · {activeCell.taskDoneCount}T
        </span>
      </div>

      <div className="grid grid-cols-7 gap-1.5 pt-1">
        {cells.map((cell) => (
          <button
            key={cell.iso}
            type="button"
            onMouseEnter={() => setHoveredIso(cell.iso)}
            onFocus={() => setHoveredIso(cell.iso)}
            aria-label={`${cell.iso}: ${cell.total} completed items`}
            className={`h-8 rounded-[2px] border transition-colors flex items-center justify-center font-mono text-[10px] tabular-nums ${levelClass(
              cell.level,
            )} ${
              cell.level >= 3
                ? 'text-white font-semibold'
                : 'text-zinc-500 dark:text-[#71717A]'
            }`}
          >
            {Number(cell.iso.slice(8))}
          </button>
        ))}
      </div>

      <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-[0.06em] text-zinc-400 dark:text-[#52525B] pt-1">
        <span>28D Window</span>
        <div className="flex items-center gap-1.5">
          <span>Low</span>
          {[0, 1, 2, 3, 4].map((lvl) => (
            <span key={lvl} className={`h-2.5 w-2.5 rounded-[1px] border ${levelClass(lvl)}`} />
          ))}
          <span>Peak</span>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// 7. AGENCY PIPELINE FUNNEL DISTRIBUTION (HAIRLINE MONOCHROME + CRIMSON)
// ============================================================================
export const AgencyPipelineChart: React.FC<{
  clients: AgencyClient[];
  currencyCode: CurrencyCode;
}> = ({ clients, currencyCode }) => {
  const stages: { id: ClientStage; label: string; barClass: string }[] = [
    { id: 'lead', label: 'LEAD', barClass: 'bg-zinc-400 dark:bg-[#3F3F46]' },
    { id: 'discovery', label: 'DISCOVERY', barClass: 'bg-zinc-500 dark:bg-[#71717A]' },
    { id: 'proposal', label: 'PROPOSAL', barClass: 'bg-zinc-700 dark:bg-[#FAFAFA]' },
    { id: 'active', label: 'ACTIVE RETAINER', barClass: 'bg-[#EF4444]' },
  ];

  const rows = stages.map((st) => {
    const matched = clients.filter((c) => c.stage === st.id);
    const total = matched.reduce((sum, c) => sum + c.monthlyValue, 0);
    return { ...st, count: matched.length, total };
  });

  const maxTotal = Math.max(1, ...rows.map((r) => r.total));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-[0.06em] text-zinc-900 dark:text-[#FAFAFA]">
            Pipeline Weighted Distribution
          </h3>
          <p className="text-[11px] font-mono text-zinc-500 dark:text-[#71717A] mt-0.5">
            Monthly recurring value across CRM stages
          </p>
        </div>
        <span className="font-mono text-[11px] tabular-nums text-zinc-500 dark:text-[#71717A]">
          {clients.length} DEALS
        </span>
      </div>

      <div className="space-y-3">
        {rows.map((row) => {
          const widthPct = row.total === 0 ? 0 : Math.max(4, Math.round((row.total / maxTotal) * 100));
          return (
            <div key={row.id} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-mono text-[10px] tracking-[0.08em] text-zinc-700 dark:text-[#A1A1AA]">
                  {row.label} ({row.count})
                </span>
                <span className="font-mono font-semibold tabular-nums text-zinc-900 dark:text-[#FAFAFA]">
                  {formatCurrency(row.total, currencyCode)}/mo
                </span>
              </div>
              <div className="h-1 w-full bg-zinc-100 dark:bg-[#141416] overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${row.barClass}`}
                  style={{ width: `${widthPct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

// ============================================================================
// 8. MINI MONTH CALENDAR (PITCH-BLACK HAIRLINE CELL MATRIX)
// ============================================================================
export const MiniMonthCalendar: React.FC<{
  tasks: TaskItem[];
  selectedDate: string;
  onSelectDate: (iso: string) => void;
}> = ({ tasks, selectedDate, onSelectDate }) => {
  const todayIso = toLocalIsoDate();
  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });

  const days = useMemo(() => getMonthDaysIso(cursor.year, cursor.month), [cursor.year, cursor.month]);
  const firstWeekday = new Date(cursor.year, cursor.month, 1).getDay();
  const leadingBlanks = firstWeekday === 0 ? 6 : firstWeekday - 1;

  const taskDates = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of tasks) {
      if (t.status !== 'done') {
        map.set(t.dueDate, (map.get(t.dueDate) ?? 0) + 1);
      }
    }
    return map;
  }, [tasks]);

  const monthTitle = new Date(cursor.year, cursor.month, 1).toLocaleString('en-US', {
    month: 'short',
    year: 'numeric',
  });

  const shiftMonth = (delta: number) => {
    setCursor((prev) => {
      const dt = new Date(prev.year, prev.month + delta, 1);
      return { year: dt.getFullYear(), month: dt.getMonth() };
    });
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="font-mono text-[10px] uppercase tracking-[0.08em] text-zinc-500 dark:text-[#71717A]">
          {monthTitle}
        </h3>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            aria-label="Previous calendar month"
            className="p-1 rounded-[2px] border border-transparent hover:border-zinc-200 dark:hover:border-[#27272A] text-zinc-500 dark:text-[#71717A]"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => shiftMonth(1)}
            aria-label="Next calendar month"
            className="p-1 rounded-[2px] border border-transparent hover:border-zinc-200 dark:hover:border-[#27272A] text-zinc-500 dark:text-[#71717A]"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center text-[9px] font-mono uppercase text-zinc-400 dark:text-[#52525B]">
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
          <span key={i}>{d}</span>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1 text-center">
        {Array.from({ length: leadingBlanks }).map((_, i) => (
          <span key={`b_${i}`} />
        ))}
        {days.map((iso) => {
          const dayNum = Number(iso.slice(8));
          const isToday = iso === todayIso;
          const isSelected = iso === selectedDate;
          const count = taskDates.get(iso) ?? 0;
          return (
            <button
              key={iso}
              type="button"
              onClick={() => onSelectDate(iso)}
              aria-label={`Select ${iso}`}
              className={`relative h-7 rounded-[2px] text-[11px] font-mono tabular-nums transition-colors flex flex-col items-center justify-center ${
                isSelected
                  ? 'border border-[#EF4444] bg-[#EF4444]/10 text-zinc-950 dark:text-[#FAFAFA] font-semibold'
                  : isToday
                    ? 'border border-zinc-400 dark:border-[#3F3F46] text-zinc-900 dark:text-[#FAFAFA] font-semibold'
                    : 'text-zinc-600 dark:text-[#A1A1AA] hover:bg-zinc-100 dark:hover:bg-[#09090B]'
              }`}
            >
              <span>{dayNum}</span>
              {count > 0 && (
                <span
                  className={`h-1 w-1 rounded-full ${
                    isSelected ? 'bg-[#EF4444]' : 'bg-zinc-400 dark:bg-[#71717A]'
                  }`}
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};
