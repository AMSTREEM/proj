'use client';

import React, { useMemo, useState } from 'react';
import {
  CurrencyCode,
  OptionalModuleId,
  WorkspaceData,
} from '../types/os';
import { DEFAULT_ENABLED_MODULES, toLocalIsoDate } from '../utils/osLogic';
import {
  aggregatePeriodAnalytics,
  computePeriodFocusTelemetry,
  getReviewPeriodBounds,
  ReviewAnalyticsBundle,
  ReviewPeriodBounds,
} from '../utils/reviewStudioLogic';
import { buildExecutionRadarModel } from '../utils/visualDiagrams';
import { readPlannerOverrides } from '../utils/weeklyPlanner';
import { useReducedMotionFlag } from './SpatialPhysicsEngine';

export type PerformanceDomainFilter = 'all' | 'life' | 'student' | 'agency';
export type PerformanceSectionMode = 'full' | 'diagrams' | 'audit';

export interface PerformanceStudioProps {
  data: WorkspaceData;
  currencyCode?: CurrencyCode;
  enabledModules?: OptionalModuleId[];
  bounds?: ReviewPeriodBounds;
  prevBounds?: ReviewPeriodBounds;
  analytics?: ReviewAnalyticsBundle;
  storageScope?: string | null;
  domainFilter?: PerformanceDomainFilter;
  onChangeDomainFilter?: (next: PerformanceDomainFilter) => void;
  mode?: PerformanceSectionMode;
}

const RADAR_SIZE = 340;
const RADAR_CENTER = RADAR_SIZE / 2;
const RADAR_RADIUS = 112;

export const PerformanceStudio: React.FC<PerformanceStudioProps> = ({
  data,
  currencyCode = 'USD',
  enabledModules = DEFAULT_ENABLED_MODULES,
  bounds: boundsProp,
  prevBounds: prevBoundsProp,
  analytics: analyticsProp,
  storageScope = null,
  domainFilter: domainFilterProp,
  onChangeDomainFilter,
}) => {
  const reducedMotion = useReducedMotionFlag();
  const [internalFilter, setInternalFilter] = useState<PerformanceDomainFilter>('all');
  const [hoveredAxisId, setHoveredAxisId] = useState<string | null>(null);

  const domainFilter = domainFilterProp ?? internalFilter;
  const setDomainFilter = onChangeDomainFilter ?? setInternalFilter;

  const todayIso = toLocalIsoDate();
  const bounds = useMemo(
    () => boundsProp ?? getReviewPeriodBounds('weekly', todayIso, 'mon', todayIso),
    [boundsProp, todayIso],
  );
  const prevBounds = useMemo(
    () => prevBoundsProp ?? getReviewPeriodBounds(bounds.horizon, bounds.previousAnchorIso, 'mon', todayIso),
    [prevBoundsProp, bounds.horizon, bounds.previousAnchorIso, todayIso],
  );

  const analytics = useMemo(
    () => analyticsProp ?? aggregatePeriodAnalytics(data, bounds, prevBounds, enabledModules, todayIso),
    [analyticsProp, data, bounds, prevBounds, enabledModules, todayIso],
  );

  const overrides = useMemo(() => readPlannerOverrides(storageScope), [storageScope]);
  const focusTelemetry = useMemo(
    () => computePeriodFocusTelemetry(data, bounds.startDate, bounds.endDate, overrides.focusBlocks),
    [data, bounds.startDate, bounds.endDate, overrides.focusBlocks],
  );
  const prevFocusTelemetry = useMemo(
    () =>
      computePeriodFocusTelemetry(
        data,
        prevBounds.startDate,
        prevBounds.endDate,
        overrides.focusBlocks,
      ),
    [data, prevBounds.startDate, prevBounds.endDate, overrides.focusBlocks],
  );

  const radar = useMemo(
    () =>
      buildExecutionRadarModel({
        data,
        bounds,
        prevBounds,
        analytics,
        focusTelemetry,
        prevFocusTelemetry,
        enabledModules,
        currencyCode,
        domainFilter,
      }),
    [
      data,
      bounds,
      prevBounds,
      analytics,
      focusTelemetry,
      prevFocusTelemetry,
      enabledModules,
      currencyCode,
      domainFilter,
    ],
  );

  const axes = radar.axes;
  const count = Math.max(3, axes.length);

  const vertices = useMemo(
    () =>
      axes.map((axis, idx) => {
        const angle = (idx / count) * Math.PI * 2 - Math.PI / 2;
        const curR = Math.max(10, (axis.currentScore / 100) * RADAR_RADIUS);
        const prevR = Math.max(8, (axis.previousScore / 100) * RADAR_RADIUS);
        return {
          axis,
          angle,
          x: RADAR_CENTER + Math.cos(angle) * curR,
          y: RADAR_CENTER + Math.sin(angle) * curR,
          prevX: RADAR_CENTER + Math.cos(angle) * prevR,
          prevY: RADAR_CENTER + Math.sin(angle) * prevR,
          lx: RADAR_CENTER + Math.cos(angle) * (RADAR_RADIUS + 26),
          ly: RADAR_CENTER + Math.sin(angle) * (RADAR_RADIUS + 26),
          ex: RADAR_CENTER + Math.cos(angle) * RADAR_RADIUS,
          ey: RADAR_CENTER + Math.sin(angle) * RADAR_RADIUS,
        };
      }),
    [axes, count],
  );

  const currentPoints = vertices.map((v) => `${v.x.toFixed(1)},${v.y.toFixed(1)}`).join(' ');
  const previousPoints = vertices.map((v) => `${v.prevX.toFixed(1)},${v.prevY.toFixed(1)}`).join(' ');
  const activeAxis = axes.find((a) => a.id === hoveredAxisId) ?? axes[0] ?? null;

  return (
    <section aria-label="Morphing Execution Radar" className="flex flex-col items-center">
      {/* Domain Filter Pills */}
      <div className="oryn-dock-glass rounded-[7px] p-0.5 flex items-center gap-0.5 mb-4">
        {(
          [
            ['all', 'All Domains'],
            ['life', 'Personal'],
            ['student', 'Studies'],
            ['agency', 'Agency'],
          ] as [PerformanceDomainFilter, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setDomainFilter(id)}
            className={`h-7 px-2.5 rounded-[5px] text-[11px] font-medium transition-colors cursor-pointer ${
              domainFilter === id
                ? 'bg-[var(--accent-primary)]/20 text-[var(--accent-primary)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Morphing Luminous Polygon Radar */}
      <div className="relative flex items-center justify-center">
        <svg
          width={RADAR_SIZE}
          height={RADAR_SIZE}
          viewBox={`0 0 ${RADAR_SIZE} ${RADAR_SIZE}`}
          className="overflow-visible max-w-full"
        >
          {/* Concentric Radar Rings */}
          {[0.25, 0.5, 0.75, 1].map((ring) => (
            <circle
              key={ring}
              cx={RADAR_CENTER}
              cy={RADAR_CENTER}
              r={RADAR_RADIUS * ring}
              fill="none"
              stroke="var(--border-subtle)"
              strokeOpacity={ring < 1 ? 0.65 : 0.9}
              strokeWidth={1}
            />
          ))}

          {/* Radial Spokes */}
          {vertices.map((v) => (
            <line
              key={`spoke-${v.axis.id}`}
              x1={RADAR_CENTER}
              y1={RADAR_CENTER}
              x2={v.ex}
              y2={v.ey}
              stroke="var(--border-subtle)"
              strokeWidth={1}
            />
          ))}

          {/* Previous Period Ghost Field */}
          <polygon
            points={previousPoints}
            fill="var(--entity-student)"
            fillOpacity={0.07}
            stroke="var(--entity-student)"
            strokeOpacity={0.34}
            strokeWidth={1}
            style={{
              transition: reducedMotion ? 'none' : 'all 420ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          />

          {/* Current Execution Energy Polygon */}
          <polygon
            points={currentPoints}
            fill="var(--accent-primary)"
            fillOpacity={0.14}
            stroke="var(--accent-primary)"
            strokeWidth={1.6}
            style={{
              transition: reducedMotion ? 'none' : 'all 420ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          />

          {/* Glowing Vertex Orbs & Labels */}
          {vertices.map((v) => {
            const isHovered = hoveredAxisId === v.axis.id;
            return (
              <g
                key={v.axis.id}
                className="cursor-pointer"
                onMouseEnter={() => setHoveredAxisId(v.axis.id)}
                onMouseLeave={() => setHoveredAxisId(null)}
              >
                <circle
                  cx={v.x}
                  cy={v.y}
                  r={isHovered ? 5.5 : 4}
                  fill="var(--bg-canvas)"
                  stroke="var(--accent-primary)"
                  strokeWidth={2}
                  style={{
                    transition: reducedMotion ? 'none' : 'all 260ms cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                />
                <text
                  x={v.lx}
                  y={v.ly}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fill={isHovered ? 'var(--text-primary)' : 'var(--text-muted)'}
                  fontSize="10.5"
                  fontFamily="var(--font-mono)"
                >
                  {v.axis.shortLabel}
                </text>
              </g>
            );
          })}
        </svg>

        {/* Center Overall Score Readout */}
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="font-mono text-[22px] font-semibold text-[var(--text-primary)] tabular-nums">
            {radar.currentOverallAvg !== null ? `${radar.currentOverallAvg}%` : '—'}
          </span>
          <span className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-[var(--accent-primary)]">
            {radar.overallDeltaPts !== null
              ? `${radar.overallDeltaPts >= 0 ? '+' : ''}${radar.overallDeltaPts} pts`
              : 'Execution'}
          </span>
        </div>
      </div>

      {/* Whisper Axis Readout */}
      {activeAxis && (
        <div className="mt-3 text-center space-y-0.5">
          <p className="text-[12.5px] font-medium text-[var(--text-primary)]">
            {activeAxis.label} · {activeAxis.currentDisplay}
          </p>
          <p className="font-mono text-[10.5px] text-[var(--text-muted)]">
            Prior: {activeAxis.previousDisplay} ({activeAxis.deltaDisplay})
          </p>
        </div>
      )}
    </section>
  );
};
