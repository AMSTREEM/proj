import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, List, Network, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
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
  Bar,
  Cell,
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
import {
  AgencyClient,
  ClientStage,
  CurrencyCode,
  HabitItem,
  OptionalModuleId,
  ProjectOrGoal,
  TaskItem,
} from '../types/os';
import {
  addDaysIso,
  buildConstellationGraph,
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
import {
  chartMotion,
  EASE_SETTLE,
  shouldAnimateCharts,
  SPRING_SNAPPY,
  SPRINGS,
} from '../utils/motionConfig';
import { MotionProgressBar } from './MotionPrimitives';

function useCountUpNumber(target: number, durationMs = 420): number {
  const [display, setDisplay] = useState(target);
  const currentRef = useRef(target);

  useEffect(() => {
    if (!shouldAnimateCharts()) {
      currentRef.current = target;
      setDisplay(target);
      return;
    }
    const startVal = currentRef.current;
    if (startVal === target) return;
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = startVal + (target - startVal) * eased;
      currentRef.current = next;
      setDisplay(Math.round(next * 100) / 100);
      if (progress < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        currentRef.current = target;
        setDisplay(target);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [target, durationMs]);

  return display;
}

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
  const animate = shouldAnimateCharts();
  return (
    <motion.div
      initial={animate ? { opacity: 0, scale: 0.85 } : false}
      animate={{ opacity: data.dimmed ? 0.35 : 1, scale: 1 }}
      transition={SPRINGS.press}
      className={`px-2 py-1 rounded border text-[11px] font-medium cursor-pointer select-none flex items-center gap-1.5 bg-[var(--bg-surface)] ${
        data.isActive
          ? 'border-[var(--text-primary)] text-[var(--text-primary)]'
          : 'border-[var(--border-default)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
      }`}
    >
      <Handle type="target" position={Position.Top} className="opacity-0 w-1 h-1" />
      <span className="h-2 w-2 rounded-none shrink-0" style={{ backgroundColor: color }} />
      <span className="whitespace-nowrap">{data.label}</span>
      <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
        {data.openTasks}
      </span>
      <Handle type="source" position={Position.Bottom} className="opacity-0 w-1 h-1" />
    </motion.div>
  );
};

const ConstellationItemNode: React.FC<NodeProps<Node<ItemNodeData>>> = ({ data }) => {
  const color = domainColorVar(data.domain);
  const isGoal = data.kind === 'goal';
  const isProject = data.kind === 'project';
  const animate = shouldAnimateCharts();

  return (
    <motion.div
      initial={animate ? { opacity: 0, scale: 0.8 } : false}
      animate={{ opacity: data.dimmed ? 0.25 : data.done ? 0.45 : 1, scale: 1 }}
      transition={SPRINGS.press}
      className="relative flex items-center justify-center cursor-pointer group"
      style={{
        width: isGoal ? 14 : isProject ? 11 : 8,
        height: isGoal ? 14 : isProject ? 11 : 8,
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
    </motion.div>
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

        <motion.path
          d={`M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${sunX.toFixed(1)} ${sunY.toFixed(1)}`}
          fill="none"
          stroke="var(--text-primary)"
          strokeWidth="1.5"
          strokeLinecap="round"
          initial={shouldAnimateCharts() ? { pathLength: 0, opacity: 0.4 } : false}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={dragging || !shouldAnimateCharts() ? { duration: 0 } : { duration: 0.42, ease: EASE_SETTLE }}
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

        <motion.line
          x1={sunX}
          y1={sunY}
          x2={sunX}
          y2={cy}
          animate={{ x1: sunX, y1: sunY, x2: sunX }}
          transition={dragging || !shouldAnimateCharts() ? { duration: 0 } : SPRINGS.toggle}
          stroke="var(--text-primary)"
          strokeWidth="0.75"
          strokeDasharray="2 2"
          strokeOpacity="0.45"
        />

        <motion.circle
          cx={sunX}
          cy={sunY}
          animate={{ cx: sunX, cy: sunY }}
          transition={dragging || !shouldAnimateCharts() ? { duration: 0 } : SPRINGS.toggle}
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
              {...chartMotion(40)}
              stroke="var(--accent-primary)"
              strokeWidth={1.5}
              fill="var(--accent-primary)"
              fillOpacity={0.12}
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
// 4. NET WORTH TRAJECTORY AREA CHART (RECHARTS — 1.5PX CURVE + HAIRLINE GRID)
// ============================================================================
export const FinanceAreaChart: React.FC<{
  currentBalance: number;
  monthlyIncome: number;
  monthlyExpense: number;
  currencyCode: CurrencyCode;
}> = ({ currentBalance, monthlyIncome, monthlyExpense, currencyCode }) => {
  const currencyMeta = getCurrencyMeta(currencyCode);
  const monthlyNet = monthlyIncome - monthlyExpense;
  const animatedBalance = useCountUpNumber(currentBalance);
  const animatedNet = useCountUpNumber(monthlyNet);
  const bars = [
    { label: 'Income', amount: Math.max(0, monthlyIncome), fill: 'var(--chart-income)' },
    { label: 'Expenses', amount: Math.max(0, monthlyExpense), fill: 'var(--chart-expense)' },
  ];

  return (
    <div className="space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="font-sans text-[13px] font-semibold text-[var(--text-primary)]">
            Monthly cash flow ({currencyMeta.code})
          </h3>
          <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
            Recorded income and expenses for the selected month
          </p>
        </div>
        <div className="text-right shrink-0">
          <span className="font-mono text-sm font-semibold tabular-nums text-[var(--text-primary)]">
            {formatCurrency(animatedBalance, currencyCode)}
          </span>
          <p className="text-[11px] text-[var(--text-muted)]">Current balance</p>
        </div>
      </div>

      <div className="h-[170px] w-full min-w-0">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={bars} layout="vertical" margin={{ top: 8, right: 16, left: 4, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 4" horizontal={false} stroke="var(--border-subtle)" />
            <XAxis
              type="number"
              tickFormatter={(value: number) => formatCurrency(value, currencyCode, { compact: true })}
              tick={{ fill: 'var(--text-muted)', fontSize: 11, fontFamily: 'var(--font-mono)' }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              type="category"
              dataKey="label"
              width={68}
              tick={{ fill: 'var(--text-secondary)', fontSize: 11 }}
              axisLine={false}
              tickLine={false}
            />
            <RechartsTooltip
              cursor={{ fill: 'var(--bg-hover)', radius: 6 }}
              formatter={(value) => formatCurrency(Number(value), currencyCode)}
              contentStyle={{ background: 'var(--bg-floating)', border: '1px solid var(--border-default)', borderRadius: 8, fontSize: 12, padding: '8px 12px' }}
              labelStyle={{ color: 'var(--text-muted)', marginBottom: 2 }}
              itemStyle={{ color: 'var(--text-primary)', fontFamily: 'var(--font-mono)' }}
            />
            <Bar dataKey="amount" barSize={22} radius={[0, 6, 6, 0]} background={{ fill: 'var(--bg-sunken)', radius: 6 }} {...chartMotion(40)}>
              {bars.map((bar) => (
                <Cell key={bar.label} fill={bar.fill} />
              ))}
            </Bar>
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-2">
        <span className="text-[12px] text-[var(--text-muted)]">Recorded monthly net</span>
        <span className={`font-mono text-xs font-semibold tabular-nums ${monthlyNet >= 0 ? 'text-[var(--chart-income)]' : 'text-[var(--chart-expense)]'}`}>
          {formatCurrency(animatedNet, currencyCode, { signed: true })}
        </span>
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
                  <div className="flex flex-col gap-1 rounded-lg border border-[var(--border-default)] bg-[var(--bg-floating)] px-3 py-2 text-[11.5px] tabular-nums">
                    <p className="font-mono text-[var(--text-muted)]">{point.iso}</p>
                    <p className="flex items-center gap-2 text-[var(--text-primary)]"><span className="h-2 w-2 rounded-sm bg-[var(--entity-student)]" />{point.tasksDone}/{point.tasksDue} tasks completed</p>
                    <p className="flex items-center gap-2 text-[var(--text-primary)]"><span className="h-2 w-2 rounded-full bg-[var(--accent-primary)]" />{point.habitLogs} habit check-offs</p>
                    <p className="flex items-center gap-2 text-[var(--text-primary)]"><span className="h-0.5 w-2 bg-[var(--chart-expense)]" />{point.slipLogs} slip records</p>
                  </div>
                );
              }}
            />
            <Bar dataKey="tasksDone" name="Tasks completed" {...chartMotion(0)} barSize={8} radius={[3, 3, 0, 0]} fill="var(--entity-student)" fillOpacity={0.75} />
            <Line
              type="monotone"
              dataKey="habitLogs"
              name="Habit check-offs"
              {...chartMotion(80)}
              stroke="var(--accent-primary)"
              strokeWidth={1.5}
              dot={({ cx, cy, index }) =>
                index === series.length - 1 && typeof cx === 'number' && typeof cy === 'number' ? (
                  <circle key={index} cx={cx} cy={cy} r={3.5} fill="var(--accent-primary)" stroke="var(--bg-surface)" strokeWidth={1.5} />
                ) : (
                  <g key={index} />
                )
              }
              activeDot={{ r: 4.5, fill: 'var(--accent-primary)', stroke: 'var(--bg-surface)', strokeWidth: 2 }}
            />
            <Line type="monotone" dataKey="slipLogs" name="Slip records" {...chartMotion(120)} stroke="var(--chart-expense)" strokeOpacity={0.85} strokeDasharray="4 3" strokeWidth={1.5} dot={false} />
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
          <h3 className="text-base font-semibold tracking-tight text-[var(--text-primary)]">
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
        {cells.map((cell, idx) => {
          const isActive = cell.iso === hoveredIso;
          const animate = shouldAnimateCharts();
          const diagDelay = Math.min(0.26, (Math.floor(idx / 7) + (idx % 7)) * 0.016);
          return (
            <motion.button
              key={cell.iso}
              type="button"
              initial={animate ? { opacity: 0, scale: 0.92 } : false}
              animate={{ opacity: 1, scale: 1 }}
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.95 }}
              transition={{ ...SPRING_SNAPPY, delay: animate ? diagDelay : 0 }}
              onMouseEnter={() => setHoveredIso(cell.iso)}
              onMouseLeave={() => setHoveredIso(null)}
              onFocus={() => setHoveredIso(cell.iso)}
              aria-label={`${cell.iso}: ${cell.total} completed items`}
              style={levelStyle(cell.level)}
              className={`h-7 rounded-[3px] border transition-colors flex items-center justify-center font-mono text-[11px] tabular-nums ${
                isActive ? 'outline-1 outline-[var(--border-strong)]' : ''
              } ${cell.level >= 3 ? 'text-[var(--text-on-accent)] font-semibold' : 'text-[var(--text-muted)]'}`}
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
        {rows.map((row, idx) => {
          const widthPct = row.total === 0 ? 0 : Math.max(4, Math.round((row.total / maxTotal) * 100));
          const isHovered = hoveredStage === row.id;
          const animate = shouldAnimateCharts();
          return (
            <motion.div
              key={row.id}
              initial={animate ? { opacity: 0, y: 4 } : false}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.24, delay: animate ? idx * 0.04 : 0, ease: EASE_SETTLE }}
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
            </motion.div>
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
            {days.map((iso, idx) => {
              const dayNum = Number(iso.slice(8));
              const isToday = iso === todayIso;
              const isSelected = iso === selectedDate;
              const info = taskDomainsByDate.get(iso);
              const domainList = info ? Array.from(info.domains).slice(0, 3) : [];
              const animate = shouldAnimateCharts();
              const rowDelay = Math.floor((idx + leadingBlanks) / 7) * 0.025;
              return (
                <motion.button
                  key={iso}
                  type="button"
                  initial={animate ? { opacity: 0 } : false}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.18, delay: animate ? rowDelay : 0, ease: EASE_SETTLE }}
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
