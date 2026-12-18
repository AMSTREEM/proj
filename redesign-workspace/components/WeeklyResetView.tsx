'use client';

import React, { useMemo, useState } from 'react';
import {
  Archive,
  ArrowLeft,
  ArrowRight,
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
import { FloatingHudDrawer } from './SpatialPhysicsEngine';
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

type TriageTarget = 'next_week' | 'backlog' | 'archive';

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

  const [horizon, setHorizon] = useState<ReviewHorizon>('weekly');
  const [anchorIso, setAnchorIso] = useState(todayIso);
  const [domainFilter, setDomainFilter] = useState<PerformanceDomainFilter>('all');
  const [reflectOpen, setReflectOpen] = useState(false);

  const [dragTaskId, setDragTaskId] = useState<string | null>(null);
  const [hotZone, setHotZone] = useState<TriageTarget | null>(null);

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
    return (prioritized.length > 0 ? prioritized : open).slice(0, 12);
  }, [data.tasks, bounds.endDate]);

  const checklist = useMemo(
    () => getHorizonChecklist(horizon, enabledModules),
    [horizon, enabledModules],
  );

  const applyTriage = (taskId: string, zone: TriageTarget, clientX?: number, clientY?: number) => {
    if (zone === 'next_week') {
      const nextWeekIso = addDaysIso(todayIso, 7);
      if (onRescheduleTask) onRescheduleTask(taskId, nextWeekIso);
      else onUpdateTask?.(taskId, { dueDate: nextWeekIso });
    } else if (zone === 'backlog') {
      onUpdateTask?.(taskId, { dueDate: '' });
    } else if (zone === 'archive') {
      if (onDeleteTask) onDeleteTask(taskId);
      else onToggleTask?.(taskId);
    }

    if (typeof clientX === 'number' && typeof clientY === 'number') {
      dispatchCanvasRipple({
        x: clientX,
        y: clientY,
        tone: zone === 'next_week' ? 'amber' : zone === 'backlog' ? 'ivory' : 'sage',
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

        {/* Right: Gravity Triage Stream */}
        <div className="lg:col-span-6 space-y-6">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
              Gravity Triage Stream · Drag orb to route
            </span>
            <span className="font-mono text-[11px] text-[var(--accent-primary)] tabular-nums">
              {triageOrbs.length} open
            </span>
          </div>

          {/* Floating Unfinished Task Orbs */}
          {triageOrbs.length === 0 ? (
            <div className="min-h-[180px] flex flex-col items-center justify-center text-center">
              <Check className="h-6 w-6 text-[#6B9E7E] mb-2" />
              <p className="text-[13.5px] text-[var(--text-primary)] font-medium">
                Zero carry-over drag
              </p>
              <p className="text-[11.5px] text-[var(--text-muted)] mt-0.5">
                Every commitment in this horizon is routed or complete.
              </p>
            </div>
          ) : (
            <div className="flex flex-wrap gap-3 min-h-[160px] items-center">
              {triageOrbs.map((task) => (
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
                  className="group oryn-dock-glass rounded-full px-3.5 py-2 flex items-center gap-2.5 cursor-grab active:cursor-grabbing hover:-translate-y-0.5 transition-transform"
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0"
                    style={{
                      backgroundColor:
                        task.domain === 'agency'
                          ? '#6B9E7E'
                          : task.domain === 'student'
                            ? '#6E85A3'
                            : '#C89B6E',
                    }}
                  />
                  <span className="text-[12.5px] text-[var(--text-primary)] max-w-[190px] truncate">
                    {task.title}
                  </span>
                  <div className="flex items-center gap-1 opacity-70 group-hover:opacity-100">
                    <button
                      type="button"
                      title="Flick to Next Week"
                      aria-label={`Move ${task.title} to next week`}
                      onClick={(e) => applyTriage(task.id, 'next_week', e.clientX, e.clientY)}
                      className="h-5 w-5 rounded-full hover:bg-white/10 inline-flex items-center justify-center text-[var(--accent-primary)] cursor-pointer"
                    >
                      <CalendarClock className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      title="Drop to Backlog"
                      aria-label={`Move ${task.title} to backlog`}
                      onClick={(e) => applyTriage(task.id, 'backlog', e.clientX, e.clientY)}
                      className="h-5 w-5 rounded-full hover:bg-white/10 inline-flex items-center justify-center text-[var(--text-muted)] cursor-pointer"
                    >
                      <Inbox className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      title="Archive Task"
                      aria-label={`Archive ${task.title}`}
                      onClick={(e) => applyTriage(task.id, 'archive', e.clientX, e.clientY)}
                      className="h-5 w-5 rounded-full hover:bg-white/10 inline-flex items-center justify-center text-[var(--semantic-danger)] cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Three Kinetic Triage Wells */}
          <div className="grid grid-cols-3 gap-3 pt-2">
            {(
              [
                {
                  id: 'next_week' as const,
                  label: 'Next Week',
                  hint: '+7 days',
                  icon: CalendarClock,
                  color: '#C89B6E',
                },
                {
                  id: 'backlog' as const,
                  label: 'Backlog',
                  hint: 'Clear date',
                  icon: Inbox,
                  color: '#6E85A3',
                },
                {
                  id: 'archive' as const,
                  label: 'Archive',
                  hint: 'Release',
                  icon: Archive,
                  color: '#6B9E7E',
                },
              ] as const
            ).map((zone) => {
              const Icon = zone.icon;
              const isHot = hotZone === zone.id;
              return (
                <div
                  key={zone.id}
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
                  className={`oryn-dock-glass rounded-[10px] py-5 px-3 flex flex-col items-center justify-center text-center transition-all ${
                    isHot ? 'scale-[1.03]' : ''
                  }`}
                >
                  <Icon className="h-4 w-4 mb-1.5" style={{ color: zone.color }} />
                  <span className="text-[12px] font-medium text-[var(--text-primary)]">
                    {zone.label}
                  </span>
                  <span className="font-mono text-[10px] text-[var(--text-muted)]">
                    {zone.hint}
                  </span>
                </div>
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
