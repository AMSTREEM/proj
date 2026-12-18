'use client';

import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  Check,
  GitBranch,
  Maximize2,
  Minus,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { LIFE_AREAS } from '../data/seedData';
import {
  DomainType,
  ProjectKind,
  ProjectOrGoal,
  ProjectQuarter,
  ProjectStatus,
  TaskItem,
  TaskPriority,
} from '../types/os';
import { makeSafeId, toLocalIsoDate } from '../utils/osLogic';
import { isReducedMotionActive } from '../utils/motionConfig';
import {
  buildGravityMapLayout,
  CustomTetherEdge,
  domainAccentHex,
  findNearestMilestoneRing,
  findTargetGravityNode,
  GravityPoint,
  toggleCustomTether,
} from '../utils/spatialPhysics';
import { dispatchCanvasRipple } from './AmbientConstellationCanvas';
import { ElasticTetherSvg, useNBodyPhysics } from './SpatialPhysicsEngine';

export interface ProjectsAndGoalsViewProps {
  projects: ProjectOrGoal[];
  tasks: TaskItem[];
  onAddProject: (project: ProjectOrGoal) => void;
  onUpdateProjectStatus: (projectId: string, status: ProjectStatus) => void;
  onUpdateProject: (projectId: string, patch: Partial<ProjectOrGoal>) => void;
  onDeleteProject: (projectId: string) => void;
  onUpdateTask?: (taskId: string, patch: Partial<TaskItem>) => void;
  onAddTask?: (task: TaskItem) => void;
  onToggleTask?: (taskId: string) => void;
}

const WORLD_W = 1160;
const WORLD_H = 720;

const subscribeMotion = (cb: () => void) => {
  if (typeof window === 'undefined') return () => {};
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  mq.addEventListener('change', cb);
  return () => mq.removeEventListener('change', cb);
};

function getReducedSnapshot() {
  return typeof window !== 'undefined' && isReducedMotionActive();
}

function getServerReducedSnapshot() {
  return false;
}

export const ProjectsAndGoalsView: React.FC<ProjectsAndGoalsViewProps> = ({
  projects,
  tasks,
  onAddProject,
  onUpdateProjectStatus,
  onUpdateProject,
  onDeleteProject,
  onUpdateTask,
  onAddTask,
  onToggleTask,
}) => {
  const reducedMotion = useSyncExternalStore(
    subscribeMotion,
    getReducedSnapshot,
    getServerReducedSnapshot,
  );
  const canvasRef = useRef<HTMLDivElement | null>(null);

  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [tetherMode, setTetherMode] = useState(false);
  const [customTethers, setCustomTethers] = useState<CustomTetherEdge[]>([]);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  // Interactive gesture states
  const [panning, setPanning] = useState<{
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
  } | null>(null);

  const [draggingTask, setDraggingTask] = useState<{
    taskId: string;
    startClientX: number;
    startClientY: number;
    worldX: number;
    worldY: number;
    moved: boolean;
  } | null>(null);

  const [forgingTether, setForgingTether] = useState<{
    fromId: string;
    fromX: number;
    fromY: number;
    toX: number;
    toY: number;
  } | null>(null);

  // Quick-spawn floating orb
  const [spawnOpen, setSpawnOpen] = useState(false);
  const [spawnKind, setSpawnKind] = useState<ProjectKind>('milestone');
  const [spawnTitle, setSpawnTitle] = useState('');
  const [spawnDomain, setSpawnDomain] = useState<DomainType>('life');
  const [spawnStepDraft, setSpawnStepDraft] = useState('');

  // Inspector sub-task quick add
  const [childTaskDraft, setChildTaskDraft] = useState('');
  const [stepDraft, setStepDraft] = useState('');

  const layout = useMemo(
    () =>
      buildGravityMapLayout({
        projects,
        tasks,
        customTethers,
        width: WORLD_W,
        height: WORLD_H,
      }),
    [projects, tasks, customTethers],
  );

  const satTargets = useMemo(
    () =>
      layout.satellites.map((s, idx) => ({
        id: s.id,
        homeX: s.x,
        homeY: s.y,
        radius: s.radius,
        phase: idx * 0.9,
        driftAmp: 6,
      })),
    [layout.satellites],
  );

  const satPhysics = useNBodyPhysics(satTargets, {
    width: WORLD_W,
    height: WORLD_H,
    springK: 0.036,
    damping: 0.87,
    repelStrength: 0.55,
    magnetStrength: 0.28,
    magnetRadius: 150,
  });

  const clientToWorld = (clientX: number, clientY: number) => {
    const el = canvasRef.current;
    if (!el) return { x: WORLD_W / 2, y: WORLD_H / 2 };
    const rect = el.getBoundingClientRect();
    const cx = rect.width / 2;
    const cy = rect.height / 2;
    const wx = (clientX - rect.left - cx - pan.x) / zoom + WORLD_W / 2;
    const wy = (clientY - rect.top - cy - pan.y) / zoom + WORLD_H / 2;
    return { x: wx, y: wy };
  };

  const targetRingHoverId = useMemo(() => {
    if (!draggingTask || !draggingTask.moved) return null;
    return findNearestMilestoneRing(draggingTask.worldX, draggingTask.worldY, layout.rings);
  }, [draggingTask, layout.rings]);

  const targetTetherNodeId = useMemo(() => {
    if (!forgingTether) return null;
    return findTargetGravityNode(
      forgingTether.toX,
      forgingTether.toY,
      layout.allNodes,
      forgingTether.fromId,
    );
  }, [forgingTether, layout.allNodes]);

  const selectedProject = useMemo(
    () => projects.find((p) => p.id === selectedNodeId) ?? null,
    [projects, selectedNodeId],
  );
  const selectedTask = useMemo(
    () => tasks.find((t) => t.id === selectedNodeId) ?? null,
    [tasks, selectedNodeId],
  );

  useEffect(() => {
    if (!selectedNodeId && !spawnOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (selectedNodeId) setSelectedNodeId(null);
        else if (spawnOpen) setSpawnOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedNodeId, spawnOpen]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (panning) {
      setPan({
        x: panning.origPanX + (e.clientX - panning.startX),
        y: panning.origPanY + (e.clientY - panning.startY),
      });
      return;
    }

    if (draggingTask) {
      const world = clientToWorld(e.clientX, e.clientY);
      const movedDist = Math.hypot(
        e.clientX - draggingTask.startClientX,
        e.clientY - draggingTask.startClientY,
      );
      satPhysics.moveDrag(world.x, world.y);
      setDraggingTask((prev) =>
        prev
          ? {
              ...prev,
              worldX: world.x,
              worldY: world.y,
              moved: prev.moved || movedDist > 6,
            }
          : null,
      );
      return;
    }

    if (forgingTether) {
      const world = clientToWorld(e.clientX, e.clientY);
      setForgingTether((prev) => (prev ? { ...prev, toX: world.x, toY: world.y } : null));
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (panning) {
      setPanning(null);
    }

    if (draggingTask) {
      if (!draggingTask.moved) {
        setSelectedNodeId(draggingTask.taskId);
      } else if (onUpdateTask) {
        const dropRingId = findNearestMilestoneRing(
          draggingTask.worldX,
          draggingTask.worldY,
          layout.rings,
        );
        const currentTask = tasks.find((t) => t.id === draggingTask.taskId);
        if (dropRingId && currentTask && currentTask.projectId !== dropRingId) {
          onUpdateTask(draggingTask.taskId, { projectId: dropRingId });
          dispatchCanvasRipple({ x: e.clientX, y: e.clientY, tone: 'amber' });
        } else if (!dropRingId && currentTask?.projectId) {
          onUpdateTask(draggingTask.taskId, { projectId: '' });
          dispatchCanvasRipple({ x: e.clientX, y: e.clientY, tone: 'ivory' });
        }
      }
      satPhysics.endDrag();
      setDraggingTask(null);
    }

    if (forgingTether) {
      const targetId = findTargetGravityNode(
        forgingTether.toX,
        forgingTether.toY,
        layout.allNodes,
        forgingTether.fromId,
      );
      if (targetId) {
        setCustomTethers((prev) => toggleCustomTether(prev, forgingTether.fromId, targetId));
        dispatchCanvasRipple({ x: e.clientX, y: e.clientY, tone: 'sage' });
      }
      setForgingTether(null);
    }
  };

  const handleSpawnProject = (e: React.FormEvent) => {
    e.preventDefault();
    const title = spawnTitle.trim();
    if (!title) return;
    const areaByDomain: Record<DomainType, string> = {
      life: LIFE_AREAS[0]?.id ?? 'personal_dev',
      student: 'studies',
      agency: 'business_agency',
    };
    const steps = spawnStepDraft.trim() ? [spawnStepDraft.trim()] : ['Define initial milestone'];
    const id = makeSafeId('proj');
    onAddProject({
      id,
      kind: spawnKind,
      title,
      domain: spawnDomain,
      areaId: areaByDomain[spawnDomain],
      quarter: 'Q2' as ProjectQuarter,
      status: 'in_progress',
      actionSteps: steps,
      actionStepIds: steps.map((_, idx) => `${id}_step_${idx}`),
      completedActionStepIds: [],
      dueDate: toLocalIsoDate(),
    });
    setSpawnTitle('');
    setSpawnStepDraft('');
    setSpawnOpen(false);
    setSelectedNodeId(id);
  };

  const renderNodeOrbs = () => {
    const startTether = (node: GravityPoint, e: React.PointerEvent) => {
      e.stopPropagation();
      const world = clientToWorld(e.clientX, e.clientY);
      setForgingTether({
        fromId: node.id,
        fromX: node.x,
        fromY: node.y,
        toX: world.x,
        toY: world.y,
      });
    };

    return (
      <>
        {/* Goals = Luminous Suns */}
        {layout.suns.map((sun) => {
          const isSelected = selectedNodeId === sun.id;
          const isTarget = targetTetherNodeId === sun.id;
          const isHovered = hoveredNodeId === sun.id;
          const pct = sun.progressPct ?? 0;
          const rRing = sun.radius + 7;
          const circ = 2 * Math.PI * rRing;

          return (
            <div
              key={sun.id}
              data-gravity-node={sun.id}
              style={{
                left: sun.x,
                top: sun.y,
                transform: 'translate(-50%, -50%)',
              }}
              onMouseEnter={() => setHoveredNodeId(sun.id)}
              onMouseLeave={() => setHoveredNodeId((cur) => (cur === sun.id ? null : cur))}
              onPointerDown={(e) => {
                e.stopPropagation();
                if (tetherMode) {
                  startTether(sun, e);
                } else {
                  setSelectedNodeId(sun.id);
                }
              }}
              className="group absolute z-20 flex flex-col items-center cursor-pointer select-none"
            >
              <div className="relative flex items-center justify-center">
                <svg
                  width={(rRing + 6) * 2}
                  height={(rRing + 6) * 2}
                  className="pointer-events-none absolute"
                >
                  <circle
                    cx={rRing + 6}
                    cy={rRing + 6}
                    r={rRing}
                    fill="none"
                    stroke="var(--border-default)"
                    strokeWidth={2}
                  />
                  <circle
                    cx={rRing + 6}
                    cy={rRing + 6}
                    r={rRing}
                    fill="none"
                    stroke={sun.accentHex}
                    strokeWidth={2.2}
                    strokeLinecap="round"
                    strokeDasharray={circ}
                    strokeDashoffset={circ * (1 - pct / 100)}
                    transform={`rotate(-90 ${rRing + 6} ${rRing + 6})`}
                  />
                </svg>

                <div
                  style={{
                    width: sun.radius * 2,
                    height: sun.radius * 2,
                    borderColor: isSelected || isTarget ? 'var(--text-primary)' : `${sun.accentHex}AA`,
                    boxShadow: `0 0 ${isHovered || isSelected ? 36 : 22}px ${sun.accentHex}44, inset 0 0 16px ${sun.accentHex}24`,
                  }}
                  className={`rounded-full border bg-[var(--bg-elevated)]/95 flex flex-col items-center justify-center transition-transform duration-200 group-hover:scale-105 ${
                    reducedMotion ? '' : 'oryn-orb-breathe'
                  }`}
                >
                  <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-[var(--accent-primary)]">
                    Goal
                  </span>
                  <span className="font-mono text-[12px] font-semibold text-[var(--text-primary)] tabular-nums">
                    {pct}%
                  </span>
                </div>

                {/* Rim tether handle */}
                <button
                  type="button"
                  title="Drag to link dependency"
                  aria-label={`Forge dependency from ${sun.title}`}
                  onPointerDown={(e) => startTether(sun, e)}
                  className="opacity-0 group-hover:opacity-100 absolute -right-2 top-1/2 -translate-y-1/2 h-4 w-4 rounded-full border border-[var(--accent-primary)] bg-[var(--bg-floating)] flex items-center justify-center transition-opacity cursor-crosshair"
                >
                  <GitBranch className="h-2.5 w-2.5 text-[var(--accent-primary)]" />
                </button>
              </div>

              <span className="mt-2.5 max-w-[156px] truncate rounded-[4px] bg-[var(--bg-floating)]/90 border border-[var(--border-subtle)] px-2 py-0.5 text-[11.5px] font-medium text-[var(--text-primary)]">
                {sun.title}
              </span>
            </div>
          );
        })}

        {/* Milestones & Projects = Orbiting Rings */}
        {layout.rings.map((ring) => {
          const isDropHot = targetRingHoverId === ring.id;
          const isSelected = selectedNodeId === ring.id;
          const isTarget = targetTetherNodeId === ring.id;
          const pct = ring.progressPct ?? 0;

          return (
            <div
              key={ring.id}
              data-gravity-ring={ring.id}
              style={{
                left: ring.x,
                top: ring.y,
                transform: 'translate(-50%, -50%)',
              }}
              onMouseEnter={() => setHoveredNodeId(ring.id)}
              onMouseLeave={() => setHoveredNodeId((cur) => (cur === ring.id ? null : cur))}
              onPointerDown={(e) => {
                e.stopPropagation();
                if (tetherMode) {
                  startTether(ring, e);
                } else {
                  setSelectedNodeId(ring.id);
                }
              }}
              className="group absolute z-20 flex flex-col items-center cursor-pointer select-none"
            >
              <div className="relative flex items-center justify-center">
                {/* Gravity Drop Orbit Halo */}
                <div
                  style={{
                    width: ring.orbitRadius * 2,
                    height: ring.orbitRadius * 2,
                    borderColor: isDropHot ? 'var(--accent-primary)' : `${ring.accentHex}38`,
                    backgroundColor: isDropHot ? 'var(--accent-primary-soft)' : 'transparent',
                  }}
                  className={`pointer-events-none absolute rounded-full border transition-all duration-200 ${
                    isDropHot ? 'scale-110' : ''
                  }`}
                />

                <div
                  style={{
                    width: ring.radius * 2,
                    height: ring.radius * 2,
                    borderColor:
                      isDropHot || isSelected || isTarget ? 'var(--text-primary)' : `${ring.accentHex}AA`,
                    boxShadow: `0 0 20px ${ring.accentHex}33`,
                  }}
                  className="rounded-full border bg-[var(--bg-floating)]/95 flex flex-col items-center justify-center transition-transform duration-200 group-hover:scale-110"
                >
                  <span className="font-mono text-[10.5px] font-medium text-[var(--text-primary)] tabular-nums">
                    {pct}%
                  </span>
                </div>

                <button
                  type="button"
                  title="Drag to link dependency"
                  aria-label={`Forge dependency from ${ring.title}`}
                  onPointerDown={(e) => startTether(ring, e)}
                  className="opacity-0 group-hover:opacity-100 absolute -right-2 top-1/2 -translate-y-1/2 h-4 w-4 rounded-full border border-[var(--accent-primary)] bg-[var(--bg-floating)] flex items-center justify-center transition-opacity cursor-crosshair"
                >
                  <GitBranch className="h-2.5 w-2.5 text-[var(--accent-primary)]" />
                </button>
              </div>

              <span className="mt-2 max-w-[140px] truncate rounded-[4px] bg-[var(--bg-floating)]/90 border border-[var(--border-subtle)] px-1.5 py-0.5 text-[11px] text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]">
                {ring.title}
              </span>
            </div>
          );
        })}

        {/* Tasks = 60fps N-Body Draggable Satellite Stars */}
        {layout.satellites.map((sat) => {
          const phys = satPhysics.stateMap.get(sat.id);
          const isDraggingThis = draggingTask?.taskId === sat.id && draggingTask.moved;
          const sx = isDraggingThis ? draggingTask.worldX : (phys?.x ?? sat.x);
          const sy = isDraggingThis ? draggingTask.worldY : (phys?.y ?? sat.y);
          const isSelected = selectedNodeId === sat.id;
          const isTarget = targetTetherNodeId === sat.id;

          return (
            <div
              key={sat.id}
              data-gravity-task={sat.id}
              style={{
                left: sx,
                top: sy,
                transform: 'translate(-50%, -50%)',
              }}
              onMouseEnter={() => setHoveredNodeId(sat.id)}
              onMouseLeave={() => setHoveredNodeId((cur) => (cur === sat.id ? null : cur))}
              onPointerDown={(e) => {
                e.stopPropagation();
                if (tetherMode) {
                  startTether(sat, e);
                  return;
                }
                const world = clientToWorld(e.clientX, e.clientY);
                satPhysics.startDrag(sat.id, world.x, world.y);
                setDraggingTask({
                  taskId: sat.id,
                  startClientX: e.clientX,
                  startClientY: e.clientY,
                  worldX: world.x,
                  worldY: world.y,
                  moved: false,
                });
              }}
              className={`group absolute flex flex-col items-center select-none ${
                isDraggingThis ? 'z-30 cursor-grabbing' : 'z-20 cursor-grab'
              }`}
            >
              <div
                style={{
                  width: sat.radius * 2,
                  height: sat.radius * 2,
                  borderColor:
                    isSelected || isTarget
                      ? 'var(--text-primary)'
                      : sat.done
                        ? 'var(--semantic-success)'
                        : `${sat.accentHex}CC`,
                  backgroundColor: sat.done
                    ? 'color-mix(in srgb, var(--semantic-success) 18%, var(--bg-floating))'
                    : 'var(--bg-floating)',
                  boxShadow: `0 0 14px ${sat.done ? 'rgba(107,158,126,0.28)' : `${sat.accentHex}38`}`,
                }}
                className="rounded-full border flex items-center justify-center transition-transform duration-150 group-hover:scale-125"
              >
                <span
                  style={{ backgroundColor: sat.done ? 'var(--semantic-success)' : sat.accentHex }}
                  className="h-2 w-2 rounded-full"
                />
              </div>

              <span className="pointer-events-none mt-1 max-w-[120px] truncate rounded-[4px] bg-[var(--bg-floating)]/90 border border-[var(--border-subtle)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)] group-hover:text-[var(--text-primary)]">
                {sat.title}
              </span>
            </div>
          );
        })}
      </>
    );
  };

  return (
    <div className="oryn-module oryn-module--projects relative w-full h-[calc(100vh-88px)] min-h-[600px] overflow-hidden select-none">
      {/* Whisper Minimal Top Bar */}
      <header className="relative z-20 flex flex-wrap items-center justify-between gap-3 px-2 pt-1">
        <div>
          <h1 className="text-[16px] font-medium tracking-[-0.015em] text-[var(--text-primary)]">
            Gravity Constellation
          </h1>
          <p className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
            {layout.suns.length} goals · {layout.rings.length} milestones · {layout.satellites.length} task orbs
            {' · '}Drag task onto ring to parent
          </p>
        </div>

        <div className="flex items-center gap-2 pr-36 sm:pr-44">
          <button
            type="button"
            onClick={() => setTetherMode((v) => !v)}
            aria-pressed={tetherMode}
            className={`h-8 px-3 rounded-[6px] text-[11.5px] font-medium inline-flex items-center gap-1.5 oryn-dock-glass transition-colors cursor-pointer ${
              tetherMode
                ? 'border-[var(--accent-primary)] text-[var(--accent-primary)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <GitBranch className="h-3.5 w-3.5" />
            <span>{tetherMode ? 'Tether Mode On' : 'Link Nodes'}</span>
          </button>

          <button
            type="button"
            onClick={() => setSpawnOpen((v) => !v)}
            className="h-8 px-3 rounded-[6px] text-[11.5px] font-medium inline-flex items-center gap-1.5 oryn-dock-glass text-[var(--text-primary)] hover:border-[var(--accent-primary)]/50 transition-colors cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            <span>New Node</span>
          </button>
        </div>
      </header>

      {/* Open Pan/Zoom Gravity Field */}
      <div
        ref={canvasRef}
        data-testid="gravity-constellation-canvas"
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          setPanning({
            startX: e.clientX,
            startY: e.clientY,
            origPanX: pan.x,
            origPanY: pan.y,
          });
        }}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onWheel={(e) => {
          const factor = e.deltaY < 0 ? 1.07 : 0.93;
          setZoom((z) => Math.max(0.55, Math.min(1.65, Number((z * factor).toFixed(2)))));
        }}
        className="relative w-full h-[calc(100%-56px)] cursor-grab active:cursor-grabbing overflow-hidden"
      >
        <div
          style={{
            width: WORLD_W,
            height: WORLD_H,
            left: '50%',
            top: '50%',
            transform: `translate(calc(-50% + ${pan.x}px), calc(-50% + ${pan.y}px)) scale(${zoom})`,
            transformOrigin: 'center center',
          }}
          className="absolute"
        >
          {/* Continuous Flowing SVG Filaments */}
          <svg
            width={WORLD_W}
            height={WORLD_H}
            viewBox={`0 0 ${WORLD_W} ${WORLD_H}`}
            className="pointer-events-none absolute inset-0 overflow-visible"
          >
            {layout.filaments.map((fil) => {
              const isHighlighted =
                hoveredNodeId === fil.fromId ||
                hoveredNodeId === fil.toId ||
                selectedNodeId === fil.fromId ||
                selectedNodeId === fil.toId;
              const mx = (fil.x1 + fil.x2) / 2 + 18;
              const my = (fil.y1 + fil.y2) / 2 - 14;
              const color = fil.custom ? 'var(--text-primary)' : domainAccentHex(fil.tone);
              return (
                <path
                  key={fil.id}
                  d={`M ${fil.x1} ${fil.y1} Q ${mx} ${my} ${fil.x2} ${fil.y2}`}
                  fill="none"
                  stroke={color}
                  strokeOpacity={isHighlighted ? 0.72 : fil.custom ? 0.45 : 0.24}
                  strokeWidth={isHighlighted ? 1.8 : 1.1}
                  className={reducedMotion ? '' : 'oryn-filament-flow'}
                />
              );
            })}

            {/* Liquid Metaball Plasma Bridge when dragging a task moon near a milestone ring */}
            {draggingTask?.moved && targetRingHoverId && (
              <g filter="url(#oryn-liquid-plasma)" opacity={0.48}>
                {layout.rings
                  .filter((r) => r.id === targetRingHoverId)
                  .map((r) => (
                    <circle key={`meta-${r.id}`} cx={r.x} cy={r.y} r={34} fill="var(--accent-primary)" />
                  ))}
                <circle
                  cx={draggingTask.worldX}
                  cy={draggingTask.worldY}
                  r={18}
                  fill="var(--accent-primary)"
                />
              </g>
            )}

            {/* Live Elastic Plasma Tether Preview */}
            {forgingTether && (
              <ElasticTetherSvg
                x1={forgingTether.fromX}
                y1={forgingTether.fromY}
                x2={forgingTether.toX}
                y2={forgingTether.toY}
                maxDist={340}
              />
            )}
          </svg>

          {renderNodeOrbs()}
        </div>

        {/* Empty State Whisper */}
        {projects.length === 0 && tasks.length === 0 && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-6">
            <Sparkles className="h-6 w-6 text-[var(--accent-primary)] mb-2 opacity-80" />
            <p className="text-[14px] text-[var(--text-primary)] font-medium">
              Your gravity field is clear
            </p>
            <p className="text-[12px] text-[var(--text-muted)] mt-1">
              Click New Node to ignite a Goal Sun or Milestone Ring.
            </p>
          </div>
        )}

        {/* Bottom-Left Glass Viewport Controls */}
        <div className="absolute bottom-4 left-4 z-20 flex items-center gap-1 rounded-[8px] px-1.5 py-1 oryn-dock-glass">
          <button
            type="button"
            aria-label="Zoom out"
            onClick={() => setZoom((z) => Math.max(0.55, Number((z - 0.12).toFixed(2))))}
            className="h-7 w-7 inline-flex items-center justify-center rounded-[5px] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <span className="px-1.5 font-mono text-[10.5px] text-[var(--text-secondary)] tabular-nums">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            aria-label="Zoom in"
            onClick={() => setZoom((z) => Math.min(1.65, Number((z + 0.12).toFixed(2))))}
            className="h-7 w-7 inline-flex items-center justify-center rounded-[5px] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label="Reset camera"
            onClick={() => {
              setPan({ x: 0, y: 0 });
              setZoom(1);
            }}
            className="h-7 w-7 inline-flex items-center justify-center rounded-[5px] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Floating Quick-Spawn Node Orb Form */}
      {spawnOpen && (
        <form
          onSubmit={handleSpawnProject}
          className="oryn-dock-glass oryn-view-enter absolute top-16 right-6 z-30 w-[300px] rounded-[10px] p-5 space-y-3"
        >
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--accent-primary)]">
              Create Gravity Node
            </span>
            <button
              type="button"
              aria-label="Close new node form"
              onClick={() => setSpawnOpen(false)}
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-1">
            {(['goal', 'milestone', 'project'] as ProjectKind[]).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setSpawnKind(k)}
                className={`h-7 rounded-[4px] text-[11px] capitalize transition-colors cursor-pointer ${
                  spawnKind === k
                    ? 'bg-[var(--accent-primary)]/20 text-[var(--accent-primary)] border border-[var(--accent-primary)]/40'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {k}
              </button>
            ))}
          </div>

          <input
            type="text"
            value={spawnTitle}
            onChange={(e) => setSpawnTitle(e.target.value)}
            placeholder="Title..."
            autoFocus
            className="ui-input w-full h-8 px-2.5 text-[12.5px]"
          />

          <input
            type="text"
            value={spawnStepDraft}
            onChange={(e) => setSpawnStepDraft(e.target.value)}
            placeholder="First action step (optional)"
            className="ui-input w-full h-8 px-2.5 text-[12px]"
          />

          <div className="flex items-center justify-between gap-2">
            <select
              aria-label="Domain"
              value={spawnDomain}
              onChange={(e) => setSpawnDomain(e.target.value as DomainType)}
              className="ui-input h-8 px-2 text-[11.5px]"
            >
              <option value="life">Personal</option>
              <option value="student">Studies</option>
              <option value="agency">Agency</option>
            </select>
            <button
              type="submit"
              className="h-8 px-3.5 rounded-[5px] bg-[var(--accent-primary)] text-[var(--accent-contrast)] text-[11.5px] font-semibold cursor-pointer"
            >
              Launch
            </button>
          </div>
        </form>
      )}

      {/* Floating Glass HUD Inspector Drawer */}
      {(selectedProject || selectedTask) && (
        <aside
          aria-label="Node Inspector"
          className="oryn-dock-glass oryn-view-enter absolute top-16 right-4 z-30 w-[340px] max-w-[calc(100vw-32px)] max-h-[calc(100%-90px)] overflow-y-auto rounded-[12px] p-5 sm:p-6 space-y-4"
        >
          {selectedProject && (
            <>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--accent-primary)]">
                    {selectedProject.kind}
                  </span>
                  <input
                    type="text"
                    aria-label="Project title"
                    value={selectedProject.title}
                    onChange={(e) =>
                      onUpdateProject(selectedProject.id, { title: e.target.value })
                    }
                    className="mt-0.5 w-full bg-transparent text-[15px] font-medium tracking-[-0.02em] text-[var(--text-primary)] focus:outline-none border-b border-transparent focus:border-[var(--accent-primary)]/40"
                  />
                </div>
                <button
                  type="button"
                  aria-label="Close inspector"
                  onClick={() => setSelectedNodeId(null)}
                  className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    ['in_progress', 'In Progress'],
                    ['completed', 'Completed'],
                    ['not_started', 'Not Started'],
                    ['on_hold', 'On Hold'],
                  ] as [ProjectStatus, string][]
                ).map(([st, label]) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => onUpdateProjectStatus(selectedProject.id, st)}
                    className={`h-7 rounded-[5px] text-[11px] border transition-colors cursor-pointer ${
                      selectedProject.status === st
                        ? 'border-[var(--accent-primary)]/60 bg-[var(--accent-primary)]/18 text-[var(--text-primary)]'
                        : 'border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="space-y-1">
                  <label className="block font-mono text-[9.5px] uppercase text-[var(--text-muted)]">
                    Domain
                  </label>
                  <select
                    aria-label="Project domain"
                    value={selectedProject.domain}
                    onChange={(e) =>
                      onUpdateProject(selectedProject.id, {
                        domain: e.target.value as DomainType,
                      })
                    }
                    className="ui-input w-full h-7 px-1.5 text-[11px]"
                  >
                    <option value="life">Personal</option>
                    <option value="student">Studies</option>
                    <option value="agency">Agency</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="block font-mono text-[9.5px] uppercase text-[var(--text-muted)]">
                    Quarter
                  </label>
                  <select
                    aria-label="Project quarter"
                    value={selectedProject.quarter}
                    onChange={(e) =>
                      onUpdateProject(selectedProject.id, {
                        quarter: e.target.value as ProjectQuarter,
                      })
                    }
                    className="ui-input w-full h-7 px-1.5 text-[11px]"
                  >
                    <option value="Q1">Q1</option>
                    <option value="Q2">Q2</option>
                    <option value="Q3">Q3</option>
                    <option value="Q4">Q4</option>
                    <option value="year">Year</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="block font-mono text-[9.5px] uppercase text-[var(--text-muted)]">
                    Target Date
                  </label>
                  <input
                    type="date"
                    aria-label="Project due date"
                    value={selectedProject.dueDate}
                    onChange={(e) =>
                      onUpdateProject(selectedProject.id, { dueDate: e.target.value })
                    }
                    className="ui-input w-full h-7 px-1.5 text-[11px] font-mono tabular-nums"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                  Action Steps
                </span>
                {selectedProject.actionSteps.map((step, idx) => {
                  const stepId =
                    selectedProject.actionStepIds?.[idx] ?? `${selectedProject.id}_step_${idx}`;
                  const done =
                    selectedProject.completedActionStepIds?.includes(stepId) ?? false;
                  return (
                    <button
                      key={stepId}
                      type="button"
                      onClick={() => {
                        const existingIds =
                          selectedProject.actionStepIds ??
                          selectedProject.actionSteps.map(
                            (_, sIdx) => `${selectedProject.id}_step_${sIdx}`,
                          );
                        const curDone = selectedProject.completedActionStepIds ?? [];
                        const nextDone = curDone.includes(stepId)
                          ? curDone.filter((id) => id !== stepId)
                          : [...curDone, stepId];
                        onUpdateProject(selectedProject.id, {
                          actionStepIds: existingIds,
                          completedActionStepIds: nextDone,
                        });
                      }}
                      className="w-full flex items-center gap-2 rounded-[5px] px-2 py-1.5 text-left text-[12px] hover:bg-[var(--bg-hover)] cursor-pointer"
                    >
                      <span
                        className={`h-3.5 w-3.5 rounded-full border flex items-center justify-center shrink-0 ${
                          done
                            ? 'border-[var(--semantic-success)] bg-[var(--semantic-success)] text-[var(--accent-contrast)]'
                            : 'border-[var(--border-strong)]'
                        }`}
                      >
                        {done && <Check className="h-2.5 w-2.5" />}
                      </span>
                      <span
                        className={
                          done ? 'line-through text-[var(--text-muted)]' : 'text-[var(--text-primary)]'
                        }
                      >
                        {step}
                      </span>
                    </button>
                  );
                })}

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const clean = stepDraft.trim();
                    if (!clean) return;
                    const nextSteps = [...selectedProject.actionSteps, clean];
                    const nextIds = [
                      ...(selectedProject.actionStepIds ??
                        selectedProject.actionSteps.map(
                          (_, sIdx) => `${selectedProject.id}_step_${sIdx}`,
                        )),
                      makeSafeId('step'),
                    ];
                    onUpdateProject(selectedProject.id, {
                      actionSteps: nextSteps,
                      actionStepIds: nextIds,
                    });
                    setStepDraft('');
                  }}
                  className="flex gap-1.5 pt-1"
                >
                  <input
                    type="text"
                    value={stepDraft}
                    onChange={(e) => setStepDraft(e.target.value)}
                    placeholder="Add step..."
                    className="ui-input flex-1 h-7 px-2 text-[11.5px]"
                  />
                  <button
                    type="submit"
                    className="h-7 px-2.5 rounded-[4px] bg-[var(--bg-hover)] border border-[var(--border-default)] text-[11px] text-[var(--text-primary)] cursor-pointer"
                  >
                    Add
                  </button>
                </form>
              </div>

              {onAddTask && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const clean = childTaskDraft.trim();
                    if (!clean) return;
                    onAddTask({
                      id: makeSafeId('task'),
                      title: clean,
                      domain: selectedProject.domain,
                      status: 'todo',
                      priority: 'normal',
                      dueDate: selectedProject.dueDate || toLocalIsoDate(),
                      areaId: selectedProject.areaId,
                      projectId: selectedProject.id,
                      isExam: false,
                    });
                    setChildTaskDraft('');
                  }}
                  className="space-y-1.5 pt-2 border-t border-[var(--border-subtle)]"
                >
                  <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                    Spawn Orbiting Task
                  </span>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={childTaskDraft}
                      onChange={(e) => setChildTaskDraft(e.target.value)}
                      placeholder="New satellite task..."
                      className="ui-input flex-1 h-7 px-2 text-[11.5px]"
                    />
                    <button
                      type="submit"
                      className="h-7 px-2.5 rounded-[4px] bg-[var(--accent-primary)] text-[var(--accent-contrast)] text-[11px] font-semibold cursor-pointer"
                    >
                      Orbit
                    </button>
                  </div>
                </form>
              )}

              <div className="pt-2 border-t border-[var(--border-subtle)] flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    onDeleteProject(selectedProject.id);
                    setSelectedNodeId(null);
                  }}
                  className="inline-flex items-center gap-1.5 text-[11.5px] text-[var(--semantic-danger)] hover:opacity-80 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Dissolve Node</span>
                </button>
              </div>
            </>
          )}

          {selectedTask && (
            <>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--accent-primary)]">
                    Task Satellite
                  </span>
                  {onUpdateTask ? (
                    <input
                      type="text"
                      aria-label="Task title"
                      value={selectedTask.title}
                      onChange={(e) =>
                        onUpdateTask(selectedTask.id, { title: e.target.value })
                      }
                      className="mt-0.5 w-full bg-transparent text-[15px] font-medium tracking-[-0.02em] text-[var(--text-primary)] focus:outline-none border-b border-transparent focus:border-[var(--accent-primary)]/40"
                    />
                  ) : (
                    <h2 className="text-[15px] font-medium tracking-[-0.02em] text-[var(--text-primary)] mt-0.5">
                      {selectedTask.title}
                    </h2>
                  )}
                </div>
                <button
                  type="button"
                  aria-label="Close inspector"
                  onClick={() => setSelectedNodeId(null)}
                  className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {onToggleTask && (
                <button
                  type="button"
                  onClick={(e) => {
                    onToggleTask(selectedTask.id);
                    dispatchCanvasRipple({
                      x: e.clientX,
                      y: e.clientY,
                      tone: selectedTask.status === 'done' ? 'ivory' : 'sage',
                    });
                  }}
                  className="w-full h-8 rounded-[5px] border border-[var(--semantic-success)]/50 bg-[var(--semantic-success)]/15 text-[var(--semantic-success)] text-[12px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>
                    {selectedTask.status === 'done' ? 'Reopen Task' : 'Mark Completed'}
                  </span>
                </button>
              )}

              {onUpdateTask && (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                      Orbiting Parent
                    </span>
                    <select
                      aria-label="Parent milestone"
                      value={selectedTask.projectId ?? ''}
                      onChange={(e) =>
                        onUpdateTask(selectedTask.id, { projectId: e.target.value })
                      }
                      className="ui-input w-full h-8 px-2 text-[12px]"
                    >
                      <option value="">Free Orbit (Unassigned)</option>
                      {projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.title}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <label className="block font-mono text-[9.5px] uppercase text-[var(--text-muted)]">
                        Priority
                      </label>
                      <select
                        aria-label="Task priority"
                        value={selectedTask.priority}
                        onChange={(e) =>
                          onUpdateTask(selectedTask.id, {
                            priority: e.target.value as TaskPriority,
                          })
                        }
                        className="ui-input w-full h-8 px-2 text-[11.5px]"
                      >
                        <option value="now">Now</option>
                        <option value="high">High</option>
                        <option value="normal">Normal</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="block font-mono text-[9.5px] uppercase text-[var(--text-muted)]">
                        Due Date
                      </label>
                      <input
                        type="date"
                        aria-label="Task due date"
                        value={selectedTask.dueDate}
                        onChange={(e) =>
                          onUpdateTask(selectedTask.id, { dueDate: e.target.value })
                        }
                        className="ui-input w-full h-8 px-2 text-[11.5px] font-mono tabular-nums"
                      />
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </aside>
      )}
    </div>
  );
};
