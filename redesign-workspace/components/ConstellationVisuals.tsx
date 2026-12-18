'use client';

import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  CircleDashed,
  Sparkles,
  Timer,
} from 'lucide-react';
import {
  DomainType,
  HabitItem,
  ProjectOrGoal,
  TaskItem,
} from '../types/os';
import {
  buildGoalConstellationLayout,
  buildOrbitalFocusCoreModel,
  DependencyGraphNode,
  OrbitalSatelliteNode,
} from '../utils/visualDiagrams';
import { RollingNumber } from './MotionPrimitives';

function domainColorVar(domain: DomainType): string {
  if (domain === 'agency') return 'var(--entity-agency)';
  if (domain === 'student') return 'var(--entity-student)';
  return 'var(--entity-life)';
}

// ============================================================================
// 1. LIVE ORBITAL FOCUS CORE (OVERVIEW COMMAND CENTRE)
// ============================================================================

export interface LiveOrbitalFocusCoreProps {
  tasks: TaskItem[];
  habits: HabitItem[];
  todayIso: string;
  onToggleTask: (task: TaskItem) => void;
  onOpenTodayQueue: () => void;
  onStartFocusSprint: () => void;
}

export const LiveOrbitalFocusCore: React.FC<LiveOrbitalFocusCoreProps> = ({
  tasks,
  habits,
  todayIso,
  onToggleTask,
  onOpenTodayQueue,
  onStartFocusSprint,
}) => {
  const model = useMemo(
    () => buildOrbitalFocusCoreModel({ tasks, habits, todayIso }),
    [tasks, habits, todayIso],
  );
  const [hoveredSatId, setHoveredSatId] = useState<string | null>(null);
  const [rippledTaskId, setRippledTaskId] = useState<string | null>(null);

  const activeSatellite: OrbitalSatelliteNode | null = useMemo(() => {
    if (hoveredSatId) {
      return model.satellites.find((s) => s.id === hoveredSatId) ?? null;
    }
    return model.satellites.find((s) => !s.done) ?? model.satellites[0] ?? null;
  }, [hoveredSatId, model.satellites]);

  const coreRadius = 32;
  const circumference = 2 * Math.PI * coreRadius;
  const progressDash = (Math.max(0, Math.min(100, model.overallPercent)) / 100) * circumference;
  const allCleared =
    model.overallPercent === 100 && model.tasksTotalToday + model.habitsTotal > 0;
  const coreAccent = allCleared ? 'var(--semantic-success)' : 'var(--accent-primary)';

  const handleSatelliteClick = (sat: OrbitalSatelliteNode) => {
    setRippledTaskId(sat.taskId);
    onToggleTask(sat.task);
    window.setTimeout(() => {
      setRippledTaskId((cur) => (cur === sat.taskId ? null : cur));
    }, 700);
  };

  return (
    <div
      aria-label="Live orbital focus core"
      className="flex flex-col sm:flex-row items-center gap-5 shrink-0"
    >
      {/* Orbital SVG Stage */}
      <div className="relative h-[216px] w-[264px] shrink-0 select-none">
        <svg
          viewBox="0 0 264 216"
          className="h-full w-full block overflow-visible"
          role="img"
          aria-label={`Daily completion ${model.overallPercent}% with ${model.satellites.length} priority satellites`}
        >
          <defs>
            <radialGradient id="oryn-core-aura" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={coreAccent} stopOpacity="0.30" />
              <stop offset="55%" stopColor={coreAccent} stopOpacity="0.09" />
              <stop offset="100%" stopColor={coreAccent} stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Breathing ambient orb halo */}
          <circle
            cx={model.cx}
            cy={model.cy}
            r={76}
            fill="url(#oryn-core-aura)"
            className="oryn-orb-breathe"
          />

          {/* Gently rotating orbital rings */}
          <g style={{ transformOrigin: `${model.cx}px ${model.cy}px` }} className="oryn-orbit-spin">
            <circle
              cx={model.cx}
              cy={model.cy}
              r={64}
              fill="none"
              stroke="var(--border-default)"
              strokeWidth={0.85}
              strokeDasharray="3 6"
              opacity={0.55}
            />
          </g>
          <g
            style={{ transformOrigin: `${model.cx}px ${model.cy}px` }}
            className="oryn-orbit-spin-reverse"
          >
            <circle
              cx={model.cx}
              cy={model.cy}
              r={92}
              fill="none"
              stroke="var(--border-subtle)"
              strokeWidth={0.85}
              strokeDasharray="2 7"
              opacity={0.5}
            />
          </g>

          {/* Connecting energy filaments to priority satellites */}
          {model.satellites.map((sat) => {
            const isHovered = hoveredSatId === sat.id;
            const satColor = sat.done ? 'var(--semantic-success)' : domainColorVar(sat.domain);
            return (
              <g key={`fil-${sat.id}`}>
                <line
                  x1={model.cx}
                  y1={model.cy}
                  x2={sat.x}
                  y2={sat.y}
                  stroke={satColor}
                  strokeOpacity={isHovered ? 0.55 : sat.done ? 0.25 : 0.16}
                  strokeWidth={isHovered ? 1.2 : 0.8}
                />
                {!sat.done && (
                  <line
                    x1={model.cx}
                    y1={model.cy}
                    x2={sat.x}
                    y2={sat.y}
                    stroke={satColor}
                    strokeOpacity={isHovered ? 0.85 : 0.42}
                    strokeWidth={1.1}
                    className="oryn-filament-flow"
                  />
                )}
              </g>
            );
          })}

          {/* Central Luminous Focus Core Orb */}
          <g
            role="button"
            tabIndex={0}
            onClick={onOpenTodayQueue}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onOpenTodayQueue();
              }
            }}
            aria-label={`Daily completion ${model.overallPercent}%. Open today's queue`}
            className="cursor-pointer focus:outline-none"
          >
            <circle
              cx={model.cx}
              cy={model.cy}
              r={42}
              fill="none"
              stroke={coreAccent}
              strokeOpacity={0.22}
              strokeWidth={1}
              className="oryn-pulse-ring"
            />
            <circle
              cx={model.cx}
              cy={model.cy}
              r={coreRadius}
              fill="var(--bg-canvas)"
              stroke="var(--border-default)"
              strokeWidth={3}
            />
            <circle
              cx={model.cx}
              cy={model.cy}
              r={coreRadius}
              fill="none"
              stroke={coreAccent}
              strokeWidth={3}
              strokeLinecap="round"
              strokeDasharray={`${progressDash} ${circumference}`}
              transform={`rotate(-90 ${model.cx} ${model.cy})`}
              style={{ transition: 'stroke-dasharray 420ms cubic-bezier(0.16, 1, 0.3, 1)' }}
            />
            <circle
              cx={model.cx}
              cy={model.cy}
              r={coreRadius - 7}
              fill="var(--bg-surface)"
              fillOpacity={0.85}
            />
          </g>

          {/* Priority Satellite Star-Nodes */}
          {model.satellites.map((sat) => {
            const isHovered = hoveredSatId === sat.id;
            const isRippling = rippledTaskId === sat.taskId;
            const satColor = sat.done ? 'var(--semantic-success)' : domainColorVar(sat.domain);
            const nodeR = sat.ring === 'inner' ? 7 : 5.5;
            return (
              <g
                key={sat.id}
                role="button"
                tabIndex={0}
                aria-pressed={sat.done}
                aria-label={`${sat.done ? 'Completed' : 'Toggle priority'}: ${sat.title}`}
                onClick={() => handleSatelliteClick(sat)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleSatelliteClick(sat);
                  }
                }}
                onMouseEnter={() => setHoveredSatId(sat.id)}
                onMouseLeave={() => setHoveredSatId((cur) => (cur === sat.id ? null : cur))}
                onFocus={() => setHoveredSatId(sat.id)}
                onBlur={() => setHoveredSatId((cur) => (cur === sat.id ? null : cur))}
                className="cursor-pointer focus:outline-none"
              >
                {/* Hit area */}
                <circle cx={sat.x} cy={sat.y} r={14} fill="transparent" />

                {/* Ignition ripple on toggle */}
                {isRippling && (
                  <circle
                    cx={sat.x}
                    cy={sat.y}
                    r={nodeR + 2}
                    fill="none"
                    stroke={satColor}
                    strokeWidth={1.6}
                    className="oryn-star-ripple"
                  />
                )}

                {/* Soft outer halo */}
                <circle
                  cx={sat.x}
                  cy={sat.y}
                  r={isHovered ? nodeR + 5 : nodeR + 3}
                  fill={satColor}
                  fillOpacity={sat.done ? 0.24 : isHovered ? 0.28 : 0.14}
                  style={{ transition: 'r 180ms ease, fill-opacity 180ms ease' }}
                />

                {/* Core node */}
                <circle
                  cx={sat.x}
                  cy={sat.y}
                  r={nodeR}
                  fill={sat.done ? satColor : 'var(--bg-canvas)'}
                  stroke={satColor}
                  strokeWidth={sat.done ? 1.5 : isHovered ? 2 : 1.5}
                />

                {/* Inner luminous ember */}
                {!sat.done && (
                  <circle cx={sat.x} cy={sat.y} r={2.2} fill={satColor} />
                )}
              </g>
            );
          })}
        </svg>

        {/* Crisp HTML numeric readout centered inside core */}
        <button
          type="button"
          onClick={onOpenTodayQueue}
          aria-label="Daily completion percentage"
          className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center justify-center text-center"
        >
          <span
            data-testid="daily-progress-percent"
            className="font-mono text-[17px] font-semibold leading-none tracking-[-0.02em] text-[var(--text-primary)] tabular-nums"
          >
            <RollingNumber value={model.overallPercent} suffix="%" />
          </span>
          <span className="mt-1 font-mono text-[9px] uppercase tracking-[0.09em] text-[var(--text-muted)]">
            Orbital
          </span>
        </button>
      </div>

      {/* Minimal Typographic Readout & Interactive Satellite Caption (no card-inside-card) */}
      <div className="flex flex-col items-center sm:items-start gap-2.5 min-w-[178px] max-w-[230px] text-center sm:text-left">
        <div className="space-y-1">
          <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
            Completion Energy
          </p>
          <p className="font-mono text-[12.5px] text-[var(--text-primary)] tabular-nums">
            {model.tasksDoneToday}/{model.tasksTotalToday} tasks
            <span className="mx-1.5 text-[var(--text-faint)]" aria-hidden="true">
              ·
            </span>
            {model.habitsDoneToday}/{model.habitsTotal} habits
          </p>
        </div>

        {activeSatellite ? (
          <button
            type="button"
            onClick={() => handleSatelliteClick(activeSatellite)}
            className="group inline-flex items-center gap-2 text-left text-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            title="Click to toggle satellite priority"
          >
            {activeSatellite.done ? (
              <CheckCircle2
                className="h-3.5 w-3.5 shrink-0 text-[var(--semantic-success)]"
                strokeWidth={1.8}
              />
            ) : (
              <CircleDashed
                className="h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]"
                strokeWidth={1.8}
              />
            )}
            <span className="line-clamp-2 leading-snug">
              {activeSatellite.title}
            </span>
          </button>
        ) : (
          <p className="text-[12px] text-[var(--text-faint)]">
            Add today&apos;s tasks to populate priority satellites.
          </p>
        )}

        <div className="flex items-center gap-3 pt-0.5">
          <button
            type="button"
            onClick={onStartFocusSprint}
            className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-[var(--accent-primary)] hover:text-[var(--accent-primary-hover)] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Timer className="h-3.5 w-3.5" strokeWidth={1.7} />
            <span>Focus core</span>
          </button>
          <span className="text-[var(--text-faint)]" aria-hidden="true">
            ·
          </span>
          <button
            type="button"
            onClick={onOpenTodayQueue}
            className="text-[11.5px] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer whitespace-nowrap"
          >
            Queue
          </button>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// 2. SPATIAL GOAL CONSTELLATION CANVAS (PROJECTS & GOALS)
// ============================================================================

export interface GoalConstellationCanvasProps {
  projects: ProjectOrGoal[];
  tasks: TaskItem[];
  todayIso: string;
  selectedNodeId: string | null;
  onSelectNode: (node: DependencyGraphNode | null) => void;
}

export const GoalConstellationCanvas: React.FC<GoalConstellationCanvasProps> = ({
  projects,
  tasks,
  todayIso,
  selectedNodeId,
  onSelectNode,
}) => {
  const [domainFilter, setDomainFilter] = useState<'all' | DomainType>('all');
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'constellation' | 'trajectory'>('constellation');

  const model = useMemo(
    () =>
      buildGoalConstellationLayout({
        projects,
        tasks,
        todayIso,
        domainFilter,
      }),
    [projects, tasks, todayIso, domainFilter],
  );

  const activeNodeId = hoveredNodeId ?? selectedNodeId;
  const highlightedIds = useMemo(() => {
    if (!activeNodeId) return null;
    const connected = model.connectedByNodeId[activeNodeId];
    return new Set(connected ?? [activeNodeId]);
  }, [activeNodeId, model.connectedByNodeId]);

  const quarters = ['Q1', 'Q2', 'Q3', 'Q4'] as const;

  return (
    <section
      aria-label="Goal constellation and trajectory map"
      className="space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Sparkles className="h-4 w-4 shrink-0 text-[var(--accent-primary)]" strokeWidth={1.6} />
          <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
            Goal Constellation
          </h2>
          <span className="hidden sm:inline font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
            {model.goalCount} goals · {model.milestoneCount} milestones · {model.taskCount} tasks
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="tablist"
            aria-label="Goal visualization mode"
            className="inline-flex rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-sunken)] p-0.5"
          >
            {(
              [
                { id: 'constellation', label: 'Constellation' },
                { id: 'trajectory', label: 'Trajectory' },
              ] as const
            ).map((tab) => {
              const active = viewMode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setViewMode(tab.id)}
                  className={`whitespace-nowrap shrink-0 px-2.5 py-1 rounded-[4px] text-[11px] font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div
            role="group"
            aria-label="Filter constellation by domain"
            className="inline-flex rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-sunken)] p-0.5"
          >
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'agency', label: 'Agency' },
                { id: 'student', label: 'Academics' },
                { id: 'life', label: 'Personal' },
              ] as const
            ).map((dom) => {
              const active = domainFilter === dom.id;
              return (
                <button
                  key={dom.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setDomainFilter(dom.id)}
                  className={`whitespace-nowrap shrink-0 px-2.5 py-1 rounded-[4px] text-[11px] font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {dom.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {projects.length === 0 ? (
        <div className="py-12 text-center">
          <p className="text-[13px] text-[var(--text-secondary)]">
            No goals or milestones in orbit yet.
          </p>
          <p className="mt-1 text-[12px] text-[var(--text-muted)]">
            Create an annual goal or project to illuminate your constellation.
          </p>
        </div>
      ) : viewMode === 'constellation' ? (
        <div className="relative min-h-[340px] w-full overflow-x-auto no-scrollbar rounded-[8px] border border-[var(--border-subtle)] bg-[radial-gradient(ellipse_at_center,rgba(200,155,110,0.06)_0%,rgba(21,20,18,0.45)_62%,transparent_100%)] p-3">
          <svg
            viewBox={`0 0 ${model.width} ${model.height}`}
            className="block h-[330px] w-full min-w-[640px] select-none"
            role="img"
            aria-label="Interactive goal, milestone, and task spatial constellation"
          >
            <defs>
              <radialGradient id="oryn-goal-orb-glow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="var(--accent-primary)" stopOpacity="0.42" />
                <stop offset="100%" stopColor="var(--accent-primary)" stopOpacity="0" />
              </radialGradient>
            </defs>

            {/* Concentric constellation guide tracks */}
            <circle
              cx={model.cx}
              cy={model.cy}
              r={82}
              fill="none"
              stroke="var(--border-subtle)"
              strokeWidth={0.8}
              strokeDasharray="3 6"
              opacity={0.45}
            />
            <circle
              cx={model.cx}
              cy={model.cy}
              r={154}
              fill="none"
              stroke="var(--border-subtle)"
              strokeWidth={0.8}
              strokeDasharray="2 7"
              opacity={0.32}
            />

            {/* Flowing Energy Filaments */}
            {model.edges.map((edge) => {
              const isHighlighted = highlightedIds
                ? highlightedIds.has(edge.sourceId) && highlightedIds.has(edge.targetId)
                : false;
              const isDimmed = highlightedIds !== null && !isHighlighted;
              const color = domainColorVar(edge.domain);

              return (
                <g
                  key={edge.id}
                  style={{
                    opacity: isDimmed ? 0.1 : isHighlighted ? 1 : 0.65,
                    transition: 'opacity 200ms ease',
                  }}
                >
                  <path
                    d={edge.pathD}
                    fill="none"
                    stroke={isHighlighted ? color : 'var(--border-strong)'}
                    strokeOpacity={isHighlighted ? 0.55 : 0.35}
                    strokeWidth={isHighlighted ? 1.8 : 1}
                  />
                  {!edge.completed && (
                    <path
                      d={edge.pathD}
                      fill="none"
                      stroke={color}
                      strokeOpacity={isHighlighted ? 0.95 : 0.52}
                      strokeWidth={isHighlighted ? 1.6 : 1.1}
                      className="oryn-filament-flow"
                    />
                  )}
                </g>
              );
            })}

            {/* Luminous Primary Goal Orbs, Orbiting Milestones & Task Star-Nodes */}
            {model.nodes.map((node, idx) => {
              const isSelected = selectedNodeId === node.id;
              const isHighlighted = highlightedIds ? highlightedIds.has(node.id) : false;
              const isDimmed = highlightedIds !== null && !isHighlighted;
              const domColor =
                node.kind === 'goal' ? 'var(--accent-primary)' : domainColorVar(node.domain);
              const showLabel =
                node.kind === 'goal' ||
                node.kind === 'milestone' ||
                isSelected ||
                isHighlighted;

              return (
                <g
                  key={node.id}
                  role="button"
                  tabIndex={0}
                  aria-label={`${node.kind}: ${node.title}, ${node.statusLabel}`}
                  className="cursor-pointer focus:outline-none"
                  style={{
                    opacity: isDimmed ? 0.18 : 1,
                    transition: 'opacity 200ms ease',
                    animationDelay: `${(idx % 6) * 0.8}s`,
                  }}
                  onMouseEnter={() => setHoveredNodeId(node.id)}
                  onMouseLeave={() => setHoveredNodeId((cur) => (cur === node.id ? null : cur))}
                  onFocus={() => setHoveredNodeId(node.id)}
                  onBlur={() => setHoveredNodeId((cur) => (cur === node.id ? null : cur))}
                  onClick={() => onSelectNode(isSelected ? null : node)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectNode(isSelected ? null : node);
                    }
                  }}
                >
                  <circle cx={node.orbX} cy={node.orbY} r={node.orbRadius + 10} fill="transparent" />

                  {/* Luminous ambient halo for goals & focused orbs */}
                  {(node.kind === 'goal' || isSelected || isHighlighted) && (
                    <circle
                      cx={node.orbX}
                      cy={node.orbY}
                      r={node.orbRadius + (node.kind === 'goal' ? 14 : 8)}
                      fill={domColor}
                      fillOpacity={isSelected ? 0.25 : node.kind === 'goal' ? 0.14 : 0.16}
                      className={node.kind === 'goal' ? 'oryn-orb-breathe' : undefined}
                    />
                  )}

                  {/* Progress arc around goal & milestone orbs */}
                  {node.progressPct !== null && node.kind !== 'task' && (
                    <circle
                      cx={node.orbX}
                      cy={node.orbY}
                      r={node.orbRadius + 3}
                      fill="none"
                      stroke={domColor}
                      strokeOpacity={0.85}
                      strokeWidth={1.6}
                      strokeDasharray={`${(Math.max(0, node.progressPct) / 100) * (2 * Math.PI * (node.orbRadius + 3))} ${2 * Math.PI * (node.orbRadius + 3)}`}
                      transform={`rotate(-90 ${node.orbX} ${node.orbY})`}
                    />
                  )}

                  {/* Orb Body */}
                  <circle
                    cx={node.orbX}
                    cy={node.orbY}
                    r={node.orbRadius}
                    fill={node.completed ? domColor : 'var(--bg-canvas)'}
                    fillOpacity={node.completed ? 0.85 : 0.96}
                    stroke={isSelected ? 'var(--text-primary)' : domColor}
                    strokeWidth={isSelected ? 2 : node.kind === 'goal' ? 1.8 : 1.3}
                  />

                  {/* Inner star core */}
                  {!node.completed && (
                    <circle
                      cx={node.orbX}
                      cy={node.orbY}
                      r={node.kind === 'goal' ? 4.5 : node.kind === 'milestone' ? 3 : 2}
                      fill={domColor}
                    />
                  )}

                  {/* Crisp label */}
                  {showLabel && (
                    <text
                      x={node.orbX}
                      y={node.orbY + node.orbRadius + 14}
                      textAnchor="middle"
                      fill={
                        isSelected || isHighlighted || node.kind === 'goal'
                          ? 'var(--text-primary)'
                          : 'var(--text-secondary)'
                      }
                      fontSize={node.kind === 'goal' ? 11.5 : node.kind === 'milestone' ? 10.5 : 10}
                      fontWeight={node.kind === 'goal' ? 600 : 500}
                      textDecoration={node.completed ? 'line-through' : undefined}
                    >
                      {node.title.length > 24 ? `${node.title.slice(0, 23)}…` : node.title}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>

          <p className="mt-1 text-center font-mono text-[10.5px] text-[var(--text-muted)]">
            Click any goal, milestone, or task orb to focus its constellation and inspect details
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-[var(--border-subtle)] rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70">
          {quarters.map((q) => {
            const qProjects = projects
              .filter((p) => (domainFilter === 'all' ? true : p.domain === domainFilter))
              .filter((p) => p.quarter === q);
            return (
              <div key={q} className="p-4 space-y-2.5">
                <div className="flex items-center justify-between pb-1.5 border-b border-[var(--border-subtle)]">
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-primary)]">
                    {q}
                  </span>
                  <span className="font-mono text-[11px] text-[var(--text-muted)]">
                    {qProjects.length}
                  </span>
                </div>
                {qProjects.length === 0 ? (
                  <p className="text-[11.5px] text-[var(--text-faint)] py-2">Open quarter</p>
                ) : (
                  <div className="space-y-2">
                    {qProjects.map((proj) => {
                      const candidateId =
                        proj.kind === 'goal' ? `goal:${proj.id}` : `ms:${proj.id}`;
                      const nodeMatch = model.nodes.find((n) => n.id === candidateId) ?? null;
                      return (
                        <button
                          key={proj.id}
                          type="button"
                          onClick={() => onSelectNode(nodeMatch)}
                          className="w-full text-left py-1.5 group cursor-pointer"
                        >
                          <div className="flex items-center gap-2">
                            <span
                              className="h-2 w-2 rounded-full shrink-0"
                              style={{ backgroundColor: domainColorVar(proj.domain) }}
                            />
                            <span className="truncate text-[12.5px] font-medium text-[var(--text-primary)] group-hover:text-[var(--accent-primary)] transition-colors">
                              {proj.title}
                            </span>
                          </div>
                          <p className="pl-4 font-mono text-[10.5px] text-[var(--text-muted)]">
                            {proj.kind} · {proj.dueDate}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};

// ============================================================================
// 3. LUMINOUS STREAK CONSTELLATION (HABITS)
// ============================================================================

export interface HabitConstellationDay {
  iso: string;
  completed: boolean;
  missed: boolean;
  tooltip: string;
}

export interface HabitStreakConstellationProps {
  habitId: string;
  habitTitle: string;
  polarity: 'good' | 'bad';
  days: HabitConstellationDay[];
  selectedDate: string;
  onToggleDay: (iso: string) => void;
  onHoverDay: (iso: string) => void;
}

export const HabitStreakConstellation: React.FC<HabitStreakConstellationProps> = ({
  habitId,
  habitTitle,
  polarity,
  days,
  selectedDate,
  onToggleDay,
  onHoverDay,
}) => {
  const [rippledIso, setRippledIso] = useState<string | null>(null);
  const count = Math.max(1, days.length);
  const width = 420;
  const height = 28;
  const padX = 10;
  const stepX = count > 1 ? (width - padX * 2) / (count - 1) : 0;
  const midY = height / 2;

  const isBuild = polarity === 'good';
  const activeColor = isBuild ? 'var(--accent-primary)' : 'var(--chart-expense)';

  const points = useMemo(
    () =>
      days.map((day, idx) => {
        const x = padX + idx * stepX;
        // Subtle celestial wave offset so consecutive stars look like a living constellation chain
        const yOffset = day.completed ? (idx % 2 === 0 ? -1.5 : 1.5) : 0;
        return { ...day, x, y: midY + yOffset };
      }),
    [days, midY, padX, stepX],
  );

  const handleClick = (iso: string) => {
    setRippledIso(iso);
    onToggleDay(iso);
    window.setTimeout(() => {
      setRippledIso((cur) => (cur === iso ? null : cur));
    }, 680);
  };

  return (
    <div className="col-span-2 pt-1.5">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="block h-7 w-full select-none overflow-visible"
        role="group"
        aria-label={`${habitTitle} ${days.length}-day streak constellation`}
      >
        {/* Connecting streak filaments */}
        {points.slice(0, -1).map((pt, idx) => {
          const next = points[idx + 1];
          const streakActive = pt.completed && next.completed;
          return (
            <g key={`${habitId}-edge-${pt.iso}`}>
              <line
                x1={pt.x}
                y1={pt.y}
                x2={next.x}
                y2={next.y}
                stroke={streakActive ? activeColor : 'var(--border-subtle)'}
                strokeOpacity={streakActive ? 0.65 : 0.35}
                strokeWidth={streakActive ? 1.5 : 0.75}
                strokeDasharray={streakActive ? undefined : '2 3'}
              />
              {streakActive && (
                <line
                  x1={pt.x}
                  y1={pt.y}
                  x2={next.x}
                  y2={next.y}
                  stroke={activeColor}
                  strokeOpacity={0.9}
                  strokeWidth={1.3}
                  className="oryn-filament-flow"
                />
              )}
            </g>
          );
        })}

        {/* Star nodes */}
        {points.map((pt) => {
          const isSelected = selectedDate === pt.iso;
          const isRippling = rippledIso === pt.iso;
          const nodeColor = pt.completed
            ? activeColor
            : pt.missed
              ? 'var(--chart-expense)'
              : 'var(--border-strong)';
          const r = pt.completed ? 3.4 : pt.missed ? 2.6 : isSelected ? 2.8 : 1.9;

          return (
            <g
              key={`${habitId}-star-${pt.iso}`}
              role="button"
              tabIndex={0}
              aria-pressed={pt.completed}
              aria-label={`${habitTitle}, ${pt.iso}, ${
                pt.completed
                  ? isBuild
                    ? 'completed'
                    : 'slip recorded'
                  : pt.missed
                    ? 'missed'
                    : 'not logged'
              }`}
              onClick={() => handleClick(pt.iso)}
              onMouseEnter={() => onHoverDay(pt.iso)}
              onFocus={() => onHoverDay(pt.iso)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handleClick(pt.iso);
                }
              }}
              className="cursor-pointer focus:outline-none"
            >
              <title>{pt.tooltip}</title>
              <circle cx={pt.x} cy={pt.y} r={8} fill="transparent" />

              {isRippling && (
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={r + 2}
                  fill="none"
                  stroke={activeColor}
                  strokeWidth={1.5}
                  className="oryn-star-ripple"
                />
              )}

              {(pt.completed || isSelected) && (
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={r + 3.2}
                  fill={nodeColor}
                  fillOpacity={pt.completed ? 0.22 : 0.14}
                />
              )}

              <circle
                cx={pt.x}
                cy={pt.y}
                r={r}
                fill={
                  pt.completed
                    ? nodeColor
                    : pt.missed
                      ? 'var(--chart-expense)'
                      : 'var(--bg-canvas)'
                }
                fillOpacity={pt.missed && !pt.completed ? 0.65 : 1}
                stroke={nodeColor}
                strokeWidth={pt.completed || isSelected ? 1.25 : 0.9}
                className={isRippling ? 'oryn-node-ignite' : undefined}
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
};

// ============================================================================
// 4. CASHFLOW ENERGY STREAM & ORBITAL LIQUIDITY RESERVOIR (FINANCE)
// ============================================================================

export interface CashflowEnergyStreamProps {
  totalBalance: number;
  monthlyIncome: number;
  monthlyExpense: number;
  expenseByCategory: Array<{ category: string; amount: number }>;
  formatAmount: (value: number, opts?: { compact?: boolean; signed?: boolean }) => string;
}

export const CashflowEnergyStream: React.FC<CashflowEnergyStreamProps> = ({
  totalBalance,
  monthlyIncome,
  monthlyExpense,
  expenseByCategory,
  formatAmount,
}) => {
  const topCategories = expenseByCategory.slice(0, 3);
  const net = monthlyIncome - monthlyExpense;
  const netPositive = net >= 0;
  const flowBase = Math.max(1, monthlyIncome, monthlyExpense);
  const inflowStroke = Math.max(1.5, Math.min(5, 1.5 + (monthlyIncome / flowBase) * 3.2));
  const outflowStroke = Math.max(1.5, Math.min(5, 1.5 + (monthlyExpense / flowBase) * 3.2));

  const width = 680;
  const height = 152;
  const centerX = 340;
  const centerY = 76;

  return (
    <section
      aria-label="Orbital liquidity and cashflow energy stream"
      className="space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-[var(--accent-primary)] oryn-pulse" />
          <h3 className="text-[13px] font-semibold text-[var(--text-primary)]">
            Liquidity energy stream
          </h3>
        </div>
        <span
          className={`font-mono text-[11.5px] tabular-nums font-medium ${
            netPositive ? 'text-[var(--chart-income)]' : 'text-[var(--chart-expense)]'
          }`}
        >
          Monthly net {formatAmount(net, { signed: true, compact: true })}
        </span>
      </div>

      <div className="overflow-x-auto no-scrollbar rounded-[8px] border border-[var(--border-subtle)]/70 bg-[radial-gradient(ellipse_at_center,rgba(200,155,110,0.06)_0%,rgba(21,20,18,0.48)_68%,transparent_100%)] p-3">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="block h-[142px] w-full min-w-[520px] select-none overflow-visible"
          role="img"
          aria-label={`Monthly inflow ${formatAmount(monthlyIncome, { compact: true })} into liquid reserve ${formatAmount(totalBalance, { compact: true })} and outflow ${formatAmount(monthlyExpense, { compact: true })}`}
        >
          {/* Inflow Bezier stream */}
          <path
            d={`M 122 ${centerY} C 195 ${centerY - 22}, 235 ${centerY}, 294 ${centerY}`}
            fill="none"
            stroke="var(--chart-income)"
            strokeOpacity={0.28}
            strokeWidth={inflowStroke + 2}
            strokeLinecap="round"
          />
          <path
            d={`M 122 ${centerY} C 195 ${centerY - 22}, 235 ${centerY}, 294 ${centerY}`}
            fill="none"
            stroke="var(--chart-income)"
            strokeOpacity={0.92}
            strokeWidth={inflowStroke}
            strokeLinecap="round"
            className="oryn-filament-flow"
          />

          {/* Outflow category streams */}
          {(topCategories.length > 0
            ? topCategories
            : [{ category: 'Expenses', amount: monthlyExpense }]
          ).map((cat, idx, list) => {
            const targetY =
              list.length === 1
                ? centerY
                : list.length === 2
                  ? idx === 0
                    ? 46
                    : 106
                  : 34 + idx * 42;
            const ratio = monthlyExpense > 0 ? cat.amount / monthlyExpense : 0.4;
            const strokeW = Math.max(1.2, Math.min(4.2, 1.2 + ratio * 3));
            const streamPath = `M 386 ${centerY} C 446 ${centerY}, 474 ${targetY}, 538 ${targetY}`;
            return (
              <g key={cat.category}>
                <path
                  d={streamPath}
                  fill="none"
                  stroke="var(--chart-expense)"
                  strokeOpacity={0.22}
                  strokeWidth={strokeW + 1.5}
                  strokeLinecap="round"
                />
                <path
                  d={streamPath}
                  fill="none"
                  stroke="var(--chart-expense)"
                  strokeOpacity={0.85}
                  strokeWidth={strokeW}
                  strokeLinecap="round"
                  className="oryn-filament-flow"
                />
                <circle
                  cx={554}
                  cy={targetY}
                  r={12}
                  fill="var(--bg-canvas)"
                  stroke="var(--chart-expense)"
                  strokeOpacity={0.65}
                  strokeWidth={1.25}
                />
                <circle
                  cx={554}
                  cy={targetY}
                  r={3}
                  fill="var(--chart-expense)"
                />
                <text
                  x={574}
                  y={targetY - 2}
                  fontSize={11}
                  fontWeight={500}
                  fill="var(--text-primary)"
                >
                  {cat.category}
                </text>
                <text
                  x={574}
                  y={targetY + 11}
                  fontSize={10.5}
                  className="font-mono tabular-nums"
                  fill="var(--text-muted)"
                >
                  {formatAmount(cat.amount, { compact: true })}
                </text>
              </g>
            );
          })}

          {/* Left Inflow Source Orb */}
          <circle
            cx={86}
            cy={centerY}
            r={34}
            fill="var(--chart-income)"
            fillOpacity={0.1}
            className="oryn-orb-breathe"
          />
          <circle
            cx={86}
            cy={centerY}
            r={26}
            fill="var(--bg-canvas)"
            stroke="var(--chart-income)"
            strokeWidth={1.6}
          />
          <text
            x={86}
            y={centerY - 4}
            textAnchor="middle"
            fontSize={9.5}
            className="font-mono uppercase tracking-[0.06em]"
            fill="var(--text-muted)"
          >
            Inflow
          </text>
          <text
            x={86}
            y={centerY + 11}
            textAnchor="middle"
            fontSize={12}
            fontWeight={600}
            className="font-mono tabular-nums"
            fill="var(--chart-income)"
          >
            +{formatAmount(monthlyIncome, { compact: true })}
          </text>

          {/* Center Liquid Reservoir Core Orb */}
          <circle
            cx={centerX}
            cy={centerY}
            r={52}
            fill="var(--accent-primary)"
            fillOpacity={0.12}
            className="oryn-orb-breathe"
          />
          <circle
            cx={centerX}
            cy={centerY}
            r={44}
            fill="none"
            stroke="var(--border-default)"
            strokeDasharray="3 5"
            strokeWidth={0.9}
          />
          <circle
            cx={centerX}
            cy={centerY}
            r={36}
            fill="var(--bg-canvas)"
            stroke={netPositive ? 'var(--accent-primary)' : 'var(--chart-expense)'}
            strokeWidth={outflowStroke > inflowStroke ? 1.8 : 2}
          />
          <text
            x={centerX}
            y={centerY - 6}
            textAnchor="middle"
            fontSize={9.5}
            className="font-mono uppercase tracking-[0.08em]"
            fill="var(--text-muted)"
          >
            Reserve
          </text>
          <text
            x={centerX}
            y={centerY + 11}
            textAnchor="middle"
            fontSize={13.5}
            fontWeight={600}
            className="font-mono tabular-nums"
            fill="var(--text-primary)"
          >
            {formatAmount(totalBalance, { compact: true })}
          </text>
        </svg>
      </div>
    </section>
  );
};


