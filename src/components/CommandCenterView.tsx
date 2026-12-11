import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Flame,
  Inbox as InboxIcon,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { LIFE_AREAS } from '../data/seedData';
import {
  CurrencyCode,
  DomainType,
  HabitItem,
  OptionalModuleId,
  ProjectOrGoal,
  TaskItem,
  TaskPriority,
  TaskStatus,
  VaultEntry,
  WorkspaceData,
  WorkspaceView,
} from '../types/os';
import {
  addDaysIso,
  calculateAgencyMetrics,
  calculateAreaExecutionSummary,
  calculateDailyMomentum,
  calculateDailyProgress,
  calculateFinanceSummary,
  calculateGPA,
  ConstellationDomain,
  formatCurrency,
  getSmartTaskDefaults,
  getSolarWindowInfo,
  getWeekDaysIso,
  isModuleEnabled,
  makeSafeId,
  toLocalIsoDate,
} from '../utils/osLogic';
import { DEFAULT_PREFERENCES, readPreferences, WorkspacePreferences } from '../utils/preferences';
import { readScopedScratchpad, writeScopedScratchpad } from '../utils/workspaceUiHelpers';
import { FocusPomodoroWidget } from './FocusPomodoroWidget';
import {
  ClipPathStageReveal,
  CollapsiblePanel,
  MotionProgressBar,
  SegmentedControl,
  TactileCheckbox,
} from './MotionPrimitives';
import {
  ActionButton,
  Chip,
  CommandCenterSkeleton,
  EmptyState,
  IconButton,
  PillSelect,
} from './DesignSystem';
import { QuickCaptureTab } from './QuickCaptureModal';
import { MiniMonthCalendar, WheelOfLifeRadar } from './VisualCharts';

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
  onDeleteTask: (taskId: string) => void;
  onToggleHabitToday: (habitId: string) => void;
  onNavigate: (view: WorkspaceView) => void;
  onOpenQuickCapture: (tab: QuickCaptureTab) => void;
  onOpenDataModal?: () => void;
}

type CanvasMode = 'overview' | 'today' | 'focus' | 'schedule';
type TaskTab = 'today' | 'now' | 'quick' | 'done' | 'tomorrow' | 'overdue';
type DailyInboxTab = 'habits' | 'journal' | 'reading' | 'inbox';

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

const WHEEL_SHORT_LABEL: Record<string, string> = {
  'Personal Development': 'Personal Dev',
  'Business & Agency': 'Agency',
  'Student OS': 'Studies',
  'Health & Training': 'Health',
  Environment: 'Environment',
  'Reference Archive': 'Archive',
};

function currentLocalSolarHour(): number {
  const now = new Date();
  const raw = now.getHours() + now.getMinutes() / 60;
  return Math.min(24, Math.max(6, Math.round(raw * 4) / 4));
}

function domainMeta(d: DomainType): { label: string; colorVar: string } {
  if (d === 'agency') return { label: 'Agency', colorVar: 'var(--domain-agency)' };
  if (d === 'student') return { label: 'Academics', colorVar: 'var(--domain-student)' };
  return { label: 'Personal', colorVar: 'var(--domain-life)' };
}

function formatDocumentDate(locale?: string): string {
  const resolvedLocale = locale || (typeof navigator !== 'undefined' ? navigator.language : 'en-US');
  try {
    return new Date().toLocaleDateString(resolvedLocale, {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
    });
  } catch {
    return new Date().toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
    });
  }
}

export const CommandCenterView: React.FC<CommandCenterViewProps> = ({
  data,
  currencyCode,
  enabledModules,
  preferences: preferencesProp,
  isLoading = false,
  storageScope = null,
  onToggleTask,
  onCycleTaskPriority,
  onUpdateTask,
  onRescheduleTask,
  onAddTask,
  onAddVault,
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
  const monthPrefix = todayIso.slice(0, 7);

  const academicsEnabled = isModuleEnabled(enabledModules, 'academics');
  const agencyEnabled = isModuleEnabled(enabledModules, 'agency');
  const financeEnabled = isModuleEnabled(enabledModules, 'finance');

  const [canvasMode, setCanvasMode] = useState<CanvasMode>('overview');
  const [taskTab, setTaskTab] = useState<TaskTab>('today');
  const [dailyTab, setDailyTab] = useState<DailyInboxTab>('habits');
  const [selectedCalendarDate, setSelectedCalendarDate] = useState<string>(todayIso);
  const [weekOffset, setWeekOffset] = useState(0);
  const [domainFilter, setDomainFilter] = useState<ConstellationDomain | null>(null);
  const [solarHour, setSolarHour] = useState<number>(() => currentLocalSolarHour());
  const [solarScrubbed, setSolarScrubbed] = useState(false);

  const [inlineTaskTitle, setInlineTaskTitle] = useState('');
  const [domainOverride, setDomainOverride] = useState<DomainType | null>(null);
  const [priorityOverride, setPriorityOverride] = useState<TaskPriority | null>(null);
  const [editDraft, setEditDraft] = useState<TaskEditDraft | null>(null);

  const [draggingTaskId, setDraggingTaskId] = useState<string | null>(null);
  const [dragOverDateIso, setDragOverDateIso] = useState<string | null>(null);

  // Overview collapsible sections: only the first is open by default
  const [checkInOpen, setCheckInOpen] = useState(true);
  const [lifeAreasOpen, setLifeAreasOpen] = useState(false);
  const [scratchpadOpen, setScratchpadOpen] = useState(false);

  const [scratchpad, setScratchpad] = useState<string>(() => readScopedScratchpad(storageScope));
  const scratchpadScopeRef = useRef(storageScope);

  useEffect(() => {
    if (scratchpadScopeRef.current !== storageScope) {
      scratchpadScopeRef.current = storageScope;
      setScratchpad(readScopedScratchpad(storageScope));
    }
  }, [storageScope]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      writeScopedScratchpad(storageScope, scratchpad);
    }, 400);
    return () => window.clearTimeout(timer);
  }, [scratchpad, storageScope]);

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
  const finance = useMemo(
    () => calculateFinanceSummary(data.finance, monthPrefix),
    [data.finance, monthPrefix],
  );
  const gpa = useMemo(
    () => calculateGPA(data.courses, data.gpaScale),
    [data.courses, data.gpaScale],
  );
  const agency = useMemo(() => calculateAgencyMetrics(data.clients), [data.clients]);
  const weekDays = useMemo(
    () => getWeekDaysIso(addDaysIso(todayIso, weekOffset * 7), preferences.weekStartsOn),
    [todayIso, weekOffset, preferences.weekStartsOn],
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
    if (selectedCalendarDate !== todayIso && taskTab === 'today') {
      base = data.tasks.filter((t) => t.dueDate === selectedCalendarDate);
    } else {
      switch (taskTab) {
        case 'today':
          base = data.tasks.filter((t) => t.dueDate === todayIso && t.status !== 'done');
          break;
        case 'now':
          base = data.tasks.filter((t) => t.priority === 'now' && t.status !== 'done');
          break;
        case 'quick':
          base = data.tasks.filter((t) => t.priority === 'quick' && t.status !== 'done');
          break;
        case 'done':
          base = data.tasks.filter((t) => t.status === 'done');
          break;
        case 'tomorrow':
          base = data.tasks.filter((t) => t.dueDate === tomorrowIso && t.status !== 'done');
          break;
        case 'overdue':
          base = data.tasks.filter((t) => t.dueDate < todayIso && t.status !== 'done');
          break;
        default:
          base = data.tasks;
      }
    }
    return effectiveDomainFilter ? base.filter((t) => t.domain === effectiveDomainFilter) : base;
  }, [data.tasks, taskTab, todayIso, tomorrowIso, selectedCalendarDate, effectiveDomainFilter]);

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

  const goodHabits = data.habits.filter((h) => h.polarity === 'good');
  const journalEntries = data.vault.filter((v) => v.kind === 'journal');
  const readingEntries = data.vault.filter((v) => v.kind === 'book' || v.kind === 'resource');
  const inboxEntries = data.vault.filter((v) => v.kind === 'inbox');

  const visibleLifeAreas = useMemo(
    () =>
      LIFE_AREAS.filter((area) => {
        if (area.id === 'studies' && !academicsEnabled) return false;
        if (area.id === 'business_agency' && !agencyEnabled) return false;
        if (area.id === 'finances' && !financeEnabled) return false;
        return true;
      }),
    [academicsEnabled, agencyEnabled, financeEnabled],
  );

  const lifeAreaInsights = useMemo(
    () =>
      visibleLifeAreas.map((area) => ({
        area,
        execution: calculateAreaExecutionSummary(area.id, data.projects, data.tasks),
      })),
    [visibleLifeAreas, data.projects, data.tasks],
  );

  const executionWheelPoints = lifeAreaInsights
    .filter(({ execution }) => execution.completionRate !== null)
    .map(({ area, execution }) => ({
      label: WHEEL_SHORT_LABEL[area.name] ?? area.name,
      score: execution.completionRate ?? 0,
    }));

  const handleAreaClick = (areaId: string) => {
    if (areaId === 'studies' && academicsEnabled) onNavigate('student');
    else if (areaId === 'business_agency' && agencyEnabled) onNavigate('agency');
    else if (areaId === 'finances' && financeEnabled) onNavigate('finance');
    else if (areaId === 'health_fitness') onNavigate('health');
    else if (areaId === 'knowledge') onNavigate('vault');
    else onNavigate('projects');
  };

  const formattedToday = formatDocumentDate();
  const topLeadTask =
    data.tasks.find((t) => t.dueDate === todayIso && t.status !== 'done' && t.priority === 'now') ??
    data.tasks.find((t) => t.dueDate === todayIso && t.status !== 'done');

  const celebrationMessage = momentum.isFullClear
    ? 'All daily blocks cleared.'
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

  if (isLoading) {
    return <CommandCenterSkeleton />;
  }

  if (isFirstRun) {
    return (
      <ClipPathStageReveal className="oryn-module oryn-module--today mx-auto w-full max-w-2xl pt-8 sm:pt-14 space-y-5">
        <div className="space-y-1.5">
          <p data-num="" className="font-mono text-[12px] text-[var(--text-muted)]">
            {todayIso}
          </p>
          <h2 className="text-[22px] font-semibold tracking-[-0.02em] leading-tight text-[var(--text-primary)]">
            {formattedToday}
          </h2>
          <p className="text-[14px] leading-relaxed text-[var(--text-secondary)]">
            Your workspace is empty. Capture a task to begin tracking today.
          </p>
        </div>

        <form
          onSubmit={handleInlineAddTask}
          className="flex items-center gap-2 border-b border-[var(--border-default)] pb-2 focus-within:border-[var(--border-strong)] transition-colors"
        >
          <Plus className="h-4 w-4 shrink-0 text-[var(--text-muted)]" strokeWidth={1.5} />
          <input
            autoFocus
            type="text"
            aria-label="First scheduled task"
            value={inlineTaskTitle}
            onChange={(e) => setInlineTaskTitle(e.target.value)}
            placeholder="Add your first task"
            className="min-w-0 flex-1 bg-transparent text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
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

        <div className="flex flex-wrap items-center gap-4 text-[13px] text-[var(--text-muted)]">
          <button
            type="button"
            onClick={() => onOpenQuickCapture('task')}
            className="hover:text-[var(--text-primary)] transition-colors cursor-pointer"
          >
            Capture
          </button>
          {onOpenDataModal && (
            <button
              type="button"
              onClick={onOpenDataModal}
              className="hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              Import
            </button>
          )}
        </div>
      </ClipPathStageReveal>
    );
  }

  return (
    <ClipPathStageReveal className="oryn-module oryn-module--today mx-auto w-full max-w-4xl space-y-5">
      {/* Top Pill View Tabs */}
      <SegmentedControl
        layoutId="cc-canvas-mode"
        ariaLabel="Overview sections"
        controlsPanels
        panelIdPrefix="cc-view"
        value={canvasMode}
        onChange={setCanvasMode}
        options={[
          { id: 'overview', label: 'Overview' },
          { id: 'today', label: 'Today', count: progress.tasksTotalToday - progress.tasksCompletedToday },
          { id: 'focus', label: 'Focus' },
          { id: 'schedule', label: 'Schedule' },
        ]}
      />

      {/* Document Title Block */}
      <div className="space-y-2.5">
        <div className="space-y-1">
          <p data-num="" className="font-mono text-[12px] text-[var(--text-muted)]">
            {solarWindow.timeLabel} · {todayIso}
          </p>
          <h2 className="text-[22px] font-semibold tracking-[-0.02em] leading-tight text-[var(--text-primary)]">
            {formattedToday}
          </h2>
          {topLeadTask ? (
            <button
              type="button"
              onClick={() => onToggleTask(topLeadTask.id)}
              title="Click to complete next priority"
              className="inline-flex max-w-full items-center gap-2 text-left text-[14px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <span
                className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent-primary)]"
                aria-hidden="true"
              />
              <span className="truncate">
                Next priority:{' '}
                <span className="text-[var(--text-primary)] font-medium">{topLeadTask.title}</span>
              </span>
            </button>
          ) : (
            <p className="text-[14px] text-[var(--text-secondary)]">
              {progress.tasksTotalToday === 0
                ? 'No tasks scheduled for today yet.'
                : 'All scheduled tasks complete for today.'}
            </p>
          )}
        </div>

        {/* Metadata Chips Row */}
        <div className="flex flex-wrap items-center gap-1.5" aria-label="Daily overview metrics">
          <Chip
            icon={
              <Flame
                className={`h-3.5 w-3.5 ${
                  momentum.startedToday ? 'text-[var(--accent-primary)]' : 'text-[var(--text-muted)]'
                }`}
                strokeWidth={1.6}
              />
            }
            label="Streak"
            value={`${momentum.streakDays}d`}
          />
          <Chip
            onClick={() => {
              setCanvasMode('today');
              setTaskTab('today');
            }}
            label="Completed"
            value={
              <span data-testid="daily-progress-percent" data-num="">
                {progress.overallPercent}%
              </span>
            }
          />
          <Chip
            label={
              <span className="inline-flex items-center gap-1.5">
                <span>
                  <span data-testid="daily-tasks-ratio" data-num="" className="font-mono text-[var(--text-primary)]">
                    {progress.tasksCompletedToday}/{progress.tasksTotalToday}
                  </span>{' '}
                  tasks
                </span>
                <span className="text-[var(--text-faint)]" aria-hidden="true">·</span>
                <span>
                  <span data-testid="daily-habits-ratio" data-num="" className="font-mono text-[var(--text-primary)]">
                    {progress.habitsCompletedToday}/{progress.habitsTotal}
                  </span>{' '}
                  habits
                </span>
              </span>
            }
          />
          {overdueCount > 0 && (
            <Chip
              tone="danger"
              onClick={() => {
                setSelectedCalendarDate(todayIso);
                setCanvasMode('today');
                setTaskTab('overdue');
              }}
              label="Overdue"
              value={overdueCount}
            />
          )}
          <Chip
            icon={<InboxIcon className="h-3.5 w-3.5" strokeWidth={1.5} />}
            onClick={() => onNavigate('inbox')}
            label="Inbox"
            value={inboxEntries.length}
          />
          {academicsEnabled && (
            <Chip
              onClick={() => onNavigate('student')}
              label="GPA"
              value={gpa.gpa.toFixed(2)}
            />
          )}
          {agencyEnabled && (
            <Chip
              onClick={() => onNavigate('agency')}
              label="MRR"
              value={formatCurrency(agency.monthlyRecurringRevenue, currencyCode, { compact: true })}
            />
          )}
          {financeEnabled && (
            <Chip
              onClick={() => onNavigate('finance')}
              label="Balance"
              value={formatCurrency(finance.totalBalance, currencyCode, { compact: true })}
            />
          )}
        </div>

        {/* 2px Flat Progress Hairline */}
        <div className="space-y-1.5 pt-0.5">
          <MotionProgressBar
            percent={momentum.overallPercent}
            accent={momentum.isFullClear ? 'success' : 'accent'}
            heightClass="h-0.5"
            ariaLabel="Daily completion progress"
          />
          {celebrationMessage && (
            <p
              role="status"
              className="inline-flex items-center gap-1.5 text-[12px] text-[var(--semantic-success)]"
            >
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" strokeWidth={1.6} />
              <span>{celebrationMessage}</span>
            </p>
          )}
        </div>
      </div>

      {/* Execution Queue (Overview & Today panels) */}
      {(canvasMode === 'overview' || canvasMode === 'today') && (
        <div
          role="tabpanel"
          id={`cc-view-panel-${canvasMode}`}
          aria-labelledby={`cc-view-tab-${canvasMode}`}
          className="space-y-6"
        >
          <section aria-label="Today's Tasks" className="space-y-2.5">
            {/* Borderless Quick-Add Row */}
            <form
              onSubmit={handleInlineAddTask}
              className="flex flex-wrap items-center gap-2 border-b border-[var(--border-default)] py-1.5 focus-within:border-[var(--border-strong)] transition-colors"
            >
              <Plus className="h-4 w-4 shrink-0 text-[var(--text-muted)]" strokeWidth={1.5} />
              <input
                type="text"
                aria-label="Quick add task"
                value={inlineTaskTitle}
                onChange={(e) => setInlineTaskTitle(e.target.value)}
                placeholder={`Add task for ${smartDefaults.dueLabel.toLowerCase()}...`}
                className="min-w-[160px] flex-1 bg-transparent text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
              />
              <div className="flex items-center gap-1.5">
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
                {inlineTaskTitle.trim() && (
                  <ActionButton type="submit" variant="primary" size="xs">
                    Add
                  </ActionButton>
                )}
              </div>
            </form>

            {/* Queue Filter Row */}
            <div className="flex flex-wrap items-center justify-between gap-2">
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
              <div className="flex items-center gap-2 text-[12px]">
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
                    className="text-[var(--accent-primary)] hover:underline cursor-pointer"
                  >
                    Showing {selectedCalendarDate} · Reset
                  </button>
                )}
              </div>
            </div>

            {/* Flat Task Rows */}
            {filteredTasks.length === 0 ? (
              <EmptyState
                title="No tasks in this view"
                description="Type above and press Enter to add one, or switch filters."
              />
            ) : (
              <ul className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
                {filteredTasks.map((task) => {
                  const isDone = task.status === 'done';
                  const isEditing = editDraft?.id === task.id;
                  const badge = domainMeta(task.domain);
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
                          className="flex flex-wrap items-center gap-1.5 rounded-md bg-[var(--bg-active)] px-2 py-1.5"
                        >
                          <input
                            type="text"
                            autoFocus
                            aria-label="Edit task title"
                            value={editDraft.title}
                            onChange={(e) =>
                              setEditDraft((prev) => (prev ? { ...prev, title: e.target.value } : prev))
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
                          <input
                            type="date"
                            aria-label="Edit task due date"
                            value={editDraft.dueDate}
                            onChange={(e) =>
                              setEditDraft((prev) => (prev ? { ...prev, dueDate: e.target.value } : prev))
                            }
                            className="h-6 rounded-md border border-[var(--border-default)] bg-transparent px-2 font-mono text-[12px] text-[var(--text-secondary)]"
                          />
                          <PillSelect
                            aria-label="Edit task priority"
                            value={editDraft.priority}
                            onChange={(e) =>
                              setEditDraft((prev) =>
                                prev ? { ...prev, priority: e.target.value as TaskPriority } : prev,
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
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData('text/plain', task.id);
                        e.dataTransfer.effectAllowed = 'move';
                        setDraggingTaskId(task.id);
                      }}
                      onDragEnd={() => {
                        setDraggingTaskId(null);
                        setDragOverDateIso(null);
                      }}
                      className={`group flex min-h-8 items-center justify-between gap-2 px-1 py-1 transition-colors ${
                        matchesSolarWindow ? 'bg-[var(--bg-active)]' : 'hover:bg-[var(--bg-hover)]'
                      } ${draggingTaskId === task.id ? 'opacity-45' : ''}`}
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-1.5">
                        <TactileCheckbox
                          checked={isDone}
                          onToggle={() => onToggleTask(task.id)}
                          ariaLabel={`Toggle task ${task.title}`}
                        />
                        <span
                          className="h-1.5 w-1.5 shrink-0 rounded-full"
                          style={{ backgroundColor: badge.colorVar }}
                          aria-hidden="true"
                        />
                        <button
                          type="button"
                          onClick={() => beginEditTask(task)}
                          className={`min-w-0 truncate text-left text-[13px] cursor-pointer ${
                            isDone
                              ? 'line-through text-[var(--text-muted)]'
                              : 'text-[var(--text-primary)]'
                          }`}
                        >
                          {task.title}
                        </button>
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
                          title="Cycle priority"
                          className={`hidden sm:inline-flex rounded px-1.5 py-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                            task.priority === 'now'
                              ? 'bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]'
                              : 'text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {PRIORITY_LABEL[task.priority]}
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
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Overview Collapsible Hairline Sections (only first open by default) */}
          {canvasMode === 'overview' && (
            <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
              {/* 1. Daily check-in */}
              <section aria-label="Daily Inbox" className="py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setCheckInOpen((v) => !v)}
                    aria-expanded={checkInOpen}
                    className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[var(--text-primary)] cursor-pointer"
                  >
                    {checkInOpen ? (
                      <ChevronDown className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                    )}
                    <span>Daily check-in</span>
                  </button>
                  {checkInOpen && (
                    <SegmentedControl
                      layoutId="cc-daily-tabs"
                      ariaLabel="Daily check-in tabs"
                      value={dailyTab}
                      onChange={setDailyTab}
                      options={[
                        { id: 'habits', label: 'Habits' },
                        { id: 'journal', label: 'Journal' },
                        { id: 'reading', label: 'Reading' },
                        { id: 'inbox', label: 'Inbox', count: inboxEntries.length },
                      ]}
                    />
                  )}
                </div>

                <CollapsiblePanel open={checkInOpen}>
                  <div className="pt-2.5">
                    {dailyTab === 'habits' &&
                      (goodHabits.length === 0 ? (
                        <EmptyState
                          title="No daily habits configured"
                          description="Add a recurring habit to track check-ins here."
                          action={
                            <ActionButton size="xs" onClick={() => onNavigate('habits')}>
                              Open Habits
                            </ActionButton>
                          }
                        />
                      ) : (
                        <ul className="divide-y divide-[var(--border-subtle)]">
                          {goodHabits.map((habit: HabitItem) => {
                            const checkedToday = habit.completedDates.includes(todayIso);
                            return (
                              <li
                                key={habit.id}
                                className="flex min-h-8 items-center justify-between gap-2 px-1 py-1 hover:bg-[var(--bg-hover)] transition-colors"
                              >
                                <div className="flex min-w-0 items-center gap-1.5">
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
                                <span
                                  data-num=""
                                  className="shrink-0 font-mono text-[12px] text-[var(--text-muted)]"
                                >
                                  {habit.completedDates.length}d
                                </span>
                              </li>
                            );
                          })}
                        </ul>
                      ))}

                    {dailyTab === 'journal' && (
                      <div className="divide-y divide-[var(--border-subtle)]">
                        {journalEntries.length === 0 ? (
                          <p className="py-3 text-[13px] text-[var(--text-muted)]">
                            No journal notes yet.
                          </p>
                        ) : (
                          journalEntries.map((entry: VaultEntry) => (
                            <div key={entry.id} className="py-2 space-y-0.5">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[13px] font-medium text-[var(--text-primary)]">
                                  {entry.title}
                                </span>
                                <span data-num="" className="font-mono text-[12px] text-[var(--text-muted)]">
                                  {entry.createdDate}
                                </span>
                              </div>
                              <p className="text-[13px] text-[var(--text-secondary)]">{entry.body}</p>
                            </div>
                          ))
                        )}
                        <div className="pt-2">
                          <ActionButton size="xs" variant="ghost" onClick={() => onOpenQuickCapture('inbox')}>
                            Add journal entry
                          </ActionButton>
                        </div>
                      </div>
                    )}

                    {dailyTab === 'reading' && (
                      <div className="divide-y divide-[var(--border-subtle)]">
                        {readingEntries.length === 0 ? (
                          <p className="py-3 text-[13px] text-[var(--text-muted)]">
                            No saved reading items yet.
                          </p>
                        ) : (
                          readingEntries.map((item) => (
                            <div key={item.id} className="flex items-center justify-between gap-3 py-2">
                              <div className="min-w-0">
                                <p className="truncate text-[13px] font-medium text-[var(--text-primary)]">
                                  {item.title}
                                </p>
                                {item.body && (
                                  <p className="truncate text-[12px] text-[var(--text-muted)]">
                                    {item.body}
                                  </p>
                                )}
                              </div>
                              <span className="shrink-0 text-[12px] text-[var(--text-muted)]">
                                {item.topic}
                              </span>
                            </div>
                          ))
                        )}
                      </div>
                    )}

                    {dailyTab === 'inbox' && (
                      <div className="divide-y divide-[var(--border-subtle)]">
                        {inboxEntries.length === 0 ? (
                          <p className="py-3 text-[13px] text-[var(--text-muted)]">Inbox is clear.</p>
                        ) : (
                          inboxEntries.map((item) => (
                            <div key={item.id} className="flex min-h-8 items-center justify-between gap-3 py-1">
                              <span className="truncate text-[13px] text-[var(--text-primary)]">
                                {item.title}
                              </span>
                              <button
                                type="button"
                                onClick={() => onNavigate('inbox')}
                                className="shrink-0 text-[12px] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                              >
                                Triage
                              </button>
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                </CollapsiblePanel>
              </section>

              {/* 2. Life areas and execution balance */}
              <section aria-label="Life Areas and execution balance" className="py-3">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setLifeAreasOpen((v) => !v)}
                    aria-expanded={lifeAreasOpen}
                    className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[var(--text-primary)] cursor-pointer"
                  >
                    {lifeAreasOpen ? (
                      <ChevronDown className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                    )}
                    <span>Life areas and execution balance</span>
                  </button>
                  {lifeAreasOpen && (
                    <button
                      type="button"
                      onClick={() => onNavigate('projects')}
                      className="text-[12px] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      All goals
                    </button>
                  )}
                </div>

                <CollapsiblePanel open={lifeAreasOpen}>
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-3">
                    {executionWheelPoints.length >= 3 && (
                      <div className="lg:col-span-5">
                        <WheelOfLifeRadar points={executionWheelPoints} compact />
                      </div>
                    )}
                    <ul
                      className={`divide-y divide-[var(--border-subtle)] ${
                        executionWheelPoints.length >= 3 ? 'lg:col-span-7' : 'lg:col-span-12'
                      }`}
                    >
                      {lifeAreaInsights.map(({ area, execution }) => (
                        <li key={area.id}>
                          <button
                            type="button"
                            onClick={() => handleAreaClick(area.id)}
                            className="w-full space-y-1.5 py-2 text-left hover:bg-[var(--bg-hover)] px-1 rounded transition-colors cursor-pointer"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[13px] font-medium text-[var(--text-primary)]">
                                {area.name}
                              </span>
                              <span data-num="" className="font-mono text-[12px] text-[var(--text-muted)]">
                                {execution.completionRate !== null
                                  ? `${execution.completionRate}%`
                                  : `${execution.openTasks} open`}
                              </span>
                            </div>
                            {execution.completionRate !== null && (
                              <MotionProgressBar percent={execution.completionRate} accent="accent" />
                            )}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                </CollapsiblePanel>
              </section>

              {/* 3. Scratchpad */}
              <section aria-label="Daily Scratchpad" className="py-3">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setScratchpadOpen((v) => !v)}
                    aria-expanded={scratchpadOpen}
                    className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[var(--text-primary)] cursor-pointer"
                  >
                    {scratchpadOpen ? (
                      <ChevronDown className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                    )}
                    <span>Scratchpad</span>
                  </button>
                  {scratchpadOpen && scratchpad.trim() && onAddVault && (
                    <button
                      type="button"
                      onClick={() => {
                        const raw = scratchpad.trim();
                        if (!raw) return;
                        onAddVault({
                          id: makeSafeId('vault'),
                          kind: 'inbox',
                          title: raw.split('\n')[0].slice(0, 90),
                          body: raw,
                          topic: 'Scratchpad',
                          areaId: 'personal_dev',
                          favorite: false,
                          status: 'to_review',
                          createdDate: todayIso,
                        });
                        setScratchpad('');
                      }}
                      className="text-[12px] text-[var(--accent-primary)] hover:underline cursor-pointer"
                    >
                      Save to inbox
                    </button>
                  )}
                </div>

                <CollapsiblePanel open={scratchpadOpen}>
                  <div className="pt-2">
                    <textarea
                      aria-label="Daily quick notes scratchpad"
                      rows={4}
                      value={scratchpad}
                      onChange={(e) => setScratchpad(e.target.value)}
                      placeholder="Write a working note..."
                      className="ui-input w-full px-2.5 py-2 text-[13px] leading-relaxed"
                    />
                  </div>
                </CollapsiblePanel>
              </section>
            </div>
          )}
        </div>
      )}

      {/* Focus Panel */}
      {canvasMode === 'focus' && (
        <div
          role="tabpanel"
          id="cc-view-panel-focus"
          aria-labelledby="cc-view-tab-focus"
          className="border-t border-[var(--border-subtle)] pt-4 max-w-xl"
        >
          <FocusPomodoroWidget
            instanceId="overview"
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

      {/* Schedule Panel */}
      {canvasMode === 'schedule' && (
        <div
          role="tabpanel"
          id="cc-view-panel-schedule"
          aria-labelledby="cc-view-tab-schedule"
          className="space-y-5 border-t border-[var(--border-subtle)] pt-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-[16px] font-semibold text-[var(--text-primary)]">Weekly schedule</h3>
              <p data-num="" className="font-mono text-[12px] text-[var(--text-muted)]">
                {weekDays[0].iso} – {weekDays[6].iso}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <IconButton
                size="sm"
                aria-label="Previous week"
                onClick={() => setWeekOffset((v) => v - 1)}
              >
                <ArrowLeft className="h-3.5 w-3.5" />
              </IconButton>
              <ActionButton size="xs" variant="secondary" onClick={() => setWeekOffset(0)}>
                Today
              </ActionButton>
              <IconButton
                size="sm"
                aria-label="Next week"
                onClick={() => setWeekOffset((v) => v + 1)}
              >
                <ArrowRight className="h-3.5 w-3.5" />
              </IconButton>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 border-t border-l border-[var(--border-subtle)]">
            {weekDays.map((day) => {
              const dayTasks = data.tasks.filter((t) => t.dueDate === day.iso);
              const isToday = day.iso === todayIso;
              const isDragTarget = dragOverDateIso === day.iso;
              const pct = dayTasks.length
                ? Math.round((dayTasks.filter((t) => t.status === 'done').length / dayTasks.length) * 100)
                : 0;
              return (
                <div
                  key={day.iso}
                  data-week-day={day.iso}
                  onDragEnter={(e) => {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    if (dragOverDateIso !== day.iso) setDragOverDateIso(day.iso);
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    if (dragOverDateIso !== day.iso) setDragOverDateIso(day.iso);
                  }}
                  onDragLeave={() => {
                    if (dragOverDateIso === day.iso) setDragOverDateIso(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    const droppedId = e.dataTransfer.getData('text/plain') || draggingTaskId;
                    setDragOverDateIso(null);
                    setDraggingTaskId(null);
                    if (droppedId) onRescheduleTask(droppedId, day.iso);
                  }}
                  className={`min-h-28 space-y-2 border-r border-b border-[var(--border-subtle)] p-2 transition-colors ${
                    isDragTarget
                      ? 'bg-[var(--accent-primary-soft)]'
                      : isToday
                        ? 'bg-[var(--bg-active)]'
                        : ''
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCalendarDate(day.iso);
                      setTaskTab('today');
                      setCanvasMode('today');
                    }}
                    aria-label={`View tasks for ${day.label} ${day.dayNum}`}
                    className="flex w-full items-center justify-between text-left cursor-pointer"
                  >
                    <span className="text-[11px] font-medium text-[var(--text-muted)]">
                      {day.label}
                    </span>
                    <span
                      data-num=""
                      className={`font-mono text-[12px] font-medium ${
                        isToday ? 'text-[var(--accent-primary)]' : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {day.dayNum}
                    </span>
                  </button>
                  <MotionProgressBar percent={pct} accent="accent" />
                  <div className="space-y-1">
                    {dayTasks.length === 0 ? (
                      <p className="text-[11px] text-[var(--text-faint)]">—</p>
                    ) : (
                      dayTasks.map((t: TaskItem) => (
                        <button
                          key={t.id}
                          type="button"
                          draggable
                          onDragStart={(e) => {
                            e.dataTransfer.setData('text/plain', t.id);
                            e.dataTransfer.effectAllowed = 'move';
                            setDraggingTaskId(t.id);
                          }}
                          onDragEnd={() => {
                            setDraggingTaskId(null);
                            setDragOverDateIso(null);
                          }}
                          onClick={() => onToggleTask(t.id)}
                          className={`block w-full truncate rounded px-1 py-0.5 text-left text-[12px] hover:bg-[var(--bg-hover)] cursor-grab ${
                            t.status === 'done'
                              ? 'line-through text-[var(--text-muted)]'
                              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {t.title}
                        </button>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
            <MiniMonthCalendar
              tasks={data.tasks}
              selectedDate={selectedCalendarDate}
              weekStartsOn={preferences.weekStartsOn}
              onSelectDate={(iso) => {
                setSelectedCalendarDate(iso);
                setTaskTab('today');
                setCanvasMode('today');
              }}
            />
            <div className="space-y-2">
              <p className="ui-section-label">Active goals</p>
              <ul className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
                {data.projects
                  .filter((p: ProjectOrGoal) => p.status === 'in_progress')
                  .slice(0, 4)
                  .map((p) => (
                    <li key={p.id} className="flex h-8 items-center justify-between gap-2 text-[13px]">
                      <span className="truncate text-[var(--text-primary)]">{p.title}</span>
                      <span data-num="" className="font-mono text-[12px] text-[var(--text-muted)]">
                        {p.quarter}
                      </span>
                    </li>
                  ))}
              </ul>
            </div>
          </div>
        </div>
      )}
    </ClipPathStageReveal>
  );
};
