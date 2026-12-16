import React, { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight, Check, Plus, X } from 'lucide-react';
import {
  DomainType,
  OptionalModuleId,
  TaskItem,
  WorkspaceData,
  WorkspaceView,
} from '../types/os';
import { getWeekDaysIso, isModuleEnabled, makeSafeId, toLocalIsoDate } from '../utils/osLogic';
import {
  buildWeeklyPlannerItems,
  formatWeekRangeLabel,
  PlannerItem,
  PlannerOverrides,
  PlannerPeriod,
  readPlannerOverrides,
  shiftWeekAnchor,
  summarizeWeekLoad,
  writePlannerOverrides,
} from '../utils/weeklyPlanner';
import { LivePulseDot } from './MotionPrimitives';

interface CommandCenterSchedulePanelProps {
  data: WorkspaceData;
  enabledModules: OptionalModuleId[];
  storageScope?: string | null;
  timeFormat?: '12h' | '24h';
  weekStartsOn?: 'mon' | 'sun';
  selectedDate?: string;
  onSelectDate?: (iso: string) => void;
  onNavigate?: (view: WorkspaceView) => void;
  onToggleTask: (taskId: string) => void;
  onRescheduleTask: (taskId: string, nextDueDate: string) => void;
  onAddTask: (task: TaskItem) => void;
}

const AREA_BY_DOMAIN: Record<DomainType, string> = {
  life: 'personal_dev',
  student: 'studies',
  agency: 'business_agency',
};

const PERIOD_SORT_ORDER: Record<PlannerPeriod, number> = {
  'all-day': 0,
  morning: 1,
  afternoon: 2,
  evening: 3,
};

function itemCategoryLabel(item: PlannerItem): string {
  switch (item.scheduleCategory) {
    case 'event':
      return item.kind === 'exam' ? 'EXAM' : item.kind === 'project' ? 'MILESTONE' : 'EVENT';
    case 'appointment':
      return item.kind === 'gym' ? 'TRAINING' : 'APPT';
    case 'focus':
      return 'FOCUS';
    default:
      return 'TASK';
  }
}

function formatItemTime(item: PlannerItem, timeFormat: '12h' | '24h'): string {
  if (item.period === 'all-day') return 'ALL DAY';
  if (typeof item.startMinutes !== 'number') {
    const periodLabel =
      item.period === 'morning'
        ? 'AM'
        : item.period === 'afternoon'
          ? 'PM'
          : 'EVE';
    return item.durationMin > 0 ? `${periodLabel} · ${item.durationMin}m` : periodLabel;
  }
  const formatClock = (minutes: number) => {
    const hour = Math.floor(minutes / 60);
    const minute = minutes % 60;
    if (timeFormat === '24h') {
      return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
    }
    const suffix = hour >= 12 ? 'PM' : 'AM';
    const displayHour = hour % 12 || 12;
    return `${displayHour}:${String(minute).padStart(2, '0')} ${suffix}`;
  };
  return item.durationMin > 0
    ? `${formatClock(item.startMinutes)} · ${item.durationMin}m`
    : formatClock(item.startMinutes);
}

export const CommandCenterSchedulePanel: React.FC<CommandCenterSchedulePanelProps> = ({
  data,
  enabledModules,
  storageScope = null,
  timeFormat = '12h',
  weekStartsOn = 'mon',
  selectedDate,
  onSelectDate,
  onNavigate,
  onToggleTask,
  onRescheduleTask,
  onAddTask,
}) => {
  const todayIso = useMemo(() => toLocalIsoDate(), []);
  const [weekAnchor, setWeekAnchor] = useState(todayIso);
  const [composerDate, setComposerDate] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftDomain, setDraftDomain] = useState<DomainType>('life');
  const [draggedItemId, setDraggedItemId] = useState<string | null>(null);
  const [dragOverDateIso, setDragOverDateIso] = useState<string | null>(null);
  const [overridesState, setOverridesState] = useState(() => ({
    scope: storageScope,
    value: readPlannerOverrides(storageScope),
  }));

  const overrides = useMemo(
    () =>
      overridesState.scope === storageScope
        ? overridesState.value
        : readPlannerOverrides(storageScope),
    [overridesState, storageScope],
  );

  const commitOverrides = (updater: (previous: PlannerOverrides) => PlannerOverrides) => {
    const base =
      overridesState.scope === storageScope
        ? overridesState.value
        : readPlannerOverrides(storageScope);
    const next = updater(base);
    writePlannerOverrides(storageScope, next);
    setOverridesState({ scope: storageScope, value: next });
  };

  const academicsEnabled = isModuleEnabled(enabledModules, 'academics');
  const agencyEnabled = isModuleEnabled(enabledModules, 'agency');

  const weekDays = useMemo(
    () => getWeekDaysIso(weekAnchor, weekStartsOn),
    [weekAnchor, weekStartsOn],
  );
  const items = useMemo(
    () => buildWeeklyPlannerItems({ data, weekDays, enabledModules, overrides }),
    [data, weekDays, enabledModules, overrides],
  );
  const summaries = useMemo(() => summarizeWeekLoad(weekDays, items), [weekDays, items]);
  const rangeLabel = useMemo(() => formatWeekRangeLabel(weekDays), [weekDays]);

  const activeGoals = useMemo(
    () =>
      data.projects
        .filter((project) => {
          if (project.status === 'completed') return false;
          if (project.domain === 'student' && !academicsEnabled) return false;
          if (project.domain === 'agency' && !agencyEnabled) return false;
          return true;
        })
        .slice()
        .sort((a, b) => (a.dueDate || '9999-99-99').localeCompare(b.dueDate || '9999-99-99'))
        .slice(0, 3),
    [data.projects, academicsEnabled, agencyEnabled],
  );

  const totalDone = items.filter((item) => item.completed).length;
  const totalOpen = items.length - totalDone;
  const committedHours =
    Math.round((items.reduce((sum, item) => sum + Math.max(0, item.durationMin), 0) / 60) * 10) / 10;

  const itemById = useMemo(() => new Map(items.map((item) => [item.id, item] as const)), [items]);

  const effectiveDraftDomain: DomainType =
    draftDomain === 'student' && !academicsEnabled
      ? 'life'
      : draftDomain === 'agency' && !agencyEnabled
        ? 'life'
        : draftDomain;

  const addTaskForDay = (date: string) => {
    const title = draftTitle.trim();
    if (!title) return;
    onAddTask({
      id: makeSafeId('task'),
      title,
      domain: effectiveDraftDomain,
      status: 'todo',
      priority: 'normal',
      dueDate: date,
      areaId: AREA_BY_DOMAIN[effectiveDraftDomain],
      isExam: false,
    });
    setDraftTitle('');
    setComposerDate(null);
  };

  // Dropping on another day preserves the item's existing time/period.
  const rescheduleItem = (item: PlannerItem, date: string) => {
    if (!item.canReschedule) return;
    if ((item.kind === 'task' || item.kind === 'exam') && item.sourceId && item.date !== date) {
      onRescheduleTask(item.sourceId, date);
    }

    if (item.kind === 'focus' && item.sourceId) {
      commitOverrides((previous) => ({
        ...previous,
        focusBlocks: previous.focusBlocks.map((block) =>
          block.id === item.sourceId ? { ...block, date } : block,
        ),
      }));
      return;
    }

    commitOverrides((previous) => ({
      ...previous,
      slots: {
        ...previous.slots,
        [item.id]: {
          ...previous.slots[item.id],
          period: item.period,
          startMinutes: item.startMinutes,
          durationMin: item.durationMin,
        },
      },
    }));
  };

  const handleDrop = (event: React.DragEvent<HTMLElement>, date: string) => {
    event.preventDefault();
    const id = event.dataTransfer.getData('text/plain') || draggedItemId;
    const item = id ? itemById.get(id) : undefined;
    if (item) rescheduleItem(item, date);
    setDraggedItemId(null);
    setDragOverDateIso(null);
  };

  const handleToggle = (item: PlannerItem) => {
    if ((item.kind === 'task' || item.kind === 'exam') && item.sourceId) {
      onToggleTask(item.sourceId);
      return;
    }
    if (item.kind === 'focus' && item.sourceId) {
      commitOverrides((previous) => ({
        ...previous,
        focusBlocks: previous.focusBlocks.map((block) =>
          block.id === item.sourceId ? { ...block, done: !block.done } : block,
        ),
      }));
    }
  };

  return (
    <section className="w-full min-w-0 space-y-4" aria-label="Weekly schedule">
      {/* TOP CONTROL BAR */}
      <header className="oryn-surface rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-3.5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between lg:gap-6">
          {/* Week Switcher + Date Range + Drag Hint */}
          <div className="flex flex-wrap items-center gap-3.5 min-w-0">
            <div className="inline-flex items-center rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-sunken)] p-0.5 shrink-0">
              <button
                type="button"
                aria-label="Previous week"
                onClick={() => setWeekAnchor((date) => shiftWeekAnchor(date, -1))}
                className="grid h-7 w-7 place-items-center rounded-[3px] text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <ArrowLeft size={13} />
              </button>
              <button
                type="button"
                onClick={() => setWeekAnchor(todayIso)}
                className="h-7 rounded-[3px] px-2.5 font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer whitespace-nowrap"
              >
                Today
              </button>
              <button
                type="button"
                aria-label="Next week"
                onClick={() => setWeekAnchor((date) => shiftWeekAnchor(date, 1))}
                className="grid h-7 w-7 place-items-center rounded-[3px] text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <ArrowRight size={13} />
              </button>
            </div>

            <div className="min-w-0">
              <p
                data-num=""
                className="truncate font-mono text-[13.5px] font-semibold tracking-[-0.02em] tabular-nums text-[var(--text-primary)]"
              >
                {rangeLabel}
              </p>
              <p className="text-[11px] text-[var(--text-muted)]">
                Drag tasks or focus blocks across days to reschedule
              </p>
            </div>
          </div>

          {/* Compact Active Goal / Milestone Context Links */}
          <div className="flex flex-1 min-w-0 items-center gap-3 overflow-x-auto">
            <span className="font-mono text-[9.5px] font-medium uppercase tracking-[0.08em] text-[var(--text-faint)] shrink-0">
              Goals
            </span>
            {activeGoals.length > 0 ? (
              <div className="flex items-center gap-3 min-w-0">
                {activeGoals.map((goal, idx) => (
                  <React.Fragment key={goal.id}>
                    {idx > 0 && (
                      <span className="text-[var(--text-faint)] shrink-0" aria-hidden="true">
                        ·
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => onNavigate?.('projects')}
                      className="inline-flex min-w-0 max-w-[190px] items-center gap-1.5 rounded-[4px] px-1.5 py-0.5 text-[11.5px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer shrink-0"
                      title={`${goal.title}${goal.dueDate ? ` · Due ${goal.dueDate}` : ''}`}
                    >
                      <span className="truncate font-medium">{goal.title}</span>
                      {goal.dueDate && (
                        <span className="font-mono text-[10px] tabular-nums text-[var(--text-faint)] shrink-0">
                          {goal.dueDate.slice(5)}
                        </span>
                      )}
                    </button>
                  </React.Fragment>
                ))}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate?.('projects')}
                className="inline-flex items-center gap-1 text-[11.5px] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <span>Open Projects &amp; Goals</span>
                <ArrowUpRight className="h-3 w-3" />
              </button>
            )}
          </div>

          {/* Aggregate Open · Done & Planned Strip */}
          <div className="flex items-center gap-6 shrink-0">
            <div>
              <span className="block font-mono text-[9.5px] uppercase tracking-[0.12em] text-[var(--text-muted)] whitespace-nowrap">
                Open · Done
              </span>
              <span
                data-num=""
                className="mt-1 block font-mono text-[15px] font-semibold leading-none tabular-nums text-[var(--text-primary)] whitespace-nowrap"
              >
                {totalOpen} <span className="text-[var(--text-faint)]">·</span> {totalDone}
              </span>
            </div>
            <div>
              <span className="block font-mono text-[9.5px] uppercase tracking-[0.12em] text-[var(--text-muted)] whitespace-nowrap">
                Planned
              </span>
              <span
                data-num=""
                className="mt-1 block font-mono text-[15px] font-semibold leading-none tabular-nums text-[var(--text-primary)] whitespace-nowrap"
              >
                {committedHours}h
              </span>
            </div>
          </div>
        </div>
      </header>

      {/* 7-LANE AIRY TONAL SCHEDULE */}
      <div className="overflow-x-auto overscroll-x-contain pb-1">
        <div className="grid min-w-[1060px] grid-cols-7 gap-2.5">
          {weekDays.map((day) => {
            const dayItems = items
              .filter((item) => item.date === day.iso)
              .slice()
              .sort((a, b) => {
                if (a.period !== b.period) {
                  return PERIOD_SORT_ORDER[a.period] - PERIOD_SORT_ORDER[b.period];
                }
                if (a.startMinutes !== undefined && b.startMinutes !== undefined) {
                  return a.startMinutes - b.startMinutes;
                }
                if (a.startMinutes !== undefined) return -1;
                if (b.startMinutes !== undefined) return 1;
                if (a.completed !== b.completed) return a.completed ? 1 : -1;
                return a.title.localeCompare(b.title);
              });

            const summary = summaries.find((entry) => entry.iso === day.iso);
            const isToday = day.iso === todayIso;
            const isSelected = selectedDate === day.iso;
            const isDragTarget = dragOverDateIso === day.iso && Boolean(draggedItemId);
            const dayOpen = dayItems.filter((item) => !item.completed).length;
            const dayDone = dayItems.length - dayOpen;
            const completionPct =
              dayItems.length > 0 ? Math.round((dayDone / dayItems.length) * 100) : 0;
            const hoursForDay = summary?.committedMinutes
              ? Math.round((summary.committedMinutes / 60) * 10) / 10
              : 0;

            return (
              <article
                key={day.iso}
                onDragOver={(event) => {
                  event.preventDefault();
                  if (draggedItemId && dragOverDateIso !== day.iso) {
                    setDragOverDateIso(day.iso);
                  }
                }}
                onDragLeave={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget as Node)) {
                    setDragOverDateIso((prev) => (prev === day.iso ? null : prev));
                  }
                }}
                onDrop={(event) => handleDrop(event, day.iso)}
                className={`group/day flex min-h-[min(56vh,540px)] min-w-0 flex-col rounded-[6px] border transition-colors ${
                  isDragTarget
                    ? 'border-[var(--accent-primary)]/50 bg-[var(--bg-active)]'
                    : isToday
                      ? 'oryn-surface border-[var(--border-default)] border-t-2 border-t-[var(--accent-primary)] bg-[var(--bg-surface)]'
                      : isSelected
                        ? 'border-[var(--border-default)] bg-[var(--bg-surface)]/95'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]/75 hover:bg-[var(--bg-surface)]'
                }`}
              >
                {/* DAY HEADER */}
                <button
                  type="button"
                  onClick={() => onSelectDate?.(day.iso)}
                  className={`w-full text-left flex flex-col justify-between rounded-t-[6px] px-3.5 pt-3.5 pb-3 transition-colors ${
                    onSelectDate ? 'cursor-pointer hover:bg-[var(--bg-hover)]/40' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span
                        className={`block font-mono text-[10px] font-semibold tracking-[0.08em] ${
                          isToday ? 'text-[var(--accent-primary)]' : 'text-[var(--text-faint)]'
                        }`}
                      >
                        {day.label.toUpperCase()}
                      </span>
                      <span
                        data-num=""
                        className={`mt-1 block font-mono text-[22px] font-semibold leading-none tracking-[-0.04em] tabular-nums ${
                          isToday ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        {day.dayNum}
                      </span>
                    </div>

                    <div className="pt-0.5 shrink-0">
                      {isToday ? (
                        <span className="inline-flex items-center gap-1.5 rounded-[4px] border border-[var(--accent-primary)]/35 bg-[var(--accent-primary-soft)] px-1.5 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--accent-primary)]">
                          <LivePulseDot size="xs" />
                          <span>Today</span>
                        </span>
                      ) : hoursForDay > 0 ? (
                        <span className="font-mono text-[10px] tabular-nums text-[var(--text-faint)]">
                          {hoursForDay}h
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <div className="mt-3">
                    <div className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-[0.06em] tabular-nums text-[var(--text-muted)]">
                      <span>
                        {dayOpen} open · {dayDone} done
                      </span>
                      {dayItems.length > 0 && (
                        <span className="text-[var(--text-faint)]">{completionPct}%</span>
                      )}
                    </div>
                    <div className="mt-2 h-[2px] w-full overflow-hidden rounded-full bg-[var(--bg-sunken)]">
                      {dayDone > 0 && (
                        <div
                          className={`h-full rounded-full transition-all ${
                            isToday ? 'bg-[var(--accent-primary)]' : 'bg-[var(--semantic-success)]'
                          }`}
                          style={{ width: `${completionPct}%` }}
                        />
                      )}
                    </div>
                  </div>
                </button>

                {/* FLOATING DAY LANE ITEMS */}
                <div className="flex-1 px-2.5 py-2 space-y-2">
                  {dayItems.length > 0 ? (
                    dayItems.map((item) => {
                      const isEventOrAppt =
                        item.scheduleCategory === 'event' ||
                        item.scheduleCategory === 'appointment';
                      const isFocus = item.scheduleCategory === 'focus';
                      const catLabel = itemCategoryLabel(item);
                      const timeText = formatItemTime(item, timeFormat);

                      if (isFocus) {
                        return (
                          <div
                            key={item.id}
                            draggable={item.canReschedule}
                            onDragStart={
                              item.canReschedule
                                ? (event) => {
                                    setDraggedItemId(item.id);
                                    event.dataTransfer.setData('text/plain', item.id);
                                  }
                                : undefined
                            }
                            onDragEnd={() => {
                              setDraggedItemId(null);
                              setDragOverDateIso(null);
                            }}
                            className={`group/item relative rounded-[4px] border-y border-r border-[var(--border-subtle)] border-l-2 border-l-[var(--accent-primary)] bg-[var(--accent-primary-soft)] px-3 py-2.5 transition-all hover:bg-[var(--accent-primary)]/[0.15] ${
                              item.canReschedule ? 'cursor-grab active:cursor-grabbing' : ''
                            } ${item.completed ? 'opacity-50' : ''} ${
                              draggedItemId === item.id ? 'opacity-30' : ''
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="font-mono text-[9px] font-semibold uppercase tracking-[0.08em] text-[var(--accent-primary)]">
                                {catLabel}
                              </span>
                              {item.canToggle && (
                                <button
                                  type="button"
                                  role="checkbox"
                                  aria-checked={item.completed}
                                  aria-label={
                                    item.completed
                                      ? `Mark ${item.title} incomplete`
                                      : `Mark ${item.title} complete`
                                  }
                                  onClick={() => handleToggle(item)}
                                  className={`grid h-4 w-4 shrink-0 place-items-center rounded-[3px] border transition-colors cursor-pointer ${
                                    item.completed
                                      ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--text-on-accent)]'
                                      : 'border-[var(--border-strong)] text-transparent hover:border-[var(--accent-primary)]'
                                  }`}
                                >
                                  <Check size={10} strokeWidth={2.5} />
                                </button>
                              )}
                            </div>
                            <p
                              className={`mt-1 break-words text-[12px] font-medium leading-snug text-[var(--text-primary)] ${
                                item.completed ? 'line-through text-[var(--text-muted)]' : ''
                              }`}
                            >
                              {item.title}
                            </p>
                            <p className="mt-1 font-mono text-[9.5px] uppercase tracking-[0.06em] tabular-nums text-[var(--text-muted)]">
                              {timeText}
                            </p>
                          </div>
                        );
                      }

                      if (isEventOrAppt) {
                        const eventSurfaceCls =
                          item.scheduleCategory === 'appointment'
                            ? 'border-l-[var(--entity-agency)] bg-[var(--entity-agency-soft)] hover:bg-[var(--entity-agency)]/[0.15]'
                            : item.kind === 'exam'
                              ? 'border-l-[var(--chart-expense)] bg-[var(--semantic-danger-soft)] hover:bg-[var(--semantic-danger)]/[0.16]'
                              : 'border-l-[var(--entity-student)] bg-[var(--entity-student-soft)] hover:bg-[var(--entity-student)]/[0.16]';
                        const eventLabelCls =
                          item.scheduleCategory === 'appointment'
                            ? 'text-[var(--entity-agency)]'
                            : item.kind === 'exam'
                              ? 'text-[var(--chart-expense)]'
                              : 'text-[var(--entity-student)]';

                        return (
                          <div
                            key={item.id}
                            draggable={item.canReschedule}
                            onDragStart={
                              item.canReschedule
                                ? (event) => {
                                    setDraggedItemId(item.id);
                                    event.dataTransfer.setData('text/plain', item.id);
                                  }
                                : undefined
                            }
                            onDragEnd={() => {
                              setDraggedItemId(null);
                              setDragOverDateIso(null);
                            }}
                            className={`group/item rounded-[4px] border-y border-r border-[var(--border-subtle)] border-l-2 px-3 py-2.5 transition-all ${eventSurfaceCls} ${
                              item.canReschedule ? 'cursor-grab active:cursor-grabbing' : ''
                            } ${item.completed ? 'opacity-50' : ''} ${
                              draggedItemId === item.id ? 'opacity-30' : ''
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1.5">
                              <span
                                className={`font-mono text-[9px] font-semibold uppercase tracking-[0.08em] ${eventLabelCls}`}
                              >
                                {catLabel}
                              </span>
                              {item.canToggle && (
                                <button
                                  type="button"
                                  role="checkbox"
                                  aria-checked={item.completed}
                                  aria-label={
                                    item.completed
                                      ? `Mark ${item.title} incomplete`
                                      : `Mark ${item.title} complete`
                                  }
                                  onClick={() => handleToggle(item)}
                                  className={`grid h-4 w-4 shrink-0 place-items-center rounded-[3px] border transition-colors cursor-pointer ${
                                    item.completed
                                      ? 'border-[var(--semantic-success)] bg-[var(--semantic-success)] text-[var(--text-on-accent)]'
                                      : 'border-[var(--border-strong)] text-transparent hover:border-[var(--text-primary)]'
                                  }`}
                                >
                                  <Check size={10} strokeWidth={2.5} />
                                </button>
                              )}
                            </div>
                            <p
                              className={`mt-1 break-words text-[12px] font-medium leading-snug text-[var(--text-primary)] ${
                                item.completed ? 'line-through text-[var(--text-muted)]' : ''
                              }`}
                            >
                              {item.title}
                            </p>
                            <p className="mt-1 flex flex-wrap items-center gap-1 font-mono text-[9.5px] tabular-nums text-[var(--text-muted)]">
                              <span className="uppercase">{timeText}</span>
                              <span aria-hidden="true">·</span>
                              <span className="truncate">{item.subtitle}</span>
                            </p>
                          </div>
                        );
                      }

                      // Floating Task Block
                      return (
                        <div
                          key={item.id}
                          draggable={item.canReschedule}
                          onDragStart={
                            item.canReschedule
                              ? (event) => {
                                  setDraggedItemId(item.id);
                                  event.dataTransfer.setData('text/plain', item.id);
                                }
                              : undefined
                          }
                          onDragEnd={() => {
                            setDraggedItemId(null);
                            setDragOverDateIso(null);
                          }}
                          className={`group/item flex items-start gap-2 rounded-[4px] border-y border-r border-[var(--border-subtle)] border-l-2 px-2.5 py-2.5 transition-colors ${
                            item.completed
                              ? 'border-l-[var(--semantic-success)]/50 bg-[var(--semantic-success-soft)] opacity-55'
                              : 'border-l-[var(--border-strong)] bg-[var(--bg-floating)]/65 hover:bg-[var(--bg-floating)]'
                          } ${item.canReschedule ? 'cursor-grab active:cursor-grabbing' : ''} ${
                            draggedItemId === item.id ? 'opacity-30' : ''
                          }`}
                        >
                          {item.canToggle ? (
                            <button
                              type="button"
                              role="checkbox"
                              aria-checked={item.completed}
                              aria-label={
                                item.completed
                                  ? `Mark ${item.title} incomplete`
                                  : `Mark ${item.title} complete`
                              }
                              onClick={() => handleToggle(item)}
                              className={`mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-[3px] border transition-colors cursor-pointer ${
                                item.completed
                                  ? 'border-[var(--semantic-success)] bg-[var(--semantic-success)] text-[var(--text-on-accent)]'
                                  : 'border-[var(--border-strong)] text-transparent hover:border-[var(--accent-primary)]'
                              }`}
                            >
                              <Check size={9} strokeWidth={2.5} />
                            </button>
                          ) : (
                            <span
                              aria-hidden="true"
                              className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--text-faint)]"
                            />
                          )}

                          <div className="min-w-0 flex-1">
                            <p
                              className={`break-words text-[12px] font-medium leading-snug text-[var(--text-primary)] ${
                                item.completed ? 'line-through text-[var(--text-muted)]' : ''
                              }`}
                            >
                              {item.title}
                            </p>
                            <p className="mt-1 flex flex-wrap items-center gap-1 font-mono text-[9.5px] tabular-nums text-[var(--text-faint)]">
                              <span className="uppercase">{catLabel}</span>
                              <span aria-hidden="true">·</span>
                              <span className="uppercase text-[var(--text-muted)]">{timeText}</span>
                            </p>
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div className="py-6 text-center font-mono text-[10px] text-[var(--text-faint)]/70">
                      Open day
                    </div>
                  )}
                </div>

                {/* QUIET HOVER-REVEALED PER-DAY CREATION FOOTER */}
                <div className="mt-auto min-h-[42px] flex items-center px-2.5 pb-2.5 pt-1">
                  {composerDate === day.iso ? (
                    <form
                      onSubmit={(event) => {
                        event.preventDefault();
                        addTaskForDay(day.iso);
                      }}
                      className="w-full space-y-2 rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-sunken)] p-2.5"
                    >
                      <input
                        autoFocus
                        value={draftTitle}
                        onChange={(event) => setDraftTitle(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === 'Escape') {
                            event.preventDefault();
                            setComposerDate(null);
                            setDraftTitle('');
                          }
                        }}
                        placeholder="Task title..."
                        aria-label={`New task for ${day.label}`}
                        className="w-full border-b border-[var(--border-default)] bg-transparent py-1 text-[11.5px] text-[var(--text-primary)] outline-none placeholder:text-[var(--text-faint)]"
                      />
                      <div className="flex items-center justify-between gap-1">
                        <select
                          aria-label={`Domain for ${day.label} task`}
                          value={effectiveDraftDomain}
                          onChange={(event) => setDraftDomain(event.target.value as DomainType)}
                          className="bg-transparent font-mono text-[9.5px] uppercase tracking-[0.08em] text-[var(--text-muted)] outline-none cursor-pointer"
                        >
                          <option value="life" className="bg-[var(--bg-floating)]">
                            Personal
                          </option>
                          {academicsEnabled && (
                            <option value="student" className="bg-[var(--bg-floating)]">
                              Study
                            </option>
                          )}
                          {agencyEnabled && (
                            <option value="agency" className="bg-[var(--bg-floating)]">
                              Agency
                            </option>
                          )}
                        </select>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setComposerDate(null);
                              setDraftTitle('');
                            }}
                            aria-label="Cancel new task"
                            className="grid h-6 w-6 place-items-center rounded-[4px] text-[var(--text-faint)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                          >
                            <X size={11} />
                          </button>
                          <button
                            type="submit"
                            disabled={!draftTitle.trim()}
                            aria-label="Save task"
                            className="inline-flex h-6 items-center gap-0.5 rounded-[4px] bg-[var(--bg-floating)] px-2 font-mono text-[9.5px] uppercase text-[var(--text-primary)] hover:bg-[var(--bg-active)] disabled:opacity-40 cursor-pointer"
                          >
                            <Check size={10} /> Add
                          </button>
                        </div>
                      </div>
                    </form>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setComposerDate(day.iso);
                        setDraftTitle('');
                      }}
                      className="inline-flex w-full items-center gap-1.5 rounded-[4px] px-2.5 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)] opacity-0 group-hover/day:opacity-100 group-focus-within/day:opacity-100 [@media(hover:none)]:opacity-100 transition-all hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <Plus size={11} /> Add
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </div>

      {/* QUIET CATEGORY KEY */}
      <footer className="flex flex-wrap items-center justify-between gap-3 px-1 font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--text-faint)]">
        <span>Drag items between lanes to move dates while keeping schedule order</span>
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-[2px] rounded-full bg-[var(--entity-student)]" aria-hidden="true" />
            Events
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-[2px] rounded-full bg-[var(--entity-agency)]" aria-hidden="true" />
            Appointments
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="h-2.5 w-2.5 rounded-[2px] border-l-2 border-[var(--accent-primary)] bg-[var(--accent-primary-soft)]"
              aria-hidden="true"
            />
            Focus Blocks
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="h-2.5 w-2.5 rounded-[2px] border-l-2 border-[var(--border-strong)] bg-[var(--bg-floating)]"
              aria-hidden="true"
            />
            Tasks
          </span>
        </div>
      </footer>
    </section>
  );
};
