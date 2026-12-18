'use client';

import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Calendar,
  CalendarClock,
  Check,
  Clock,
  Dumbbell,
  FolderKanban,
  GraduationCap,
  ListTodo,
  Pencil,
  Play,
  Plus,
  Target,
  Trash2,
  UserCheck,
  Wallet,
} from 'lucide-react';
import {
  AgencyClient,
  DomainType,
  FinanceEntry,
  OptionalModuleId,
  ProjectOrGoal,
  ScheduleItemType,
  TaskItem,
  TaskPriority,
  TaskStatus,
  VaultEntry,
} from '../types/os';
import { addDaysIso, isModuleEnabled, makeSafeId } from '../utils/osLogic';
import {
  calculateDayCapacity,
  buildWeeklyEntriesByDate,
  formatDurationLabel,
  formatScheduleTime,
  WeeklyEntryKind,
  WeeklyFilterGroup,
  WeeklyScheduleEntry,
} from '../utils/weeklyScheduleLogic';
import { ActionButton, DatePill, DomainDot, IconButton, InspectorDrawer, PillSelect, StatusGlyph } from './DesignSystem';

export interface WeekDayMeta {
  iso: string;
  label: string;
  dayNum: string;
}

interface WeeklyPlannerWorkspaceProps {
  todayIso: string;
  weekDays: WeekDayMeta[];
  tasks: TaskItem[];
  projects?: ProjectOrGoal[];
  clients?: AgencyClient[];
  finance?: FinanceEntry[];
  vault?: VaultEntry[];
  enabledModules: OptionalModuleId[];
  timeFormat?: '12h' | '24h';
  selectedDate: string;
  draggingTaskId: string | null;
  dragOverDateIso: string | null;
  onSetWeekOffset: React.Dispatch<React.SetStateAction<number>>;
  onSetDraggingTaskId: (id: string | null) => void;
  onSetDragOverDateIso: (iso: string | null) => void;
  onSelectDate: (iso: string) => void;
  onAddTask: (task: TaskItem) => void;
  onUpdateTask: (taskId: string, patch: Partial<TaskItem>) => void;
  onRescheduleTask: (taskId: string, nextDueDate: string) => void;
  onToggleTask: (taskId: string) => void;
  onDeleteTask: (taskId: string) => void;
  onFocusTask?: (task: TaskItem) => void;
  onOpenFullCalendar?: () => void;
  headingTitle?: string;
  headingSubtitle?: string;
}

interface ScheduleComposerDraft {
  mode: 'create' | 'edit';
  taskId?: string;
  title: string;
  dueDate: string;
  itemType: ScheduleItemType;
  startTime: string;
  durationMinutes: string;
  domain: DomainType;
  priority: TaskPriority;
  status: TaskStatus;
  notes: string;
  isExam: boolean;
}

const AREA_BY_DOMAIN: Record<DomainType, string> = {
  life: 'personal_dev',
  student: 'studies',
  agency: 'business_agency',
};

const KIND_VISUALS: Record<
  WeeklyEntryKind,
  { accentColor: string; label: string; icon: React.ReactNode }
> = {
  task: {
    accentColor: 'var(--accent-primary)',
    label: 'Task',
    icon: <ListTodo className="h-3 w-3 shrink-0" />,
  },
  event: {
    accentColor: 'var(--entity-student)',
    label: 'Event',
    icon: <Calendar className="h-3 w-3 shrink-0" />,
  },
  appointment: {
    accentColor: 'var(--entity-agency)',
    label: 'Appt',
    icon: <Clock className="h-3 w-3 shrink-0" />,
  },
  focus: {
    accentColor: 'var(--entity-life)',
    label: 'Focus',
    icon: <Target className="h-3 w-3 shrink-0" />,
  },
  exam: {
    accentColor: 'var(--semantic-warning)',
    label: 'Exam',
    icon: <GraduationCap className="h-3 w-3 shrink-0" />,
  },
  project: {
    accentColor: 'var(--entity-life)',
    label: 'Milestone',
    icon: <FolderKanban className="h-3 w-3 shrink-0" />,
  },
  client: {
    accentColor: 'var(--entity-agency)',
    label: 'Client',
    icon: <Briefcase className="h-3 w-3 shrink-0" />,
  },
  finance: {
    accentColor: 'var(--entity-finance)',
    label: 'Finance',
    icon: <Wallet className="h-3 w-3 shrink-0" />,
  },
  gym: {
    accentColor: 'var(--entity-health)',
    label: 'Training',
    icon: <Dumbbell className="h-3 w-3 shrink-0" />,
  },
  followup: {
    accentColor: 'var(--entity-life)',
    label: 'Follow-up',
    icon: <UserCheck className="h-3 w-3 shrink-0" />,
  },
};

function formatWeekSpan(weekDays: WeekDayMeta[]): string {
  if (weekDays.length === 0) return '';
  const start = new Date(`${weekDays[0].iso}T12:00:00`);
  const end = new Date(`${weekDays[weekDays.length - 1].iso}T12:00:00`);
  const sameMonth = start.getMonth() === end.getMonth();
  const startStr = start.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const endStr = sameMonth
    ? end.toLocaleDateString('en-US', { day: 'numeric', year: 'numeric' })
    : end.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  return `${startStr} – ${endStr}`;
}

export const WeeklyPlannerWorkspace: React.FC<WeeklyPlannerWorkspaceProps> = ({
  todayIso,
  weekDays,
  tasks,
  projects = [],
  clients = [],
  finance = [],
  vault = [],
  enabledModules,
  timeFormat = '24h',
  selectedDate,
  draggingTaskId,
  dragOverDateIso,
  onSetWeekOffset,
  onSetDraggingTaskId,
  onSetDragOverDateIso,
  onSelectDate,
  onAddTask,
  onUpdateTask,
  onRescheduleTask,
  onToggleTask,
  onDeleteTask,
  onFocusTask,
  onOpenFullCalendar,
  headingTitle = 'This week',
  headingSubtitle,
}) => {
  const academicsEnabled = isModuleEnabled(enabledModules, 'academics');
  const agencyEnabled = isModuleEnabled(enabledModules, 'agency');

  const [filterGroup, setFilterGroup] = useState<WeeklyFilterGroup>('all');
  const [composer, setComposer] = useState<ScheduleComposerDraft | null>(null);
  const [inspectedCrossEntry, setInspectedCrossEntry] = useState<WeeklyScheduleEntry | null>(null);

  const weekDates = useMemo(() => weekDays.map((d) => d.iso), [weekDays]);

  const entriesByDate = useMemo(
    () =>
      buildWeeklyEntriesByDate({
        weekDates,
        tasks,
        projects,
        clients: agencyEnabled ? clients : [],
        finance,
        vault,
        filterGroup,
      }),
    [weekDates, tasks, projects, clients, agencyEnabled, finance, vault, filterGroup],
  );

  // Mobile day focus defaults to selectedDate if in current week, otherwise today if in week, else Monday
  const activeMobileDate = useMemo(() => {
    if (weekDates.includes(selectedDate)) return selectedDate;
    if (weekDates.includes(todayIso)) return todayIso;
    return weekDates[0] ?? todayIso;
  }, [weekDates, selectedDate, todayIso]);

  const weekSummary = useMemo(() => {
    let total = 0;
    let done = 0;
    let totalMinutes = 0;
    for (const iso of weekDates) {
      const entries = entriesByDate.get(iso) ?? [];
      total += entries.length;
      done += entries.filter((e) => e.completed).length;
      totalMinutes += calculateDayCapacity(entries).scheduledMinutes;
    }
    return {
      total,
      done,
      plannedLabel: formatDurationLabel(totalMinutes) ?? '0m',
    };
  }, [weekDates, entriesByDate]);

  const domainOptions = useMemo(
    () => [
      { value: 'life', label: 'Personal' },
      ...(academicsEnabled ? [{ value: 'student', label: 'Academics' }] : []),
      ...(agencyEnabled ? [{ value: 'agency', label: 'Agency' }] : []),
    ],
    [academicsEnabled, agencyEnabled],
  );

  const openCreateForDate = (iso: string, presetType: ScheduleItemType = 'task') => {
    setComposer({
      mode: 'create',
      title: '',
      dueDate: iso,
      itemType: presetType,
      startTime: presetType === 'event' || presetType === 'appointment' ? '10:00' : presetType === 'focus' ? '09:00' : '',
      durationMinutes: presetType === 'focus' ? '50' : presetType === 'event' || presetType === 'appointment' ? '60' : '',
      domain: 'life',
      priority: presetType === 'focus' ? 'now' : 'normal',
      status: 'todo',
      notes: '',
      isExam: false,
    });
  };

  const openEditTask = (task: TaskItem) => {
    setComposer({
      mode: 'edit',
      taskId: task.id,
      title: task.title,
      dueDate: task.dueDate || todayIso,
      itemType: task.itemType ?? 'task',
      startTime: task.startTime ?? '',
      durationMinutes: task.durationMinutes ? String(task.durationMinutes) : '',
      domain: task.domain,
      priority: task.priority,
      status: task.status,
      notes: task.notes ?? '',
      isExam: task.isExam,
    });
  };

  const saveComposer = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!composer) return;
    const cleanTitle = composer.title.trim();
    if (!cleanTitle) return;

    const cleanStart = composer.startTime.trim();
    const parsedDuration = composer.durationMinutes ? Number(composer.durationMinutes) : undefined;
    const validDuration =
      parsedDuration && Number.isFinite(parsedDuration) && parsedDuration >= 5
        ? Math.min(720, Math.round(parsedDuration))
        : undefined;

    if (composer.mode === 'create') {
      onAddTask({
        id: makeSafeId('task'),
        title: cleanTitle,
        domain: composer.domain,
        status: composer.status,
        priority: composer.priority,
        dueDate: composer.dueDate || todayIso,
        areaId: AREA_BY_DOMAIN[composer.domain],
        isExam: composer.isExam,
        itemType: composer.itemType,
        ...(cleanStart ? { startTime: cleanStart } : {}),
        ...(validDuration ? { durationMinutes: validDuration } : {}),
        ...(composer.notes.trim() ? { notes: composer.notes.trim() } : {}),
      });
    } else if (composer.taskId) {
      onUpdateTask(composer.taskId, {
        title: cleanTitle,
        dueDate: composer.dueDate || todayIso,
        domain: composer.domain,
        areaId: AREA_BY_DOMAIN[composer.domain],
        priority: composer.priority,
        status: composer.status,
        isExam: composer.isExam,
        itemType: composer.itemType,
        startTime: cleanStart || undefined,
        durationMinutes: validDuration,
        notes: composer.notes.trim() || undefined,
      });
    }
    setComposer(null);
  };

  const renderEntryCard = (entry: WeeklyScheduleEntry, dayIso: string) => {
    const visual = KIND_VISUALS[entry.kind];
    const formattedTime = formatScheduleTime(entry.startTime, timeFormat);
    const durationText = formatDurationLabel(entry.durationMinutes);
    const isTaskBacked = Boolean(entry.task);
    const isDragging = Boolean(entry.task && draggingTaskId === entry.task.id);

    return (
      <div
        key={entry.id}
        draggable={isTaskBacked}
        onDragStart={(e) => {
          if (!entry.task) return;
          e.dataTransfer.setData('text/plain', entry.task.id);
          e.dataTransfer.effectAllowed = 'move';
          onSetDraggingTaskId(entry.task.id);
        }}
        onDragEnd={() => {
          onSetDraggingTaskId(null);
          onSetDragOverDateIso(null);
        }}
        style={{ borderLeftColor: visual.accentColor }}
        className={`group relative rounded-[var(--radius-control)] border border-[var(--border-subtle)] border-l-2 bg-[var(--bg-surface)] px-2.5 py-2 transition-all hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)] ${
          isDragging ? 'opacity-45' : ''
        } ${entry.completed ? 'opacity-65' : ''}`}
      >
        <div className="flex items-start gap-2">
          {isTaskBacked && entry.task ? (
            <button
              type="button"
              onClick={() => onToggleTask(entry.task!.id)}
              aria-label={`Toggle ${entry.title}`}
              className="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <StatusGlyph status={entry.task.status} />
            </button>
          ) : (
            <span
              className="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center"
              style={{ color: visual.accentColor }}
              aria-hidden="true"
            >
              {visual.icon}
            </span>
          )}

          <button
            type="button"
            onClick={() => {
              if (entry.task) openEditTask(entry.task);
              else setInspectedCrossEntry(entry);
            }}
            className="min-w-0 flex-1 text-left cursor-pointer focus-visible:outline-none"
          >
            {(formattedTime || durationText || entry.kind !== 'task') && (
              <div className="mb-0.5 flex flex-wrap items-center gap-1.5 text-[10px] font-mono tabular-nums text-[var(--text-muted)]">
                {formattedTime && (
                  <span className="font-medium text-[var(--text-primary)]">{formattedTime}</span>
                )}
                {durationText && <span>· {durationText}</span>}
                {entry.kind !== 'task' && (
                  <span style={{ color: visual.accentColor }} className="font-sans font-medium">
                    {visual.label}
                  </span>
                )}
              </div>
            )}
            <p
              className={`text-[12px] font-medium leading-snug line-clamp-2 ${
                entry.completed
                  ? 'line-through text-[var(--text-muted)]'
                  : 'text-[var(--text-primary)]'
              }`}
            >
              {entry.title}
            </p>
            {entry.kind !== 'task' && entry.subtitle && (
              <p className="mt-0.5 truncate text-[11px] text-[var(--text-muted)]">
                {entry.subtitle}
              </p>
            )}
          </button>

          {entry.task && (
            <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
              {onFocusTask && !entry.completed && (
                <button
                  type="button"
                  onClick={() => onFocusTask(entry.task!)}
                  aria-label={`Focus on ${entry.title}`}
                  title="Start 25m focus sprint"
                  className="inline-flex h-5 w-5 items-center justify-center rounded text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--accent-primary)] cursor-pointer"
                >
                  <Play className="h-2.5 w-2.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => openEditTask(entry.task!)}
                aria-label={`Edit ${entry.title}`}
                title="Details & reschedule"
                className="inline-flex h-5 w-5 items-center justify-center rounded text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <Pencil className="h-2.5 w-2.5" />
              </button>
            </div>
          )}
        </div>

        {entry.task && dayIso && (
          <div className="mt-1 flex items-center justify-between gap-2 text-[10px] text-[var(--text-faint)]">
            <span className="inline-flex items-center gap-1">
              <DomainDot domain={entry.task.domain} />
              <span>{entry.task.domain === 'agency' ? 'Agency' : entry.task.domain === 'student' ? 'Academics' : 'Personal'}</span>
            </span>
            {entry.task.priority === 'now' && !entry.completed && (
              <span className="font-mono font-medium text-[var(--semantic-warning)]">Now</span>
            )}
          </div>
        )}
      </div>
    );
  };

  const renderDayLane = (day: WeekDayMeta, isMobileFocused = false) => {
    const entries = entriesByDate.get(day.iso) ?? [];
    const cap = calculateDayCapacity(entries);
    const isToday = day.iso === todayIso;
    const isSelected = day.iso === selectedDate;
    const isDragTarget = dragOverDateIso === day.iso;
    const timedEntries = entries.filter((e) => Boolean(formatScheduleTime(e.startTime, timeFormat)));
    const flexibleEntries = entries.filter((e) => !formatScheduleTime(e.startTime, timeFormat));

    const capacityColor =
      cap.loadLevel === 'heavy'
        ? 'var(--semantic-warning)'
        : cap.loadLevel === 'balanced'
          ? 'var(--accent-primary)'
          : 'var(--semantic-success)';

    return (
      <section
        key={day.iso}
        data-week-day={day.iso}
        aria-label={`${day.label} ${day.dayNum} schedule`}
        onDragEnter={(e) => {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
          if (dragOverDateIso !== day.iso) onSetDragOverDateIso(day.iso);
        }}
        onDragOver={(e) => {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
          if (dragOverDateIso !== day.iso) onSetDragOverDateIso(day.iso);
        }}
        onDragLeave={() => {
          if (dragOverDateIso === day.iso) onSetDragOverDateIso(null);
        }}
        onDrop={(e) => {
          e.preventDefault();
          const droppedId = e.dataTransfer.getData('text/plain') || draggingTaskId;
          onSetDragOverDateIso(null);
          onSetDraggingTaskId(null);
          if (droppedId) onRescheduleTask(droppedId, day.iso);
        }}
        className={`flex flex-col rounded-[var(--radius-surface)] border transition-colors ${
          isMobileFocused ? 'min-h-[340px]' : 'min-h-[420px]'
        } ${
          isDragTarget
            ? 'border-[var(--accent-primary)] bg-[var(--accent-primary-soft)]/50'
            : isToday
              ? 'border-[var(--accent-primary-border)] bg-[var(--bg-surface)] shadow-[var(--shadow-sm)]'
              : isSelected
                ? 'border-[var(--border-strong)] bg-[var(--bg-surface)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-sunken)]/55'
        }`}
      >
        {/* Day Lane Header */}
        <div
          className={`flex items-start justify-between gap-2 border-b px-3 py-2.5 ${
            isToday
              ? 'border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)]/35'
              : 'border-[var(--border-subtle)]'
          }`}
        >
          <button
            type="button"
            onClick={() => onSelectDate(day.iso)}
            className="min-w-0 text-left cursor-pointer focus-visible:outline-none"
          >
            <div className="flex items-center gap-1.5">
              <span
                className={`text-[11px] font-medium ${
                  isToday ? 'text-[var(--accent-primary)]' : 'text-[var(--text-muted)]'
                }`}
              >
                {day.label}
              </span>
              {isToday && (
                <span className="rounded px-1.5 py-0.5 text-[10px] font-semibold bg-[var(--accent-primary)] text-[var(--text-on-accent)]">
                  Today
                </span>
              )}
            </div>
            <div className="mt-0.5 flex items-baseline gap-1.5">
              <span
                data-num=""
                className={`font-display text-[20px] font-semibold leading-none tabular-nums ${
                  isToday ? 'text-[var(--accent-primary)]' : 'text-[var(--text-primary)]'
                }`}
              >
                {day.dayNum}
              </span>
              <span className="text-[11px] text-[var(--text-faint)] font-mono tabular-nums">
                {cap.totalItems > 0 ? `${cap.totalItems} · ${cap.label}` : 'Open'}
              </span>
            </div>
          </button>

          <IconButton
            size="xs"
            onClick={() => openCreateForDate(day.iso, 'task')}
            aria-label={`Schedule item on ${day.label} ${day.dayNum}`}
            title={`Add to ${day.label} ${day.dayNum}`}
          >
            <Plus className="h-3.5 w-3.5" />
          </IconButton>
        </div>

        {/* Busy vs Free Capacity Meter */}
        <div className="px-3 pt-2 pb-1">
          <div
            className="h-1 w-full overflow-hidden rounded-full bg-[var(--bg-active)]"
            title={`${cap.label}${cap.scheduledMinutes > 0 ? ` · ~${formatDurationLabel(cap.scheduledMinutes)}` : ''}`}
          >
            <div
              className="h-full transition-all duration-300"
              style={{
                width: `${cap.loadPercent}%`,
                backgroundColor: capacityColor,
              }}
            />
          </div>
        </div>

        {/* Lane Content: Chronological Timed Block + Flexible Queue + Free Runway */}
        <div className="flex-1 flex flex-col gap-2 p-2.5">
          {entries.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-sunken)]/50 px-2 py-6 text-center">
              <p className="text-[11px] font-medium text-[var(--text-muted)]">Open runway</p>
              <p className="mt-0.5 text-[10px] text-[var(--text-faint)]">
                Drag tasks here or add an event
              </p>
              <div className="mt-3 flex flex-wrap justify-center gap-1">
                <button
                  type="button"
                  onClick={() => openCreateForDate(day.iso, 'focus')}
                  className="rounded border border-[var(--border-default)] bg-[var(--bg-surface)] px-2 py-1 text-[10px] font-medium text-[var(--text-secondary)] hover:border-[var(--accent-primary-border)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  + Focus block
                </button>
                <button
                  type="button"
                  onClick={() => openCreateForDate(day.iso, 'event')}
                  className="rounded border border-[var(--border-default)] bg-[var(--bg-surface)] px-2 py-1 text-[10px] font-medium text-[var(--text-secondary)] hover:border-[var(--accent-primary-border)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  + Event
                </button>
              </div>
            </div>
          ) : (
            <>
              {timedEntries.length > 0 && (
                <div className="space-y-1.5">
                  <p className="px-0.5 text-[10px] font-medium text-[var(--text-faint)]">
                    Timed blocks
                  </p>
                  {timedEntries.map((entry) => renderEntryCard(entry, day.iso))}
                </div>
              )}

              {flexibleEntries.length > 0 && (
                <div className="space-y-1.5">
                  {timedEntries.length > 0 && (
                    <p className="px-0.5 pt-1 text-[10px] font-medium text-[var(--text-faint)]">
                      Day queue &amp; milestones
                    </p>
                  )}
                  {flexibleEntries.map((entry) => renderEntryCard(entry, day.iso))}
                </div>
              )}

              {cap.loadLevel !== 'heavy' && (
                <button
                  type="button"
                  onClick={() => openCreateForDate(day.iso, 'focus')}
                  className="mt-auto flex items-center justify-center gap-1 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-sunken)]/40 py-1.5 text-[10px] text-[var(--text-faint)] hover:border-[var(--border-strong)] hover:text-[var(--text-secondary)] transition-colors cursor-pointer"
                >
                  <Plus className="h-3 w-3" />
                  <span>Open window · add item</span>
                </button>
              )}
            </>
          )}
        </div>
      </section>
    );
  };

  return (
    <section aria-label="This week weekly planner" className="w-full space-y-4">
      {/* Header Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-[18px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
              {headingTitle}
            </h2>
            <span
              data-num=""
              className="font-mono text-[12px] tabular-nums text-[var(--text-muted)]"
            >
              {formatWeekSpan(weekDays)}
            </span>
          </div>
          <p className="text-[12px] text-[var(--text-muted)]">
            {headingSubtitle ??
              `${weekSummary.total} scheduled item${weekSummary.total === 1 ? '' : 's'} · ${weekSummary.done} completed · ~${weekSummary.plannedLabel} planned load`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-[var(--radius-control)] border border-[var(--border-default)] bg-[var(--bg-sunken)] p-0.5">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'tasks_focus', label: 'Tasks & Focus' },
                { id: 'events', label: 'Events' },
                { id: 'cross_os', label: 'Milestones & CRM' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFilterGroup(opt.id)}
                className={`h-7 rounded-[6px] px-2.5 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  filterGroup === opt.id
                    ? 'bg-[var(--bg-active)] text-[var(--text-primary)] shadow-[var(--shadow-sm)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1">
            <IconButton
              size="sm"
              aria-label="Previous week"
              onClick={() => onSetWeekOffset((v) => v - 1)}
            >
              <ArrowLeft className="h-3.5 w-3.5" />
            </IconButton>
            <ActionButton size="xs" variant="secondary" onClick={() => onSetWeekOffset(0)}>
              Today
            </ActionButton>
            <IconButton
              size="sm"
              aria-label="Next week"
              onClick={() => onSetWeekOffset((v) => v + 1)}
            >
              <ArrowRight className="h-3.5 w-3.5" />
            </IconButton>
          </div>

          <ActionButton
            size="xs"
            variant="primary"
            icon={<Plus className="h-3.5 w-3.5" />}
            onClick={() => openCreateForDate(activeMobileDate, 'event')}
          >
            Schedule item
          </ActionButton>

          {onOpenFullCalendar && (
            <ActionButton size="xs" variant="ghost" onClick={onOpenFullCalendar}>
              Month Calendar
            </ActionButton>
          )}
        </div>
      </div>

      {/* Desktop 7-Day Full-Width Planner Grid */}
      <div className="hidden lg:grid lg:grid-cols-7 lg:gap-2.5">
        {weekDays.map((day) => renderDayLane(day, false))}
      </div>

      {/* Mobile / Tablet Adaptive Day-Strip + Focused Schedule View */}
      <div className="space-y-3 lg:hidden">
        <div className="grid grid-cols-7 gap-1">
          {weekDays.map((day) => {
            const count = (entriesByDate.get(day.iso) ?? []).length;
            const isSelected = day.iso === activeMobileDate;
            const isToday = day.iso === todayIso;
            return (
              <button
                key={day.iso}
                type="button"
                onClick={() => onSelectDate(day.iso)}
                aria-pressed={isSelected}
                className={`oryn-touch-target flex flex-col items-center justify-center rounded-[var(--radius-control)] border py-1.5 transition-colors cursor-pointer ${
                  isSelected
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--text-primary)]'
                    : isToday
                      ? 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--accent-primary)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-sunken)] text-[var(--text-muted)]'
                }`}
              >
                <span className="text-[10px]">{day.label}</span>
                <span data-num="" className="font-mono text-[13px] font-semibold tabular-nums">
                  {day.dayNum}
                </span>
                <span
                  aria-hidden="true"
                  className={`mt-0.5 h-1.5 w-1.5 rounded-full ${
                    count > 0 ? 'bg-[var(--accent-primary)]' : 'bg-transparent'
                  }`}
                />
              </button>
            );
          })}
        </div>
        {weekDays
          .filter((d) => d.iso === activeMobileDate)
          .map((day) => renderDayLane(day, true))}
      </div>

      {/* Schedule / Event Create & Edit Inspector */}
      <InspectorDrawer
        open={composer !== null}
        onClose={() => setComposer(null)}
        title={
          composer?.mode === 'create'
            ? 'Schedule item'
            : composer?.title || 'Schedule detail'
        }
        subtitle={composer ? `${composer.dueDate}${composer.startTime ? ` · ${composer.startTime}` : ''}` : undefined}
        entity={composer?.domain ?? 'life'}
        icon={<Calendar className="h-4 w-4" />}
        headerActions={
          composer?.mode === 'edit' && composer.taskId && onFocusTask && (
            <ActionButton
              size="xs"
              variant="secondary"
              icon={<Play className="h-3 w-3" />}
              onClick={() => {
                const target = tasks.find((t) => t.id === composer.taskId);
                saveComposer();
                if (target) onFocusTask(target);
              }}
            >
              Focus 25m
            </ActionButton>
          )
        }
        footer={
          composer && (
            <>
              {composer.mode === 'edit' && composer.taskId ? (
                <ActionButton
                  size="sm"
                  variant="danger"
                  icon={<Trash2 className="h-3.5 w-3.5" />}
                  onClick={() => {
                    const id = composer.taskId!;
                    setComposer(null);
                    onDeleteTask(id);
                  }}
                >
                  Delete
                </ActionButton>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-2">
                <ActionButton size="sm" variant="ghost" onClick={() => setComposer(null)}>
                  Cancel
                </ActionButton>
                <ActionButton size="sm" variant="primary" onClick={() => saveComposer()}>
                  {composer.mode === 'create' ? 'Add to schedule' : 'Save changes'}
                </ActionButton>
              </div>
            </>
          )
        }
      >
        {composer && (
          <form onSubmit={saveComposer} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
                Title
              </label>
              <input
                type="text"
                autoFocus
                value={composer.title}
                onChange={(e) => setComposer((p) => (p ? { ...p, title: e.target.value } : p))}
                placeholder="Deep work sprint, team sync, assignment..."
                className="ui-input h-9 w-full px-3 text-[13px]"
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div>
                <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
                  Schedule type
                </label>
                <PillSelect
                  aria-label="Schedule item type"
                  value={composer.itemType}
                  onChange={(e) =>
                    setComposer((p) =>
                      p ? { ...p, itemType: e.target.value as ScheduleItemType } : p,
                    )
                  }
                  containerClassName="w-full"
                  options={[
                    { value: 'task', label: 'Task' },
                    { value: 'event', label: 'Event' },
                    { value: 'appointment', label: 'Appointment' },
                    { value: 'focus', label: 'Focus block' },
                  ]}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
                  Start time
                </label>
                <input
                  type="time"
                  aria-label="Start time"
                  value={composer.startTime}
                  onChange={(e) => setComposer((p) => (p ? { ...p, startTime: e.target.value } : p))}
                  className="ui-input h-8 w-full px-2.5 text-[12px] font-mono"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
                  Duration
                </label>
                <PillSelect
                  aria-label="Duration minutes"
                  value={composer.durationMinutes}
                  onChange={(e) =>
                    setComposer((p) => (p ? { ...p, durationMinutes: e.target.value } : p))
                  }
                  containerClassName="w-full"
                  options={[
                    { value: '', label: 'Untimed' },
                    { value: '25', label: '25 min' },
                    { value: '45', label: '45 min' },
                    { value: '60', label: '1 hour' },
                    { value: '90', label: '1h 30m' },
                    { value: '120', label: '2 hours' },
                    { value: '180', label: '3 hours' },
                  ]}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
                  Domain
                </label>
                <PillSelect
                  aria-label="Domain"
                  value={composer.domain}
                  onChange={(e) =>
                    setComposer((p) => (p ? { ...p, domain: e.target.value as DomainType } : p))
                  }
                  containerClassName="w-full"
                  options={domainOptions}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
                  Priority
                </label>
                <PillSelect
                  aria-label="Priority"
                  value={composer.priority}
                  onChange={(e) =>
                    setComposer((p) => (p ? { ...p, priority: e.target.value as TaskPriority } : p))
                  }
                  containerClassName="w-full"
                  options={[
                    { value: 'now', label: 'Now' },
                    { value: 'high', label: 'High' },
                    { value: 'normal', label: 'Standard' },
                    { value: 'quick', label: 'Quick' },
                  ]}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
                  Status
                </label>
                <PillSelect
                  aria-label="Status"
                  value={composer.status}
                  onChange={(e) =>
                    setComposer((p) => (p ? { ...p, status: e.target.value as TaskStatus } : p))
                  }
                  containerClassName="w-full"
                  options={[
                    { value: 'todo', label: 'To do' },
                    { value: 'doing', label: 'In progress' },
                    { value: 'done', label: 'Done' },
                  ]}
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
                Reschedule date
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <DatePill
                  ariaLabel="Schedule date"
                  value={composer.dueDate}
                  onChange={(nextIso) =>
                    setComposer((p) => (p ? { ...p, dueDate: nextIso } : p))
                  }
                />
                {[
                  { label: 'Today', iso: todayIso },
                  { label: 'Tomorrow', iso: addDaysIso(todayIso, 1) },
                  { label: '+2d', iso: addDaysIso(todayIso, 2) },
                  { label: '+7d', iso: addDaysIso(todayIso, 7) },
                ].map((q) => (
                  <ActionButton
                    key={q.label}
                    size="xs"
                    variant={composer.dueDate === q.iso ? 'primary' : 'secondary'}
                    onClick={() => setComposer((p) => (p ? { ...p, dueDate: q.iso } : p))}
                  >
                    {q.label}
                  </ActionButton>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
                Details / agenda notes
              </label>
              <textarea
                rows={3}
                value={composer.notes}
                onChange={(e) => setComposer((p) => (p ? { ...p, notes: e.target.value } : p))}
                placeholder="Location, link, preparation notes..."
                className="ui-input w-full px-3 py-2 text-[13px]"
              />
            </div>

            {academicsEnabled && (
              <label className="inline-flex items-center gap-2 text-[12px] text-[var(--text-secondary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={composer.isExam}
                  onChange={(e) =>
                    setComposer((p) => (p ? { ...p, isExam: e.target.checked } : p))
                  }
                  className="rounded border-[var(--border-default)]"
                />
                <span>Mark as academic exam / assessment</span>
              </label>
            )}
          </form>
        )}
      </InspectorDrawer>

      {/* Read-only Cross-OS Record Inspector */}
      <InspectorDrawer
        open={inspectedCrossEntry !== null}
        onClose={() => setInspectedCrossEntry(null)}
        title={inspectedCrossEntry?.title ?? 'Scheduled commitment'}
        subtitle={inspectedCrossEntry ? `${inspectedCrossEntry.subtitle} · ${inspectedCrossEntry.date}` : undefined}
        entity="life"
        icon={<CalendarClock className="h-4 w-4" />}
        footer={
          <div className="flex w-full justify-end gap-2">
            <ActionButton size="sm" variant="primary" onClick={() => setInspectedCrossEntry(null)}>
              Close
            </ActionButton>
          </div>
        }
      >
        {inspectedCrossEntry && (
          <div className="space-y-3 text-[13px] text-[var(--text-secondary)]">
            <p>
              This commitment comes from <strong className="text-[var(--text-primary)]">{inspectedCrossEntry.subtitle}</strong> and is scheduled for{' '}
              <span className="font-mono text-[var(--text-primary)]">{inspectedCrossEntry.date}</span>.
            </p>
            <p className="text-[12px] text-[var(--text-muted)]">
              Open its dedicated module from the sidebar to edit underlying project milestones, client pipeline records, or training splits.
            </p>
            {inspectedCrossEntry.completed && (
              <div className="inline-flex items-center gap-1.5 rounded border border-[var(--semantic-success)]/40 bg-[var(--semantic-success-soft)] px-2.5 py-1 text-[12px] text-[var(--semantic-success)]">
                <Check className="h-3.5 w-3.5" />
                <span>Marked completed</span>
              </div>
            )}
          </div>
        )}
      </InspectorDrawer>
    </section>
  );
};
