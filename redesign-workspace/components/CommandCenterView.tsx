import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock3,
  LayoutDashboard,
  NotebookPen,
  PanelRightOpen,
  Pencil,
  Plus,
  Timer,
  Trash2,
  X,
} from 'lucide-react';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import {
  CurrencyCode,
  DomainType,
  HabitItem,
  OptionalModuleId,
  TaskItem,
  TaskPriority,
  TaskStatus,
  VaultEntry,
  WorkspaceData,
  WorkspaceView,
} from '../types/os';
import {
  addDaysIso,
  calculateDailyMomentum,
  calculateDailyProgress,
  ConstellationDomain,
  getSmartTaskDefaults,
  getSolarWindowInfo,
  getWeekDaysIso,
  isModuleEnabled,
  makeSafeId,
  toLocalIsoDate,
} from '../utils/osLogic';
import {
  buildDailyWorkloadBrief,
  formatCommittedDuration,
  getTimeOfDayGreeting,
  groupDayTimeline,
  selectActiveMomentum,
} from '../utils/commandCenterOverview';
import {
  buildWeeklyPlannerItems,
  createFocusBlock,
  PlannerOverrides,
  PlannerPeriod,
  readPlannerOverrides,
  writePlannerOverrides,
} from '../utils/weeklyPlanner';
import { DEFAULT_PREFERENCES, readPreferences, WorkspacePreferences } from '../utils/preferences';
import { isReducedMotionActive } from '../utils/motionConfig';
import { FocusPomodoroWidget } from './FocusPomodoroWidget';
import {
  ClipPathStageReveal,
  CollapsiblePanel,
  MotionProgressBar,
  RollingNumber,
  SegmentedControl,
  SwipeToDismissSheet,
  TactileCheckbox,
} from './MotionPrimitives';
import {
  ActionButton,
  Chip,
  CommandCenterSkeleton,
  CompletionRing,
  DatePill,
  DomainDot,
  EmptyState,
  HabitStreakDots,
  IconButton,
  IconTile,
  PillSelect,
  PriorityGlyph,
  StatusGlyph,
} from './DesignSystem';
import { QuickCaptureTab } from './QuickCaptureModal';
import { CommandCenterSchedulePanel } from './CommandCenterSchedulePanel';
import { DailyCapacityTimelineRibbon } from './VisualCharts';

interface CommandCenterViewProps {
  data: WorkspaceData;
  currencyCode: CurrencyCode;
  enabledModules: OptionalModuleId[];
  preferences?: WorkspacePreferences;
  isLoading?: boolean;
  storageScope?: string | null;
  onToggleTask: (taskId: string) => void;
  onCycleTaskPriority: (taskId: string) => void;
  onUpdateTask: (taskId: string, patch: Partial<TaskItem>) => void;
  onRescheduleTask: (taskId: string, nextDueDate: string) => void;
  onAddTask: (task: TaskItem) => void;
  onAddVault?: (entry: VaultEntry) => void;
  onAddHabit?: (habit: HabitItem) => void;
  displayName?: string;
  onUpdateDisplayName?: (name: string) => void;
  onDeleteTask: (taskId: string) => void;
  onToggleHabitToday: (habitId: string) => void;
  onNavigate: (view: WorkspaceView) => void;
  onOpenQuickCapture: (tab: QuickCaptureTab) => void;
  onOpenDataModal?: () => void;
}

type CanvasMode = 'overview' | 'today' | 'focus';
type TaskTab = 'today' | 'now' | 'quick' | 'done' | 'tomorrow' | 'overdue';

interface TaskEditDraft {
  id: string;
  title: string;
  dueDate: string;
  domain: DomainType;
  priority: TaskPriority;
  status: TaskStatus;
}

const AREA_BY_DOMAIN: Record<DomainType, string> = {
  life: 'personal_dev',
  student: 'studies',
  agency: 'business_agency',
};

const PRIORITY_LABEL: Record<TaskPriority, string> = {
  now: 'Now',
  high: 'High',
  normal: 'Standard',
  quick: 'Quick',
};

function currentLocalSolarHour(): number {
  const now = new Date();
  const raw = now.getHours() + now.getMinutes() / 60;
  return Math.min(24, Math.max(6, Math.round(raw * 4) / 4));
}

function domainMeta(d: DomainType): { label: string } {
  if (d === 'agency') return { label: 'Agency' };
  if (d === 'student') return { label: 'Academics' };
  return { label: 'Personal' };
}

function formatDocumentDate(iso?: string, locale?: string): string {
  const resolvedLocale = locale || (typeof navigator !== 'undefined' ? navigator.language : 'en-US');
  const dateObj = iso ? new Date(`${iso}T12:00:00`) : new Date();
  try {
    return dateObj.toLocaleDateString(resolvedLocale, {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
    });
  } catch {
    return dateObj.toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
    });
  }
}

export const CommandCenterView: React.FC<CommandCenterViewProps> = ({
  data,
  enabledModules,
  preferences: preferencesProp,
  isLoading = false,
  storageScope = null,
  onToggleTask,
  onCycleTaskPriority,
  onUpdateTask,
  onRescheduleTask,
  onAddTask,
  onAddHabit,
  displayName = '',
  onUpdateDisplayName,
  onDeleteTask,
  onToggleHabitToday,
  onNavigate,
  onOpenQuickCapture,
  onOpenDataModal,
}) => {
  const preferences = useMemo(
    () => preferencesProp ?? readPreferences(storageScope) ?? DEFAULT_PREFERENCES,
    [preferencesProp, storageScope],
  );

  const isFirstRun =
    data.tasks.length === 0 &&
    data.habits.length === 0 &&
    data.projects.length === 0 &&
    data.vault.length === 0 &&
    data.courses.length === 0 &&
    data.clients.length === 0 &&
    data.finance.length === 0;

  const todayIso = toLocalIsoDate();
  const tomorrowIso = addDaysIso(todayIso, 1);

  const academicsEnabled = isModuleEnabled(enabledModules, 'academics');
  const agencyEnabled = isModuleEnabled(enabledModules, 'agency');

  const [canvasMode, setCanvasMode] = useState<CanvasMode>('overview');
  const [taskTab, setTaskTab] = useState<TaskTab>('today');
  const [selectedCalendarDate, setSelectedCalendarDate] = useState<string>(todayIso);
  const [domainFilter, setDomainFilter] = useState<ConstellationDomain | null>(null);
  const [solarHour, setSolarHour] = useState<number>(() => currentLocalSolarHour());
  const [solarScrubbed, setSolarScrubbed] = useState(false);

  // Inline quick-capture & edit states
  const [inlineTaskTitle, setInlineTaskTitle] = useState('');
  const [domainOverride, setDomainOverride] = useState<DomainType | null>(null);
  const [priorityOverride, setPriorityOverride] = useState<TaskPriority | null>(null);
  const [editDraft, setEditDraft] = useState<TaskEditDraft | null>(null);
  const [draggingTaskId, setDraggingTaskId] = useState<string | null>(null);
  const [showAllHabits, setShowAllHabits] = useState(false);
  const [taskWorkspaceView, setTaskWorkspaceView] = useState<'matrix' | 'kanban'>('matrix');
  const [momentumDrawerOpen, setMomentumDrawerOpen] = useState(false);

  // Schedule block inline composer (backed by shared WeeklyPlanner overrides)
  const [blockComposerOpen, setBlockComposerOpen] = useState(false);
  const [blockTitle, setBlockTitle] = useState('');
  const [blockPeriod, setBlockPeriod] = useState<Exclude<PlannerPeriod, 'all-day'>>('morning');
  const [blockDuration, setBlockDuration] = useState<number>(60);
  const [blockDomain, setBlockDomain] = useState<DomainType>('life');

  const [overridesState, setOverridesState] = useState<{
    scope: string | null;
    value: PlannerOverrides;
  }>(() => ({
    scope: storageScope,
    value: readPlannerOverrides(storageScope),
  }));

  const plannerOverrides = useMemo(
    () =>
      overridesState.scope === storageScope
        ? overridesState.value
        : readPlannerOverrides(storageScope),
    [overridesState, storageScope],
  );

  const commitPlannerOverrides = (
    updater: (prev: PlannerOverrides) => PlannerOverrides,
  ) => {
    const base =
      overridesState.scope === storageScope
        ? overridesState.value
        : readPlannerOverrides(storageScope);
    const next = updater(base);
    writePlannerOverrides(storageScope, next);
    setOverridesState({ scope: storageScope, value: next });
  };

  // First-run checklist inline drafts
  const [workspaceNameDraft, setWorkspaceNameDraft] = useState(displayName);
  const [firstHabitDraft, setFirstHabitDraft] = useState('');

  // Task completion hold (600ms) -> smooth row collapse
  const [completingPhase, setCompletingPhase] = useState<Record<string, 'strike' | 'collapse'>>({});
  const completionTimersRef = useRef<number[]>([]);
  const [hasPainted, setHasPainted] = useState(false);

  const quickTaskInputRef = useRef<HTMLInputElement>(null);
  const editTitleInputRef = useRef<HTMLInputElement>(null);
  const blockTitleInputRef = useRef<HTMLInputElement>(null);
  const timelineSectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const frameId = window.requestAnimationFrame(() => setHasPainted(true));
    return () => {
      window.cancelAnimationFrame(frameId);
      completionTimersRef.current.forEach((id) => window.clearTimeout(id));
      completionTimersRef.current = [];
    };
  }, []);

  useEffect(() => {
    if (!editDraft?.id) return;
    editTitleInputRef.current?.focus({ preventScroll: true });
  }, [editDraft?.id]);

  useEffect(() => {
    if (!blockComposerOpen) return;
    blockTitleInputRef.current?.focus({ preventScroll: true });
  }, [blockComposerOpen]);

  const handleAnimatedToggleTask = (task: TaskItem) => {
    const leavingActiveTab =
      task.status !== 'done' &&
      taskTab !== 'done' &&
      selectedCalendarDate === todayIso &&
      !isReducedMotionActive();
    onToggleTask(task.id);
    if (!leavingActiveTab) return;
    setCompletingPhase((prev) => ({ ...prev, [task.id]: 'strike' }));
    const collapseTimer = window.setTimeout(() => {
      setCompletingPhase((prev) =>
        prev[task.id] ? { ...prev, [task.id]: 'collapse' } : prev,
      );
      const clearTimer = window.setTimeout(() => {
        setCompletingPhase((prev) => {
          if (!prev[task.id]) return prev;
          const next = { ...prev };
          delete next[task.id];
          return next;
        });
      }, 240);
      completionTimersRef.current.push(clearTimer);
    }, 600);
    completionTimersRef.current.push(collapseTimer);
  };

  const effectiveDomainFilter =
    (domainFilter === 'student' && !academicsEnabled) ||
    (domainFilter === 'agency' && !agencyEnabled)
      ? null
      : domainFilter;

  const progress = useMemo(
    () => calculateDailyProgress(data.tasks, data.habits, todayIso),
    [data.tasks, data.habits, todayIso],
  );
  const momentum = useMemo(
    () => calculateDailyMomentum(data.tasks, data.habits, todayIso),
    [data.tasks, data.habits, todayIso],
  );
  const overdueCount = useMemo(
    () => data.tasks.filter((t) => t.dueDate < todayIso && t.status !== 'done').length,
    [data.tasks, todayIso],
  );
  const solarWindow = useMemo(
    () => getSolarWindowInfo(solarHour, preferences.timeFormat),
    [solarHour, preferences.timeFormat],
  );

  const smartDefaults = useMemo(
    () =>
      getSmartTaskDefaults({
        tasks: data.tasks,
        activeTab: taskTab,
        domainFilter: effectiveDomainFilter,
        enabledModules,
        solarPreferredDomain: solarWindow.preferredDomain,
        solarHour,
        todayIso,
        tomorrowIso,
        selectedDate: selectedCalendarDate,
        fallbackPriority: preferences.defaultTaskPriority,
      }),
    [
      data.tasks,
      taskTab,
      effectiveDomainFilter,
      enabledModules,
      solarWindow.preferredDomain,
      solarHour,
      todayIso,
      tomorrowIso,
      selectedCalendarDate,
      preferences.defaultTaskPriority,
    ],
  );

  const resolvedDomain: DomainType = useMemo(() => {
    const candidate = effectiveDomainFilter ?? domainOverride ?? smartDefaults.domain;
    if (candidate === 'student' && !academicsEnabled) return 'life';
    if (candidate === 'agency' && !agencyEnabled) return 'life';
    return candidate;
  }, [academicsEnabled, agencyEnabled, domainOverride, effectiveDomainFilter, smartDefaults.domain]);

  const resolvedPriority: TaskPriority = priorityOverride ?? smartDefaults.priority;

  const domainOptions = useMemo(
    () => [
      { value: 'life', label: 'Personal' },
      ...(academicsEnabled ? [{ value: 'student', label: 'Academics' }] : []),
      ...(agencyEnabled ? [{ value: 'agency', label: 'Agency' }] : []),
    ],
    [academicsEnabled, agencyEnabled],
  );

  const priorityOptions = [
    { value: 'now', label: 'Now' },
    { value: 'high', label: 'High' },
    { value: 'normal', label: 'Standard' },
    { value: 'quick', label: 'Quick' },
  ];

  const statusOptions = [
    { value: 'todo', label: 'To do' },
    { value: 'doing', label: 'In progress' },
    { value: 'done', label: 'Done' },
  ];

  const filteredTasks = useMemo(() => {
    let base: TaskItem[];
    const isCompleting = (t: TaskItem) => Boolean(completingPhase[t.id]);
    if (selectedCalendarDate !== todayIso && taskTab === 'today') {
      base = data.tasks.filter((t) => t.dueDate === selectedCalendarDate);
    } else {
      switch (taskTab) {
        case 'today':
          base = data.tasks.filter(
            (t) => t.dueDate === todayIso && (t.status !== 'done' || isCompleting(t)),
          );
          break;
        case 'now':
          base = data.tasks.filter(
            (t) => t.priority === 'now' && (t.status !== 'done' || isCompleting(t)),
          );
          break;
        case 'quick':
          base = data.tasks.filter(
            (t) => t.priority === 'quick' && (t.status !== 'done' || isCompleting(t)),
          );
          break;
        case 'done':
          base = data.tasks.filter((t) => t.status === 'done');
          break;
        case 'tomorrow':
          base = data.tasks.filter(
            (t) => t.dueDate === tomorrowIso && (t.status !== 'done' || isCompleting(t)),
          );
          break;
        case 'overdue':
          base = data.tasks.filter(
            (t) => t.dueDate < todayIso && (t.status !== 'done' || isCompleting(t)),
          );
          break;
        default:
          base = data.tasks;
      }
    }
    const prioWeight: Record<TaskPriority, number> = { now: 0, high: 1, normal: 2, quick: 3 };
    const filtered = effectiveDomainFilter
      ? base.filter((t) => t.domain === effectiveDomainFilter)
      : [...base];
    return filtered.sort((a, b) => {
      if ((a.status === 'done') !== (b.status === 'done')) {
        return a.status === 'done' ? 1 : -1;
      }
      const pDiff = prioWeight[a.priority] - prioWeight[b.priority];
      if (pDiff !== 0) return pDiff;
      return a.dueDate.localeCompare(b.dueDate);
    });
  }, [
    data.tasks,
    taskTab,
    todayIso,
    tomorrowIso,
    selectedCalendarDate,
    effectiveDomainFilter,
    completingPhase,
  ]);

  const last7DaysIso = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDaysIso(todayIso, i - 6)),
    [todayIso],
  );

  const currentWeekDays = useMemo(
    () => getWeekDaysIso(todayIso, preferences.weekStartsOn),
    [todayIso, preferences.weekStartsOn],
  );

  const activePlannerDays = useMemo(() => {
    const hasSelected = currentWeekDays.some((d) => d.iso === selectedCalendarDate);
    if (hasSelected) return currentWeekDays;
    return [
      ...currentWeekDays,
      { iso: selectedCalendarDate, label: '', dayNum: selectedCalendarDate.slice(8) },
    ];
  }, [currentWeekDays, selectedCalendarDate]);

  const weekPlannerItems = useMemo(
    () =>
      buildWeeklyPlannerItems({
        data,
        weekDays: activePlannerDays,
        enabledModules,
        overrides: plannerOverrides,
      }),
    [data, activePlannerDays, enabledModules, plannerOverrides],
  );

  const selectedDayPlannerItems = useMemo(
    () => weekPlannerItems.filter((item) => item.date === selectedCalendarDate),
    [weekPlannerItems, selectedCalendarDate],
  );

  const timelineBands = useMemo(
    () => groupDayTimeline(weekPlannerItems, selectedCalendarDate),
    [weekPlannerItems, selectedCalendarDate],
  );

  const selectedDayTotalMinutes = useMemo(
    () => selectedDayPlannerItems.reduce((sum, item) => sum + Math.max(0, item.durationMin), 0),
    [selectedDayPlannerItems],
  );

  const todayPlannerItems = useMemo(
    () => weekPlannerItems.filter((item) => item.date === todayIso),
    [weekPlannerItems, todayIso],
  );

  const workloadBrief = useMemo(
    () =>
      buildDailyWorkloadBrief({
        data,
        todayIso,
        targetDateIso: todayIso,
        dayPlannerItems: todayPlannerItems,
      }),
    [data, todayIso, todayPlannerItems],
  );

  const { activeProjects, orderedHabits } = useMemo(
    () =>
      selectActiveMomentum({
        projects: data.projects,
        tasks: data.tasks,
        habits: data.habits,
        todayIso,
        enabledModules,
        maxProjects: 4,
      }),
    [data.projects, data.tasks, data.habits, todayIso, enabledModules],
  );

  const handleInlineAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = inlineTaskTitle.trim();
    if (!clean) return;
    onAddTask({
      id: makeSafeId('task'),
      title: clean,
      domain: resolvedDomain,
      status: 'todo',
      priority: resolvedPriority,
      dueDate: smartDefaults.dueDate,
      areaId: AREA_BY_DOMAIN[resolvedDomain],
      isExam: false,
    });
    setInlineTaskTitle('');
    setDomainOverride(null);
    setPriorityOverride(null);
  };

  const handleCreateTimeBlock = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = blockTitle.trim();
    if (!clean) return;
    const block = createFocusBlock({
      date: selectedCalendarDate,
      period: blockPeriod,
      title: clean,
      durationMin: blockDuration,
      domain: blockDomain,
    });
    commitPlannerOverrides((prev) => ({
      ...prev,
      focusBlocks: [...prev.focusBlocks, block],
    }));
    setBlockTitle('');
    setBlockComposerOpen(false);
  };

  const handleToggleFocusBlock = (blockId: string) => {
    commitPlannerOverrides((prev) => ({
      ...prev,
      focusBlocks: prev.focusBlocks.map((fb) =>
        fb.id === blockId ? { ...fb, done: !fb.done } : fb,
      ),
    }));
  };

  const handleRemoveFocusBlock = (blockId: string) => {
    commitPlannerOverrides((prev) => ({
      ...prev,
      focusBlocks: prev.focusBlocks.filter((fb) => fb.id !== blockId),
    }));
  };

  const beginEditTask = (task: TaskItem) => {
    setEditDraft({
      id: task.id,
      title: task.title,
      dueDate: task.dueDate,
      domain: task.domain,
      priority: task.priority,
      status: task.status,
    });
  };

  const saveEditTask = () => {
    if (!editDraft) return;
    const clean = editDraft.title.trim();
    if (!clean) {
      setEditDraft(null);
      return;
    }
    onUpdateTask(editDraft.id, {
      title: clean,
      dueDate: editDraft.dueDate || todayIso,
      domain: editDraft.domain,
      areaId: AREA_BY_DOMAIN[editDraft.domain],
      priority: editDraft.priority,
      status: editDraft.status,
    });
    setEditDraft(null);
  };

  const formattedToday = formatDocumentDate();
  const formattedSelectedDate =
    selectedCalendarDate === todayIso
      ? 'Today'
      : selectedCalendarDate === tomorrowIso
        ? 'Tomorrow'
        : formatDocumentDate(selectedCalendarDate);

  const greetingHeading = getTimeOfDayGreeting(Math.floor(solarHour), displayName);
  const topLeadTask =
    data.tasks.find((t) => t.dueDate === todayIso && t.status !== 'done' && t.priority === 'now') ??
    data.tasks.find((t) => t.dueDate === todayIso && t.status !== 'done');

  const celebrationMessage = momentum.isFullClear
    ? 'All daily priorities and habits cleared.'
    : momentum.tasksCleared
      ? 'Today queue cleared.'
      : momentum.habitsCleared
        ? 'Daily habits complete.'
        : null;

  const taskTabOptions = [
    { id: 'today' as const, label: 'Today' },
    { id: 'now' as const, label: 'Priority' },
    { id: 'quick' as const, label: 'Quick' },
    { id: 'tomorrow' as const, label: 'Tomorrow' },
    ...(overdueCount > 0 || taskTab === 'overdue'
      ? [{ id: 'overdue' as const, label: 'Overdue', count: overdueCount }]
      : []),
    { id: 'done' as const, label: 'Done' },
  ];

  const visibleHabits = showAllHabits ? orderedHabits : orderedHabits.slice(0, 6);

  if (isLoading) {
    return <CommandCenterSkeleton />;
  }

  if (isFirstRun) {
    const namedDone = Boolean(
      displayName.trim() &&
        displayName.trim().toLowerCase() !== 'workspace' &&
        displayName.trim().toLowerCase() !== 'oryn',
    );
    const firstRunStepsDone = namedDone ? 1 : 0;
    const firstRunPct = Math.round((firstRunStepsDone / 3) * 100);

    return (
      <ClipPathStageReveal className="oryn-module oryn-module--today oryn-doc pt-6 sm:pt-10 space-y-8">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
          <div className="flex items-center gap-3 min-w-0">
            <IconTile
              entity="accent"
              size="lg"
              icon={<LayoutDashboard className="h-5 w-5" strokeWidth={1.6} />}
            />
            <div className="min-w-0">
              <p data-num="" className="font-mono text-[12px] text-[var(--text-muted)] tabular-nums">
                {todayIso}
              </p>
              <h1 className="text-balance text-[24px] font-semibold tracking-[-0.02em] leading-tight text-[var(--text-primary)]">
                {formattedToday}
              </h1>
              <p className="mt-0.5 text-[14px] text-[var(--text-muted)]">
                Three quick steps to set up your workspace.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <CompletionRing percent={firstRunPct} size={36} strokeWidth={2} />
            <div className="text-right">
              <p data-num="" className="font-mono text-[13px] font-semibold text-[var(--text-primary)] tabular-nums">
                {firstRunStepsDone}/3
              </p>
              <p className="text-[11px] text-[var(--text-muted)]">Complete</p>
            </div>
          </div>
        </div>

        <ol className="divide-y divide-[var(--border-subtle)] border-b border-[var(--border-subtle)]">
          <li className="py-4 space-y-2.5">
            <div className="flex items-center gap-2.5">
              <StatusGlyph status={namedDone ? 'done' : 'todo'} />
              <span className="font-mono text-[12px] text-[var(--text-muted)] tabular-nums">1.</span>
              <span className="text-[14px] font-medium text-[var(--text-primary)]">
                Name your workspace
              </span>
            </div>
            {onUpdateDisplayName && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (workspaceNameDraft.trim()) onUpdateDisplayName(workspaceNameDraft.trim());
                }}
                className="flex items-center gap-2 pl-6"
              >
                <input
                  type="text"
                  aria-label="Workspace display name"
                  value={workspaceNameDraft}
                  onChange={(e) => setWorkspaceNameDraft(e.target.value)}
                  placeholder="e.g. Alex Studio"
                  className="ui-input h-8 min-w-0 flex-1 max-w-xs px-2.5 text-[13px]"
                />
                <ActionButton
                  type="submit"
                  variant="secondary"
                  size="sm"
                  disabled={!workspaceNameDraft.trim() || workspaceNameDraft.trim() === displayName.trim()}
                >
                  Save
                </ActionButton>
              </form>
            )}
          </li>

          <li className="py-4 space-y-2.5">
            <div className="flex items-center gap-2.5">
              <StatusGlyph status="todo" />
              <span className="font-mono text-[12px] text-[var(--text-muted)] tabular-nums">2.</span>
              <span className="text-[14px] font-medium text-[var(--text-primary)]">
                Add your first task
              </span>
            </div>
            <form onSubmit={handleInlineAddTask} className="flex items-center gap-2 pl-6">
              <input
                type="text"
                aria-label="First scheduled task"
                value={inlineTaskTitle}
                onChange={(e) => setInlineTaskTitle(e.target.value)}
                placeholder="Write a concrete task for today"
                className="ui-input h-8 min-w-0 flex-1 max-w-md px-2.5 text-[13px]"
              />
              <ActionButton
                type="submit"
                variant="primary"
                size="sm"
                shortcut="↵"
                disabled={!inlineTaskTitle.trim()}
              >
                Add
              </ActionButton>
            </form>
            <div className="flex flex-wrap items-center gap-1.5 pl-6">
              <span className="text-[11px] text-[var(--text-faint)]">Quick pick:</span>
              {['Plan top 3 priorities', 'Deep work 90m', 'Clear open inbox'].map((template) => (
                <button
                  key={template}
                  type="button"
                  onClick={() =>
                    onAddTask({
                      id: makeSafeId('task'),
                      title: template,
                      domain: 'life',
                      status: 'todo',
                      priority: 'high',
                      dueDate: todayIso,
                      areaId: AREA_BY_DOMAIN.life,
                      isExam: false,
                    })
                  }
                  className="rounded-[var(--radius-control)] border border-[var(--border-default)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] text-[var(--text-secondary)] hover:border-[var(--accent-primary-border)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                >
                  + {template}
                </button>
              ))}
            </div>
          </li>

          <li className="py-4 space-y-2.5">
            <div className="flex items-center gap-2.5">
              <StatusGlyph status="todo" />
              <span className="font-mono text-[12px] text-[var(--text-muted)] tabular-nums">3.</span>
              <span className="text-[14px] font-medium text-[var(--text-primary)]">
                Create your first habit
              </span>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const clean = firstHabitDraft.trim();
                if (!clean) return;
                if (onAddHabit) {
                  onAddHabit({
                    id: makeSafeId('habit'),
                    title: clean,
                    category: 'Productivity',
                    polarity: 'good',
                    targetDaysPerMonth: 24,
                    completedDates: [],
                  });
                  setFirstHabitDraft('');
                } else {
                  onOpenQuickCapture('habit');
                }
              }}
              className="flex items-center gap-2 pl-6"
            >
              <input
                type="text"
                aria-label="First daily habit"
                value={firstHabitDraft}
                onChange={(e) => setFirstHabitDraft(e.target.value)}
                placeholder="e.g. 45 minutes deep reading"
                className="ui-input h-8 min-w-0 flex-1 max-w-md px-2.5 text-[13px]"
              />
              <ActionButton
                type="submit"
                variant="secondary"
                size="sm"
                disabled={!firstHabitDraft.trim()}
              >
                Create
              </ActionButton>
            </form>
            {onAddHabit && (
              <div className="flex flex-wrap items-center gap-1.5 pl-6">
                <span className="text-[11px] text-[var(--text-faint)]">Quick pick:</span>
                {[
                  { title: 'Read 20 pages', category: 'Personal' },
                  { title: 'Strength session', category: 'Fitness' },
                  { title: '90m Deep work', category: 'Productivity' },
                ].map((tpl) => (
                  <button
                    key={tpl.title}
                    type="button"
                    onClick={() =>
                      onAddHabit({
                        id: makeSafeId('habit'),
                        title: tpl.title,
                        category: tpl.category,
                        polarity: 'good',
                        targetDaysPerMonth: 24,
                        completedDates: [],
                      })
                    }
                    className="rounded-[var(--radius-control)] border border-[var(--border-default)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] text-[var(--text-secondary)] hover:border-[var(--accent-primary-border)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                  >
                    + {tpl.title}
                  </button>
                ))}
              </div>
            )}
          </li>
        </ol>

        <div className="flex flex-wrap items-center gap-3 text-[13px] text-[var(--text-muted)]">
          <ActionButton
            variant="secondary"
            size="sm"
            onClick={() => onOpenQuickCapture('task')}
          >
            Open quick capture
          </ActionButton>
          {onOpenDataModal && (
            <ActionButton
              variant="ghost"
              size="sm"
              onClick={onOpenDataModal}
            >
              Import backup or load sample
            </ActionButton>
          )}
        </div>
      </ClipPathStageReveal>
    );
  }

  const renderEditorialGreeting = () => (
    <header className="oryn-surface relative overflow-hidden rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
      <div className="flex flex-col gap-6 p-6 sm:flex-row sm:items-center sm:justify-between sm:px-8 sm:py-7">
        <div className="min-w-0 flex-1 space-y-2.5">
          <p className="inline-flex flex-wrap items-center gap-2 font-mono text-[10.5px] uppercase tracking-[0.07em] text-[var(--text-muted)]">
            <Clock3
              className="h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]"
              strokeWidth={1.6}
              aria-hidden="true"
            />
            <span>{solarWindow.windowLabel}</span>
            <span className="text-[var(--text-faint)]" aria-hidden="true">
              ·
            </span>
            <span data-num="" className="tabular-nums">
              {todayIso}
            </span>
          </p>

          <h1 className="text-balance text-[26px] font-semibold leading-[1.15] tracking-[-0.025em] text-[var(--text-primary)] sm:text-[32px]">
            {greetingHeading}
          </h1>

          {/* Real-data workload brief */}
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[14px] text-[var(--text-secondary)]">
            {workloadBrief.summarySegments.length > 0 ? (
              workloadBrief.summarySegments.map((segment, idx) => (
                <React.Fragment key={segment}>
                  {idx > 0 && (
                    <span className="text-[var(--text-faint)]" aria-hidden="true">
                      ·
                    </span>
                  )}
                  <span data-num="" className="tabular-nums">
                    {segment}
                  </span>
                </React.Fragment>
              ))
            ) : progress.tasksTotalToday > 0 ? (
              <span>All scheduled priorities for today are complete.</span>
            ) : (
              <span>No priorities or blocks scheduled for today yet.</span>
            )}

            {workloadBrief.overdueCount > 0 && (
              <>
                <span className="text-[var(--text-faint)]" aria-hidden="true">
                  ·
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCalendarDate(todayIso);
                    setTaskTab('overdue');
                  }}
                  className="font-medium text-[var(--semantic-danger)] hover:underline cursor-pointer tabular-nums whitespace-nowrap"
                >
                  {workloadBrief.overdueCount} overdue
                </button>
              </>
            )}
          </p>

          {/* Primary lead action when there is an open priority today */}
          {topLeadTask && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => handleAnimatedToggleTask(topLeadTask)}
                title="Mark top priority complete"
                className="group inline-flex max-w-full items-center gap-2.5 rounded-[4px] border border-[var(--border-default)] bg-[var(--bg-sunken)] py-1.5 pl-2.5 pr-3 text-left transition-colors hover:border-[var(--accent-primary-border)] hover:bg-[var(--accent-primary-soft)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]"
              >
                <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-[var(--border-strong)] transition-colors group-hover:border-[var(--accent-primary)] group-hover:bg-[var(--accent-primary)]">
                  <CheckCircle2
                    className="h-3 w-3 text-[var(--text-on-accent)] opacity-0 transition-opacity group-hover:opacity-100"
                    strokeWidth={2.4}
                  />
                </span>
                <span className="font-mono text-[10px] uppercase tracking-[0.07em] text-[var(--text-muted)] shrink-0">
                  Next priority
                </span>
                <DomainDot domain={topLeadTask.domain} />
                <span className="truncate text-[13px] font-medium text-[var(--text-primary)]">
                  {topLeadTask.title}
                </span>
              </button>

              <ActionButton
                variant="secondary"
                size="sm"
                icon={<Timer className="h-3.5 w-3.5 text-[var(--accent-primary)]" strokeWidth={1.6} />}
                onClick={() => setCanvasMode('focus')}
              >
                Focus sprint
              </ActionButton>
            </div>
          )}
        </div>

        {/* Single real-data completion anchor */}
        <button
          type="button"
          onClick={() => {
            setSelectedCalendarDate(todayIso);
            setCanvasMode('today');
            setTaskTab('today');
          }}
          title="View today's full execution queue"
          className="flex shrink-0 items-center gap-4 self-start rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-floating)]/70 px-5 py-3.5 text-left transition-colors hover:border-[var(--border-default)] hover:bg-[var(--bg-floating)] cursor-pointer sm:self-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]"
        >
          <span className="relative flex items-center justify-center">
            <CompletionRing percent={progress.overallPercent} size={64} strokeWidth={4} />
            <span
              data-testid="daily-progress-percent"
              className="absolute text-[16px] font-semibold leading-none tracking-[-0.02em] text-[var(--text-primary)] tabular-nums"
            >
              <RollingNumber value={progress.overallPercent} suffix="%" />
            </span>
          </span>
          <span className="flex flex-col gap-0.5 text-[12px]">
            <span className="font-mono text-[10px] font-medium uppercase tracking-[0.07em] text-[var(--text-muted)]">
              Daily completion
            </span>
            <span data-num="" className="font-mono text-[var(--text-primary)] tabular-nums">
              {progress.tasksCompletedToday}/{progress.tasksTotalToday} tasks
            </span>
            <span data-num="" className="font-mono text-[var(--text-muted)] tabular-nums">
              {progress.habitsCompletedToday}/{progress.habitsTotal} habits
            </span>
          </span>
        </button>
      </div>

      <div className="px-6 pb-4 pt-1 sm:px-8">
        <MotionProgressBar
          percent={momentum.overallPercent}
          accent={momentum.isFullClear ? 'success' : 'accent'}
          heightClass="h-[2px]"
          ariaLabel="Daily completion progress"
        />
        {celebrationMessage && (
          <p
            role="status"
            className="mt-2.5 inline-flex items-center gap-1.5 rounded-[4px] border border-[var(--semantic-success)]/30 bg-[var(--semantic-success-soft)] px-2.5 py-1 text-[12px] text-[var(--chart-income)]"
          >
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" strokeWidth={1.6} />
            <span>{celebrationMessage}</span>
          </p>
        )}
      </div>
    </header>
  );

  const renderPrioritiesSection = (includeInlineAdd: boolean) => (
    <section
      aria-label="Today's priorities"
      className="oryn-surface rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-baseline gap-2.5 min-w-0">
          <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
            {selectedCalendarDate === todayIso
              ? "Today's priorities"
              : `Priorities · ${formattedSelectedDate}`}
          </h2>
          <span data-num="" className="font-mono text-[12px] text-[var(--text-muted)] tabular-nums">
            {filteredTasks.length}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {effectiveDomainFilter && (
            <Chip
              active
              onClick={() => setDomainFilter(null)}
              label={`${domainMeta(effectiveDomainFilter).label} ×`}
            />
          )}
          {selectedCalendarDate !== todayIso && (
            <button
              type="button"
              onClick={() => setSelectedCalendarDate(todayIso)}
              className="text-[12px] font-medium text-[var(--accent-primary)] hover:underline cursor-pointer whitespace-nowrap"
            >
              Back to today
            </button>
          )}
          <SegmentedControl
            layoutId="cc-task-tabs"
            ariaLabel="Task queue filter"
            value={taskTab}
            onChange={(next) => {
              setSelectedCalendarDate(todayIso);
              setTaskTab(next);
            }}
            options={taskTabOptions}
          />
        </div>
      </div>

      {includeInlineAdd && (
        <form
          onSubmit={handleInlineAddTask}
          className="flex flex-wrap items-center gap-2 rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-sunken)] px-3 py-2"
        >
          <Plus className="h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]" strokeWidth={1.7} />
          <input
            ref={quickTaskInputRef}
            type="text"
            aria-label="Quick add task"
            value={inlineTaskTitle}
            onChange={(e) => setInlineTaskTitle(e.target.value)}
            placeholder={`Capture a priority for ${smartDefaults.dueLabel.toLowerCase()}...`}
            className="min-w-[160px] flex-1 bg-transparent text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          <div className="flex items-center gap-1.5 shrink-0">
            <PillSelect
              aria-label="Quick add task priority"
              value={resolvedPriority}
              onChange={(e) => setPriorityOverride(e.target.value as TaskPriority)}
              options={priorityOptions}
            />
            <PillSelect
              aria-label="Quick add task domain"
              value={resolvedDomain}
              onChange={(e) => {
                setDomainFilter(null);
                setDomainOverride(e.target.value as DomainType);
              }}
              options={domainOptions}
            />
            <ActionButton
              type="submit"
              variant="primary"
              size="xs"
              disabled={!inlineTaskTitle.trim()}
            >
              Add
            </ActionButton>
          </div>
        </form>
      )}

      {filteredTasks.length === 0 ? (
        <EmptyState
          artwork="tasks"
          title="No priorities in this queue"
          description="Capture a task above or switch filters to review upcoming work."
          action={
            <ActionButton
              size="xs"
              variant="secondary"
              onClick={() => quickTaskInputRef.current?.focus({ preventScroll: true })}
            >
              Add a priority
            </ActionButton>
          }
        />
      ) : (
        <ul className="space-y-1">
          {filteredTasks.map((task, rowIdx) => {
            const phase = completingPhase[task.id];
            const isDone = task.status === 'done' || Boolean(phase);
            const isEditing = editDraft?.id === task.id;
            const matchesSolarWindow =
              solarScrubbed &&
              !isDone &&
              (task.domain === solarWindow.preferredDomain ||
                task.priority === solarWindow.preferredPriority);

            if (isEditing && editDraft) {
              return (
                <li key={task.id} className="py-1.5">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      saveEditTask();
                    }}
                    className="flex flex-wrap items-center gap-1.5 rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-active)] px-2.5 py-2"
                  >
                    <input
                      ref={editTitleInputRef}
                      type="text"
                      aria-label="Edit task title"
                      value={editDraft.title}
                      onChange={(e) =>
                        setEditDraft((prev) =>
                          prev ? { ...prev, title: e.target.value } : prev,
                        )
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          e.preventDefault();
                          setEditDraft(null);
                        }
                      }}
                      className="min-w-[160px] flex-1 bg-transparent text-[13px] text-[var(--text-primary)] focus:outline-none"
                    />
                    <PillSelect
                      aria-label="Edit task domain"
                      value={editDraft.domain}
                      onChange={(e) =>
                        setEditDraft((prev) =>
                          prev ? { ...prev, domain: e.target.value as DomainType } : prev,
                        )
                      }
                      options={domainOptions}
                    />
                    <DatePill
                      ariaLabel="Edit task due date"
                      value={editDraft.dueDate}
                      onChange={(nextIso) =>
                        setEditDraft((prev) => (prev ? { ...prev, dueDate: nextIso } : prev))
                      }
                    />
                    <PillSelect
                      aria-label="Edit task priority"
                      value={editDraft.priority}
                      onChange={(e) =>
                        setEditDraft((prev) =>
                          prev
                            ? { ...prev, priority: e.target.value as TaskPriority }
                            : prev,
                        )
                      }
                      options={priorityOptions}
                    />
                    <PillSelect
                      aria-label="Edit task status"
                      value={editDraft.status}
                      onChange={(e) =>
                        setEditDraft((prev) =>
                          prev ? { ...prev, status: e.target.value as TaskStatus } : prev,
                        )
                      }
                      options={statusOptions}
                    />
                    <ActionButton type="submit" variant="primary" size="xs">
                      Save
                    </ActionButton>
                    <IconButton
                      size="xs"
                      onClick={() => setEditDraft(null)}
                      aria-label="Cancel task edit"
                    >
                      <X className="h-3.5 w-3.5" />
                    </IconButton>
                  </form>
                </li>
              );
            }

            return (
              <li
                key={task.id}
                data-collapsing={phase === 'collapse' ? 'true' : 'false'}
                style={
                  !hasPainted
                    ? { transitionDelay: `${Math.min(rowIdx, 8) * 20}ms` }
                    : undefined
                }
                className="oryn-row-collapse"
              >
                <div
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData('text/plain', task.id);
                    e.dataTransfer.effectAllowed = 'move';
                    setDraggingTaskId(task.id);
                  }}
                  onDragEnd={() => {
                    setDraggingTaskId(null);
                  }}
                  className={`oryn-row-collapse-inner group flex min-h-11 items-center justify-between gap-3 rounded-[4px] px-3 -mx-3 py-2 transition-colors ${
                    matchesSolarWindow ? 'bg-[var(--bg-active)]' : 'hover:bg-[var(--bg-hover)]/80'
                  } ${draggingTaskId === task.id ? 'opacity-45' : ''}`}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={isDone}
                      aria-label={`Toggle task ${task.title}`}
                      onClick={() => handleAnimatedToggleTask(task)}
                      className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[4px] hover:bg-[var(--bg-hover)] cursor-pointer"
                    >
                      <StatusGlyph status={isDone ? 'done' : task.status} />
                    </button>
                    <DomainDot domain={task.domain} />
                    <button
                      type="button"
                      onClick={() => beginEditTask(task)}
                      className={`min-w-0 truncate text-left text-[13.5px] cursor-pointer ${
                        isDone ? 'text-[var(--text-muted)]' : 'text-[var(--text-primary)]'
                      }`}
                    >
                      <span
                        className="oryn-strike-line truncate"
                        data-struck={isDone ? 'true' : 'false'}
                      >
                        {task.title}
                      </span>
                    </button>
                    <span className="hidden sm:inline shrink-0 text-[12px] text-[var(--text-faint)]">
                      · {domainMeta(task.domain).label}
                    </span>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <div className="flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
                      <IconButton
                        size="xs"
                        onClick={() => beginEditTask(task)}
                        aria-label={`Edit task ${task.title}`}
                        title="Edit"
                      >
                        <Pencil className="h-3.5 w-3.5" strokeWidth={1.5} />
                      </IconButton>
                      {!isDone && (
                        <IconButton
                          size="xs"
                          onClick={() => onRescheduleTask(task.id, tomorrowIso)}
                          aria-label={`Move ${task.title} to tomorrow`}
                          title="Move to tomorrow"
                        >
                          <CalendarClock className="h-3.5 w-3.5" strokeWidth={1.5} />
                        </IconButton>
                      )}
                      <IconButton
                        size="xs"
                        onClick={() => onDeleteTask(task.id)}
                        aria-label={`Delete task ${task.title}`}
                        title="Delete"
                        className="hover:text-[var(--semantic-danger)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                      </IconButton>
                    </div>

                    <button
                      type="button"
                      onClick={() => onCycleTaskPriority(task.id)}
                      title={`Priority: ${PRIORITY_LABEL[task.priority]} (click to cycle)`}
                      aria-label={`Cycle priority, currently ${PRIORITY_LABEL[task.priority]}`}
                      className="inline-flex h-6 w-6 items-center justify-center rounded-[4px] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                    >
                      <PriorityGlyph priority={task.priority} />
                    </button>
                    <span
                      data-num=""
                      className={`font-mono text-[12px] tabular-nums ${
                        task.dueDate < todayIso && !isDone
                          ? 'text-[var(--semantic-danger)]'
                          : 'text-[var(--text-muted)]'
                      }`}
                    >
                      {task.dueDate.slice(5)}
                    </span>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );

  const renderTimelineSection = (compact = false) => (
    <section
      ref={compact ? undefined : timelineSectionRef}
      aria-label="Today's timeline"
      className="oryn-surface rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-baseline gap-2.5 min-w-0">
          <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
            {selectedCalendarDate === todayIso
              ? "Today's timeline"
              : `Schedule · ${formattedSelectedDate}`}
          </h2>
          {selectedDayPlannerItems.length > 0 && (
            <span
              data-num=""
              className="font-mono text-[12px] text-[var(--text-muted)] tabular-nums"
            >
              {selectedDayPlannerItems.length}{' '}
              {selectedDayPlannerItems.length === 1 ? 'block' : 'blocks'}
              {selectedDayTotalMinutes > 0
                ? ` · ${formatCommittedDuration(selectedDayTotalMinutes)}`
                : ''}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <ActionButton
            variant="ghost"
            size="xs"
            icon={<Plus className="h-3.5 w-3.5" strokeWidth={1.6} />}
            onClick={() => setBlockComposerOpen((v) => !v)}
          >
            Time block
          </ActionButton>
          {compact && (
            <button
              type="button"
              onClick={() => {
                setMomentumDrawerOpen(false);
                setCanvasMode('overview');
              }}
              className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--accent-primary)] hover:underline cursor-pointer whitespace-nowrap"
            >
              <span>Week schedule</span>
              <ArrowRight className="h-3 w-3" strokeWidth={1.8} />
            </button>
          )}
        </div>
      </div>

      <CollapsiblePanel open={blockComposerOpen}>
        <form
          onSubmit={handleCreateTimeBlock}
          className="mb-3 flex flex-wrap items-center gap-2 rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-sunken)] px-3 py-2.5"
        >
          <input
            ref={blockTitleInputRef}
            type="text"
            aria-label="Time block title"
            value={blockTitle}
            onChange={(e) => setBlockTitle(e.target.value)}
            placeholder={`Schedule a block for ${formattedSelectedDate.toLowerCase()}...`}
            className="min-w-[170px] flex-1 bg-transparent text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          <PillSelect
            aria-label="Time block period"
            value={blockPeriod}
            onChange={(e) =>
              setBlockPeriod(e.target.value as Exclude<PlannerPeriod, 'all-day'>)
            }
            options={[
              { value: 'morning', label: 'Morning' },
              { value: 'afternoon', label: 'Afternoon' },
              { value: 'evening', label: 'Evening' },
            ]}
          />
          <PillSelect
            aria-label="Time block duration"
            value={String(blockDuration)}
            onChange={(e) => setBlockDuration(Number(e.target.value))}
            options={[
              { value: '25', label: '25m' },
              { value: '45', label: '45m' },
              { value: '60', label: '60m' },
              { value: '90', label: '90m' },
            ]}
          />
          <PillSelect
            aria-label="Time block domain"
            value={blockDomain}
            onChange={(e) => setBlockDomain(e.target.value as DomainType)}
            options={domainOptions}
          />
          <ActionButton
            type="submit"
            variant="primary"
            size="xs"
            disabled={!blockTitle.trim()}
          >
            Save block
          </ActionButton>
          <IconButton
            size="xs"
            aria-label="Close time block form"
            onClick={() => setBlockComposerOpen(false)}
          >
            <X className="h-3.5 w-3.5" />
          </IconButton>
        </form>
      </CollapsiblePanel>

      {timelineBands.length === 0 ? (
        <div className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-6 text-center space-y-2">
          <p className="text-[13px] font-medium text-[var(--text-primary)]">
            No scheduled blocks for {formattedSelectedDate.toLowerCase()}
          </p>
          <p className="text-[12px] text-[var(--text-muted)]">
            Dated tasks, gym sessions, client follow-ups, and custom focus blocks appear
            here in chronological bands.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1.5">
            <ActionButton
              size="xs"
              variant="secondary"
              onClick={() => setBlockComposerOpen(true)}
            >
              Schedule a time block
            </ActionButton>
          </div>
        </div>
      ) : (
        <div className="border-b border-[var(--border-subtle)]">
          {timelineBands.map((band) => (
            <div
              key={band.meta.id}
              className="grid grid-cols-1 gap-2 border-t border-[var(--border-subtle)] py-3 sm:grid-cols-[148px_minmax(0,1fr)] sm:gap-5"
            >
              <div className="flex items-baseline justify-between sm:block">
                <p className="text-[13px] font-medium text-[var(--text-primary)]">
                  {band.meta.label}
                </p>
                <p
                  data-num=""
                  className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums"
                >
                  {band.meta.windowLabel}
                </p>
              </div>

              <ul className="space-y-1">
                {band.items.map((item) => {
                  const canToggle = item.canToggle && item.sourceId;
                  return (
                    <li
                      key={item.id}
                      className="group flex min-h-11 items-center justify-between gap-3 rounded-[4px] px-2.5 -mx-2.5 py-2 transition-colors hover:bg-[var(--bg-hover)]/75"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-2.5">
                        {canToggle ? (
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={item.completed}
                            aria-label={`Toggle scheduled item ${item.title}`}
                            onClick={() => {
                              if (item.kind === 'focus' && item.sourceId) {
                                handleToggleFocusBlock(item.sourceId);
                              } else if (item.sourceId) {
                                onToggleTask(item.sourceId);
                              }
                            }}
                            className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-[4px] border border-[var(--border-strong)] hover:border-[var(--accent-primary)] transition-colors cursor-pointer"
                          >
                            {item.completed && (
                              <Check
                                className="h-3 w-3 text-[var(--accent-primary)]"
                                strokeWidth={2.5}
                              />
                            )}
                          </button>
                        ) : (
                          <span
                            className="inline-flex h-5 w-5 shrink-0 items-center justify-center"
                            aria-hidden="true"
                          >
                            <DomainDot domain={item.domain} />
                          </span>
                        )}

                        <div className="min-w-0 flex-1">
                          <p
                            className={`truncate text-[13px] font-medium ${
                              item.completed
                                ? 'line-through text-[var(--text-muted)]'
                                : 'text-[var(--text-primary)]'
                            }`}
                          >
                            {item.title}
                          </p>
                          <p className="flex flex-wrap items-center gap-1.5 text-[11.5px] text-[var(--text-muted)]">
                            <span className="truncate">{item.subtitle}</span>
                            {item.durationMin > 0 && (
                              <>
                                <span className="text-[var(--text-faint)]" aria-hidden="true">
                                  ·
                                </span>
                                <span data-num="" className="font-mono tabular-nums">
                                  {formatCommittedDuration(item.durationMin)}
                                </span>
                              </>
                            )}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        {item.kind === 'focus' && item.sourceId ? (
                          <IconButton
                            size="xs"
                            aria-label={`Remove focus block ${item.title}`}
                            onClick={() => handleRemoveFocusBlock(item.sourceId!)}
                            className="opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 hover:text-[var(--semantic-danger)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                          </IconButton>
                        ) : (
                          item.targetView !== 'command' && (
                            <button
                              type="button"
                              onClick={() => {
                                setMomentumDrawerOpen(false);
                                onNavigate(item.targetView);
                              }}
                              className="text-[12px] text-[var(--text-muted)] hover:text-[var(--text-primary)] opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity cursor-pointer whitespace-nowrap"
                            >
                              Open
                            </button>
                          )
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );

  const renderHabitsAndProjectsPanel = (includeTaskExecution: boolean) => (
    <section
      aria-label="Active momentum"
      className="oryn-surface rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-6"
    >
      {/* Daily Habits */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-baseline gap-2">
            <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
              Daily habits
            </h2>
            <span
              data-num=""
              data-testid="daily-habits-ratio"
              className="font-mono text-[12px] text-[var(--text-muted)] tabular-nums"
            >
              {progress.habitsCompletedToday}/{progress.habitsTotal}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setMomentumDrawerOpen(false);
              onNavigate('habits');
            }}
            className="text-[12px] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer whitespace-nowrap"
          >
            All habits
          </button>
        </div>

        {orderedHabits.length === 0 ? (
          <div className="flex items-center justify-between gap-2 rounded-[4px] border border-[var(--border-subtle)] px-3 py-2.5">
            <span className="text-[12px] text-[var(--text-muted)]">
              No daily habits set up.
            </span>
            <ActionButton
              size="xs"
              variant="ghost"
              onClick={() => onOpenQuickCapture('habit')}
            >
              Add habit
            </ActionButton>
          </div>
        ) : (
          <>
            <ul className="space-y-1">
              {visibleHabits.map((habit) => {
                const checkedToday = habit.completedDates.includes(todayIso);
                const dotDays = last7DaysIso.map((iso) => ({
                  iso,
                  done: habit.completedDates.includes(iso),
                  isToday: iso === todayIso,
                }));
                return (
                  <li
                    key={habit.id}
                    className="flex min-h-11 items-center justify-between gap-2 rounded-[4px] px-2.5 -mx-2.5 py-1.5 transition-colors hover:bg-[var(--bg-hover)]/75"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <TactileCheckbox
                        checked={checkedToday}
                        onToggle={() => onToggleHabitToday(habit.id)}
                        ariaLabel={`Toggle habit ${habit.title}`}
                      />
                      <span
                        className={`truncate text-[13px] ${
                          checkedToday
                            ? 'line-through text-[var(--text-muted)]'
                            : 'text-[var(--text-primary)]'
                        }`}
                      >
                        {habit.title}
                      </span>
                    </div>
                    <HabitStreakDots days={dotDays} className="shrink-0" />
                  </li>
                );
              })}
            </ul>
            {orderedHabits.length > 6 && (
              <button
                type="button"
                onClick={() => setShowAllHabits((v) => !v)}
                className="text-[12px] text-[var(--accent-primary)] hover:underline cursor-pointer"
              >
                {showAllHabits
                  ? 'Show fewer'
                  : `Show all ${orderedHabits.length} habits`}
              </button>
            )}
          </>
        )}
      </div>

      {/* Live task priority matrix / status lanes */}
      {includeTaskExecution && (
        <section className="space-y-3 border-t border-[var(--border-subtle)] pt-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">Task execution</h2>
              <p className="text-[11px] text-[var(--text-muted)]">Live workspace tasks · updates sync immediately.</p>
            </div>
            <SegmentedControl
              layoutId="command-task-workspace"
              ariaLabel="Task execution view"
              value={taskWorkspaceView}
              onChange={setTaskWorkspaceView}
              options={[
                { id: 'matrix', label: 'Matrix' },
                { id: 'kanban', label: 'Board' },
              ]}
            />
          </div>
          <AnimatePresence mode="wait" initial={false}>
            {taskWorkspaceView === 'matrix' ? (
              <motion.div
                key="task-priority-matrix"
                initial={{ opacity: 0, y: 7 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              >
                <div className="grid grid-cols-2 gap-px overflow-hidden border border-[var(--border-subtle)] bg-[var(--border-subtle)]">
                  {[
                    { title: 'Do first', urgent: true, important: true },
                    { title: 'Schedule', urgent: false, important: true },
                    { title: 'Quick response', urgent: true, important: false },
                    { title: 'Later', urgent: false, important: false },
                  ].map((quadrant) => {
                    const items = data.tasks
                      .filter((task) => {
                        const urgent = task.status !== 'done' && task.dueDate <= todayIso;
                        const important = task.priority === 'now' || task.priority === 'high';
                        return urgent === quadrant.urgent && important === quadrant.important;
                      })
                      .slice(0, 4);
                    return (
                      <div key={quadrant.title} className="min-h-[104px] space-y-2 bg-[var(--bg-surface)] p-2.5">
                        <h3 className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
                          {quadrant.title}
                        </h3>
                        {items.length ? (
                          items.map((task) => (
                            <button
                              key={task.id}
                              type="button"
                              onClick={() => onToggleTask(task.id)}
                              title="Mark task complete"
                              className="block w-full truncate text-left text-[11px] text-[var(--text-primary)] hover:text-[var(--accent-primary)] cursor-pointer"
                            >
                              {task.status === 'done' ? '✓ ' : '○ '}
                              {task.title}
                            </button>
                          ))
                        ) : (
                          <p className="text-[10px] text-[var(--text-faint)]">Clear</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </motion.div>
            ) : (
              <motion.div
                key="task-status-board"
                initial={{ opacity: 0, y: 7 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              >
                <LayoutGroup>
                  <div className="grid grid-cols-3 gap-2">
                    {([
                      { id: 'todo', label: 'To do', next: 'doing' },
                      { id: 'doing', label: 'Doing', next: 'done' },
                      { id: 'done', label: 'Done', next: 'todo' },
                    ] as const).map((lane) => {
                      const items = data.tasks.filter((task) => task.status === lane.id).slice(0, 5);
                      return (
                        <motion.div
                          layout
                          key={lane.id}
                          className="min-h-[110px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2"
                        >
                          <div className="mb-2 flex items-center justify-between">
                            <h3 className="text-[10px] font-semibold text-[var(--text-primary)]">
                              {lane.label}
                            </h3>
                            <span className="font-mono text-[10px] text-[var(--text-muted)]">
                              {data.tasks.filter((task) => task.status === lane.id).length}
                            </span>
                          </div>
                          {items.map((task) => (
                            <motion.button
                              layoutId={`command-task-${task.id}`}
                              key={task.id}
                              type="button"
                              onClick={() => onUpdateTask(task.id, { status: lane.next })}
                              whileHover={{ x: 2 }}
                              whileTap={{ scale: 0.985 }}
                              transition={{ layout: { type: 'spring', stiffness: 430, damping: 34 } }}
                              className="mb-1 block w-full truncate border-t border-[var(--border-subtle)] py-1.5 text-left text-[10px] text-[var(--text-secondary)] hover:text-[var(--accent-primary)] cursor-pointer"
                            >
                              {task.title} →
                            </motion.button>
                          ))}
                        </motion.div>
                      );
                    })}
                  </div>
                </LayoutGroup>
              </motion.div>
            )}
          </AnimatePresence>
        </section>
      )}

      {/* Active Projects & Goals */}
      <div className="space-y-3 border-t border-[var(--border-subtle)] pt-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
            Active projects
          </h2>
          <button
            type="button"
            onClick={() => {
              setMomentumDrawerOpen(false);
              onNavigate('projects');
            }}
            className="text-[12px] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer whitespace-nowrap"
          >
            All projects
          </button>
        </div>

        {activeProjects.length === 0 ? (
          <div className="flex items-center justify-between gap-2 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-sunken)] px-3.5 py-3">
            <span className="text-[12px] text-[var(--text-muted)]">
              No active projects right now.
            </span>
            <ActionButton
              size="xs"
              variant="ghost"
              onClick={() => {
                setMomentumDrawerOpen(false);
                onNavigate('projects');
              }}
            >
              Open projects
            </ActionButton>
          </div>
        ) : (
          <ul className="space-y-1">
            {activeProjects.map(({ project, progressPercent, openTaskCount }) => (
              <li key={project.id}>
                <button
                  type="button"
                  onClick={() => {
                    setMomentumDrawerOpen(false);
                    onNavigate('projects');
                  }}
                  className="w-full space-y-1.5 rounded-[4px] px-2.5 -mx-2.5 py-2.5 text-left hover:bg-[var(--bg-hover)]/75 transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-2">
                      <DomainDot domain={project.domain} />
                      <span className="truncate text-[13px] font-medium text-[var(--text-primary)]">
                        {project.title}
                      </span>
                    </span>
                    <span
                      data-num=""
                      className="shrink-0 font-mono text-[12px] text-[var(--text-muted)] tabular-nums"
                    >
                      {progressPercent !== null
                        ? `${progressPercent}%`
                        : openTaskCount > 0
                          ? `${openTaskCount} open`
                          : project.quarter}
                    </span>
                  </div>
                  {progressPercent !== null && (
                    <MotionProgressBar percent={progressPercent} accent="accent" />
                  )}
                  <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-faint)]">
                    <span>
                      {project.kind === 'goal'
                        ? 'Goal'
                        : project.kind === 'milestone'
                          ? 'Milestone'
                          : 'Project'}
                    </span>
                    {project.dueDate && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span data-num="" className="font-mono tabular-nums">
                          Due {project.dueDate.slice(5)}
                        </span>
                      </>
                    )}
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );

  return (
    <ClipPathStageReveal className="oryn-module oryn-module--today oryn-doc-wide w-full space-y-8">
      {/* Top Workspace Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl
          layoutId="cc-canvas-mode"
          ariaLabel="Overview sections"
          controlsPanels
          panelIdPrefix="cc-view"
          value={canvasMode}
          onChange={setCanvasMode}
          options={[
            { id: 'overview', label: 'Overview' },
            {
              id: 'today',
              label: 'Today',
              count: Math.max(0, progress.tasksTotalToday - progress.tasksCompletedToday),
            },
            { id: 'focus', label: 'Focus' },
          ]}
        />

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
            <span data-num="" className="tabular-nums whitespace-nowrap">
              {formattedToday}
            </span>
            <span className="text-[var(--text-faint)]" aria-hidden="true">
              ·
            </span>
            <span data-num="" className="tabular-nums whitespace-nowrap">
              {solarWindow.timeLabel}
            </span>
          </div>
          <ActionButton
            variant="secondary"
            size="xs"
            icon={<PanelRightOpen className="h-3.5 w-3.5 text-[var(--accent-primary)]" strokeWidth={1.6} />}
            onClick={() => setMomentumDrawerOpen(true)}
            aria-expanded={momentumDrawerOpen}
          >
            Momentum &amp; Focus
          </ActionButton>
        </div>
      </div>

      {/* Single-Mode Active Canvas */}
      <div
        key={canvasMode}
        role="tabpanel"
        id={`cc-view-panel-${canvasMode}`}
        aria-labelledby={`cc-view-tab-${canvasMode}`}
        className="oryn-view-enter space-y-8"
      >
        {canvasMode === 'overview' && (
          <>
            {/* 1. Quiet Editorial Greeting */}
            {renderEditorialGreeting()}

            {/* 2. Sleek 52px Daily Capacity Scrub Bar */}
            <DailyCapacityTimelineRibbon
              plannerItems={selectedDayPlannerItems}
              selectedDateIso={selectedCalendarDate}
              todayIso={todayIso}
              timeFormat={preferences.timeFormat}
              onOpenBlockComposer={(period) => {
                setBlockPeriod(period);
                setBlockComposerOpen(true);
                setMomentumDrawerOpen(true);
              }}
              onSelectOpenSchedule={() => onNavigate('calendar')}
            />

            {/* 3. Today's Priorities */}
            {renderPrioritiesSection(true)}

            {/* 4. 7-Column Weekly Schedule */}
            <div className="min-w-0 w-full">
              <CommandCenterSchedulePanel
                data={data}
                enabledModules={enabledModules}
                storageScope={storageScope}
                timeFormat={preferences.timeFormat}
                weekStartsOn={preferences.weekStartsOn}
                selectedDate={selectedCalendarDate}
                onSelectDate={setSelectedCalendarDate}
                onNavigate={onNavigate}
                onToggleTask={onToggleTask}
                onRescheduleTask={onRescheduleTask}
                onAddTask={onAddTask}
              />
            </div>
          </>
        )}

        {canvasMode === 'today' && (
          <>
            {renderEditorialGreeting()}

            <section
              aria-label="Quick capture bar"
              className="oryn-surface flex flex-col gap-3 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-3.5 lg:flex-row lg:items-center"
            >
              <form
                onSubmit={handleInlineAddTask}
                className="flex min-w-0 flex-1 flex-wrap items-center gap-2"
              >
                <Plus className="h-4 w-4 shrink-0 text-[var(--accent-primary)]" strokeWidth={1.7} />
                <input
                  ref={quickTaskInputRef}
                  type="text"
                  aria-label="Quick add task"
                  value={inlineTaskTitle}
                  onChange={(e) => setInlineTaskTitle(e.target.value)}
                  placeholder={`Capture a priority for ${smartDefaults.dueLabel.toLowerCase()}...`}
                  className="min-w-[180px] flex-1 bg-transparent text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                />
                <div className="flex items-center gap-1.5 shrink-0">
                  <PillSelect
                    aria-label="Quick add task priority"
                    value={resolvedPriority}
                    onChange={(e) => setPriorityOverride(e.target.value as TaskPriority)}
                    options={priorityOptions}
                  />
                  <PillSelect
                    aria-label="Quick add task domain"
                    value={resolvedDomain}
                    onChange={(e) => {
                      setDomainFilter(null);
                      setDomainOverride(e.target.value as DomainType);
                    }}
                    options={domainOptions}
                  />
                  <ActionButton
                    type="submit"
                    variant="primary"
                    size="xs"
                    disabled={!inlineTaskTitle.trim()}
                  >
                    Add task
                  </ActionButton>
                </div>
              </form>

              <div className="hidden h-5 w-px bg-[var(--border-subtle)] lg:block" aria-hidden="true" />

              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <ActionButton
                  variant={blockComposerOpen ? 'primary' : 'secondary'}
                  size="xs"
                  icon={<CalendarClock className="h-3.5 w-3.5" strokeWidth={1.6} />}
                  onClick={() => {
                    setBlockComposerOpen((open) => !open);
                    if (!blockComposerOpen) {
                      timelineSectionRef.current?.scrollIntoView({
                        behavior: isReducedMotionActive() ? 'auto' : 'smooth',
                        block: 'nearest',
                      });
                    }
                  }}
                >
                  Schedule block
                </ActionButton>
                <ActionButton
                  variant="secondary"
                  size="xs"
                  icon={<NotebookPen className="h-3.5 w-3.5" strokeWidth={1.6} />}
                  onClick={() => onOpenQuickCapture('inbox')}
                >
                  Quick note
                </ActionButton>
                <ActionButton
                  variant="ghost"
                  size="xs"
                  onClick={() => onOpenQuickCapture('task')}
                >
                  More capture
                </ActionButton>
              </div>
            </section>

            <DailyCapacityTimelineRibbon
              plannerItems={selectedDayPlannerItems}
              selectedDateIso={selectedCalendarDate}
              todayIso={todayIso}
              timeFormat={preferences.timeFormat}
              onOpenBlockComposer={(period) => {
                setBlockPeriod(period);
                setBlockComposerOpen(true);
                window.setTimeout(() => {
                  timelineSectionRef.current?.scrollIntoView({
                    behavior: isReducedMotionActive() ? 'auto' : 'smooth',
                    block: 'nearest',
                  });
                }, 60);
              }}
              onSelectOpenSchedule={() => onNavigate('calendar')}
            />

            <div className="grid grid-cols-1 items-start gap-8 xl:grid-cols-12">
              <div className="min-w-0 space-y-7 xl:col-span-8">
                {renderPrioritiesSection(false)}
                {renderTimelineSection(false)}
              </div>
              <aside aria-label="Active momentum" className="min-w-0 space-y-6 xl:col-span-4">
                {renderHabitsAndProjectsPanel(true)}
              </aside>
            </div>
          </>
        )}

        {canvasMode === 'focus' && (
          <div className="oryn-surface rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 max-w-2xl">
            <FocusPomodoroWidget
              instanceId="overview"
              tasks={data.tasks}
              showSolarArc
              solarHour={solarHour}
              focusMinutes={preferences.focusMinutes}
              shortBreakMinutes={preferences.shortBreakMinutes}
              longBreakMinutes={preferences.longBreakMinutes}
              autoAdvanceBreaks={preferences.autoAdvanceBreaks}
              defaultAmbient={preferences.defaultAmbient}
              focusChimeEnabled={preferences.focusChimeEnabled}
              browserAlertsEnabled={preferences.browserAlertsEnabled}
              timeFormat={preferences.timeFormat}
              onChangeSolarHour={(h) => {
                setSolarHour(h);
                setSolarScrubbed(true);
              }}
              onResetSolarHour={() => {
                setSolarHour(currentLocalSolarHour());
                setSolarScrubbed(false);
              }}
            />
          </div>
        )}
      </div>

      {/* Slide-Over Momentum & Focus Drawer */}
      <AnimatePresence>
        {momentumDrawerOpen && (
          <SwipeToDismissSheet
            variant="drawer"
            ariaLabel="Momentum, timeline, and focus drawer"
            onDismiss={() => setMomentumDrawerOpen(false)}
            wrapperClassName="relative z-10 h-full w-full max-w-xl flex justify-end pointer-events-none"
          >
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-4 shrink-0">
              <div>
                <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
                  Momentum &amp; Focus
                </h2>
                <p className="text-[12px] text-[var(--text-muted)]">
                  Focus timer, daily timeline blocks, habits, and active projects.
                </p>
              </div>
              <IconButton
                size="sm"
                onClick={() => setMomentumDrawerOpen(false)}
                aria-label="Close Momentum and Focus drawer"
              >
                <X className="h-4 w-4" />
              </IconButton>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-6">
              <section
                aria-label="Focus sprint"
                className="oryn-surface rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5"
              >
                <FocusPomodoroWidget
                  instanceId="overview-drawer"
                  tasks={data.tasks}
                  showSolarArc={false}
                  solarHour={solarHour}
                  focusMinutes={preferences.focusMinutes}
                  shortBreakMinutes={preferences.shortBreakMinutes}
                  longBreakMinutes={preferences.longBreakMinutes}
                  autoAdvanceBreaks={preferences.autoAdvanceBreaks}
                  defaultAmbient={preferences.defaultAmbient}
                  focusChimeEnabled={preferences.focusChimeEnabled}
                  browserAlertsEnabled={preferences.browserAlertsEnabled}
                  timeFormat={preferences.timeFormat}
                />
              </section>

              {renderTimelineSection(true)}
              {renderHabitsAndProjectsPanel(false)}

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-sunken)] px-4 py-3">
                <span className="text-[12px] text-[var(--text-muted)]">
                  Capture a quick note or open task execution matrix.
                </span>
                <div className="flex items-center gap-2">
                  <ActionButton
                    variant="secondary"
                    size="xs"
                    icon={<NotebookPen className="h-3.5 w-3.5" strokeWidth={1.6} />}
                    onClick={() => {
                      setMomentumDrawerOpen(false);
                      onOpenQuickCapture('inbox');
                    }}
                  >
                    Quick note
                  </ActionButton>
                  <ActionButton
                    variant="ghost"
                    size="xs"
                    onClick={() => {
                      setMomentumDrawerOpen(false);
                      setCanvasMode('today');
                    }}
                  >
                    Today workspace
                  </ActionButton>
                </div>
              </div>
            </div>
          </SwipeToDismissSheet>
        )}
      </AnimatePresence>
    </ClipPathStageReveal>
  );
};
