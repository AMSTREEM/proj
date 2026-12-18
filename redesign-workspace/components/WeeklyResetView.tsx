'use client';

import React, { useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CalendarClock,
  Check,
  Inbox,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  CurrencyCode,
  OptionalModuleId,
  ProjectOrGoal,
  ProjectStatus,
  ReviewHorizon,
  ReviewRecord,
  TaskItem,
  VaultEntry,
  WorkspaceData,
  WorkspaceView,
} from '../types/os';
import {
  addDaysIso,
  DEFAULT_ENABLED_MODULES,
  makeSafeId,
  toLocalIsoDate,
} from '../utils/osLogic';
import { readPreferences } from '../utils/preferences';
import {
  aggregatePeriodAnalytics,
  buildDefaultReviewRecord,
  buildReviewId,
  getHorizonChecklist,
  getReviewPeriodBounds,
} from '../utils/reviewStudioLogic';
import { PerformanceDomainFilter, PerformanceStudio } from './PerformanceStudio';
import {
  ElasticTetherSvg,
  FloatingHudDrawer,
  SupernovaBurstSvg,
  useNBodyPhysics,
} from './SpatialPhysicsEngine';
import { dispatchCanvasRipple } from './AmbientConstellationCanvas';

export interface WeeklyResetViewProps {
  data: WorkspaceData;
  currencyCode: CurrencyCode;
  enabledModules?: OptionalModuleId[];
  storageScope?: string | null;
  isSignedIn?: boolean;
  onToggleResetStep: (stepId: string) => void;
  onClearResetSteps: () => void;
  onSaveReview: (review: ReviewRecord, toastMessage?: string) => void;
  onNavigate: (view: WorkspaceView) => void;
  onToggleTask?: (taskId: string) => void;
  onRescheduleTask?: (taskId: string, nextDueDate: string) => void;
  onUpdateTask?: (taskId: string, patch: Partial<TaskItem>) => void;
  onAddTask?: (task: TaskItem) => void;
  onDeleteTask?: (taskId: string) => void;
  onUpdateProjectStatus?: (projectId: string, status: ProjectStatus) => void;
  onUpdateProject?: (projectId: string, patch: Partial<ProjectOrGoal>) => void;
  onAddProject?: (project: ProjectOrGoal) => void;
  onAddVault?: (entry: VaultEntry) => void;
  onOpenAssistant?: () => void;
}

type TriageTarget = 'next_week' | 'backlog' | 'archive' | 'priority';

const TRIAGE_W = 540;
const TRIAGE_H = 340;
const TRIAGE_CX = TRIAGE_W / 2;
const TRIAGE_CY = TRIAGE_H / 2;

const HORIZONS: { id: ReviewHorizon; label: string }[] = [
  { id: 'daily', label: 'Daily' },
  { id: 'weekly', label: 'Weekly' },
  { id: 'monthly', label: 'Monthly' },
  { id: 'quarterly', label: 'Quarterly' },
  { id: 'annual', label: 'Annual' },
];

export const WeeklyResetView: React.FC<WeeklyResetViewProps> = ({
  data,
  currencyCode,
  enabledModules = DEFAULT_ENABLED_MODULES,
  storageScope = null,
  onToggleResetStep,
  onSaveReview,
  onToggleTask,
  onRescheduleTask,
  onUpdateTask,
  onDeleteTask,
  onAddVault,
  onOpenAssistant,
}) => {
  const todayIso = toLocalIsoDate();
  const prefs = useMemo(() => readPreferences(storageScope), [storageScope]);
  const triageStageRef = useRef<HTMLDivElement | null>(null);

  const [horizon, setHorizon] = useState<ReviewHorizon>('weekly');
  const [anchorIso, setAnchorIso] = useState(todayIso);
  const [domainFilter, setDomainFilter] = useState<PerformanceDomainFilter>('all');
  const [reflectOpen, setReflectOpen] = useState(false);

  const [dragTaskId, setDragTaskId] = useState<string | null>(null);
  const [hotZone, setHotZone] = useState<TriageTarget | null>(null);
  const [flickingOrb, setFlickingOrb] = useState<{
    taskId: string;
    homeX: number;
    homeY: number;
    stageX: number;
    stageY: number;
    startClientX: number;
    startClientY: number;
    moved: boolean;
  } | null>(null);
  const [triageBurst, setTriageBurst] = useState<{ id: string; x: number; y: number; tone: 'amber' | 'sage' | 'ivory' } | null>(null);

  const bounds = useMemo(
    () => getReviewPeriodBounds(horizon, anchorIso, prefs.weekStartsOn, todayIso),
    [horizon, anchorIso, prefs.weekStartsOn, todayIso],
  );
  const prevBounds = useMemo(
    () => getReviewPeriodBounds(horizon, bounds.previousAnchorIso, prefs.weekStartsOn, todayIso),
    [horizon, bounds.previousAnchorIso, prefs.weekStartsOn, todayIso],
  );
  const analytics = useMemo(
    () => aggregatePeriodAnalytics(data, bounds, prevBounds, enabledModules, todayIso),
    [data, bounds, prevBounds, enabledModules, todayIso],
  );

  const existingReview = useMemo(
    () =>
      (data.reviews ?? []).find((r) => r.periodKey === bounds.periodKey) ??
      buildDefaultReviewRecord(bounds, todayIso),
    [data.reviews, bounds, todayIso],
  );

  const [winsDraft, setWinsDraft] = useState(existingReview.wins.join('\n'));
  const [lessonsDraft, setLessonsDraft] = useState(existingReview.lessons.join('\n'));
  const [summaryDraft, setSummaryDraft] = useState(existingReview.reflectionSummary);

  const syncDraftsToPeriod = (nextBounds: typeof bounds) => {
    const match =
      (data.reviews ?? []).find((r) => r.periodKey === nextBounds.periodKey) ??
      buildDefaultReviewRecord(nextBounds, todayIso);
    setWinsDraft(match.wins.join('\n'));
    setLessonsDraft(match.lessons.join('\n'));
    setSummaryDraft(match.reflectionSummary);
  };

  const triageOrbs = useMemo(() => {
    const open = data.tasks.filter((t) => t.status !== 'done');
    const prioritized = open.filter((t) => !t.dueDate || t.dueDate <= bounds.endDate);
    return (prioritized.length > 0 ? prioritized : open).slice(0, 10);
  }, [data.tasks, bounds.endDate]);

  const triageTargets = useMemo(
    () =>
      triageOrbs.map((task, idx) => {
        const count = Math.max(1, triageOrbs.length);
        const angle = (idx / count) * Math.PI * 2 - Math.PI / 2;
        const rx = count === 1 ? 0 : 112 + (idx % 2) * 32;
        const ry = count === 1 ? 0 : 68 + (idx % 2) * 20;
        return {
          id: task.id,
          homeX: TRIAGE_CX + Math.cos(angle) * rx,
          homeY: TRIAGE_CY + Math.sin(angle) * ry,
          radius: 18,
          phase: idx * 1.1,
          driftAmp: 8,
        };
      }),
    [triageOrbs],
  );

  const triagePhysics = useNBodyPhysics(triageTargets, {
    width: TRIAGE_W,
    height: TRIAGE_H,
    springK: 0.032,
    damping: 0.87,
    repelStrength: 0.8,
    magnetStrength: 0.35,
    magnetRadius: 150,
  });

  const checklist = useMemo(
    () => getHorizonChecklist(horizon, enabledModules),
    [horizon, enabledModules],
  );

  const applyTriage = (taskId: string, zone: TriageTarget, clientX?: number, clientY?: number) => {
    if (zone === 'next_week') {
      const nextWeekIso = addDaysIso(todayIso, 7);
      if (onRescheduleTask) onRescheduleTask(taskId, nextWeekIso);
      else onUpdateTask?.(taskId, { dueDate: nextWeekIso });
    } else if (zone === 'priority') {
      onUpdateTask?.(taskId, { priority: 'now', dueDate: todayIso });
    } else if (zone === 'backlog') {
      onUpdateTask?.(taskId, { dueDate: '' });
    } else if (zone === 'archive') {
      if (onDeleteTask) onDeleteTask(taskId);
      else onToggleTask?.(taskId);
    }

    const bx = zone === 'archive' ? 68 : zone === 'next_week' ? TRIAGE_W - 68 : TRIAGE_CX;
    const by = zone === 'priority' ? 42 : TRIAGE_CY;
    const tone = zone === 'next_week' ? 'amber' : zone === 'priority' ? 'sage' : 'ivory';
    setTriageBurst({ id: `tb-${Date.now()}`, x: bx, y: by, tone });
    window.setTimeout(() => setTriageBurst(null), 650);

    if (typeof clientX === 'number' && typeof clientY === 'number') {
      dispatchCanvasRipple({
        x: clientX,
        y: clientY,
        tone,
        burst: true,
      });
    }
  };

  const handleSaveReflection = (e: React.FormEvent) => {
    e.preventDefault();
    const record: ReviewRecord = {
      ...existingReview,
      id: buildReviewId(bounds.horizon, bounds.periodKey),
      status: 'completed',
      wins: winsDraft
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
      lessons: lessonsDraft
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
      reflectionSummary: summaryDraft.trim(),
      updatedDate: todayIso,
    };
    onSaveReview(record, `${bounds.shortLabel} review saved`);
    if (onAddVault && summaryDraft.trim()) {
      onAddVault({
        id: makeSafeId('vault'),
        kind: 'journal',
        title: `${bounds.periodLabel} Reflection`,
        body: summaryDraft.trim(),
        topic: 'Review',
        areaId: 'personal_dev',
        favorite: false,
        status: 'active',
        createdDate: todayIso,
      });
    }
    setReflectOpen(false);
  };

  return (
    <div className="oryn-module oryn-module--reset relative w-full min-h-[calc(100vh-88px)] px-2 sm:px-6 pb-20 select-none">
      {/* Whisper Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 pt-1 mb-6">
        <div>
          <h1 className="text-[16px] font-medium tracking-[-0.015em] text-[var(--text-primary)]">
            Review Studio · {bounds.periodLabel}
          </h1>
          <p className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
            {analytics.current.tasksCompleted}/{analytics.current.tasksDue} tasks ·{' '}
            {analytics.current.habitCheckIns} habit check-ins · {triageOrbs.length} orbs awaiting triage
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 pr-36 sm:pr-44">
          <div className="oryn-dock-glass rounded-[6px] p-0.5 flex items-center">
            {HORIZONS.map((h) => (
              <button
                key={h.id}
                type="button"
                onClick={() => {
                  setHorizon(h.id);
                  const nb = getReviewPeriodBounds(h.id, anchorIso, prefs.weekStartsOn, todayIso);
                  syncDraftsToPeriod(nb);
                }}
                className={`h-7 px-2.5 rounded-[5px] text-[11px] transition-colors cursor-pointer ${
                  horizon === h.id
                    ? 'bg-[var(--accent-primary)]/20 text-[var(--accent-primary)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {h.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label="Previous period"
              onClick={() => {
                setAnchorIso(bounds.previousAnchorIso);
                syncDraftsToPeriod(prevBounds);
              }}
              className="oryn-dock-glass h-8 w-8 rounded-[6px] inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              aria-label="Next period"
              onClick={() => {
                setAnchorIso(bounds.nextAnchorIso);
                const nb = getReviewPeriodBounds(
                  horizon,
                  bounds.nextAnchorIso,
                  prefs.weekStartsOn,
                  todayIso,
                );
                syncDraftsToPeriod(nb);
              }}
              className="oryn-dock-glass h-8 w-8 rounded-[6px] inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {onOpenAssistant && (
            <button
              type="button"
              onClick={onOpenAssistant}
              className="oryn-dock-glass h-8 px-3 rounded-[6px] text-[11.5px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              <span>Reflect AI</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setReflectOpen((v) => !v)}
            className="oryn-dock-glass h-8 px-3 rounded-[6px] text-[11.5px] font-medium text-[var(--text-primary)] hover:border-[var(--accent-primary)]/50 cursor-pointer"
          >
            Reflection Sheet
          </button>
        </div>
      </header>

      {/* Main Split Open Spatial Canvas */}
      <div className="max-w-[1220px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-center pt-2">
        {/* Left: Morphing Execution Radar */}
        <div className="lg:col-span-6 flex flex-col items-center justify-center">
          <PerformanceStudio
            data={data}
            currencyCode={currencyCode}
            enabledModules={enabledModules}
            bounds={bounds}
            prevBounds={prevBounds}
            analytics={analytics}
            storageScope={storageScope}
            domainFilter={domainFilter}
            onChangeDomainFilter={setDomainFilter}
          />
        </div>

        {/* Right: Physics Flick-to-Triage Arena */}
        <div className="lg:col-span-6 space-y-4">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
              Physics Flick-to-Triage · Fling Left (Drop), Right (Next Wk), Up (Priority)
            </span>
            <span className="font-mono text-[11px] text-[var(--accent-primary)] tabular-nums">
              {triageOrbs.length} open
            </span>
          </div>

          {triageOrbs.length === 0 ? (
            <div className="min-h-[240px] flex flex-col items-center justify-center text-center">
              <Check className="h-6 w-6 text-[#6B9E7E] mb-2" />
              <p className="text-[13.5px] text-[var(--text-primary)] font-medium">
                Zero carry-over drag
              </p>
              <p className="text-[11.5px] text-[var(--text-muted)] mt-0.5">
                Every commitment in this horizon is routed or complete.
              </p>
            </div>
          ) : (
            <div
              ref={triageStageRef}
              onPointerMove={(e) => {
                const el = triageStageRef.current;
                if (!el) return;
                const rect = el.getBoundingClientRect();
                const sx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * TRIAGE_W;
                const sy = ((e.clientY - rect.top) / Math.max(1, rect.height)) * TRIAGE_H;
                triagePhysics.setCursor(sx, sy, true);
                if (!flickingOrb) return;
                triagePhysics.moveDrag(sx, sy);
                const moved =
                  flickingOrb.moved ||
                  Math.hypot(e.clientX - flickingOrb.startClientX, e.clientY - flickingOrb.startClientY) > 6;
                setFlickingOrb((prev) => (prev ? { ...prev, stageX: sx, stageY: sy, moved } : null));
              }}
              onPointerLeave={() => triagePhysics.clearCursor()}
              onPointerUp={(e) => {
                const release = triagePhysics.endDrag();
                if (flickingOrb && flickingOrb.moved) {
                  const dx = flickingOrb.stageX - TRIAGE_CX;
                  const dy = flickingOrb.stageY - TRIAGE_CY;
                  const vx = release?.vx ?? 0;
                  const vy = release?.vy ?? 0;
                  // Detect directional fling or edge drop
                  if (flickingOrb.stageY < 76 || (vy < -8 && Math.abs(vy) > Math.abs(vx))) {
                    applyTriage(flickingOrb.taskId, 'priority', e.clientX, e.clientY);
                  } else if (flickingOrb.stageX < 110 || (vx < -8 && dx < -40)) {
                    applyTriage(flickingOrb.taskId, 'archive', e.clientX, e.clientY);
                  } else if (flickingOrb.stageX > TRIAGE_W - 110 || (vx > 8 && dx > 40)) {
                    applyTriage(flickingOrb.taskId, 'next_week', e.clientX, e.clientY);
                  } else if (flickingOrb.stageY > TRIAGE_H - 64 || (vy > 8 && dy > 40)) {
                    applyTriage(flickingOrb.taskId, 'backlog', e.clientX, e.clientY);
                  }
                }
                setFlickingOrb(null);
              }}
              className="relative w-full aspect-[540/340] overflow-visible select-none touch-none"
            >
              {/* Directional Edge Glow Guides */}
              <svg
                viewBox={`0 0 ${TRIAGE_W} ${TRIAGE_H}`}
                className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
              >
                <text x={TRIAGE_CX} y={20} textAnchor="middle" fill="#6B9E7E" fontSize="9.5" fontFamily="monospace" opacity={0.85}>
                  ↑ FLICK UP · PRIORITY TODAY
                </text>
                <text x={18} y={TRIAGE_CY} textAnchor="start" fill="#D4726A" fontSize="9.5" fontFamily="monospace" opacity={0.8}>
                  ← DROP
                </text>
                <text x={TRIAGE_W - 18} y={TRIAGE_CY} textAnchor="end" fill="#C89B6E" fontSize="9.5" fontFamily="monospace" opacity={0.85}>
                  NEXT WEEK →
                </text>

                {flickingOrb?.moved && (
                  <ElasticTetherSvg
                    x1={flickingOrb.homeX}
                    y1={flickingOrb.homeY}
                    x2={flickingOrb.stageX}
                    y2={flickingOrb.stageY}
                    maxDist={220}
                  />
                )}

                {triageBurst && (
                  <SupernovaBurstSvg
                    key={triageBurst.id}
                    x={triageBurst.x}
                    y={triageBurst.y}
                    tone={triageBurst.tone}
                  />
                )}
              </svg>

              {triageOrbs.map((task) => {
                const phys = triagePhysics.stateMap.get(task.id);
                const isDragging = flickingOrb?.taskId === task.id && flickingOrb.moved;
                const nx = isDragging ? flickingOrb.stageX : (phys?.x ?? TRIAGE_CX);
                const ny = isDragging ? flickingOrb.stageY : (phys?.y ?? TRIAGE_CY);
                const accent =
                  task.domain === 'agency'
                    ? '#6B9E7E'
                    : task.domain === 'student'
                      ? '#6E85A3'
                      : '#C89B6E';

                return (
                  <div
                    key={task.id}
                    draggable
                    onDragStart={(e) => {
                      setDragTaskId(task.id);
                      e.dataTransfer.setData('text/plain', task.id);
                    }}
                    onDragEnd={() => {
                      setDragTaskId(null);
                      setHotZone(null);
                    }}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      const el = triageStageRef.current;
                      if (!el) return;
                      const rect = el.getBoundingClientRect();
                      const sx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * TRIAGE_W;
                      const sy = ((e.clientY - rect.top) / Math.max(1, rect.height)) * TRIAGE_H;
                      triagePhysics.startDrag(task.id, sx, sy);
                      setFlickingOrb({
                        taskId: task.id,
                        homeX: phys?.x ?? sx,
                        homeY: phys?.y ?? sy,
                        stageX: sx,
                        stageY: sy,
                        startClientX: e.clientX,
                        startClientY: e.clientY,
                        moved: false,
                      });
                    }}
                    style={{
                      left: `${(nx / TRIAGE_W) * 100}%`,
                      top: `${(ny / TRIAGE_H) * 100}%`,
                      transform: 'translate(-50%, -50%)',
                      borderColor: `${accent}88`,
                      boxShadow: `0 0 18px ${accent}33`,
                    }}
                    className={`oryn-dock-glass absolute rounded-full px-3 py-1.5 flex items-center gap-2 ${
                      isDragging ? 'z-30 cursor-grabbing scale-110' : 'z-20 cursor-grab'
                    }`}
                  >
                    <span className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: accent }} />
                    <span className="text-[11.5px] text-[var(--text-primary)] max-w-[140px] truncate">
                      {task.title}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {/* Three Kinetic Triage Drop/Click Wells */}
          <div className="grid grid-cols-4 gap-2.5 pt-1">
            {(
              [
                {
                  id: 'archive' as const,
                  label: 'Drop',
                  hint: '← Left',
                  icon: Trash2,
                  color: '#D4726A',
                },
                {
                  id: 'priority' as const,
                  label: 'Priority',
                  hint: '↑ Up',
                  icon: ArrowUp,
                  color: '#6B9E7E',
                },
                {
                  id: 'backlog' as const,
                  label: 'Backlog',
                  hint: 'Clear date',
                  icon: Archive,
                  color: '#6E85A3',
                },
                {
                  id: 'next_week' as const,
                  label: 'Next Week',
                  hint: 'Right →',
                  icon: CalendarClock,
                  color: '#C89B6E',
                },
              ] as const
            ).map((zone) => {
              const Icon = zone.icon;
              const isHot = hotZone === zone.id;
              const firstOpenId = triageOrbs[0]?.id;
              return (
                <button
                  key={zone.id}
                  type="button"
                  onClick={(e) => {
                    if (firstOpenId) applyTriage(firstOpenId, zone.id, e.clientX, e.clientY);
                  }}
                  onDragOver={(e) => {
                    if (!dragTaskId) return;
                    e.preventDefault();
                    setHotZone(zone.id);
                  }}
                  onDragLeave={() => setHotZone((cur) => (cur === zone.id ? null : cur))}
                  onDrop={(e) => {
                    e.preventDefault();
                    const id = dragTaskId || e.dataTransfer.getData('text/plain');
                    if (id) applyTriage(id, zone.id, e.clientX, e.clientY);
                    setDragTaskId(null);
                    setHotZone(null);
                  }}
                  style={{
                    borderColor: isHot ? zone.color : undefined,
                    boxShadow: isHot ? `0 0 26px ${zone.color}44` : undefined,
                  }}
                  className={`oryn-dock-glass rounded-[10px] py-3.5 px-2 flex flex-col items-center justify-center text-center transition-all cursor-pointer ${
                    isHot ? 'scale-[1.03]' : ''
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 mb-1" style={{ color: zone.color }} />
                  <span className="text-[11.5px] font-medium text-[var(--text-primary)]">
                    {zone.label}
                  </span>
                  <span className="font-mono text-[9.5px] text-[var(--text-muted)]">
                    {zone.hint}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Floating Glass Reflection Sheet Drawer */}
      <FloatingHudDrawer
        open={reflectOpen}
        eyebrow={`${bounds.horizon} reflection`}
        title={bounds.periodLabel}
        onClose={() => setReflectOpen(false)}
        ariaLabel="Reflection Sheet"
      >
        <div className="space-y-2">
          <span className="block font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
            Reset Protocol
          </span>
          {checklist.map((step) => {
            const done = data.weeklyResetDoneIds.includes(step.id);
            return (
              <button
                key={step.id}
                type="button"
                onClick={() => onToggleResetStep(step.id)}
                className="w-full flex items-center gap-2 rounded-[6px] px-2 py-1.5 text-left text-[12px] hover:bg-white/[0.04] cursor-pointer"
              >
                <span
                  className={`h-3.5 w-3.5 rounded-full border flex items-center justify-center shrink-0 ${
                    done
                      ? 'border-[#6B9E7E] bg-[#6B9E7E] text-[#11100E]'
                      : 'border-[var(--border-strong)]'
                  }`}
                >
                  {done && <Check className="h-2.5 w-2.5" />}
                </span>
                <span className={done ? 'line-through text-[var(--text-muted)]' : 'text-[var(--text-primary)]'}>
                  {step.title}
                </span>
              </button>
            );
          })}
        </div>

        <form onSubmit={handleSaveReflection} className="space-y-3 pt-2 border-t border-[var(--border-subtle)]">
          <div>
            <label className="block font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)] mb-1">
              Wins & Proof
            </label>
            <textarea
              rows={2}
              value={winsDraft}
              onChange={(e) => setWinsDraft(e.target.value)}
              placeholder="One win per line..."
              className="ui-input w-full p-2 text-[12px] resize-none"
            />
          </div>

          <div>
            <label className="block font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)] mb-1">
              Key Lessons
            </label>
            <textarea
              rows={2}
              value={lessonsDraft}
              onChange={(e) => setLessonsDraft(e.target.value)}
              placeholder="Insights worth carrying forward..."
              className="ui-input w-full p-2 text-[12px] resize-none"
            />
          </div>

          <div>
            <label className="block font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)] mb-1">
              Synthesis Note
            </label>
            <textarea
              rows={3}
              value={summaryDraft}
              onChange={(e) => setSummaryDraft(e.target.value)}
              placeholder="Concise operational synthesis..."
              className="ui-input w-full p-2 text-[12px] resize-none"
            />
          </div>

          <button
            type="submit"
            className="w-full h-8 rounded-[5px] bg-[var(--accent-primary)] text-[#11100E] text-[12px] font-semibold cursor-pointer"
          >
            Save {bounds.horizon} Review
          </button>
        </form>
      </FloatingHudDrawer>
    </div>
  );
};
