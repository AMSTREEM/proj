import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  ExternalLink,
  List,
  Network,
  Pencil,
  RotateCcw,
  Star,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  Background,
  Controls,
  Edge,
  Handle,
  Node,
  NodeProps,
  Position,
  ReactFlow,
} from '@xyflow/react';
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { LIFE_AREAS } from '../data/seedData';
import {
  AgencyClient,
  ClientStage,
  CurrencyCode,
  DomainType,
  FinanceEntry,
  HabitItem,
  OptionalModuleId,
  ProjectOrGoal,
  ProjectQuarter,
  ProjectStatus,
  TaskItem,
  VaultEntry,
} from '../types/os';
import {
  addDaysIso,
  buildConstellationGraph,
  calculateProjectProgress,
  ConstellationDomain,
  formatCurrency,
  getCurrencyMeta,
  getMonthDaysIso,
  getSolarWindowInfo,
  isModuleEnabled,
  SOLAR_MAX_HOUR,
  SOLAR_MIN_HOUR,
  solarAngleToTime,
  solarTimeToAngle,
  toLocalIsoDate,
} from '../utils/osLogic';
import { PlannerItem, PlannerPeriod } from '../utils/weeklyPlanner';
import {
  buildDailyCapacityRibbonModel,
  buildGoalDependencyGraph,
  buildKnowledgeConstellationModel,
  DailyRibbonBlock,
  DailyRibbonOpenWindow,
  DependencyGraphNode,
  ExecutionRadarDomainId,
  ExecutionRadarModel,
  RibbonBlockKind,
  TaskFlowOutcomeId,
  TaskFlowSankeyModel,
} from '../utils/visualDiagrams';
import { EASE_SETTLE, SPRING_SNAPPY } from '../utils/motionConfig';
import { MotionProgressBar } from './MotionPrimitives';

export interface RadarPoint {
  label: string;
  score: number; // 0..100
}

function domainColorVar(domain: ConstellationDomain): string {
  if (domain === 'student') return 'var(--domain-student)';
  if (domain === 'agency') return 'var(--domain-agency)';
  return 'var(--domain-life)';
}

function domainLabel(domain: ConstellationDomain): string {
  if (domain === 'student') return 'Academics';
  if (domain === 'agency') return 'Agency';
  return 'Personal';
}

interface AnchorNodeData extends Record<string, unknown> {
  domain: ConstellationDomain;
  label: string;
  openTasks: number;
  projectCount: number;
  goalCount: number;
  isActive: boolean;
  dimmed: boolean;
}

interface ItemNodeData extends Record<string, unknown> {
  title: string;
  kind: 'goal' | 'project' | 'task';
  domain: ConstellationDomain;
  done: boolean;
  meta: string;
  dimmed: boolean;
  isHovered: boolean;
  isSelected: boolean;
}

const ConstellationAnchorNode: React.FC<NodeProps<Node<AnchorNodeData>>> = ({ data }) => {
  const color = domainColorVar(data.domain);
  return (
    <div
      className={`px-2 py-1 rounded border text-[11px] font-medium transition-opacity cursor-pointer select-none flex items-center gap-1.5 bg-[var(--bg-surface)] ${
        data.isActive
          ? 'border-[var(--text-primary)] text-[var(--text-primary)]'
          : 'border-[var(--border-default)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
      }`}
      style={{ opacity: data.dimmed ? 0.35 : 1 }}
    >
      <Handle type="target" position={Position.Top} className="opacity-0 w-1 h-1" />
      <span className="h-2 w-2 rounded-none shrink-0" style={{ backgroundColor: color }} />
      <span className="whitespace-nowrap">{data.label}</span>
      <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
        {data.openTasks}
      </span>
      <Handle type="source" position={Position.Bottom} className="opacity-0 w-1 h-1" />
    </div>
  );
};

const ConstellationItemNode: React.FC<NodeProps<Node<ItemNodeData>>> = ({ data }) => {
  const color = domainColorVar(data.domain);
  const isGoal = data.kind === 'goal';
  const isProject = data.kind === 'project';

  return (
    <div
      className="relative flex items-center justify-center cursor-pointer group"
      style={{
        width: isGoal ? 14 : isProject ? 11 : 8,
        height: isGoal ? 14 : isProject ? 11 : 8,
        opacity: data.dimmed ? 0.25 : data.done ? 0.45 : 1,
      }}
    >
      <Handle type="target" position={Position.Top} className="opacity-0 w-1 h-1" />
      <span
        className="block rounded-none transition-transform group-hover:scale-125"
        style={{
          width: isGoal ? 8 : isProject ? 6 : 4,
          height: isGoal ? 8 : isProject ? 6 : 4,
          backgroundColor: isGoal ? color : isProject ? 'var(--text-primary)' : 'var(--text-muted)',
          border: isProject ? `1.5px solid ${color}` : isGoal ? '1.5px solid var(--bg-surface)' : 'none',
          outline: data.isSelected
            ? '1.5px solid var(--text-primary)'
            : data.isHovered
              ? '1px solid var(--border-strong)'
              : 'none',
          outlineOffset: '2px',
        }}
      />
      <Handle type="source" position={Position.Bottom} className="opacity-0 w-1 h-1" />
    </div>
  );
};

const CONSTELLATION_NODE_TYPES = {
  anchor: ConstellationAnchorNode,
  item: ConstellationItemNode,
};

// ============================================================================
// 1. OVERVIEW — INTERACTIVE DOMAIN TOPOLOGY MAP (REACT FLOW + ACCESSIBLE LIST)
// ============================================================================
export const LifeConstellationMap: React.FC<{
  projects: ProjectOrGoal[];
  tasks: TaskItem[];
  enabledModules?: OptionalModuleId[];
  activeDomainFilter: ConstellationDomain | null;
  onSelectDomainFilter: (domain: ConstellationDomain | null) => void;
  height?: number;
}> = ({ projects, tasks, enabledModules, activeDomainFilter, onSelectDomainFilter, height = 340 }) => {
  const [viewMode, setViewMode] = useState<'graph' | 'list'>('graph');
  const [hoveredInfo, setHoveredInfo] = useState<{
    title: string;
    meta: string;
    domain: ConstellationDomain;
  } | null>(null);
  const [selectedNode, setSelectedNode] = useState<{
    id: string;
    title: string;
    kind: 'goal' | 'project' | 'task';
    meta: string;
    domain: ConstellationDomain;
    done: boolean;
  } | null>(null);

  const graph = useMemo(
    () => buildConstellationGraph(projects, tasks, enabledModules),
    [projects, tasks, enabledModules],
  );

  const academicsEnabled = isModuleEnabled(enabledModules, 'academics');
  const agencyEnabled = isModuleEnabled(enabledModules, 'agency');

  const { flowNodes, flowEdges } = useMemo(() => {
    const scaleX = 1.45;
    const scaleY = 1.15;

    const anchorNodes: Node<AnchorNodeData>[] = graph.anchors.map((a) => ({
      id: `anchor-${a.domain}`,
      type: 'anchor',
      position: { x: a.x * scaleX - 36, y: a.y * scaleY - 12 },
      draggable: true,
      data: {
        domain: a.domain,
        label: domainLabel(a.domain),
        openTasks: a.openTasks,
        projectCount: a.projectCount,
        goalCount: a.goalCount,
        isActive: activeDomainFilter === a.domain,
        dimmed: activeDomainFilter !== null && activeDomainFilter !== a.domain,
      },
    }));

    const itemNodes: Node<ItemNodeData>[] = graph.nodes.map((n) => ({
      id: n.id,
      type: 'item',
      position: { x: n.x * scaleX, y: n.y * scaleY },
      draggable: true,
      data: {
        title: n.title,
        kind: n.kind,
        domain: n.domain,
        done: n.done,
        meta: n.meta,
        dimmed: activeDomainFilter !== null && activeDomainFilter !== n.domain,
        isHovered: hoveredInfo?.title === n.title,
        isSelected: selectedNode?.id === n.id,
      },
    }));

    const edges: Edge[] = [];
    graph.anchors.forEach((a) => {
      const domProjs = projects
        .filter((p) => p.domain === a.domain)
        .slice(0, 10);
      domProjs.forEach((p) => {
        const dimmed = activeDomainFilter !== null && activeDomainFilter !== a.domain;
        edges.push({
          id: `rf-e-${a.domain}-${p.id}`,
          source: `anchor-${a.domain}`,
          target: p.id,
          type: 'straight',
          style: {
            stroke: domainColorVar(a.domain),
            strokeWidth: 0.75,
            strokeOpacity: dimmed ? 0.14 : 0.42,
          },
        });
      });

      const projIds = new Set(domProjs.map((p) => p.id));
      const domTasks = tasks
        .filter((t) => t.domain === a.domain)
        .slice(0, 14);
      domTasks.forEach((t) => {
        const dimmed = activeDomainFilter !== null && activeDomainFilter !== a.domain;
        const sourceId = t.projectId && projIds.has(t.projectId) ? t.projectId : `anchor-${a.domain}`;
        edges.push({
          id: `rf-t-${t.id}`,
          source: sourceId,
          target: t.id,
          type: 'straight',
          style: {
            stroke: domainColorVar(a.domain),
            strokeWidth: 0.75,
            strokeOpacity: dimmed ? 0.12 : 0.28,
          },
        });
      });
    });

    for (let i = 0; i < graph.anchors.length; i += 1) {
      for (let j = i + 1; j < graph.anchors.length; j += 1) {
        const a = graph.anchors[i];
        const b = graph.anchors[j];
        edges.push({
          id: `rf-triad-${a.domain}-${b.domain}`,
          source: `anchor-${a.domain}`,
          target: `anchor-${b.domain}`,
          type: 'straight',
          style: {
            stroke: 'var(--border-default)',
            strokeWidth: 0.75,
            strokeDasharray: '2 3',
            strokeOpacity: activeDomainFilter ? 0.18 : 0.55,
          },
        });
      }
    }

    return { flowNodes: [...anchorNodes, ...itemNodes], flowEdges: edges };
  }, [graph, projects, tasks, activeDomainFilter, hoveredInfo?.title, selectedNode?.id]);

  const totalItems = graph.nodes.length;

  return (
    <div className="space-y-2">
      {viewMode === 'graph' ? (
        <div
          className="relative w-full min-w-0 rounded-none border border-[var(--border-subtle)] bg-[var(--bg-sunken)] overflow-hidden" style={{ height }}
          role="region"
          aria-label="Interactive domain topology graph"
        >
          <ReactFlow
            nodes={flowNodes}
            edges={flowEdges}
            nodeTypes={CONSTELLATION_NODE_TYPES}
            fitView
            fitViewOptions={{ padding: 0.22 }}
            minZoom={0.6}
            maxZoom={2}
            zoomOnScroll={false}
            panOnScroll={false}
            proOptions={{ hideAttribution: true }}
            onNodeMouseEnter={(_, node) => {
              const d = node.data as Partial<AnchorNodeData & ItemNodeData>;
              if (node.type === 'anchor' && d.domain) {
                setHoveredInfo({
                  title: `${d.label} Domain Hub`,
                  meta: `${d.openTasks ?? 0} open · ${d.projectCount ?? 0} proj · ${d.goalCount ?? 0} goals`,
                  domain: d.domain,
                });
              } else if (d.title && d.domain) {
                setHoveredInfo({
                  title: d.title,
                  meta: d.meta ?? '',
                  domain: d.domain,
                });
              }
            }}
            onNodeMouseLeave={() => setHoveredInfo(null)}
            onNodeClick={(_, node) => {
              const d = node.data as Partial<AnchorNodeData & ItemNodeData>;
              if (!d.domain) return;
              if (node.type === 'anchor') {
                setSelectedNode(null);
                onSelectDomainFilter(activeDomainFilter === d.domain ? null : d.domain);
                return;
              }
              if (d.title && d.kind && d.meta !== undefined) {
                setSelectedNode({
                  id: node.id,
                  title: d.title,
                  kind: d.kind,
                  meta: d.meta,
                  domain: d.domain,
                  done: d.done === true,
                });
                onSelectDomainFilter(d.domain);
              }
            }}
          >
            <Background gap={22} size={0.8} color="var(--border-subtle)" />
            <Controls showInteractive={false} position="top-right" />
          </ReactFlow>

          <AnimatePresence>
            {hoveredInfo && (
              <motion.div
                initial={{ opacity: 0, y: 2 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.12, ease: EASE_SETTLE }}
                className="pointer-events-none absolute top-2 left-2 right-2 flex justify-center z-10"
              >
                <div className="max-w-full px-2.5 py-1 rounded-none border border-[var(--border-default)] bg-[var(--bg-floating)] text-[11px] flex items-center gap-2">
                  <span
                    className="h-2 w-2 rounded-none shrink-0"
                    style={{ backgroundColor: domainColorVar(hoveredInfo.domain) }}
                  />
                  <span className="truncate font-medium text-[var(--text-primary)]">
                    {hoveredInfo.title}
                  </span>
                  <span className="font-mono text-[11px] text-[var(--text-muted)] shrink-0">
                    {hoveredInfo.meta}
                  </span>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {totalItems === 0 && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <span className="text-xs text-[var(--text-muted)]">
                Add goals or tasks to populate your domain map
              </span>
            </div>
          )}
        </div>
      ) : (
        <div className="h-[220px] overflow-y-auto rounded-none border border-[var(--border-subtle)] bg-[var(--bg-sunken)] divide-y divide-[var(--border-subtle)]">
          {graph.anchors.map((anchor) => {
            const isActive = activeDomainFilter === anchor.domain;
            const domNodes = graph.nodes.filter((n) => n.domain === anchor.domain);
            return (
              <div key={anchor.domain} className="p-2.5 space-y-1.5">
                <button
                  type="button"
                  onClick={() =>
                    onSelectDomainFilter(isActive ? null : anchor.domain)
                  }
                  className="w-full flex items-center justify-between text-left"
                >
                  <span className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                    <span
                      className="h-2 w-2 rounded-none"
                      style={{ backgroundColor: domainColorVar(anchor.domain) }}
                    />
                    {domainLabel(anchor.domain)}
                  </span>
                  <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                    {anchor.openTasks} open · {anchor.projectCount} proj · {anchor.goalCount} goals
                  </span>
                </button>
                {domNodes.length > 0 && (
                  <div className="pl-4 space-y-0.5">
                    {domNodes.slice(0, 4).map((node) => (
                      <div
                        key={node.id}
                        className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]"
                      >
                        <span className="truncate">{node.title}</span>
                        <span className="font-mono text-[11px] text-[var(--text-muted)] shrink-0 ml-2">
                          {node.kind}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <AnimatePresence>
        {selectedNode && (
          <motion.div
            initial={{ opacity: 0, y: 6, height: 0 }}
            animate={{ opacity: 1, y: 0, height: 'auto' }}
            exit={{ opacity: 0, y: -4, height: 0 }}
            transition={{ duration: 0.18, ease: EASE_SETTLE }}
            className="overflow-hidden"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 py-2.5">
              <div className="flex min-w-0 items-start gap-2.5">
                <span className="mt-1 h-2.5 w-2.5 shrink-0 border border-[var(--bg-surface)]" style={{ backgroundColor: domainColorVar(selectedNode.domain) }} />
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-[var(--text-primary)]">{selectedNode.title}</p>
                  <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                    {selectedNode.kind} · {domainLabel(selectedNode.domain)} · {selectedNode.done ? 'Completed' : 'Active'}
                  </p>
                  {selectedNode.meta && <p className="mt-1 text-[11px] text-[var(--text-secondary)]">{selectedNode.meta}</p>}
                </div>
              </div>
              <button type="button" onClick={() => setSelectedNode(null)} className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)]">
                <X className="h-3 w-3" /> Deselect
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Clean Legend, View Mode Toggle & Filter Reset Footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onSelectDomainFilter(activeDomainFilter === 'life' ? null : 'life')}
            className={`inline-flex items-center gap-1.5 hover:text-[var(--text-primary)] transition-colors ${
              activeDomainFilter === 'life' ? 'text-[var(--text-primary)] font-semibold' : ''
            }`}
          >
            <span className="h-2 w-2 rounded-none bg-[var(--domain-life)]" />
            Personal
          </button>
          {academicsEnabled && (
            <button
              type="button"
              onClick={() =>
                onSelectDomainFilter(activeDomainFilter === 'student' ? null : 'student')
              }
              className={`inline-flex items-center gap-1.5 hover:text-[var(--text-primary)] transition-colors ${
                activeDomainFilter === 'student' ? 'text-[var(--text-primary)] font-semibold' : ''
              }`}
            >
              <span className="h-2 w-2 rounded-none bg-[var(--domain-student)]" />
              Academics
            </button>
          )}
          {agencyEnabled && (
            <button
              type="button"
              onClick={() =>
                onSelectDomainFilter(activeDomainFilter === 'agency' ? null : 'agency')
              }
              className={`inline-flex items-center gap-1.5 hover:text-[var(--text-primary)] transition-colors ${
                activeDomainFilter === 'agency' ? 'text-[var(--text-primary)] font-semibold' : ''
              }`}
            >
              <span className="h-2 w-2 rounded-none bg-[var(--domain-agency)]" />
              Agency
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {activeDomainFilter && (
            <button
              type="button"
              onClick={() => onSelectDomainFilter(null)}
              className="font-mono text-[11px] font-medium text-[var(--text-primary)] underline hover:opacity-80"
            >
              Clear filter
            </button>
          )}
          <div className="inline-flex items-center border border-[var(--border-subtle)] rounded bg-[var(--bg-sunken)] p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('graph')}
              aria-label="Graph topology view"
              className={`px-1.5 py-0.5 rounded font-mono text-[11px] inline-flex items-center gap-1 ${
                viewMode === 'graph'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] font-medium'
                  : 'text-[var(--text-muted)]'
              }`}
            >
              <Network className="h-3 w-3" />
              <span>Graph</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-label="List topology view"
              className={`px-1.5 py-0.5 rounded font-mono text-[11px] inline-flex items-center gap-1 ${
                viewMode === 'list'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] font-medium'
                  : 'text-[var(--text-muted)]'
              }`}
            >
              <List className="h-3 w-3" />
              <span>List</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// 2. SEMICIRCLE DAY CHRONOMETER ARC
// ============================================================================
export const SemicircleSolarArc: React.FC<{
  hourValue: number;
  timeFormat?: '12h' | '24h';
  onChangeHour: (nextHour: number) => void;
  onResetToNow: () => void;
}> = ({ hourValue, timeFormat = '24h', onChangeHour, onResetToNow }) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const [dragging, setDragging] = useState(false);

  const width = 260;
  const height = 98;
  const cx = width / 2;
  const cy = 84;
  const radius = 68;

  const angleDeg = solarTimeToAngle(hourValue);
  const rad = (angleDeg * Math.PI) / 180;
  const sunX = cx + radius * Math.cos(rad);
  const sunY = cy - radius * Math.sin(rad);

  const info = getSolarWindowInfo(hourValue, timeFormat);

  const updateFromPointer = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const scaleX = width / rect.width;
    const scaleY = height / rect.height;
    const x = (clientX - rect.left) * scaleX - cx;
    const y = cy - (clientY - rect.top) * scaleY;
    const clampedY = Math.max(0, y);
    const deg = (Math.atan2(clampedY, x) * 180) / Math.PI;
    onChangeHour(solarAngleToTime(deg));
  };

  const majorTicks = [6, 9, 12, 15, 18, 21, 24];

  return (
    <div className="space-y-1.5 pt-2.5 border-t border-[var(--border-subtle)]">
      <div className="flex items-center justify-between text-[11px]">
        <span className="ui-section-label">Day Arc (06–24h)</span>
        <span className="font-mono text-[11px] tabular-nums text-[var(--text-primary)]">
          {info.timeLabel} · <span className="text-[var(--text-primary)] font-medium">{info.windowLabel}</span>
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
        className="w-full h-[88px] cursor-ew-resize touch-none select-none overflow-visible"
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
        <line
          x1={cx - radius - 10}
          y1={cy}
          x2={cx + radius + 10}
          y2={cy}
          stroke="var(--border-subtle)"
          strokeWidth="0.85"
        />

        <path
          d={`M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`}
          fill="none"
          stroke="var(--border-default)"
          strokeWidth="1"
        />

        <path
          d={`M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${sunX.toFixed(1)} ${sunY.toFixed(1)}`}
          fill="none"
          stroke="var(--text-primary)"
          strokeWidth="1.5"
          strokeLinecap="round"
        />

        {majorTicks.map((hr) => {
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
                stroke="var(--text-muted)"
                strokeWidth="0.85"
              />
              <text
                x={lx}
                y={ly}
                textAnchor="middle"
                dominantBaseline="middle"
                fontSize="11"
                className="font-mono"
                fill="var(--text-muted)"
              >
                {String(hr).padStart(2, '0')}
              </text>
            </g>
          );
        })}

        <line
          x1={sunX}
          y1={sunY}
          x2={sunX}
          y2={cy}
          stroke="var(--text-primary)"
          strokeWidth="0.75"
          strokeDasharray="2 2"
          strokeOpacity="0.45"
        />

        <circle
          cx={sunX}
          cy={sunY}
          r={dragging ? 4 : 3}
          fill="var(--bg-surface)"
          stroke="var(--text-primary)"
          strokeWidth="1.75"
        />
      </svg>

      <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
        <span>Drag arc or use arrow keys</span>
        <button
          type="button"
          onClick={onResetToNow}
          className="font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
        >
          Snap Now
        </button>
      </div>
    </div>
  );
};

// ============================================================================
// 3. WHEEL OF LIFE RADAR (RECHARTS — MINIMAL 1PX WEB + 10% FILL)
// ============================================================================
export const WheelOfLifeRadar: React.FC<{ points: RadarPoint[]; compact?: boolean }> = ({
  points,
  compact = false,
}) => {
  const height = compact ? 210 : 244;
  const reduced = Boolean(useReducedMotion());

  return (
    <div className="space-y-1.5">
      <div style={{ height }} className="w-full min-w-0">
        <ResponsiveContainer width="100%" height={height}>
          <RadarChart cx="50%" cy="50%" outerRadius="70%" data={points}>
            <PolarGrid stroke="var(--border-subtle)" strokeWidth={0.85} />
            <PolarAngleAxis
              dataKey="label"
              tick={{
                fill: 'var(--text-secondary)',
                fontSize: 11,
                fontFamily: 'var(--font-sans)',
              }}
            />
            <RechartsTooltip
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const item = payload[0].payload as RadarPoint;
                return (
                  <div className="px-2.5 py-1 rounded-md border border-[var(--border-default)] bg-[var(--bg-floating)] font-mono text-[11px] tabular-nums text-[var(--text-primary)]">
                    {item.label} ·{' '}
                    <span className="text-[var(--text-primary)] font-semibold">{item.score}/100</span>
                  </div>
                );
              }}
            />
            <Radar
              name="Domain Score"
              dataKey="score"
              isAnimationActive={!reduced}
              animationDuration={650}
              animationEasing="ease-out"
              stroke="var(--accent-primary)"
              strokeWidth={1.5}
              fill="var(--accent-primary)"
              fillOpacity={0.14}
              dot={{ r: 2.5, fill: 'var(--accent-primary)', strokeWidth: 0 }}
              activeDot={{ r: 4, fill: 'var(--accent-primary)', stroke: 'var(--bg-surface)', strokeWidth: 1.5 }}
            />
          </RadarChart>
        </ResponsiveContainer>
      </div>
      <p className="text-center text-[11px] text-[var(--text-muted)]">
        Hover a vertex to inspect domain balance
      </p>
    </div>
  );
};

// ============================================================================
// 4. COMPACT COMPARATIVE CASHFLOW BAR & AREA CHART
// ============================================================================
export const FinanceAreaChart: React.FC<{
  currentBalance: number;
  monthlyIncome: number;
  monthlyExpense: number;
  currencyCode: CurrencyCode;
  entries?: FinanceEntry[];
}> = ({ currentBalance, monthlyIncome, monthlyExpense, currencyCode, entries = [] }) => {
  const currencyMeta = getCurrencyMeta(currencyCode);
  const reduced = Boolean(useReducedMotion());
  const monthlyNet = monthlyIncome - monthlyExpense;
  const totalFlow = Math.max(0, monthlyIncome) + Math.max(0, monthlyExpense);
  const incomeSharePct = totalFlow > 0 ? Math.round((Math.max(0, monthlyIncome) / totalFlow) * 100) : 0;
  const expenseSharePct = totalFlow > 0 ? 100 - incomeSharePct : 0;
  const savingsRatePct =
    monthlyIncome > 0 ? Math.round((monthlyNet / monthlyIncome) * 100) : null;

  const series = useMemo(() => {
    const txs = entries
      .filter((entry) => entry.entryType === 'transaction' && Boolean(entry.date))
      .sort((a, b) => a.date.localeCompare(b.date));
    const byDate = new Map<string, { income: number; expense: number }>();
    for (const tx of txs) {
      const prev = byDate.get(tx.date) ?? { income: 0, expense: 0 };
      if (tx.txType === 'income') prev.income += tx.amount;
      else if (tx.txType === 'expense') prev.expense += tx.amount;
      byDate.set(tx.date, prev);
    }

    if (byDate.size >= 2) {
      let runningNet = 0;
      return Array.from(byDate.entries()).map(([iso, vals]) => {
        runningNet += vals.income - vals.expense;
        return {
          label: iso.slice(5),
          iso,
          income: vals.income,
          expense: vals.expense,
          net: runningNet,
        };
      });
    }

    return [
      {
        label: 'Income',
        iso: 'Recorded income',
        income: Math.max(0, monthlyIncome),
        expense: 0,
        net: Math.max(0, monthlyIncome),
      },
      {
        label: 'Expenses',
        iso: 'Recorded expenses',
        income: 0,
        expense: Math.max(0, monthlyExpense),
        net: Math.max(0, monthlyExpense),
      },
      {
        label: 'Net',
        iso: 'Recorded monthly net',
        income: monthlyNet > 0 ? monthlyNet : 0,
        expense: monthlyNet < 0 ? Math.abs(monthlyNet) : 0,
        net: monthlyNet,
      },
    ];
  }, [entries, monthlyIncome, monthlyExpense, monthlyNet]);

  const hasTimeline = series.length > 3 || (series[0]?.iso.length === 10 && series.length >= 2);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="font-sans text-[13px] font-semibold text-[var(--text-primary)]">
            Monthly cash flow ({currencyMeta.code})
          </h3>
          <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
            {hasTimeline
              ? 'Recorded inflows, outflows & cumulative net trajectory'
              : 'Comparative inflow vs outflow & monthly net balance'}
          </p>
        </div>
        <div className="flex items-center gap-4 shrink-0 text-right">
          <div>
            <p className="font-mono text-[10px] font-medium uppercase tracking-[0.07em] text-[var(--text-faint)]">
              Net flow
            </p>
            <p
              className={`font-mono text-[13px] font-semibold tabular-nums ${
                monthlyNet >= 0 ? 'text-[var(--chart-income)]' : 'text-[var(--chart-expense)]'
              }`}
            >
              {formatCurrency(monthlyNet, currencyCode, { signed: true })}
            </p>
          </div>
          <div className="border-l border-[var(--border-subtle)] pl-4">
            <p className="font-mono text-[10px] font-medium uppercase tracking-[0.07em] text-[var(--text-faint)]">
              Balance
            </p>
            <p className="font-mono text-[13px] font-semibold tabular-nums text-[var(--text-primary)]">
              {formatCurrency(currentBalance, currencyCode)}
            </p>
          </div>
        </div>
      </div>

      {/* Compact comparative allocation bar */}
      <div className="space-y-1.5">
        <div className="flex h-2 w-full overflow-hidden rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-sunken)]">
          {totalFlow > 0 ? (
            <>
              <div
                style={{ width: `${incomeSharePct}%` }}
                className="h-full bg-[var(--chart-income)]/80 transition-all duration-300"
                title={`Income share: ${incomeSharePct}%`}
              />
              <div
                style={{ width: `${expenseSharePct}%` }}
                className="h-full bg-[var(--chart-expense)]/80 transition-all duration-300"
                title={`Expense share: ${expenseSharePct}%`}
              />
            </>
          ) : (
            <div className="h-full w-full bg-[var(--border-subtle)]/40" />
          )}
        </div>
        <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-[var(--text-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 bg-[var(--chart-income)]" />
            INFLOW {incomeSharePct}%
          </span>
          <span className="inline-flex items-center gap-1.5">
            OUTFLOW {expenseSharePct}%
            <span className="h-1.5 w-1.5 bg-[var(--chart-expense)]" />
          </span>
        </div>
      </div>

      <div className="h-[156px] w-full min-w-0 border-t border-[var(--border-subtle)] pt-2">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={series} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="oryn-net-area" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--text-primary)" stopOpacity={0.14} />
                <stop offset="100%" stopColor="var(--text-primary)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 4" vertical={false} stroke="var(--border-subtle)" />
            <XAxis
              dataKey="label"
              tick={{ fill: 'var(--text-muted)', fontSize: 10, fontFamily: 'var(--font-mono)' }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              width={48}
              tickFormatter={(value: number) => formatCurrency(value, currencyCode, { compact: true })}
              tick={{ fill: 'var(--text-muted)', fontSize: 10, fontFamily: 'var(--font-mono)' }}
              axisLine={false}
              tickLine={false}
            />
            <RechartsTooltip
              cursor={{ fill: 'var(--bg-hover)' }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const pt = payload[0].payload as (typeof series)[number];
                return (
                  <div className="space-y-1 rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-floating)] px-2.5 py-2 text-[11px] font-mono tabular-nums shadow-[var(--shadow-md)]">
                    <p className="text-[var(--text-muted)]">{pt.iso}</p>
                    {pt.income > 0 && (
                      <p className="text-[var(--chart-income)]">
                        +{formatCurrency(pt.income, currencyCode)}
                      </p>
                    )}
                    {pt.expense > 0 && (
                      <p className="text-[var(--chart-expense)]">
                        -{formatCurrency(pt.expense, currencyCode)}
                      </p>
                    )}
                    {hasTimeline && (
                      <p className="border-t border-[var(--border-subtle)] pt-1 text-[var(--text-primary)]">
                        Net {formatCurrency(pt.net, currencyCode, { signed: true })}
                      </p>
                    )}
                  </div>
                );
              }}
            />
            {hasTimeline && (
              <Area
                type="monotone"
                dataKey="net"
                stroke="var(--text-secondary)"
                strokeWidth={1.5}
                fill="url(#oryn-net-area)"
                isAnimationActive={!reduced}
                animationDuration={500}
                dot={false}
              />
            )}
            <Bar
              dataKey="income"
              name="Income"
              barSize={hasTimeline ? 12 : 28}
              radius={[2, 2, 0, 0]}
              fill="var(--chart-income)"
              fillOpacity={0.85}
              isAnimationActive={!reduced}
              animationDuration={500}
            />
            <Bar
              dataKey="expense"
              name="Expenses"
              barSize={hasTimeline ? 12 : 28}
              radius={[2, 2, 0, 0]}
              fill="var(--chart-expense)"
              fillOpacity={0.85}
              isAnimationActive={!reduced}
              animationDuration={500}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      <div className="grid grid-cols-3 border-t border-[var(--border-subtle)] divide-x divide-[var(--border-subtle)] pt-2.5 text-[11px]">
        <div className="pr-3">
          <span className="block font-mono text-[10px] uppercase tracking-[0.07em] text-[var(--text-faint)]">
            Recorded inflow
          </span>
          <span className="font-mono font-semibold tabular-nums text-[var(--chart-income)]">
            {formatCurrency(monthlyIncome, currencyCode, { signed: true })}
          </span>
        </div>
        <div className="px-3">
          <span className="block font-mono text-[10px] uppercase tracking-[0.07em] text-[var(--text-faint)]">
            Recorded outflow
          </span>
          <span className="font-mono font-semibold tabular-nums text-[var(--chart-expense)]">
            -{formatCurrency(monthlyExpense, currencyCode)}
          </span>
        </div>
        <div className="pl-3 text-right">
          <span className="block font-mono text-[10px] uppercase tracking-[0.07em] text-[var(--text-faint)]">
            Savings rate
          </span>
          <span className="font-mono font-semibold tabular-nums text-[var(--text-primary)]">
            {savingsRatePct === null ? '—' : `${savingsRatePct}%`}
          </span>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// 5. 14-DAY EXECUTION MOMENTUM (RECHARTS — 1.5PX SHARP POLYLINE + BARS)
// ============================================================================
export const ExecutionMomentumChart: React.FC<{
  habits: HabitItem[];
  tasks: TaskItem[];
  daysCount?: number;
}> = ({ habits, tasks, daysCount = 14 }) => {
  const todayIso = toLocalIsoDate();
  const reduced = Boolean(useReducedMotion());

  const series = useMemo(() => {
    const goodHabits = habits.filter((habit) => habit.polarity === 'good');
    const badHabits = habits.filter((habit) => habit.polarity === 'bad');
    const points = [];
    for (let i = daysCount - 1; i >= 0; i -= 1) {
      const iso = addDaysIso(todayIso, -i);
      const dayTasks = tasks.filter((task) => task.dueDate === iso);
      points.push({
        iso,
        label: iso.slice(5),
        tasksDone: dayTasks.filter((task) => task.status === 'done').length,
        tasksDue: dayTasks.length,
        habitLogs: goodHabits.filter((habit) => habit.completedDates.includes(iso)).length,
        slipLogs: badHabits.filter((habit) => habit.completedDates.includes(iso)).length,
      });
    }
    return points;
  }, [habits, tasks, daysCount, todayIso]);

  const latest = series[series.length - 1];
  const totals = series.reduce((result, point) => ({
    tasksDone: result.tasksDone + point.tasksDone,
    habitLogs: result.habitLogs + point.habitLogs,
    slipLogs: result.slipLogs + point.slipLogs,
  }), { tasksDone: 0, habitLogs: 0, slipLogs: 0 });

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-sans text-[13px] font-semibold text-[var(--text-primary)]">
            {daysCount}-Day Recorded Activity
          </h3>
          <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
            Completed tasks, positive habit check-offs and logged slips
          </p>
        </div>
        <div className="text-right">
          <p className="font-mono text-xs font-semibold tabular-nums text-[var(--text-primary)]">
            {latest.label} · {latest.tasksDone}T / {latest.habitLogs}H
          </p>
          <p className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
            {totals.tasksDone} tasks · {totals.habitLogs} habit logs · {totals.slipLogs} slips
          </p>
        </div>
      </div>

      <div className="h-[168px] w-full min-w-0">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={series} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 4" vertical={false} stroke="var(--border-subtle)" />
            <XAxis
              dataKey="label"
              interval={Math.max(0, Math.floor(daysCount / 7) - 1)}
              tick={{ fill: 'var(--text-muted)', fontSize: 11, fontFamily: 'var(--font-mono)' }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              allowDecimals={false}
              width={28}
              tick={{ fill: 'var(--text-muted)', fontSize: 11, fontFamily: 'var(--font-mono)' }}
              axisLine={false}
              tickLine={false}
            />
            <RechartsTooltip
              cursor={{ stroke: 'var(--border-strong)', strokeWidth: 1, strokeDasharray: '2 2' }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const point = payload[0].payload as (typeof series)[number];
                return (
                  <div className="flex flex-col gap-1 rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-floating)] px-3 py-2.5 text-[11.5px] tabular-nums shadow-[var(--shadow-md)]">
                    <p className="font-mono text-[var(--text-muted)]">{point.iso}</p>
                    <p className="flex items-center gap-2 text-[var(--text-primary)]"><span className="h-2 w-2 rounded-sm bg-[var(--entity-student)]" />{point.tasksDone}/{point.tasksDue} tasks completed</p>
                    <p className="flex items-center gap-2 text-[var(--text-primary)]"><span className="h-2 w-2 rounded-full bg-[var(--accent-primary)]" />{point.habitLogs} habit check-offs</p>
                    <p className="flex items-center gap-2 text-[var(--text-primary)]"><span className="h-0.5 w-2 bg-[var(--chart-expense)]" />{point.slipLogs} slip records</p>
                  </div>
                );
              }}
            />
            <defs>
              <linearGradient id="oryn-habit-area" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--accent-primary)" stopOpacity={0.28} />
                <stop offset="100%" stopColor="var(--accent-primary)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <Area type="monotone" dataKey="habitLogs" name="Habit area" stroke="none" fill="url(#oryn-habit-area)" isAnimationActive={!reduced} animationDuration={650} animationEasing="ease-out" tooltipType="none" legendType="none" />
            <Bar dataKey="tasksDone" name="Tasks completed" isAnimationActive={!reduced} animationDuration={650} animationEasing="ease-out" barSize={8} radius={[4, 4, 0, 0]} fill="var(--entity-student)" fillOpacity={0.75} />
            <Line type="monotone" dataKey="habitLogs" name="Habit check-offs" isAnimationActive={!reduced} animationDuration={650} animationEasing="ease-out" stroke="var(--accent-primary)" strokeWidth={2} dot={false} activeDot={{ r: 4.5, fill: 'var(--accent-primary)', stroke: 'var(--bg-surface)', strokeWidth: 2 }} />
            <Line type="monotone" dataKey="slipLogs" name="Slip records" isAnimationActive={!reduced} animationDuration={650} animationEasing="ease-out" stroke="var(--chart-expense)" strokeOpacity={0.85} strokeDasharray="4 3" strokeWidth={1.5} dot={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <p className="text-[11px] text-[var(--text-muted)]">Activity counts reflect saved records. Empty dates are not classified as failed days.</p>
    </div>
  );
};

// ============================================================================
// 6. 28-DAY CONSISTENCY HEATMAP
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

  const levelStyle = (level: number): React.CSSProperties => {
    switch (level) {
      case 1:
        return {
          backgroundColor: 'color-mix(in srgb, var(--accent-primary) 16%, transparent)',
          borderColor: 'color-mix(in srgb, var(--accent-primary) 26%, transparent)',
        };
      case 2:
        return {
          backgroundColor: 'color-mix(in srgb, var(--accent-primary) 36%, transparent)',
          borderColor: 'color-mix(in srgb, var(--accent-primary) 45%, transparent)',
        };
      case 3:
        return {
          backgroundColor: 'color-mix(in srgb, var(--accent-primary) 68%, transparent)',
          borderColor: 'var(--accent-primary)',
        };
      case 4:
        return { backgroundColor: 'var(--accent-primary)', borderColor: 'var(--accent-primary)' };
      default:
        return { backgroundColor: 'var(--bg-sunken)', borderColor: 'var(--border-subtle)' };
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-semibold text-base font-normal tracking-tight text-[var(--text-primary)]">
            28-Day Discipline Matrix
          </h3>
          <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
            Combined habit check-offs &amp; completed tasks
          </p>
        </div>
        <span className="font-mono text-[11px] tabular-nums px-2 py-0.5 rounded-none border border-[var(--border-subtle)] bg-[var(--bg-sunken)] text-[var(--text-primary)]">
          {activeCell.iso} · {activeCell.habitCount}H · {activeCell.taskDoneCount}T
        </span>
      </div>

      <div className="grid grid-cols-7 gap-1 pt-1">
        {cells.map((cell) => {
          const isActive = cell.iso === hoveredIso;
          return (
            <motion.button
              key={cell.iso}
              type="button"
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.95 }}
              transition={SPRING_SNAPPY}
              onMouseEnter={() => setHoveredIso(cell.iso)}
              onMouseLeave={() => setHoveredIso(null)}
              onFocus={() => setHoveredIso(cell.iso)}
              aria-label={`${cell.iso}: ${cell.total} completed items`}
              style={levelStyle(cell.level)}
              className={`h-7 rounded-none border transition-colors flex items-center justify-center font-mono text-[11px] tabular-nums ${
                isActive ? 'outline-1 outline-[var(--border-strong)]' : ''
              } ${cell.level >= 3 ? 'text-[var(--bg-surface)] font-semibold' : 'text-[var(--text-muted)]'}`}
            >
              {Number(cell.iso.slice(8))}
            </motion.button>
          );
        })}
      </div>

      <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)] pt-1">
        <span>Last 28 days</span>
        <div className="flex items-center gap-1">
          <span>Low</span>
          {[0, 1, 2, 3, 4].map((lvl) => (
            <span
              key={lvl}
              style={levelStyle(lvl)}
              className="h-2.5 w-2.5 rounded-none border"
            />
          ))}
          <span>Peak</span>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// 7. AGENCY PIPELINE FUNNEL DISTRIBUTION
// ============================================================================
export const AgencyPipelineChart: React.FC<{
  clients: AgencyClient[];
  currencyCode: CurrencyCode;
}> = ({ clients, currencyCode }) => {
  const [hoveredStage, setHoveredStage] = useState<ClientStage | null>(null);
  const stages: { id: ClientStage; label: string; accent: 'crimson' | 'neutral' | 'agency' }[] = [
    { id: 'lead', label: 'Lead', accent: 'neutral' },
    { id: 'discovery', label: 'Discovery', accent: 'neutral' },
    { id: 'proposal', label: 'Proposal', accent: 'neutral' },
    { id: 'active', label: 'Active Retainer', accent: 'agency' },
  ];

  const rows = stages.map((st) => {
    const matched = clients.filter((c) => c.stage === st.id);
    const total = matched.reduce((sum, c) => sum + c.monthlyValue, 0);
    return { ...st, count: matched.length, total };
  });

  const maxTotal = Math.max(1, ...rows.map((r) => r.total));

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-sans text-[13px] font-semibold text-[var(--text-primary)]">
            Pipeline Stage Distribution
          </h3>
          <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
            Monthly recurring value across CRM stages
          </p>
        </div>
        <span className="font-mono text-xs tabular-nums text-[var(--text-secondary)]">
          {clients.length} deals
        </span>
      </div>

      <div className="space-y-2.5">
        {rows.map((row) => {
          const widthPct = row.total === 0 ? 0 : Math.max(4, Math.round((row.total / maxTotal) * 100));
          const isHovered = hoveredStage === row.id;
          return (
            <div
              key={row.id}
              onMouseEnter={() => setHoveredStage(row.id)}
              onMouseLeave={() => setHoveredStage(null)}
              className={`space-y-1 px-2 py-1 -mx-2 rounded-none transition-colors ${
                isHovered ? 'bg-[var(--bg-hover)]' : ''
              }`}
            >
              <div className="flex items-center justify-between text-xs">
                <span
                  className={`font-medium transition-colors ${
                    isHovered || row.id === 'active'
                      ? 'text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  {row.label} <span className="text-[var(--text-muted)]">({row.count})</span>
                </span>
                <span className="font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                  {formatCurrency(row.total, currencyCode)}/mo
                </span>
              </div>
              <MotionProgressBar percent={widthPct} accent={row.accent} heightClass="h-1" />
            </div>
          );
        })}
      </div>
    </div>
  );
};

// ============================================================================
// 8. MINI MONTH CALENDAR (DOMAIN DOTS + SELECTED-DAY PREVIEW + TODAY JUMP)
// ============================================================================
export const MiniMonthCalendar: React.FC<{
  tasks: TaskItem[];
  selectedDate: string;
  weekStartsOn?: 'mon' | 'sun';
  onSelectDate: (iso: string) => void;
}> = ({ tasks, selectedDate, weekStartsOn = 'mon', onSelectDate }) => {
  const todayIso = toLocalIsoDate();
  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth(), dir: 1 };
  });

  const days = useMemo(() => getMonthDaysIso(cursor.year, cursor.month), [cursor.year, cursor.month]);
  const firstWeekday = new Date(cursor.year, cursor.month, 1).getDay();
  const leadingBlanks =
    weekStartsOn === 'sun' ? firstWeekday : firstWeekday === 0 ? 6 : firstWeekday - 1;

  const taskDomainsByDate = useMemo(() => {
    const map = new Map<string, { count: number; domains: Set<ConstellationDomain> }>();
    for (const t of tasks) {
      if (t.status !== 'done') {
        const entry = map.get(t.dueDate) ?? { count: 0, domains: new Set() };
        entry.count += 1;
        entry.domains.add(t.domain);
        map.set(t.dueDate, entry);
      }
    }
    return map;
  }, [tasks]);

  const monthTitle = new Date(cursor.year, cursor.month, 1).toLocaleString('en-US', {
    month: 'long',
    year: 'numeric',
  });
  const monthKey = `${cursor.year}-${cursor.month}`;
  const selectedCount = taskDomainsByDate.get(selectedDate)?.count ?? 0;
  const now = new Date();
  const isCurrentMonthAndDay =
    cursor.year === now.getFullYear() &&
    cursor.month === now.getMonth() &&
    selectedDate === todayIso;

  const shiftMonth = (delta: number) => {
    setCursor((prev) => {
      const dt = new Date(prev.year, prev.month + delta, 1);
      return { year: dt.getFullYear(), month: dt.getMonth(), dir: delta };
    });
  };

  const jumpToday = () => {
    const dt = new Date();
    setCursor({ year: dt.getFullYear(), month: dt.getMonth(), dir: 1 });
    onSelectDate(todayIso);
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-semibold text-[var(--text-primary)]">
          {monthTitle}
        </h3>
        <div className="flex items-center gap-1">
          {!isCurrentMonthAndDay && (
            <button
              type="button"
              onClick={jumpToday}
              className="px-1.5 py-0.5 rounded border border-[var(--border-default)] bg-[var(--bg-elevated)] text-[11px] font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors mr-0.5"
            >
              Today
            </button>
          )}
          <motion.button
            type="button"
            whileTap={{ scale: 0.92 }}
            onClick={() => shiftMonth(-1)}
            aria-label="Previous calendar month"
            className="p-1 rounded border border-transparent hover:border-[var(--border-default)] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </motion.button>
          <motion.button
            type="button"
            whileTap={{ scale: 0.92 }}
            onClick={() => shiftMonth(1)}
            aria-label="Next calendar month"
            className="p-1 rounded border border-transparent hover:border-[var(--border-default)] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </motion.button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-0.5 text-center text-[11px] font-medium text-[var(--text-muted)]">
        {(weekStartsOn === 'sun'
          ? ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']
          : ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']
        ).map((d, i) => (
          <span key={i}>{d}</span>
        ))}
      </div>

      <div className="overflow-hidden">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={monthKey}
            initial={{ opacity: 0, x: cursor.dir * 10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: cursor.dir * -10 }}
            transition={{ duration: 0.14, ease: EASE_SETTLE }}
            className="grid grid-cols-7 gap-0.5 text-center"
          >
            {Array.from({ length: leadingBlanks }).map((_, i) => (
              <span key={`b_${i}`} />
            ))}
            {days.map((iso) => {
              const dayNum = Number(iso.slice(8));
              const isToday = iso === todayIso;
              const isSelected = iso === selectedDate;
              const info = taskDomainsByDate.get(iso);
              const domainList = info ? Array.from(info.domains).slice(0, 3) : [];
              return (
                <motion.button
                  key={iso}
                  type="button"
                  whileTap={{ scale: 0.93 }}
                  onClick={() => onSelectDate(iso)}
                  aria-label={`Select ${iso}`}
                  className={`relative h-7 rounded-none text-[11px] font-mono tabular-nums transition-colors flex flex-col items-center justify-center ${
                    isSelected
                      ? 'text-[var(--text-primary)] font-semibold'
                      : isToday
                        ? 'border border-[var(--border-strong)] text-[var(--text-primary)] font-semibold'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {isSelected && (
                    <motion.span
                      layoutId="calendar-selected-day"
                      transition={SPRING_SNAPPY}
                      aria-hidden="true"
                      className="absolute inset-0 rounded-none border border-[var(--border-strong)] bg-[var(--bg-elevated)]"
                    />
                  )}
                  <span className="relative z-10 leading-none">{dayNum}</span>
                  {domainList.length > 0 && (
                    <span className="relative z-10 flex items-center gap-0.5 mt-0.5">
                      {domainList.map((dom) => (
                        <span
                          key={dom}
                          className="h-1 w-1 rounded-none"
                          style={{ backgroundColor: domainColorVar(dom) }}
                        />
                      ))}
                    </span>
                  )}
                </motion.button>
              );
            })}
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between text-[11px] text-[var(--text-muted)]">
        <span className="font-mono">{selectedDate}</span>
        <span>
          {selectedCount === 0
            ? 'No open tasks'
            : `${selectedCount} open ${selectedCount === 1 ? 'task' : 'tasks'}`}
        </span>
      </div>
    </div>
  );
};

// ============================================================================
// 9. DAILY CAPACITY & FOCUS TIMELINE RIBBON (INTERACTIVE HORIZONTAL DAY SVG)
// ============================================================================

function formatMinutesClock(totalMinutes: number, timeFormat: '12h' | '24h' = '12h'): string {
  const clamped = Math.max(0, Math.min(24 * 60, Math.round(totalMinutes)));
  const h24 = Math.floor(clamped / 60) % 24;
  const mins = clamped % 60;
  if (timeFormat === '24h') {
    return `${String(h24).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
  }
  const suffix = h24 >= 12 ? 'p' : 'a';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return mins === 0 ? `${h12}${suffix}` : `${h12}:${String(mins).padStart(2, '0')}${suffix}`;
}

function formatDurationCompact(minutes: number): string {
  if (minutes <= 0) return '0m';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

function inferPeriodFromMinutes(minutes: number): Exclude<PlannerPeriod, 'all-day'> {
  if (minutes < 12 * 60) return 'morning';
  if (minutes < 17 * 60) return 'afternoon';
  return 'evening';
}

function ribbonKindStyle(kind: RibbonBlockKind): {
  label: string;
  fill: string;
  stroke: string;
  text: string;
} {
  switch (kind) {
    case 'focus':
      return {
        label: 'Focus block',
        fill: 'rgba(217, 119, 87, 0.22)',
        stroke: 'var(--accent-primary)',
        text: 'var(--text-primary)',
      };
    case 'event':
      return {
        label: 'Event',
        fill: 'rgba(96, 165, 250, 0.18)',
        stroke: 'var(--entity-student)',
        text: 'var(--text-primary)',
      };
    case 'appointment':
      return {
        label: 'Appointment',
        fill: 'rgba(245, 158, 11, 0.18)',
        stroke: 'var(--entity-agency)',
        text: 'var(--text-primary)',
      };
    default:
      return {
        label: 'Scheduled task',
        fill: 'var(--bg-elevated)',
        stroke: 'var(--border-strong)',
        text: 'var(--text-primary)',
      };
  }
}

export interface DailyCapacityTimelineRibbonProps {
  plannerItems: PlannerItem[];
  selectedDateIso: string;
  todayIso: string;
  timeFormat?: '12h' | '24h';
  onOpenBlockComposer?: (period: Exclude<PlannerPeriod, 'all-day'>) => void;
  onSelectOpenSchedule?: () => void;
}

export const DailyCapacityTimelineRibbon: React.FC<DailyCapacityTimelineRibbonProps> = ({
  plannerItems,
  selectedDateIso,
  todayIso,
  timeFormat = '12h',
  onOpenBlockComposer,
  onSelectOpenSchedule,
}) => {
  const [nowMinutes, setNowMinutes] = useState<number>(() => {
    const dt = new Date();
    return dt.getHours() * 60 + dt.getMinutes();
  });

  useEffect(() => {
    const timer = window.setInterval(() => {
      const dt = new Date();
      setNowMinutes(dt.getHours() * 60 + dt.getMinutes());
    }, 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const [hoveredBlockId, setHoveredBlockId] = useState<string | null>(null);
  const [hoveredWindowId, setHoveredWindowId] = useState<string | null>(null);
  const [pinnedBlockId, setPinnedBlockId] = useState<string | null>(null);

  const model = useMemo(
    () =>
      buildDailyCapacityRibbonModel({
        plannerItems,
        selectedDateIso,
        todayIso,
        nowMinutes,
        startHour: 6,
        endHour: 23,
      }),
    [plannerItems, selectedDateIso, todayIso, nowMinutes],
  );

  const hasOverlapLane = model.blocks.some((b) => b.laneRow > 0);
  const svgW = 1000;
  const svgH = 112;
  const trackLeft = 18;
  const trackRight = 982;
  const trackSpan = trackRight - trackLeft;
  const trackY = 24;
  const trackH = 58;

  const pctToX = (pct: number) => trackLeft + (pct / 100) * trackSpan;

  const hourTicks = useMemo(() => {
    const ticks: { hour: number; x: number; label: string; major: boolean }[] = [];
    for (let h = 6; h <= 23; h += 1) {
      const pct = ((h * 60 - model.startMinutes) / (model.endMinutes - model.startMinutes)) * 100;
      const major = h === 6 || h === 9 || h === 12 || h === 15 || h === 18 || h === 21 || h === 23;
      ticks.push({
        hour: h,
        x: trackLeft + (pct / 100) * trackSpan,
        label: formatMinutesClock(h * 60, timeFormat),
        major,
      });
    }
    return ticks;
  }, [model.startMinutes, model.endMinutes, timeFormat, trackLeft, trackSpan]);

  const activeBlock: DailyRibbonBlock | null = useMemo(() => {
    const id = hoveredBlockId ?? pinnedBlockId;
    if (!id) return null;
    return model.blocks.find((b) => b.id === id) ?? null;
  }, [hoveredBlockId, pinnedBlockId, model.blocks]);

  const activeWindow: DailyRibbonOpenWindow | null = useMemo(() => {
    if (hoveredBlockId) return null;
    if (!hoveredWindowId) return null;
    return model.openWindows.find((w) => w.id === hoveredWindowId) ?? null;
  }, [hoveredBlockId, hoveredWindowId, model.openWindows]);

  const isViewingToday = selectedDateIso === todayIso;
  const dateBadge = isViewingToday ? 'Today' : selectedDateIso;

  return (
    <section
      aria-label="Daily capacity and focus timeline"
      className="oryn-surface rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3.5 sm:px-5 space-y-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-baseline gap-2.5 min-w-0">
          <h2 className="text-[13px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
            Daily capacity &amp; focus timeline
          </h2>
          <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
            {dateBadge}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--text-muted)] font-mono tabular-nums">
          <span>
            <strong className="text-[var(--text-primary)] font-semibold">
              {formatDurationCompact(model.scheduledMinutes)}
            </strong>{' '}
            booked
          </span>
          <span>·</span>
          <span>
            <strong className="text-[var(--text-primary)] font-semibold">
              {formatDurationCompact(model.freeDeepWorkMinutes)}
            </strong>{' '}
            deep-work open
          </span>
          {model.largestOpenWindowMinutes >= 60 && (
            <>
              <span>·</span>
              <span>
                Peak window {formatDurationCompact(model.largestOpenWindowMinutes)}
              </span>
            </>
          )}
          {model.allDayCount > 0 && (
            <>
              <span>·</span>
              <span>{model.allDayCount} all-day</span>
            </>
          )}
        </div>
      </div>

      <div className="overflow-x-auto no-scrollbar">
        <svg
          viewBox={`0 0 ${svgW} ${svgH}`}
          className="w-full min-w-[640px] h-auto block select-none"
          role="img"
          aria-label={`Horizontal day allocation bar for ${dateBadge} from 06:00 to 23:00`}
        >
          <defs>
            {model.blocks.map((block) => {
              const bx = pctToX(block.leftPct);
              const bw = Math.max(8, (block.widthPct / 100) * trackSpan);
              const by = hasOverlapLane
                ? block.laneRow === 0
                  ? trackY + 4
                  : trackY + 31
                : trackY + 6;
              const bh = hasOverlapLane ? 23 : trackH - 12;
              return (
                <clipPath key={`clip-${block.id}`} id={`ribbon-clip-${block.id.replace(/[^a-zA-Z0-9_-]/g, '_')}`}>
                  <rect x={bx + 4} y={by} width={Math.max(0, bw - 8)} height={bh} rx={3} />
                </clipPath>
              );
            })}
          </defs>

          {/* Main recessed track */}
          <rect
            x={trackLeft}
            y={trackY}
            width={trackSpan}
            height={trackH}
            rx={6}
            fill="var(--bg-sunken)"
            stroke="var(--border-subtle)"
            strokeWidth={1}
          />

          {/* Hour grid lines & labels */}
          {hourTicks.map((tick) => (
            <g key={tick.hour}>
              <line
                x1={tick.x}
                y1={tick.major ? trackY - 4 : trackY}
                x2={tick.x}
                y2={trackY + trackH}
                stroke={tick.major ? 'var(--border-default)' : 'var(--border-subtle)'}
                strokeWidth={1}
                strokeDasharray={tick.major ? undefined : '2 3'}
                opacity={tick.major ? 0.75 : 0.45}
              />
              {tick.major && (
                <text
                  x={tick.x}
                  y={14}
                  textAnchor={tick.hour === 6 ? 'start' : tick.hour === 23 ? 'end' : 'middle'}
                  fill="var(--text-muted)"
                  fontSize={10}
                  fontFamily="var(--font-mono, monospace)"
                >
                  {tick.label}
                </text>
              )}
            </g>
          ))}

          {/* Open deep-work & focus windows */}
          {model.openWindows.map((win) => {
            const wx = pctToX(win.leftPct) + 1;
            const ww = Math.max(0, (win.widthPct / 100) * trackSpan - 2);
            if (ww < 12) return null;
            const isHovered = hoveredWindowId === win.id && !hoveredBlockId;
            return (
              <g
                key={win.id}
                role={onOpenBlockComposer ? 'button' : undefined}
                tabIndex={onOpenBlockComposer ? 0 : -1}
                aria-label={`Open window ${formatMinutesClock(win.startMinutes, timeFormat)} to ${formatMinutesClock(win.endMinutes, timeFormat)}, ${formatDurationCompact(win.durationMin)} free`}
                className={onOpenBlockComposer ? 'cursor-pointer focus:outline-none' : undefined}
                onMouseEnter={() => setHoveredWindowId(win.id)}
                onMouseLeave={() => setHoveredWindowId((cur) => (cur === win.id ? null : cur))}
                onFocus={() => setHoveredWindowId(win.id)}
                onBlur={() => setHoveredWindowId((cur) => (cur === win.id ? null : cur))}
                onClick={() => onOpenBlockComposer?.(inferPeriodFromMinutes(win.startMinutes))}
                onKeyDown={(e) => {
                  if ((e.key === 'Enter' || e.key === ' ') && onOpenBlockComposer) {
                    e.preventDefault();
                    onOpenBlockComposer(inferPeriodFromMinutes(win.startMinutes));
                  }
                }}
              >
                <rect
                  x={wx}
                  y={trackY + 4}
                  width={ww}
                  height={trackH - 8}
                  rx={4}
                  fill={isHovered ? 'var(--accent-primary-soft)' : 'transparent'}
                  stroke={
                    isHovered
                      ? 'var(--accent-primary)'
                      : win.isDeepWork
                        ? 'var(--border-default)'
                        : 'transparent'
                  }
                  strokeWidth={1}
                  strokeDasharray="3 3"
                />
                {win.isDeepWork && ww >= 68 && (
                  <text
                    x={wx + ww / 2}
                    y={trackY + trackH / 2 + 3.5}
                    textAnchor="middle"
                    fill={isHovered ? 'var(--accent-primary)' : 'var(--text-faint)'}
                    fontSize={10}
                    fontFamily="var(--font-mono, monospace)"
                  >
                    {isHovered ? `+ ${formatDurationCompact(win.durationMin)}` : `${formatDurationCompact(win.durationMin)} open`}
                  </text>
                )}
              </g>
            );
          })}

          {/* Scheduled blocks */}
          {model.blocks.map((block) => {
            const bx = pctToX(block.leftPct);
            const bw = Math.max(8, (block.widthPct / 100) * trackSpan);
            const by = hasOverlapLane
              ? block.laneRow === 0
                ? trackY + 4
                : trackY + 31
              : trackY + 6;
            const bh = hasOverlapLane ? 23 : trackH - 12;
            const style = ribbonKindStyle(block.kind);
            const isHovered = hoveredBlockId === block.id;
            const isPinned = pinnedBlockId === block.id;
            const safeClipId = `ribbon-clip-${block.id.replace(/[^a-zA-Z0-9_-]/g, '_')}`;

            return (
              <g
                key={block.id}
                role="button"
                tabIndex={0}
                aria-label={`${block.title}, ${style.label}, ${formatMinutesClock(block.startMinutes, timeFormat)} to ${formatMinutesClock(block.endMinutes, timeFormat)}`}
                className="cursor-pointer focus:outline-none"
                onMouseEnter={() => setHoveredBlockId(block.id)}
                onMouseLeave={() => setHoveredBlockId((cur) => (cur === block.id ? null : cur))}
                onFocus={() => setHoveredBlockId(block.id)}
                onBlur={() => setHoveredBlockId((cur) => (cur === block.id ? null : cur))}
                onClick={() => setPinnedBlockId((cur) => (cur === block.id ? null : block.id))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setPinnedBlockId((cur) => (cur === block.id ? null : block.id));
                  }
                }}
              >
                <rect
                  x={bx}
                  y={by}
                  width={bw}
                  height={bh}
                  rx={4}
                  fill={style.fill}
                  stroke={isHovered || isPinned ? 'var(--text-primary)' : style.stroke}
                  strokeWidth={isHovered || isPinned ? 1.5 : 1}
                  opacity={block.completed ? 0.52 : 1}
                />
                {bw >= 44 && (
                  <text
                    x={bx + 7}
                    y={by + bh / 2 + 3.5}
                    fill={style.text}
                    fontSize={10.5}
                    fontWeight={500}
                    clipPath={`url(#${safeClipId})`}
                    textDecoration={block.completed ? 'line-through' : undefined}
                  >
                    {block.title}
                  </text>
                )}
              </g>
            );
          })}

          {/* Live current-time marker */}
          {model.nowMarkerPct !== null && (
            <g pointerEvents="none">
              <line
                x1={pctToX(model.nowMarkerPct)}
                y1={trackY - 5}
                x2={pctToX(model.nowMarkerPct)}
                y2={trackY + trackH + 7}
                stroke="var(--accent-primary)"
                strokeWidth={1.75}
              />
              <polygon
                points={`${pctToX(model.nowMarkerPct) - 4},${trackY - 7} ${pctToX(model.nowMarkerPct) + 4},${trackY - 7} ${pctToX(model.nowMarkerPct)},${trackY - 2}`}
                fill="var(--accent-primary)"
              />
              <text
                x={Math.max(36, Math.min(svgW - 44, pctToX(model.nowMarkerPct)))}
                y={trackY + trackH + 20}
                textAnchor="middle"
                fill="var(--accent-primary)"
                fontSize={9.5}
                fontWeight={600}
                fontFamily="var(--font-mono, monospace)"
              >
                NOW {formatMinutesClock(model.nowMinutes, timeFormat)}
              </text>
            </g>
          )}
        </svg>
      </div>

      {/* Tooltip / Inspector & Compact Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--border-subtle)] text-[11px]">
        <div className="min-w-0 flex-1">
          {activeBlock ? (
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[var(--text-primary)]">
              <span
                className="inline-block h-2 w-2 rounded-[2px] shrink-0"
                style={{ backgroundColor: ribbonKindStyle(activeBlock.kind).stroke }}
              />
              <span className="font-medium truncate max-w-[320px]">{activeBlock.title}</span>
              <span className="text-[var(--text-muted)]">·</span>
              <span className="text-[var(--text-secondary)]">
                {ribbonKindStyle(activeBlock.kind).label}
              </span>
              <span className="text-[var(--text-muted)]">·</span>
              <span className="font-mono tabular-nums text-[var(--text-secondary)]">
                {formatMinutesClock(activeBlock.startMinutes, timeFormat)} –{' '}
                {formatMinutesClock(activeBlock.endMinutes, timeFormat)} (
                {formatDurationCompact(activeBlock.durationMin)})
              </span>
              {activeBlock.completed && (
                <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
                  · Completed
                </span>
              )}
              {pinnedBlockId && (
                <button
                  type="button"
                  onClick={() => setPinnedBlockId(null)}
                  className="text-[var(--text-muted)] hover:text-[var(--text-primary)] underline ml-1 cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
          ) : activeWindow ? (
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[var(--text-secondary)]">
              <Clock3 className="h-3.5 w-3.5 text-[var(--accent-primary)] shrink-0" />
              <span className="font-medium text-[var(--text-primary)]">
                {activeWindow.isDeepWork ? 'Open deep-work window' : 'Open window'}
              </span>
              <span>·</span>
              <span className="font-mono tabular-nums">
                {formatMinutesClock(activeWindow.startMinutes, timeFormat)} –{' '}
                {formatMinutesClock(activeWindow.endMinutes, timeFormat)} (
                {formatDurationCompact(activeWindow.durationMin)} free)
              </span>
              {onOpenBlockComposer && (
                <span className="text-[var(--accent-primary)] font-medium">
                  · Click window to schedule block
                </span>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-x-2 text-[var(--text-muted)]">
              <span>
                {model.blocks.length === 0
                  ? 'Full day open — click the track to reserve a focus block'
                  : 'Hover or click any block or open window to inspect capacity'}
              </span>
              {onSelectOpenSchedule && (
                <button
                  type="button"
                  onClick={onSelectOpenSchedule}
                  className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] underline cursor-pointer"
                >
                  Open week grid
                </button>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[10.5px] text-[var(--text-muted)] shrink-0">
          {(['focus', 'event', 'appointment', 'task'] as RibbonBlockKind[]).map((kind) => {
            const st = ribbonKindStyle(kind);
            return (
              <span key={kind} className="inline-flex items-center gap-1">
                <span
                  className="h-2 w-2 rounded-[2px] border"
                  style={{ backgroundColor: st.fill, borderColor: st.stroke }}
                />
                <span>{st.label === 'Scheduled task' ? 'Task' : st.label.replace(' block', '')}</span>
              </span>
            );
          })}
        </div>
      </div>
    </section>
  );
};

// ============================================================================
// 10. GOAL-TO-MILESTONE DEPENDENCY & TRAJECTORY DIAGRAM
// ============================================================================

export interface GoalDependencyDiagramProps {
  projects: ProjectOrGoal[];
  tasks: TaskItem[];
  todayIso: string;
  onEditProject?: (project: ProjectOrGoal) => void;
  onUpdateProjectStatus?: (projectId: string, status: ProjectStatus) => void;
}

export const GoalDependencyDiagram: React.FC<GoalDependencyDiagramProps> = ({
  projects,
  tasks,
  todayIso,
  onEditProject,
  onUpdateProjectStatus,
}) => {
  const [viewMode, setViewMode] = useState<'graph' | 'trajectory'>('graph');
  const [domainFilter, setDomainFilter] = useState<'all' | DomainType>('all');
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  const model = useMemo(
    () =>
      buildGoalDependencyGraph({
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

  const selectedNode: DependencyGraphNode | null = useMemo(() => {
    if (!selectedNodeId) return null;
    return model.nodes.find((n) => n.id === selectedNodeId) ?? null;
  }, [selectedNodeId, model.nodes]);

  const nodeMap = useMemo(() => {
    const map = new Map<string, DependencyGraphNode>();
    for (const node of model.nodes) map.set(node.id, node);
    return map;
  }, [model.nodes]);

  const quarters: ProjectQuarter[] = ['Q1', 'Q2', 'Q3', 'Q4'];
  const filteredTrajectoryProjects = useMemo(
    () =>
      projects
        .filter((p) => (domainFilter === 'all' ? true : p.domain === domainFilter))
        .slice()
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
    [projects, domainFilter],
  );

  const activeSelectedProject = selectedNode?.projectRef ?? null;

  return (
    <section
      aria-label="Goal dependency and trajectory diagram"
      className="oryn-surface rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-baseline gap-2.5">
            <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
              Goal dependency &amp; trajectory map
            </h2>
            <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
              {model.goalCount} goals · {model.milestoneCount} milestones · {model.taskCount} tasks
            </span>
          </div>
          <p className="text-[12px] text-[var(--text-muted)] mt-0.5">
            Hover any goal or milestone to highlight downstream work; click any node to inspect or update.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="tablist"
            aria-label="Goal diagram view mode"
            className="inline-flex rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-sunken)] p-0.5"
          >
            {(
              [
                { id: 'graph', label: 'Dependency Graph' },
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
                  className={`whitespace-nowrap shrink-0 px-2.5 py-1 rounded-[4px] text-[11.5px] font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-sm'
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
            aria-label="Filter diagram by domain"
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
                  className={`whitespace-nowrap shrink-0 px-2 py-1 rounded-[4px] text-[11px] font-medium transition-colors cursor-pointer ${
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
        <div className="rounded-[6px] border border-dashed border-[var(--border-subtle)] bg-[var(--bg-sunken)] px-4 py-8 text-center">
          <p className="text-[13px] text-[var(--text-secondary)]">
            No goals or milestones recorded yet.
          </p>
          <p className="text-[11.5px] text-[var(--text-muted)] mt-1">
            Add an annual goal or project to visualize its milestone chain and active tasks.
          </p>
        </div>
      ) : viewMode === 'graph' ? (
        <div className="overflow-x-auto no-scrollbar rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-sunken)]">
          <svg
            viewBox={`0 0 ${model.width} ${model.height}`}
            className="w-full min-w-[740px] h-auto block select-none"
            role="img"
            aria-label="Interactive goal to milestone to task dependency diagram"
          >
            {/* Column Headers */}
            {[
              { x: 24, label: '01 · GOALS', count: model.goalCount },
              { x: 346, label: '02 · MILESTONES & PROJECTS', count: model.milestoneCount },
              { x: 668, label: '03 · LINKED TASKS', count: model.taskCount },
            ].map((col) => (
              <g key={col.label}>
                <text
                  x={col.x}
                  y={24}
                  fill="var(--text-muted)"
                  fontSize={10}
                  fontWeight={600}
                  letterSpacing="0.08em"
                  fontFamily="var(--font-mono, monospace)"
                >
                  {col.label} ({col.count})
                </text>
                <line
                  x1={col.x}
                  y1={32}
                  x2={col.x + 268}
                  y2={32}
                  stroke="var(--border-subtle)"
                  strokeWidth={1}
                />
              </g>
            ))}

            {/* Cubic Bézier Edges */}
            {model.edges.map((edge) => {
              const src = nodeMap.get(edge.sourceId);
              const tgt = nodeMap.get(edge.targetId);
              if (!src || !tgt) return null;

              const sx = src.x + src.width;
              const sy = src.y + src.height / 2;
              const tx = tgt.x;
              const ty = tgt.y + tgt.height / 2;
              const dx = Math.max(36, (tx - sx) * 0.5);
              const d = `M ${sx} ${sy} C ${sx + dx} ${sy}, ${tx - dx} ${ty}, ${tx} ${ty}`;

              const isHighlighted = highlightedIds
                ? highlightedIds.has(edge.sourceId) && highlightedIds.has(edge.targetId)
                : false;
              const isDimmed = highlightedIds !== null && !isHighlighted;

              return (
                <path
                  key={edge.id}
                  d={d}
                  fill="none"
                  stroke={isHighlighted ? domainColorVar(edge.domain) : 'var(--border-strong)'}
                  strokeWidth={isHighlighted ? 2 : 1.2}
                  strokeDasharray={edge.completed ? undefined : '4 3'}
                  opacity={isDimmed ? 0.14 : isHighlighted ? 0.95 : 0.45}
                />
              );
            })}

            {/* Graph Nodes */}
            {model.nodes.map((node) => {
              const isSelected = selectedNodeId === node.id;
              const isHighlighted = highlightedIds ? highlightedIds.has(node.id) : false;
              const isDimmed = highlightedIds !== null && !isHighlighted;
              const domColor = domainColorVar(node.domain);
              const pct = node.progressPct ?? 0;

              return (
                <g
                  key={node.id}
                  role="button"
                  tabIndex={0}
                  aria-label={`${node.title}, ${node.subtitle}, ${node.statusLabel}`}
                  className="cursor-pointer focus:outline-none"
                  opacity={isDimmed ? 0.22 : 1}
                  onMouseEnter={() => setHoveredNodeId(node.id)}
                  onMouseLeave={() => setHoveredNodeId((cur) => (cur === node.id ? null : cur))}
                  onFocus={() => setHoveredNodeId(node.id)}
                  onBlur={() => setHoveredNodeId((cur) => (cur === node.id ? null : cur))}
                  onClick={() => setSelectedNodeId((cur) => (cur === node.id ? null : node.id))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedNodeId((cur) => (cur === node.id ? null : node.id));
                    }
                  }}
                >
                  <rect
                    x={node.x}
                    y={node.y}
                    width={node.width}
                    height={node.height}
                    rx={6}
                    fill={isSelected || isHighlighted ? 'var(--bg-elevated)' : 'var(--bg-surface)'}
                    stroke={
                      isSelected
                        ? 'var(--accent-primary)'
                        : isHighlighted
                          ? domColor
                          : 'var(--border-subtle)'
                    }
                    strokeWidth={isSelected ? 1.75 : isHighlighted ? 1.4 : 1}
                  />

                  {/* Domain indicator dot */}
                  <circle cx={node.x + 14} cy={node.y + 19} r={3.5} fill={domColor} />

                  {/* Node title */}
                  <text
                    x={node.x + 25}
                    y={node.y + 22}
                    fill="var(--text-primary)"
                    fontSize={12}
                    fontWeight={600}
                    textDecoration={node.completed ? 'line-through' : undefined}
                  >
                    {node.title.length > 26 ? `${node.title.slice(0, 25)}…` : node.title}
                  </text>

                  {/* Subtitle & Right Metric */}
                  <text
                    x={node.x + 14}
                    y={node.y + 40}
                    fill={node.overdue ? 'var(--semantic-danger)' : 'var(--text-muted)'}
                    fontSize={10.5}
                  >
                    {node.subtitle.length > 26 ? `${node.subtitle.slice(0, 25)}…` : node.subtitle}
                  </text>
                  <text
                    x={node.x + node.width - 12}
                    y={node.y + 40}
                    textAnchor="end"
                    fill={node.completed ? 'var(--text-secondary)' : 'var(--text-muted)'}
                    fontSize={10.5}
                    fontFamily="var(--font-mono, monospace)"
                  >
                    {node.progressPct !== null ? `${node.progressPct}%` : node.statusLabel}
                  </text>

                  {/* Mini progress underline */}
                  <rect
                    x={node.x + 12}
                    y={node.y + node.height - 7}
                    width={node.width - 24}
                    height={2}
                    rx={1}
                    fill="var(--bg-sunken)"
                  />
                  {pct > 0 && (
                    <rect
                      x={node.x + 12}
                      y={node.y + node.height - 7}
                      width={Math.max(4, ((node.width - 24) * pct) / 100)}
                      height={2}
                      rx={1}
                      fill={domColor}
                    />
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      ) : (
        /* Trajectory Timeline View */
        <div className="grid grid-cols-1 md:grid-cols-4 border border-[var(--border-subtle)] bg-[var(--bg-sunken)] divide-y md:divide-y-0 md:divide-x divide-[var(--border-subtle)] rounded-[6px] overflow-hidden">
          {quarters.map((q) => {
            const qProjects = filteredTrajectoryProjects.filter((p) => p.quarter === q);
            const avgProgress =
              qProjects.length > 0
                ? Math.round(
                    qProjects.reduce((sum, p) => sum + calculateProjectProgress(p, tasks), 0) /
                      qProjects.length,
                  )
                : 0;
            return (
              <div key={q} className="p-3.5 space-y-3">
                <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-primary)]">
                    {q} Trajectory
                  </span>
                  <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                    {qProjects.length > 0 ? `${avgProgress}% avg` : '0 items'}
                  </span>
                </div>

                {qProjects.length === 0 ? (
                  <p className="text-[11.5px] text-[var(--text-faint)] py-3">
                    No goals or milestones scheduled
                  </p>
                ) : (
                  <div className="space-y-2">
                    {qProjects.map((proj) => {
                      const pct = calculateProjectProgress(proj, tasks);
                      const candidateId =
                        proj.kind === 'goal' ? `goal:${proj.id}` : `ms:${proj.id}`;
                      const isSelected = selectedNodeId === candidateId;
                      return (
                        <button
                          key={proj.id}
                          type="button"
                          onClick={() =>
                            setSelectedNodeId((cur) => (cur === candidateId ? null : candidateId))
                          }
                          className={`w-full text-left rounded-[6px] border p-2.5 space-y-1.5 transition-colors cursor-pointer ${
                            isSelected
                              ? 'border-[var(--accent-primary)] bg-[var(--bg-elevated)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-default)]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-[10.5px] text-[var(--text-muted)] uppercase tracking-[0.06em] font-mono">
                              <span
                                className="h-2 w-2 rounded-full"
                                style={{ backgroundColor: domainColorVar(proj.domain) }}
                              />
                              {proj.kind}
                            </span>
                            <span className="font-mono text-[11px] tabular-nums text-[var(--text-secondary)]">
                              {pct}%
                            </span>
                          </div>
                          <p className="text-[12.5px] font-medium text-[var(--text-primary)] leading-snug line-clamp-2">
                            {proj.title}
                          </p>
                          <div className="h-1 w-full rounded-[2px] bg-[var(--bg-sunken)] overflow-hidden">
                            <div
                              className="h-full transition-all"
                              style={{
                                width: `${pct}%`,
                                backgroundColor: domainColorVar(proj.domain),
                              }}
                            />
                          </div>
                          <p className="font-mono text-[10.5px] tabular-nums text-[var(--text-muted)]">
                            Due {proj.dueDate}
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

      {/* Click-to-Inspect Detail Drawer */}
      {selectedNode && (
        <div className="rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-elevated)] p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-[var(--text-muted)]">
              <span
                className="inline-block h-2 w-2 rounded-full"
                style={{ backgroundColor: domainColorVar(selectedNode.domain) }}
              />
              <span className="uppercase tracking-[0.06em] text-[var(--text-secondary)]">
                {selectedNode.kind}
              </span>
              <span>·</span>
              <span className="capitalize">{selectedNode.statusLabel}</span>
              {selectedNode.dueDate && (
                <>
                  <span>·</span>
                  <span className="tabular-nums">Due {selectedNode.dueDate}</span>
                </>
              )}
              {selectedNode.progressPct !== null && (
                <>
                  <span>·</span>
                  <span className="tabular-nums text-[var(--text-primary)]">
                    {selectedNode.progressPct}% progress
                  </span>
                </>
              )}
            </div>
            <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
              {selectedNode.title}
            </h3>
            {activeSelectedProject?.purpose && (
              <p className="text-[12px] text-[var(--text-secondary)] leading-relaxed">
                {activeSelectedProject.purpose}
              </p>
            )}
            {activeSelectedProject?.successCriteria && (
              <p className="text-[11.5px] text-[var(--text-muted)]">
                Target: {activeSelectedProject.successCriteria}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {activeSelectedProject && onUpdateProjectStatus && (
              <button
                type="button"
                onClick={() =>
                  onUpdateProjectStatus(
                    activeSelectedProject.id,
                    activeSelectedProject.status === 'completed' ? 'in_progress' : 'completed',
                  )
                }
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-[11.5px] font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)] cursor-pointer whitespace-nowrap"
              >
                <CheckCircle2 className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                <span>
                  {activeSelectedProject.status === 'completed' ? 'Reopen' : 'Mark completed'}
                </span>
              </button>
            )}
            {activeSelectedProject && onEditProject && (
              <button
                type="button"
                onClick={() => onEditProject(activeSelectedProject)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] border border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] text-[11.5px] font-medium text-[var(--text-primary)] hover:opacity-90 cursor-pointer whitespace-nowrap"
              >
                <Pencil className="h-3.5 w-3.5" />
                <span>Edit details</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setSelectedNodeId(null)}
              aria-label="Close node details"
              className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </section>
  );
};

// ============================================================================
// 11. KNOWLEDGE CONSTELLATION MAP (INTERACTIVE SVG VAULT GRAPH)
// ============================================================================

export interface KnowledgeConstellationMapProps {
  entries: VaultEntry[];
  projects?: ProjectOrGoal[];
  onToggleFavorite?: (entryId: string) => void;
  onUpdateVault?: (entryId: string, patch: Partial<VaultEntry>) => void;
  onStartEdit?: (entry: VaultEntry) => void;
}

export const KnowledgeConstellationMap: React.FC<KnowledgeConstellationMapProps> = ({
  entries,
  projects = [],
  onToggleFavorite,
  onUpdateVault,
  onStartEdit,
}) => {
  const [zoom, setZoom] = useState(1);
  const [edgeFilter, setEdgeFilter] = useState<'all' | 'topic' | 'project'>('all');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);

  const visibleEntries = useMemo(
    () => (favoritesOnly ? entries.filter((e) => e.favorite) : entries),
    [entries, favoritesOnly],
  );

  const model = useMemo(
    () => buildKnowledgeConstellationModel({ entries: visibleEntries, projects }),
    [visibleEntries, projects],
  );

  const coordMap = useMemo(() => {
    const map = new Map<string, { x: number; y: number }>();
    for (const c of model.clusters) map.set(c.id, { x: c.x, y: c.y });
    for (const p of model.projectAnchors) map.set(p.id, { x: p.x, y: p.y });
    for (const n of model.nodes) map.set(n.id, { x: n.x, y: n.y });
    return map;
  }, [model]);

  const activeId = hoveredId ?? (selectedNoteId ? `note:${selectedNoteId}` : null);
  const highlightedIds = useMemo(() => {
    if (!activeId) return null;
    const connected = model.connectedByNodeId[activeId];
    return new Set(connected ?? [activeId]);
  }, [activeId, model.connectedByNodeId]);

  const selectedEntry = useMemo(() => {
    if (!selectedNoteId) return null;
    return model.nodes.find((n) => n.entryId === selectedNoteId)?.entry ?? null;
  }, [selectedNoteId, model.nodes]);

  const cx = model.width / 2;
  const cy = model.height / 2;

  return (
    <section
      aria-label="Knowledge constellation map"
      className="oryn-surface rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-3.5"
    >
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-baseline gap-2">
            <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
              Knowledge constellation
            </h2>
            <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
              {model.nodes.length} notes · {model.clusters.length} areas · {model.projectAnchors.length} projects
            </span>
          </div>

          <div
            role="group"
            aria-label="Filter constellation links"
            className="inline-flex rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-sunken)] p-0.5"
          >
            {(
              [
                { id: 'all', label: 'All links' },
                { id: 'topic', label: 'Topics' },
                { id: 'project', label: 'Projects' },
              ] as const
            ).map((opt) => {
              const active = edgeFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setEdgeFilter(opt.id)}
                  className={`whitespace-nowrap shrink-0 px-2 py-1 rounded-[4px] text-[11px] font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            aria-pressed={favoritesOnly}
            onClick={() => setFavoritesOnly((v) => !v)}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              favoritesOnly
                ? 'border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] text-[var(--text-primary)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-sunken)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Star className={`h-3 w-3 ${favoritesOnly ? 'fill-current text-[var(--accent-primary)]' : ''}`} />
            <span>Favorites</span>
          </button>
        </div>

        {/* Zoom Controls */}
        <div className="flex items-center gap-1 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-sunken)] p-0.5 shrink-0">
          <button
            type="button"
            aria-label="Zoom out knowledge map"
            onClick={() => setZoom((z) => Math.max(0.7, Number((z - 0.15).toFixed(2))))}
            className="inline-flex h-6 w-6 items-center justify-center rounded-[4px] text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <span className="font-mono text-[11px] tabular-nums px-1.5 text-[var(--text-secondary)]">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            aria-label="Zoom in knowledge map"
            onClick={() => setZoom((z) => Math.min(1.8, Number((z + 0.15).toFixed(2))))}
            className="inline-flex h-6 w-6 items-center justify-center rounded-[4px] text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          {zoom !== 1 && (
            <button
              type="button"
              aria-label="Reset zoom"
              onClick={() => setZoom(1)}
              className="inline-flex h-6 w-6 items-center justify-center rounded-[4px] text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      {model.nodes.length === 0 ? (
        <div className="rounded-[6px] border border-dashed border-[var(--border-subtle)] bg-[var(--bg-sunken)] px-4 py-10 text-center">
          <p className="text-[13px] text-[var(--text-secondary)]">
            No matching knowledge entries to plot in graph view.
          </p>
          <p className="text-[11.5px] text-[var(--text-muted)] mt-1">
            Adjust active filters or add notes to see area clusters, topic bridges, and project anchors.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-8 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-sunken)] overflow-hidden">
            <svg
              viewBox={`0 0 ${model.width} ${model.height}`}
              className="w-full h-auto block select-none"
              role="img"
              aria-label="Knowledge constellation relationship graph"
            >
              <g transform={`translate(${cx}, ${cy}) scale(${zoom}) translate(${-cx}, ${-cy})`}>
                {/* Architectural orbital guides */}
                <circle
                  cx={cx}
                  cy={cy}
                  r={110}
                  fill="none"
                  stroke="var(--border-subtle)"
                  strokeWidth={1}
                  strokeDasharray="3 4"
                  opacity={0.35}
                />
                <circle
                  cx={cx}
                  cy={cy}
                  r={205}
                  fill="none"
                  stroke="var(--border-subtle)"
                  strokeWidth={1}
                  strokeDasharray="3 4"
                  opacity={0.28}
                />
                <line
                  x1={40}
                  y1={cy}
                  x2={model.width - 40}
                  y2={cy}
                  stroke="var(--border-subtle)"
                  strokeWidth={0.75}
                  opacity={0.2}
                />
                <line
                  x1={cx}
                  y1={30}
                  x2={cx}
                  y2={model.height - 30}
                  stroke="var(--border-subtle)"
                  strokeWidth={0.75}
                  opacity={0.2}
                />

                {/* Relationship Edges */}
                {model.edges.map((edge) => {
                  const p1 = coordMap.get(edge.sourceId);
                  const p2 = coordMap.get(edge.targetId);
                  if (!p1 || !p2) return null;

                  if (edgeFilter === 'topic' && edge.edgeType === 'project') return null;
                  if (edgeFilter === 'project' && edge.edgeType === 'topic') return null;

                  const isHighlighted = highlightedIds
                    ? highlightedIds.has(edge.sourceId) && highlightedIds.has(edge.targetId)
                    : false;
                  const isDimmed = highlightedIds !== null && !isHighlighted;

                  const stroke =
                    edge.edgeType === 'project'
                      ? 'var(--entity-agency)'
                      : edge.edgeType === 'topic'
                        ? 'var(--entity-student)'
                        : 'var(--border-default)';

                  const baseOpacity =
                    edge.edgeType === 'area'
                      ? edgeFilter === 'all'
                        ? 0.42
                        : 0.16
                      : 0.68;

                  return (
                    <line
                      key={edge.id}
                      x1={p1.x}
                      y1={p1.y}
                      x2={p2.x}
                      y2={p2.y}
                      stroke={isHighlighted ? 'var(--accent-primary)' : stroke}
                      strokeWidth={isHighlighted ? 1.8 : edge.edgeType === 'area' ? 1 : 1.3}
                      strokeDasharray={edge.edgeType === 'topic' ? '3 3' : undefined}
                      opacity={isDimmed ? 0.1 : isHighlighted ? 0.95 : baseOpacity}
                    />
                  );
                })}

                {/* Life Area Cluster Hubs */}
                {model.clusters.map((hub) => {
                  const isHighlighted = highlightedIds ? highlightedIds.has(hub.id) : false;
                  const isDimmed = highlightedIds !== null && !isHighlighted;
                  const domColor = domainColorVar(hub.domain);
                  return (
                    <g
                      key={hub.id}
                      role="button"
                      tabIndex={0}
                      aria-label={`Area cluster ${hub.label} with ${hub.count} notes`}
                      className="cursor-pointer focus:outline-none"
                      opacity={isDimmed ? 0.2 : 1}
                      onMouseEnter={() => setHoveredId(hub.id)}
                      onMouseLeave={() => setHoveredId((cur) => (cur === hub.id ? null : cur))}
                      onFocus={() => setHoveredId(hub.id)}
                      onBlur={() => setHoveredId((cur) => (cur === hub.id ? null : cur))}
                    >
                      <circle
                        cx={hub.x}
                        cy={hub.y}
                        r={15}
                        fill="var(--bg-elevated)"
                        stroke={domColor}
                        strokeWidth={isHighlighted ? 2 : 1.25}
                      />
                      <text
                        x={hub.x}
                        y={hub.y + 3.5}
                        textAnchor="middle"
                        fill="var(--text-primary)"
                        fontSize={10}
                        fontWeight={600}
                        fontFamily="var(--font-mono, monospace)"
                      >
                        {hub.count}
                      </text>
                      <text
                        x={hub.x}
                        y={hub.y + 27}
                        textAnchor="middle"
                        fill="var(--text-muted)"
                        fontSize={9.5}
                        fontWeight={600}
                        letterSpacing="0.06em"
                        fontFamily="var(--font-mono, monospace)"
                      >
                        {hub.label.toUpperCase()}
                      </text>
                    </g>
                  );
                })}

                {/* Linked Project Anchors */}
                {model.projectAnchors.map((anchor) => {
                  const isHighlighted = highlightedIds ? highlightedIds.has(anchor.id) : false;
                  const isDimmed = highlightedIds !== null && !isHighlighted;
                  return (
                    <g
                      key={anchor.id}
                      role="button"
                      tabIndex={0}
                      aria-label={`Linked project ${anchor.title}`}
                      className="cursor-pointer focus:outline-none"
                      opacity={isDimmed ? 0.16 : 1}
                      onMouseEnter={() => setHoveredId(anchor.id)}
                      onMouseLeave={() => setHoveredId((cur) => (cur === anchor.id ? null : cur))}
                      onFocus={() => setHoveredId(anchor.id)}
                      onBlur={() => setHoveredId((cur) => (cur === anchor.id ? null : cur))}
                    >
                      <rect
                        x={anchor.x - 7}
                        y={anchor.y - 7}
                        width={14}
                        height={14}
                        rx={2}
                        transform={`rotate(45 ${anchor.x} ${anchor.y})`}
                        fill="var(--bg-surface)"
                        stroke="var(--entity-agency)"
                        strokeWidth={isHighlighted ? 2 : 1.3}
                      />
                      {(isHighlighted || zoom >= 1.1) && (
                        <text
                          x={anchor.x}
                          y={anchor.y - 13}
                          textAnchor="middle"
                          fill="var(--text-secondary)"
                          fontSize={9.5}
                          fontWeight={600}
                        >
                          {anchor.title.length > 22
                            ? `${anchor.title.slice(0, 21)}…`
                            : anchor.title}
                        </text>
                      )}
                    </g>
                  );
                })}

                {/* Vault Note Nodes */}
                {model.nodes.map((node) => {
                  const isSelected = selectedNoteId === node.entryId;
                  const isHighlighted = highlightedIds ? highlightedIds.has(node.id) : false;
                  const isDimmed = highlightedIds !== null && !isHighlighted;
                  const domColor = domainColorVar(node.domain);
                  const showLabel =
                    isSelected || isHighlighted || node.favorite || node.degree >= 3 || zoom >= 1.25;

                  return (
                    <g
                      key={node.id}
                      role="button"
                      tabIndex={0}
                      aria-label={`${node.title}, ${node.topic}`}
                      className="cursor-pointer focus:outline-none"
                      opacity={isDimmed ? 0.18 : 1}
                      onMouseEnter={() => setHoveredId(node.id)}
                      onMouseLeave={() => setHoveredId((cur) => (cur === node.id ? null : cur))}
                      onFocus={() => setHoveredId(node.id)}
                      onBlur={() => setHoveredId((cur) => (cur === node.id ? null : cur))}
                      onClick={() =>
                        setSelectedNoteId((cur) => (cur === node.entryId ? null : node.entryId))
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedNoteId((cur) => (cur === node.entryId ? null : node.entryId));
                        }
                      }}
                    >
                      {(isSelected || node.favorite) && (
                        <circle
                          cx={node.x}
                          cy={node.y}
                          r={node.radius + 4}
                          fill="none"
                          stroke={isSelected ? 'var(--accent-primary)' : domColor}
                          strokeWidth={isSelected ? 1.5 : 1}
                          opacity={0.75}
                        />
                      )}
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r={node.radius}
                        fill={isSelected ? 'var(--accent-primary)' : domColor}
                        stroke="var(--bg-surface)"
                        strokeWidth={1.5}
                      />
                      {showLabel && (
                        <text
                          x={node.x}
                          y={node.y + node.radius + 12}
                          textAnchor="middle"
                          fill={isSelected || isHighlighted ? 'var(--text-primary)' : 'var(--text-secondary)'}
                          fontSize={10}
                          fontWeight={isSelected ? 600 : 500}
                        >
                          {node.title.length > 22 ? `${node.title.slice(0, 21)}…` : node.title}
                        </text>
                      )}
                    </g>
                  );
                })}
              </g>
            </svg>
          </div>

          {/* Click-to-Inspect Note Preview Drawer */}
          <aside
            aria-label="Selected note preview"
            className="lg:col-span-4 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4 space-y-3"
          >
            {selectedEntry ? (
              <>
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
                      <span className="text-[var(--text-secondary)]">
                        {selectedEntry.kind === 'book' ? 'Reading log' : selectedEntry.kind}
                      </span>
                      <span>·</span>
                      <span>{selectedEntry.topic}</span>
                    </div>
                    <h3 className="text-[14px] font-semibold text-[var(--text-primary)] leading-snug">
                      {selectedEntry.title}
                    </h3>
                    <p className="text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                      {LIFE_AREAS.find((a) => a.id === selectedEntry.areaId)?.name ?? 'Knowledge'} ·{' '}
                      {selectedEntry.createdDate}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedNoteId(null)}
                    aria-label="Close note preview"
                    className="inline-flex h-6 w-6 items-center justify-center rounded-[4px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                {selectedEntry.body ? (
                  <p className="text-[12.5px] text-[var(--text-secondary)] leading-relaxed whitespace-pre-wrap max-h-56 overflow-y-auto pr-1">
                    {selectedEntry.body}
                  </p>
                ) : (
                  <p className="text-[12px] text-[var(--text-faint)] italic">
                    No note body recorded.
                  </p>
                )}

                {selectedEntry.url && (
                  <a
                    href={selectedEntry.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--accent-primary)] hover:underline"
                  >
                    <span>Open external link</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}

                <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[var(--border-subtle)]">
                  {onToggleFavorite && (
                    <button
                      type="button"
                      onClick={() => onToggleFavorite(selectedEntry.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-[11px] font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)] cursor-pointer"
                    >
                      <Star
                        className={`h-3 w-3 ${selectedEntry.favorite ? 'fill-current text-[var(--accent-primary)]' : ''}`}
                      />
                      <span>{selectedEntry.favorite ? 'Favorited' : 'Favorite'}</span>
                    </button>
                  )}
                  {onStartEdit && (
                    <button
                      type="button"
                      onClick={() => onStartEdit(selectedEntry)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] border border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] text-[11px] font-medium text-[var(--text-primary)] hover:opacity-90 cursor-pointer"
                    >
                      <Pencil className="h-3 w-3" />
                      <span>Edit note</span>
                    </button>
                  )}
                  {onUpdateVault && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateVault(selectedEntry.id, {
                          status: selectedEntry.status === 'archived' ? 'active' : 'archived',
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <span>{selectedEntry.status === 'archived' ? 'Restore' : 'Archive'}</span>
                    </button>
                  )}
                </div>
              </>
            ) : (
              <div className="space-y-3 py-2">
                <div className="flex items-center gap-2 text-[var(--text-primary)]">
                  <Calendar className="h-4 w-4 text-[var(--accent-primary)]" />
                  <h3 className="text-[13px] font-semibold">Select any node to inspect</h3>
                </div>
                <p className="text-[12px] text-[var(--text-muted)] leading-relaxed">
                  Click any note node to read its full content, open saved links, favorite, or edit directly.
                </p>
                <div className="space-y-1.5 pt-2 border-t border-[var(--border-subtle)] text-[11px] text-[var(--text-secondary)]">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-[var(--domain-agency)]" />
                    <span>Area clusters &amp; domain notes</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rotate-45 border border-[var(--entity-agency)] bg-[var(--bg-surface)]" />
                    <span>Linked project or annual goal anchors</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-4 border-t border-dashed border-[var(--entity-student)]" />
                    <span>Shared topic connections</span>
                  </div>
                </div>
              </div>
            )}
          </aside>
        </div>
      )}
    </section>
  );
};

// ============================================================================
// 11. REVIEW STUDIO — MULTI-DOMAIN EXECUTION RADAR (INTERACTIVE SVG)
// ============================================================================
export const ExecutionRadarChart: React.FC<{
  model: ExecutionRadarModel;
}> = ({ model }) => {
  const [hoveredAxisId, setHoveredAxisId] = useState<ExecutionRadarDomainId | null>(null);
  const [pinnedAxisId, setPinnedAxisId] = useState<ExecutionRadarDomainId | null>(null);

  const defaultAxisId = useMemo<ExecutionRadarDomainId>(() => {
    const withDelta = model.axes.find(
      (a) => (a.hasCurrentData || a.hasPreviousData) && a.deltaScore !== 0,
    );
    if (withDelta) return withDelta.id;
    const withData = model.axes.find((a) => a.hasCurrentData || a.hasPreviousData);
    return withData?.id ?? model.axes[0]?.id ?? 'tasks';
  }, [model.axes]);

  const activeAxisId = hoveredAxisId ?? pinnedAxisId ?? defaultAxisId;
  const activeAxis = model.axes.find((a) => a.id === activeAxisId) ?? model.axes[0];

  const width = 360;
  const height = 272;
  const cx = 180;
  const cy = 140;
  const maxR = 86;
  const levels = [20, 40, 60, 80, 100];
  const count = Math.max(1, model.axes.length);

  const polarPoint = (axisIdx: number, score0to100: number, extraRadius = 0) => {
    const angle = -Math.PI / 2 + (axisIdx / count) * Math.PI * 2;
    const r = (Math.max(0, Math.min(100, score0to100)) / 100) * maxR + extraRadius;
    return {
      x: cx + r * Math.cos(angle),
      y: cy + r * Math.sin(angle),
      angle,
    };
  };

  const currentPoints = model.axes.map((axis, idx) => polarPoint(idx, axis.currentScore));
  const previousPoints = model.axes.map((axis, idx) => polarPoint(idx, axis.previousScore));

  const polygonPointsAttr = (pts: Array<{ x: number; y: number }>) =>
    pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

  const overallDeltaTone =
    model.overallDeltaPts === null || model.overallDeltaPts === 0
      ? 'neutral'
      : model.overallDeltaPts > 0
        ? 'positive'
        : 'negative';

  return (
    <section
      aria-label="Multi-domain execution radar"
      className="oryn-surface flex h-full flex-col overflow-hidden rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
    >
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--border-subtle)] px-5 py-4">
        <div className="min-w-0">
          <p className="font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
            MULTI-DOMAIN EXECUTION RADAR
          </p>
          <h3 className="mt-0.5 text-[13px] font-semibold text-[var(--text-primary)]">
            {model.currentPeriodLabel} vs {model.previousPeriodLabel}
          </h3>
        </div>

        <div className="text-right shrink-0">
          <div className="flex items-baseline justify-end gap-1.5 font-mono tabular-nums">
            <span className="text-[16px] font-semibold text-[var(--text-primary)]">
              {model.currentOverallAvg !== null ? `${model.currentOverallAvg}%` : '—'}
            </span>
            {model.overallDeltaPts !== null && (
              <span
                className={`text-[11px] font-medium ${
                  overallDeltaTone === 'positive'
                    ? 'text-[var(--chart-income)]'
                    : overallDeltaTone === 'negative'
                      ? 'text-[var(--chart-expense)]'
                      : 'text-[var(--text-muted)]'
                }`}
              >
                {model.overallDeltaPts > 0 ? '+' : ''}
                {model.overallDeltaPts} pts
              </span>
            )}
          </div>
          <p className="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--text-faint)]">
            {model.activeDomainCount}/5 domains active
          </p>
        </div>
      </div>

      <div className="flex flex-1 flex-col justify-between p-5 space-y-4">
        {/* Legend */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] font-mono text-[var(--text-muted)]">
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1.5 text-[var(--text-primary)]">
              <span className="h-2 w-2 rounded-[2px] bg-[var(--accent-primary)]" />
              {model.currentPeriodLabel}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 border-t border-dashed border-[var(--text-muted)]" />
              {model.previousPeriodLabel}
            </span>
          </div>
          <span className="text-[var(--text-faint)]">Hover or select spoke</span>
        </div>

        {/* Interactive SVG Radar */}
        <div className="flex items-center justify-center">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="h-[246px] w-full max-w-[380px] select-none overflow-visible"
            role="img"
            aria-label={`Execution radar comparing ${model.currentPeriodLabel} and ${model.previousPeriodLabel} across ${model.axes.map((a) => a.label).join(', ')}`}
          >
            {/* Concentric polygon rings */}
            {levels.map((lvl) => {
              const ringPts = model.axes.map((_, idx) => polarPoint(idx, lvl));
              return (
                <polygon
                  key={lvl}
                  points={polygonPointsAttr(ringPts)}
                  fill="none"
                  stroke={lvl === 100 ? 'var(--border-default)' : 'var(--border-subtle)'}
                  strokeWidth={lvl === 100 ? 1 : 0.75}
                />
              );
            })}

            {/* Axis spokes */}
            {model.axes.map((axis, idx) => {
              const outer = polarPoint(idx, 100);
              const isHighlighted = activeAxisId === axis.id;
              return (
                <line
                  key={`spoke-${axis.id}`}
                  x1={cx}
                  y1={cy}
                  x2={outer.x}
                  y2={outer.y}
                  stroke={isHighlighted ? 'var(--accent-primary)' : 'var(--border-subtle)'}
                  strokeOpacity={isHighlighted ? 0.65 : 1}
                  strokeWidth={isHighlighted ? 1.25 : 0.75}
                />
              );
            })}

            {/* Scale labels on vertical top axis */}
            {[40, 80].map((lvl) => {
              const pt = polarPoint(0, lvl);
              return (
                <text
                  key={`scale-${lvl}`}
                  x={pt.x + 4}
                  y={pt.y + 3}
                  fontSize="8.5"
                  className="font-mono tabular-nums"
                  fill="var(--text-faint)"
                >
                  {lvl}
                </text>
              );
            })}

            {/* Prior period polygon */}
            <polygon
              points={polygonPointsAttr(previousPoints)}
              fill="var(--text-muted)"
              fillOpacity={0.07}
              stroke="var(--text-muted)"
              strokeWidth={1.35}
              strokeDasharray="3 3"
              strokeLinejoin="round"
            />

            {/* Prior period vertices */}
            {previousPoints.map((pt, idx) => {
              const axis = model.axes[idx];
              const isHighlighted = activeAxisId === axis.id;
              return (
                <circle
                  key={`prev-dot-${axis.id}`}
                  cx={pt.x}
                  cy={pt.y}
                  r={isHighlighted ? 3.5 : 2.25}
                  fill="var(--bg-surface)"
                  stroke="var(--text-muted)"
                  strokeWidth={1.35}
                />
              );
            })}

            {/* Current period polygon */}
            <polygon
              points={polygonPointsAttr(currentPoints)}
              fill="var(--accent-primary)"
              fillOpacity={0.18}
              stroke="var(--accent-primary)"
              strokeWidth={1.75}
              strokeLinejoin="round"
            />

            {/* Interactive spoke hit targets, current vertices & axis labels */}
            {model.axes.map((axis, idx) => {
              const curPt = currentPoints[idx];
              const labelPos = polarPoint(idx, 100, 22);
              const cos = Math.cos(labelPos.angle);
              const textAnchor =
                Math.abs(cos) < 0.22 ? 'middle' : cos > 0 ? 'start' : 'end';
              const isActive = activeAxisId === axis.id;
              const isPositiveDelta = axis.deltaScore > 0;
              const isNegativeDelta = axis.deltaScore < 0;

              return (
                <g
                  key={axis.id}
                  role="button"
                  tabIndex={0}
                  aria-pressed={pinnedAxisId === axis.id}
                  aria-label={`${axis.label}: ${axis.currentDisplay}, prior ${axis.previousDisplay}, delta ${axis.deltaDisplay}`}
                  className="cursor-pointer focus:outline-none"
                  onMouseEnter={() => setHoveredAxisId(axis.id)}
                  onMouseLeave={() =>
                    setHoveredAxisId((cur) => (cur === axis.id ? null : cur))
                  }
                  onFocus={() => setHoveredAxisId(axis.id)}
                  onBlur={() =>
                    setHoveredAxisId((cur) => (cur === axis.id ? null : cur))
                  }
                  onClick={() =>
                    setPinnedAxisId((cur) => (cur === axis.id ? null : axis.id))
                  }
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setPinnedAxisId((cur) => (cur === axis.id ? null : axis.id));
                    }
                  }}
                >
                  {/* Generous invisible hit circle around vertex + label */}
                  <circle cx={curPt.x} cy={curPt.y} r={16} fill="transparent" />
                  <circle cx={labelPos.x} cy={labelPos.y} r={22} fill="transparent" />

                  {isActive && (
                    <circle
                      cx={curPt.x}
                      cy={curPt.y}
                      r={7.5}
                      fill="var(--accent-primary)"
                      fillOpacity={0.18}
                    />
                  )}
                  <circle
                    cx={curPt.x}
                    cy={curPt.y}
                    r={isActive ? 4.5 : 3.25}
                    fill={axis.hasCurrentData ? 'var(--accent-primary)' : 'var(--bg-surface)'}
                    stroke="var(--accent-primary)"
                    strokeWidth={1.5}
                  />

                  <text
                    x={labelPos.x}
                    y={labelPos.y - 2}
                    textAnchor={textAnchor}
                    fontSize="11"
                    fontWeight={isActive ? 600 : 500}
                    fill={isActive ? 'var(--text-primary)' : 'var(--text-secondary)'}
                  >
                    {axis.shortLabel}
                  </text>
                  <text
                    x={labelPos.x}
                    y={labelPos.y + 11}
                    textAnchor={textAnchor}
                    fontSize="9.5"
                    className="font-mono tabular-nums"
                    fill={
                      isPositiveDelta && axis.hasPreviousData
                        ? 'var(--chart-income)'
                        : isNegativeDelta && axis.hasPreviousData
                          ? 'var(--chart-expense)'
                          : 'var(--text-muted)'
                    }
                  >
                    {axis.hasCurrentData ? `${axis.currentScore}%` : '—'}
                    {axis.hasPreviousData && axis.deltaScore !== 0
                      ? ` (${axis.deltaScore > 0 ? '+' : ''}${axis.deltaScore})`
                      : ''}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Interactive Axis Delta Tooltip / Inspector Card */}
        {activeAxis && (
          <div className="rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-sunken)] px-3.5 py-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[12px] font-semibold text-[var(--text-primary)]">
                  {activeAxis.label}
                </p>
                <p className="text-[11px] text-[var(--text-muted)] truncate">
                  {activeAxis.detail}
                </p>
              </div>
              <span
                className={`font-mono text-[11px] font-semibold tabular-nums shrink-0 ${
                  activeAxis.deltaScore > 0 && activeAxis.hasPreviousData
                    ? 'text-[var(--chart-income)]'
                    : activeAxis.deltaScore < 0 && activeAxis.hasPreviousData
                      ? 'text-[var(--chart-expense)]'
                      : 'text-[var(--text-secondary)]'
                }`}
              >
                {activeAxis.deltaDisplay}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 border-t border-[var(--border-subtle)] pt-2 font-mono text-[10.5px] tabular-nums">
              <div>
                <span className="block text-[9.5px] uppercase tracking-[0.06em] text-[var(--text-faint)]">
                  {model.currentPeriodLabel}
                </span>
                <span className="text-[var(--text-primary)]">{activeAxis.currentDisplay}</span>
              </div>
              <div className="text-right">
                <span className="block text-[9.5px] uppercase tracking-[0.06em] text-[var(--text-faint)]">
                  {model.previousPeriodLabel}
                </span>
                <span className="text-[var(--text-muted)]">{activeAxis.previousDisplay}</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};

// ============================================================================
// 12. REVIEW STUDIO — TASK FLOW & CARRY-OVER SANKEY DIAGRAM (INTERACTIVE SVG)
// ============================================================================
export const TaskFlowSankeyChart: React.FC<{
  model: TaskFlowSankeyModel;
  periodLabel: string;
  onJumpToTriage?: () => void;
}> = ({ model, periodLabel, onJumpToTriage }) => {
  const [hoveredStreamId, setHoveredStreamId] = useState<TaskFlowOutcomeId | null>(null);
  const [pinnedStreamId, setPinnedStreamId] = useState<TaskFlowOutcomeId | null>(null);

  const defaultStreamId = useMemo<TaskFlowOutcomeId>(() => {
    if (model.rescheduledCarriedCount > 0) return 'rescheduled_carried';
    if (model.completedOnTimeCount > 0) return 'completed_on_time';
    return 'dropped';
  }, [model.rescheduledCarriedCount, model.completedOnTimeCount]);

  const activeStreamId = hoveredStreamId ?? pinnedStreamId ?? defaultStreamId;
  const activeStream =
    model.streams.find((s) => s.id === activeStreamId) ?? model.streams[0];

  const streamColor = (tone: 'success' | 'warning' | 'danger'): string => {
    if (tone === 'success') return 'var(--chart-income)';
    if (tone === 'warning') return 'var(--entity-agency)';
    return 'var(--chart-expense)';
  };

  // Sankey SVG geometry
  const width = 640;
  const height = 224;
  const srcX = 24;
  const srcW = 14;
  const srcRight = srcX + srcW;
  const dstX = 398;
  const dstW = 14;
  const totalHeight = 166;
  const topY = 26;
  const gapY = 16;

  const sankeyGeometry = useMemo(() => {
    const total = model.totalCommitted;
    if (total <= 0) return [];

    const nonZeroCount = model.streams.filter((s) => s.count > 0).length;
    const minStub = 8;
    const zeroCount = model.streams.length - nonZeroCount;
    const totalGaps = gapY * (model.streams.length - 1);
    const distributableDstHeight = Math.max(40, totalHeight - totalGaps - zeroCount * minStub);

    let srcCursor = topY;
    let dstCursor = topY;

    return model.streams.map((stream) => {
      const share = stream.count / total;
      const srcH = stream.count > 0 ? Math.max(4, share * totalHeight) : 0;
      const dstH =
        stream.count > 0 ? Math.max(14, share * distributableDstHeight) : minStub;

      const srcTop = srcCursor;
      const srcBot = srcTop + srcH;
      srcCursor = srcBot;

      const dstTop = dstCursor;
      const dstBot = dstTop + dstH;
      dstCursor = dstBot + gapY;

      const cx1 = srcRight + (dstX - srcRight) * 0.46;
      const cx2 = srcRight + (dstX - srcRight) * 0.54;
      const pathD =
        stream.count > 0
          ? [
              `M ${srcRight} ${srcTop.toFixed(1)}`,
              `C ${cx1.toFixed(1)} ${srcTop.toFixed(1)}, ${cx2.toFixed(1)} ${dstTop.toFixed(1)}, ${dstX} ${dstTop.toFixed(1)}`,
              `L ${dstX} ${dstBot.toFixed(1)}`,
              `C ${cx2.toFixed(1)} ${dstBot.toFixed(1)}, ${cx1.toFixed(1)} ${srcBot.toFixed(1)}, ${srcRight} ${srcBot.toFixed(1)}`,
              'Z',
            ].join(' ')
          : `M ${srcRight} ${(srcTop + 1).toFixed(1)} C ${cx1.toFixed(1)} ${(srcTop + 1).toFixed(1)}, ${cx2.toFixed(1)} ${(dstTop + dstH / 2).toFixed(1)}, ${dstX} ${(dstTop + dstH / 2).toFixed(1)}`;

      return {
        stream,
        srcTop,
        srcBot,
        srcH,
        dstTop,
        dstBot,
        dstH,
        pathD,
      };
    });
  }, [model.streams, model.totalCommitted, srcRight]);

  return (
    <section
      aria-label="Task flow and carry-over stream diagram"
      className="oryn-surface flex h-full flex-col overflow-hidden rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
    >
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--border-subtle)] px-5 py-4">
        <div className="min-w-0">
          <p className="font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
            COMMITMENT FLOW &amp; BOTTLENECKS
          </p>
          <h3 className="mt-0.5 text-[13px] font-semibold text-[var(--text-primary)]">
            Task Flow &amp; Carry-Over Stream · {periodLabel}
          </h3>
        </div>

        <div className="flex items-center gap-4 shrink-0 text-right font-mono tabular-nums">
          <div>
            <p className="text-[10px] uppercase tracking-[0.07em] text-[var(--text-faint)]">
              Committed
            </p>
            <p className="text-[15px] font-semibold text-[var(--text-primary)]">
              {model.totalCommitted}
            </p>
          </div>
          <div className="border-l border-[var(--border-subtle)] pl-4">
            <p className="text-[10px] uppercase tracking-[0.07em] text-[var(--text-faint)]">
              On-Time
            </p>
            <p className="text-[15px] font-semibold text-[var(--chart-income)]">
              {model.onTimeRatePct !== null ? `${model.onTimeRatePct}%` : '—'}
            </p>
          </div>
          <div className="border-l border-[var(--border-subtle)] pl-4">
            <p className="text-[10px] uppercase tracking-[0.07em] text-[var(--text-faint)]">
              Carry-Over
            </p>
            <p
              className={`text-[15px] font-semibold ${
                (model.carryOverRatePct ?? 0) > 40
                  ? 'text-[var(--entity-agency)]'
                  : 'text-[var(--text-primary)]'
              }`}
            >
              {model.carryOverRatePct !== null ? `${model.carryOverRatePct}%` : '—'}
            </p>
          </div>
        </div>
      </div>

      {model.totalCommitted === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 py-12 text-center">
          <p className="text-[13px] font-medium text-[var(--text-secondary)]">
            No task commitments recorded for {periodLabel}.
          </p>
          <p className="max-w-md text-[11.5px] text-[var(--text-muted)]">
            Tasks scheduled for this period, overdue items carried forward, and triage actions will appear here automatically.
          </p>
        </div>
      ) : (
        <div className="flex flex-1 flex-col justify-between p-5 space-y-4">
          {/* Interactive Sankey SVG */}
          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${width} ${height}`}
              className="h-[224px] w-full min-w-[460px] select-none"
              role="img"
              aria-label={`Task commitment flow: ${model.totalCommitted} committed split into ${model.completedOnTimeCount} completed on-time, ${model.rescheduledCarriedCount} rescheduled or carried over, and ${model.droppedCount} dropped.`}
            >
              {/* Source Column Header */}
              <text
                x={srcX}
                y={14}
                fontSize="9.5"
                className="font-mono uppercase tracking-[0.08em]"
                fill="var(--text-muted)"
              >
                COMMITTED ({model.totalCommitted})
              </text>
              <text
                x={dstX}
                y={14}
                fontSize="9.5"
                className="font-mono uppercase tracking-[0.08em]"
                fill="var(--text-muted)"
              >
                DISPOSITION
              </text>

              {/* Left Source Node Stack */}
              <rect
                x={srcX}
                y={topY}
                width={srcW}
                height={totalHeight}
                rx={3}
                fill="var(--bg-sunken)"
                stroke="var(--border-default)"
                strokeWidth={1}
              />

              {/* Sankey Ribbons & Target Nodes */}
              {sankeyGeometry.map(({ stream, srcTop, srcH, dstTop, dstH, pathD }) => {
                const color = streamColor(stream.tone);
                const isActive = activeStreamId === stream.id;
                const isDimmed = activeStreamId !== stream.id;
                const labelY = dstTop + dstH / 2;

                return (
                  <g
                    key={stream.id}
                    role="button"
                    tabIndex={0}
                    aria-pressed={pinnedStreamId === stream.id}
                    aria-label={`${stream.label}: ${stream.count} commitments (${stream.pctOfCommitted}%). ${stream.breakdownText}`}
                    className="cursor-pointer focus:outline-none"
                    onMouseEnter={() => setHoveredStreamId(stream.id)}
                    onMouseLeave={() =>
                      setHoveredStreamId((cur) => (cur === stream.id ? null : cur))
                    }
                    onFocus={() => setHoveredStreamId(stream.id)}
                    onBlur={() =>
                      setHoveredStreamId((cur) => (cur === stream.id ? null : cur))
                    }
                    onClick={() =>
                      setPinnedStreamId((cur) => (cur === stream.id ? null : stream.id))
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setPinnedStreamId((cur) => (cur === stream.id ? null : stream.id));
                      }
                    }}
                  >
                    {/* Proportional source slice indicator */}
                    {srcH > 0 && (
                      <rect
                        x={srcX}
                        y={srcTop}
                        width={srcW}
                        height={srcH}
                        fill={color}
                        fillOpacity={isActive ? 0.85 : 0.45}
                      />
                    )}

                    {/* Stream Ribbon */}
                    {stream.count > 0 ? (
                      <path
                        d={pathD}
                        fill={color}
                        fillOpacity={isActive ? 0.38 : isDimmed ? 0.12 : 0.22}
                        stroke={color}
                        strokeOpacity={isActive ? 0.85 : 0.35}
                        strokeWidth={isActive ? 1.5 : 0.75}
                        className="transition-opacity duration-150"
                      />
                    ) : (
                      <path
                        d={pathD}
                        fill="none"
                        stroke="var(--border-subtle)"
                        strokeDasharray="3 4"
                        strokeWidth={1}
                      />
                    )}

                    {/* Target Outcome Bar */}
                    <rect
                      x={dstX}
                      y={dstTop}
                      width={dstW}
                      height={dstH}
                      rx={3}
                      fill={stream.count > 0 ? color : 'var(--bg-sunken)'}
                      fillOpacity={stream.count > 0 ? (isActive ? 0.95 : 0.75) : 1}
                      stroke={isActive ? 'var(--text-primary)' : 'var(--border-subtle)'}
                      strokeWidth={isActive ? 1.25 : 0.75}
                    />

                    {/* Right Outcome Label + Quantitative Readout */}
                    <text
                      x={dstX + dstW + 12}
                      y={labelY - 2}
                      fontSize="11.5"
                      fontWeight={isActive ? 600 : 500}
                      fill={isActive ? 'var(--text-primary)' : 'var(--text-secondary)'}
                    >
                      {stream.label}
                    </text>
                    <text
                      x={dstX + dstW + 12}
                      y={labelY + 12}
                      fontSize="10"
                      className="font-mono tabular-nums"
                      fill="var(--text-muted)"
                    >
                      {stream.count} ({stream.pctOfCommitted}%)
                    </text>
                    <text
                      x={width - 4}
                      y={labelY + 4}
                      textAnchor="end"
                      fontSize="12"
                      fontWeight={600}
                      className="font-mono tabular-nums"
                      fill={stream.count > 0 ? color : 'var(--text-faint)'}
                    >
                      {stream.count}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Bottleneck Readout & Stream Inspector */}
          <div className="rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-sunken)] px-3.5 py-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11.5px] font-medium text-[var(--text-primary)]">
                {model.bottleneckSummary}
              </p>
              {model.rescheduledCarriedCount > 0 && onJumpToTriage && (
                <button
                  type="button"
                  onClick={onJumpToTriage}
                  className="font-mono text-[10.5px] uppercase tracking-[0.06em] text-[var(--accent-primary)] hover:underline cursor-pointer whitespace-nowrap shrink-0"
                >
                  Inspect triage queue
                </button>
              )}
            </div>

            {activeStream && (
              <div className="border-t border-[var(--border-subtle)] pt-2.5 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] font-mono tabular-nums">
                  <span className="font-semibold text-[var(--text-primary)]">
                    {activeStream.label} · {activeStream.count} items ({activeStream.pctOfCommitted}%)
                  </span>
                  <span className="text-[var(--text-muted)]">{activeStream.breakdownText}</span>
                </div>

                {activeStream.items.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                    {activeStream.items.slice(0, 4).map((item) => (
                      <div
                        key={`${activeStream.id}-${item.id}`}
                        className="flex items-center justify-between gap-2 rounded-[3px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[11px]"
                      >
                        <span className="truncate text-[var(--text-primary)]">{item.title}</span>
                        <span className="font-mono text-[10px] tabular-nums text-[var(--text-faint)] shrink-0">
                          {item.dueDate || '—'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};


