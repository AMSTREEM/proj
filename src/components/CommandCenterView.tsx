import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight, GripVertical, Pencil, Plus, Trash2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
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
  calculateDailyProgress,
  calculateFinanceSummary,
  calculateGPA,
  ConstellationDomain,
  formatCurrency,
  getSolarWindowInfo,
  getWeekDaysIso,
  isModuleEnabled,
  makeSafeId,
  toLocalIsoDate,
} from '../utils/osLogic';
import { BAR_TRANSITION, EASE_SETTLE } from '../utils/motionConfig';
import { DEFAULT_PREFERENCES, WorkspacePreferences } from '../utils/preferences';
import { FocusPomodoroWidget } from './FocusPomodoroWidget';
import { SegmentedControl, TactileCheckbox } from './MotionPrimitives';
import { ActionButton, EmptyState, SectionHeader, Surface } from './DesignSystem';
import { QuickCaptureTab } from './QuickCaptureModal';
import { PerformanceStudio } from './PerformanceStudio';
import { MiniMonthCalendar, WheelOfLifeRadar } from './VisualCharts';

interface CommandCenterViewProps {
  data: WorkspaceData;
  currencyCode: CurrencyCode;
  enabledModules: OptionalModuleId[];
  preferences?: WorkspacePreferences;
  onToggleTask: (taskId: string) => void;
  onCycleTaskPriority: (taskId: string) => void;
  onUpdateTask: (taskId: string, patch: Partial<TaskItem>) => void;
  onRescheduleTask: (taskId: string, nextDueDate: string) => void;
  onAddTask: (task: TaskItem) => void;
  onDeleteTask: (taskId: string) => void;
  onToggleHabitToday: (habitId: string) => void;
  onNavigate: (view: WorkspaceView) => void;
  onOpenQuickCapture: (tab: QuickCaptureTab) => void;
}

type TaskTab = 'today' | 'now' | 'quick' | 'done' | 'tomorrow' | 'overdue';
type DailyInboxTab = 'habits' | 'journal' | 'reading' | 'inbox';

const SCRATCHPAD_STORAGE_KEY = 'kairos_scratchpad_v1';
const LEGACY_SCRATCHPAD_STORAGE_KEY = 'arcos_2027_scratchpad_v1';

const PRIORITY_CYCLE_LABEL: Record<TaskPriority, string> = {
  now: 'Now',
  high: 'High',
  normal: 'Std',
  quick: 'Quick',
};

function currentLocalSolarHour(): number {
  const now = new Date();
  const raw = now.getHours() + now.getMinutes() / 60;
  return Math.min(24, Math.max(6, Math.round(raw * 4) / 4));
}

function domainBadgeStyle(d: DomainType): { label: string; colorVar: string } {
  if (d === 'agency') return { label: 'Agency', colorVar: 'var(--domain-agency)' };
  if (d === 'student') return { label: 'Academics', colorVar: 'var(--domain-student)' };
  return { label: 'Personal', colorVar: 'var(--domain-life)' };
}

export const CommandCenterView: React.FC<CommandCenterViewProps> = ({
  data,
  currencyCode,
  enabledModules,
  preferences = DEFAULT_PREFERENCES,
  onToggleTask,
  onCycleTaskPriority,
  onUpdateTask,
  onRescheduleTask,
  onAddTask,
  onDeleteTask,
  onToggleHabitToday,
  onNavigate,
  onOpenQuickCapture,
}) => {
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

  const [taskTab, setTaskTab] = useState<TaskTab>('today');
  const [dailyTab, setDailyTab] = useState<DailyInboxTab>('habits');
  const [selectedCalendarDate, setSelectedCalendarDate] = useState<string>(todayIso);
  const [weekOffset, setWeekOffset] = useState(0);
  const [domainFilter, setDomainFilter] = useState<ConstellationDomain | null>(null);
  const [solarHour, setSolarHour] = useState<number>(() => currentLocalSolarHour());
  const [solarScrubbed, setSolarScrubbed] = useState(false);

  const [inlineTaskTitle, setInlineTaskTitle] = useState('');
  const [inlineTaskDomain, setInlineTaskDomain] = useState<DomainType>('life');
  const [inlineTaskPriority, setInlineTaskPriority] = useState<TaskPriority>(
    preferences.defaultTaskPriority,
  );
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDueDate, setEditDueDate] = useState('');
  const [editDomain, setEditDomain] = useState<DomainType>('life');
  const [editPriority, setEditPriority] = useState<TaskPriority>('normal');
  const [editStatus, setEditStatus] = useState<TaskStatus>('todo');
  const [draggingTaskId, setDraggingTaskId] = useState<string | null>(null);
  const [dragOverDateIso, setDragOverDateIso] = useState<string | null>(null);
  const [scratchpad, setScratchpad] = useState<string>(() => {
    try {
      return (
        window.localStorage.getItem(SCRATCHPAD_STORAGE_KEY) ??
        window.localStorage.getItem(LEGACY_SCRATCHPAD_STORAGE_KEY) ??
        ''
      );
    } catch {
      return '';
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(SCRATCHPAD_STORAGE_KEY, scratchpad);
    } catch {
      // Ignore storage quota errors
    }
  }, [scratchpad]);

  useEffect(() => {
    if (domainFilter === 'student' && !academicsEnabled) setDomainFilter(null);
    if (domainFilter === 'agency' && !agencyEnabled) setDomainFilter(null);
  }, [domainFilter, academicsEnabled, agencyEnabled]);

  useEffect(() => {
    if (inlineTaskDomain === 'student' && !academicsEnabled) setInlineTaskDomain('life');
    if (inlineTaskDomain === 'agency' && !agencyEnabled) setInlineTaskDomain('life');
  }, [inlineTaskDomain, academicsEnabled, agencyEnabled]);

  useEffect(() => {
    setInlineTaskPriority(preferences.defaultTaskPriority);
  }, [preferences.defaultTaskPriority]);

  const progress = useMemo(
    () => calculateDailyProgress(data.tasks, data.habits, todayIso),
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
  const agency = useMemo(
    () => calculateAgencyMetrics(data.clients),
    [data.clients],
  );
  const weekDays = useMemo(
    () => getWeekDaysIso(addDaysIso(todayIso, weekOffset * 7), preferences.weekStartsOn),
    [todayIso, weekOffset, preferences.weekStartsOn],
  );
  const solarWindow = useMemo(
    () => getSolarWindowInfo(solarHour, preferences.timeFormat),
    [solarHour, preferences.timeFormat],
  );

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
    if (domainFilter) {
      return base.filter((t) => t.domain === domainFilter);
    }
    return base;
  }, [data.tasks, taskTab, todayIso, tomorrowIso, selectedCalendarDate, domainFilter]);

  const handleInlineAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inlineTaskTitle.trim()) return;
    const targetDomain = domainFilter ?? inlineTaskDomain;
    const areaByDomain: Record<DomainType, string> = {
      life: 'personal_dev',
      student: 'studies',
      agency: 'business_agency',
    };
    onAddTask({
      id: makeSafeId('task'),
      title: inlineTaskTitle.trim(),
      domain: targetDomain,
      status: 'todo',
      priority: taskTab === 'now' ? 'now' : taskTab === 'quick' ? 'quick' : inlineTaskPriority,
      dueDate: taskTab === 'tomorrow' ? tomorrowIso : selectedCalendarDate || todayIso,
      areaId: areaByDomain[targetDomain],
      isExam: false,
    });
    setInlineTaskTitle('');
  };

  const beginEditTask = (task: TaskItem) => {
    setEditingTaskId(task.id);
    setEditTitle(task.title);
    setEditDueDate(task.dueDate);
    setEditDomain(task.domain);
    setEditPriority(task.priority);
    setEditStatus(task.status);
  };

  const saveEditTask = (taskId: string) => {
    const clean = editTitle.trim();
    if (!clean) {
      setEditingTaskId(null);
      return;
    }
    const areaByDomain: Record<DomainType, string> = {
      life: 'personal_dev',
      student: 'studies',
      agency: 'business_agency',
    };
    onUpdateTask(taskId, {
      title: clean,
      dueDate: editDueDate || todayIso,
      domain: editDomain,
      areaId: areaByDomain[editDomain],
      priority: editPriority,
      status: editStatus,
    });
    setEditingTaskId(null);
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
    () => visibleLifeAreas.map((area) => ({
      area,
      execution: calculateAreaExecutionSummary(area.id, data.projects, data.tasks),
    })),
    [visibleLifeAreas, data.projects, data.tasks],
  );
  const executionWheelPoints = lifeAreaInsights
    .filter(({ execution }) => execution.completionRate !== null)
    .map(({ area, execution }) => ({
      label: ({
        'Personal Development': 'Personal Dev',
        'Business & Agency': 'Agency',
        'Student OS': 'Studies',
        'Health & Fitness': 'Health',
        'Environment & Hobbies': 'Environment',
        'Storage & Resonance': 'Knowledge',
      } as Record<string, string>)[area.name] ?? area.name,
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

  const activeScopeNames = [
    'Personal',
    ...(academicsEnabled ? ['Academics'] : []),
    ...(agencyEnabled ? ['Agency'] : []),
    ...(financeEnabled ? ['Finance'] : []),
  ];

  const kpiCount = 1 + (academicsEnabled ? 1 : 0) + (agencyEnabled ? 1 : 0) + (financeEnabled ? 1 : 0);
  const kpiGridCols =
    kpiCount === 4
      ? 'grid-cols-2 lg:grid-cols-4'
      : kpiCount === 3
        ? 'grid-cols-1 sm:grid-cols-3'
        : kpiCount === 2
          ? 'grid-cols-1 sm:grid-cols-2'
          : 'grid-cols-1';

  const formattedToday = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });

  return (
    <div className="oryn-module oryn-module--today space-y-3.5">
      {isFirstRun ? (
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: EASE_SETTLE }}
          className="relative overflow-hidden rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-6 sm:p-9"
        >
          <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-[var(--accent-primary)]/8 blur-3xl" />
          <div className="relative max-w-2xl space-y-5">
            <p className="ui-section-label">A place to begin</p>
            <div className="space-y-2">
              <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[var(--text-primary)]">
                Start where you are.
              </h2>
              <p className="max-w-xl text-sm sm:text-base leading-relaxed text-[var(--text-secondary)]">
                You do not need to organise your whole life today. Choose one thing that would make
                today a little better. ORYN will help you build from there.
              </p>
            </div>
            <form onSubmit={handleInlineAddTask} className="flex flex-col sm:flex-row gap-2 max-w-xl">
              <input
                autoFocus
                type="text"
                aria-label="Your first step"
                value={inlineTaskTitle}
                onChange={(e) => setInlineTaskTitle(e.target.value)}
                placeholder="What is one thing you want to do?"
                className="ui-input min-w-0 flex-1 px-3.5 py-3 text-sm"
              />
              <ActionButton type="submit" variant="primary" size="md" disabled={!inlineTaskTitle.trim()}>
                Add my first step <ArrowUpRight className="h-4 w-4" />
              </ActionButton>
            </form>
            <button
              type="button"
              onClick={() => onOpenQuickCapture('task')}
              className="text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
            >
              Or capture something to return to later
            </button>
          </div>
        </motion.section>
      ) : (
        <>

      {/* Compact Masthead */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pb-1">
        <div>
          <h2 className="font-display text-base sm:text-lg font-semibold text-[var(--text-primary)] leading-tight">
            {formattedToday}
          </h2>
          <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
            Keep today simple. Start with what matters most.
          </p>
        </div>
        <ActionButton variant="secondary" size="sm" onClick={() => onNavigate('reset')}>
          <span className="font-mono text-[11px] tabular-nums">
            Weekly reflection
          </span>
          <ArrowUpRight className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
        </ActionButton>
      </div>

      {/* Seamless 1px Hairline KPI Strip */}
      <details className="group rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-medium text-[var(--text-primary)] marker:hidden">
          <span>Explore your progress</span>
          <span className="text-xs text-[var(--text-muted)] transition-transform group-open:rotate-180">⌄</span>
        </summary>
        <div className="space-y-3 border-t border-[var(--border-subtle)] p-3">
      <section
        aria-label="Daily Progress"
        className={`grid ${kpiGridCols} border border-[var(--border-subtle)] rounded-md bg-[var(--bg-surface)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--border-subtle)] overflow-hidden`}
      >
        <div className="min-w-0 px-3.5 py-2.5 space-y-1">
          <span className="ui-section-label block">Daily Progress</span>
          <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
            <span
              data-testid="daily-progress-percent"
              className="font-mono text-lg sm:text-xl font-semibold tabular-nums text-[var(--text-primary)]"
            >
              {progress.overallPercent}%
            </span>
            <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
              <span data-testid="daily-tasks-ratio">
                {progress.tasksCompletedToday}/{progress.tasksTotalToday}
              </span>
              T ·{' '}
              <span data-testid="daily-habits-ratio">
                {progress.habitsCompletedToday}/{progress.habitsTotal}
              </span>
              H
            </span>
          </div>
        </div>

        {academicsEnabled && (
          <button
            type="button"
            onClick={() => onNavigate('student')}
            className="min-w-0 text-left px-3.5 py-2.5 space-y-1 hover:bg-[var(--bg-hover)] transition-colors"
          >
            <span className="ui-section-label block">Academic Standing</span>
            <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
              <span className="font-mono text-lg sm:text-xl font-semibold tabular-nums text-[var(--text-primary)]">
                {gpa.gpa.toFixed(2)}
              </span>
              <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                {gpa.totalCredits} credits
              </span>
            </div>
          </button>
        )}

        {agencyEnabled && (
          <button
            type="button"
            onClick={() => onNavigate('agency')}
            className="min-w-0 text-left px-3.5 py-2.5 space-y-1 hover:bg-[var(--bg-hover)] transition-colors"
          >
            <span className="ui-section-label block">Agency MRR</span>
            <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
              <span className="font-mono text-lg sm:text-xl font-semibold tabular-nums text-[var(--text-primary)]">
                {formatCurrency(agency.monthlyRecurringRevenue, currencyCode)}
              </span>
              <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                {formatCurrency(agency.pipelineValue, currencyCode, { compact: true })} pipe
              </span>
            </div>
          </button>
        )}

        {financeEnabled && (
          <button
            type="button"
            onClick={() => onNavigate('finance')}
            className="min-w-0 text-left px-3.5 py-2.5 space-y-1 hover:bg-[var(--bg-hover)] transition-colors"
          >
            <span className="ui-section-label block">Net Balance</span>
            <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
              <span className="font-mono text-lg sm:text-xl font-semibold tabular-nums text-[var(--text-primary)]">
                {formatCurrency(finance.totalBalance, currencyCode)}
              </span>
              <span
                className={`font-mono text-[11px] tabular-nums ${
                  finance.monthlyNet >= 0
                    ? 'text-[var(--semantic-success)]'
                    : 'text-[var(--semantic-danger)]'
                }`}
              >
                {formatCurrency(finance.monthlyNet, currencyCode, { compact: true, signed: true })}/mo
              </span>
            </div>
          </button>
        )}
      </section>
          <PerformanceStudio data={data} enabledModules={enabledModules} onNavigate={onNavigate} />
        </div>
      </details>

      {/* Main 2-Column Structural Execution Grid */}
      <div className="border border-[var(--border-subtle)] rounded-md bg-[var(--bg-surface)] grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[var(--border-subtle)] overflow-hidden">
        {/* Left Column: Today's Queue + Daily Check-In */}
        <div className="lg:col-span-8 divide-y divide-[var(--border-subtle)]">
          <section aria-label="Today's Tasks" className="p-3.5 sm:p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-[13px] font-semibold text-[var(--text-primary)]">
                  {selectedCalendarDate !== todayIso && taskTab === 'today'
                    ? `Queue · ${selectedCalendarDate}`
                    : "Today's Queue"}
                </h2>
                {domainFilter && (
                  <button
                    type="button"
                    onClick={() => setDomainFilter(null)}
                    className="px-2 py-0.5 rounded text-[11px] font-medium bg-[var(--accent-primary-soft)] text-[var(--accent-primary)] hover:opacity-85"
                  >
                    {domainBadgeStyle(domainFilter).label} ×
                  </button>
                )}
                {solarScrubbed && (
                  <span className="text-[11px] font-mono text-[var(--text-muted)]">
                    · {solarWindow.windowLabel}
                  </span>
                )}
                {selectedCalendarDate !== todayIso && (
                  <button
                    type="button"
                    onClick={() => setSelectedCalendarDate(todayIso)}
                    className="text-xs font-medium text-[var(--accent-primary)] hover:underline"
                  >
                    Back to Today
                  </button>
                )}
              </div>

              <SegmentedControl
                layoutId="cc-task-tabs"
                ariaLabel="Task queue filter"
                value={taskTab}
                onChange={(next) => {
                  setSelectedCalendarDate(todayIso);
                  setTaskTab(next);
                }}
                options={[
                  { id: 'today', label: 'Today' },
                  { id: 'now', label: 'Priority' },
                  { id: 'quick', label: 'Quick' },
                  { id: 'tomorrow', label: 'Tomorrow' },
                  { id: 'overdue', label: 'Overdue' },
                  { id: 'done', label: 'Done' },
                ]}
              />
            </div>

            {preferences.overdueBannerEnabled && overdueCount > 0 && taskTab !== 'overdue' && (
              <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded border border-[var(--semantic-danger)]/35 bg-[var(--semantic-danger-soft)] text-[11px]">
                <span className="text-[var(--text-primary)]">
                  <strong className="font-mono tabular-nums text-[var(--semantic-danger)]">
                    {overdueCount}
                  </strong>{' '}
                  overdue {overdueCount === 1 ? 'task needs' : 'tasks need'} triage
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCalendarDate(todayIso);
                    setTaskTab('overdue');
                  }}
                  className="font-medium text-[var(--semantic-danger)] hover:underline whitespace-nowrap"
                >
                  Review overdue
                </button>
              </div>
            )}

            <form onSubmit={handleInlineAddTask} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                aria-label="Quick add task"
                value={inlineTaskTitle}
                onChange={(e) => setInlineTaskTitle(e.target.value)}
                placeholder={`Add task (${activeScopeNames.filter((n) => n !== 'Finance').join(', ')})...`}
                className="ui-input flex-1 min-w-0 px-2.5 py-1.5 text-xs"
              />
              <div className="flex gap-2">
                <select
                  aria-label="Quick add task priority"
                  value={inlineTaskPriority}
                  onChange={(e) => setInlineTaskPriority(e.target.value as TaskPriority)}
                  className="ui-input px-2.5 py-1.5 text-xs"
                >
                  <option value="now">Now</option>
                  <option value="high">High</option>
                  <option value="normal">Standard</option>
                  <option value="quick">Quick</option>
                </select>
                <select
                  aria-label="Quick add task domain"
                  value={domainFilter ?? inlineTaskDomain}
                  onChange={(e) => {
                    setDomainFilter(null);
                    setInlineTaskDomain(e.target.value as DomainType);
                  }}
                  className="ui-input flex-1 sm:flex-none px-2.5 py-1.5 text-xs"
                >
                  <option value="life">Personal</option>
                  {academicsEnabled && <option value="student">Academics</option>}
                  {agencyEnabled && <option value="agency">Agency</option>}
                </select>
                <ActionButton type="submit" variant="primary" size="sm">
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Task</span>
                </ActionButton>
              </div>
            </form>

            {filteredTasks.length === 0 ? (
              <EmptyState
                title="No tasks in this queue"
                description="Capture a task above or switch tabs to review upcoming work."
              />
            ) : (
              <ul className="divide-y divide-[var(--border-subtle)]">
                <AnimatePresence initial={false}>
                  {filteredTasks.map((task) => {
                    const isDone = task.status === 'done';
                    const isEditing = editingTaskId === task.id;
                    const badge = domainBadgeStyle(task.domain);
                    const matchesSolarWindow =
                      solarScrubbed &&
                      !isDone &&
                      (task.domain === solarWindow.preferredDomain ||
                        task.priority === solarWindow.preferredPriority);

                    if (isEditing) {
                      return (
                        <li key={task.id} className="py-2">
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              saveEditTask(task.id);
                            }}
                            className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 rounded-md border border-[var(--border-default)] bg-[var(--bg-sunken)] p-2"
                          >
                            <input
                              type="text"
                              autoFocus
                              aria-label="Edit task title"
                              value={editTitle}
                              onChange={(e) => setEditTitle(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Escape') {
                                  e.preventDefault();
                                  setEditingTaskId(null);
                                }
                              }}
                              className="ui-input flex-1 min-w-0 px-2.5 py-1 text-xs"
                            />
                            <div className="flex flex-wrap items-center gap-1.5">
                              <select
                                aria-label="Edit task domain"
                                value={editDomain}
                                onChange={(e) => setEditDomain(e.target.value as DomainType)}
                                className="ui-input px-2 py-1 text-xs"
                              >
                                <option value="life">Personal</option>
                                {academicsEnabled && <option value="student">Academics</option>}
                                {agencyEnabled && <option value="agency">Agency</option>}
                              </select>
                              <input
                                type="date"
                                aria-label="Edit task due date"
                                value={editDueDate}
                                onChange={(e) => setEditDueDate(e.target.value)}
                                className="ui-input px-2 py-1 text-xs font-mono"
                              />
                              <select aria-label="Edit task priority" value={editPriority} onChange={(e) => setEditPriority(e.target.value as TaskPriority)} className="ui-input px-2 py-1 text-xs">
                                <option value="now">Now</option>
                                <option value="high">High</option>
                                <option value="normal">Standard</option>
                                <option value="quick">Quick</option>
                              </select>
                              <select aria-label="Edit task status" value={editStatus} onChange={(e) => setEditStatus(e.target.value as TaskStatus)} className="ui-input px-2 py-1 text-xs">
                                <option value="todo">To do</option>
                                <option value="doing">In progress</option>
                                <option value="done">Done</option>
                              </select>
                              <ActionButton type="submit" variant="primary" size="xs">
                                Save
                              </ActionButton>
                              <button
                                type="button"
                                onClick={() => setEditingTaskId(null)}
                                aria-label="Cancel task edit"
                                className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </form>
                        </li>
                      );
                    }

                    return (
                      <motion.li
                        key={task.id}
                        initial={{ opacity: 0, y: 3 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.14, ease: EASE_SETTLE }}
                        draggable
                        onDragStart={(e) => {
                          const dt = (e as unknown as React.DragEvent<HTMLLIElement>).dataTransfer;
                          if (dt) {
                            dt.setData('text/plain', task.id);
                            dt.effectAllowed = 'move';
                          }
                          setDraggingTaskId(task.id);
                        }}
                        onDragEnd={() => {
                          setDraggingTaskId(null);
                          setDragOverDateIso(null);
                        }}
                        className={`flex items-center justify-between gap-3 py-2 px-2 -mx-2 rounded transition-colors group ${
                          matchesSolarWindow
                            ? 'bg-[var(--accent-primary-soft)] ring-1 ring-inset ring-[var(--accent-primary)]/30'
                            : 'hover:bg-[var(--bg-hover)]'
                        } ${draggingTaskId === task.id ? 'opacity-50' : ''}`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <GripVertical
                            className="h-3.5 w-3.5 text-[var(--text-muted)] opacity-0 group-hover:opacity-100 transition-opacity shrink-0 hidden sm:block cursor-grab"
                            aria-hidden="true"
                          />
                          <TactileCheckbox
                            checked={isDone}
                            onToggle={() => onToggleTask(task.id)}
                            ariaLabel={`Toggle task ${task.title}`}
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="h-2 w-2 rounded-xs shrink-0"
                                style={{ backgroundColor: badge.colorVar }}
                                aria-hidden="true"
                              />
                              <button
                                type="button"
                                onClick={() => beginEditTask(task)}
                                title="Click to edit title or date"
                                className={`text-left text-[13px] font-medium truncate block max-w-full hover:text-[var(--accent-primary)] transition-colors ${
                                  isDone
                                    ? 'line-through text-[var(--text-muted)]'
                                    : 'text-[var(--text-primary)]'
                                }`}
                              >
                                {task.title}
                              </button>
                            </div>
                            <p className="text-[11px] text-[var(--text-muted)] flex items-center gap-1.5 sm:hidden mt-0.5">
                              <span>{badge.label}</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">{task.dueDate}</span>
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {!isDone && (
                            <button
                              type="button"
                              onClick={() => onUpdateTask(task.id, { status: task.status === 'doing' ? 'todo' : 'doing' })}
                              title={task.status === 'doing' ? 'Move back to to-do' : 'Start this task'}
                              className="hidden sm:inline-flex px-1.5 py-0.5 rounded text-[10.5px] font-medium border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--accent-primary)] hover:border-[var(--accent-primary)]/40 transition-colors"
                            >
                              {task.status === 'doing' ? 'In progress' : 'Start'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onCycleTaskPriority(task.id)}
                            title="Click to cycle priority"
                            className={`hidden sm:inline-block px-1.5 py-0.5 rounded text-[10.5px] font-medium border transition-colors ${
                              task.priority === 'now'
                                ? 'bg-[var(--accent-primary-soft)] border-[var(--accent-primary)]/30 text-[var(--accent-primary)]'
                                : 'bg-[var(--bg-sunken)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            {PRIORITY_CYCLE_LABEL[task.priority]}
                          </button>
                          <button
                            type="button"
                            onClick={() => beginEditTask(task)}
                            className="hidden sm:inline-flex items-center gap-1.5 text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
                            title="Edit domain or due date"
                          >
                            <span>{badge.label}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">{task.dueDate.slice(5)}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => beginEditTask(task)}
                            aria-label={`Edit task ${task.title}`}
                            className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] opacity-60 group-hover:opacity-100 transition-opacity"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteTask(task.id)}
                            aria-label={`Delete task ${task.title}`}
                            className="p-1 text-[var(--text-muted)] hover:text-[var(--semantic-danger)] opacity-60 group-hover:opacity-100 transition-opacity"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </motion.li>
                    );
                  })}
                </AnimatePresence>
              </ul>
            )}
          </section>

          {/* Daily Check-In */}
          <section aria-label="Daily Inbox" className="p-3.5 sm:p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <SectionHeader title="Daily Check-In" subtitle="Habits, reflections, reading & inbox" />
              <SegmentedControl
                layoutId="cc-daily-tabs"
                ariaLabel="Daily check-in tabs"
                value={dailyTab}
                onChange={setDailyTab}
                options={[
                  { id: 'habits', label: 'Habits' },
                  { id: 'journal', label: 'Journal' },
                  { id: 'reading', label: 'Reading' },
                  { id: 'inbox', label: `Inbox (${inboxEntries.length})` },
                ]}
              />
            </div>

            {dailyTab === 'habits' && (
              goodHabits.length === 0 ? (
                <div className="rounded-lg border border-dashed border-[var(--border-default)] px-4 py-5 text-center">
                  <p className="text-sm font-medium text-[var(--text-primary)]">Make one small promise to yourself.</p>
                  <p className="mt-1 text-xs text-[var(--text-muted)]">Choose a simple habit you can return to, even on an ordinary day.</p>
                  <button type="button" onClick={() => onNavigate('habits')} className="mt-3 text-xs font-medium text-[var(--accent-primary)] hover:underline">
                    Choose a habit
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {goodHabits.map((habit: HabitItem) => {
                  const checkedToday = habit.completedDates.includes(todayIso);
                  return (
                    <motion.button
                      key={habit.id}
                      type="button"
                      whileTap={{ scale: 0.99 }}
                      onClick={() => onToggleHabitToday(habit.id)}
                      aria-pressed={checkedToday}
                      className={`flex items-center justify-between gap-3 px-3 py-2 rounded-md border text-left transition-colors ${
                        checkedToday
                          ? 'border-[var(--accent-primary)]/40 bg-[var(--accent-primary-soft)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-sunken)]/60 hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      <div className="min-w-0">
                        <p
                          className={`text-xs font-medium truncate ${
                            checkedToday
                              ? 'text-[var(--text-muted)] line-through'
                              : 'text-[var(--text-primary)]'
                          }`}
                        >
                          {habit.title}
                        </p>
                        <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                          {habit.category} ·{' '}
                          <span className="font-mono tabular-nums">{habit.completedDates.length}d</span>
                        </p>
                      </div>
                      <span
                        className={`flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded border transition-colors ${
                          checkedToday
                            ? 'bg-[var(--accent-primary)] border-[var(--accent-primary)] text-[var(--text-on-accent)]'
                            : 'border-[var(--border-default)] bg-[var(--bg-surface)]'
                        }`}
                      >
                        <AnimatePresence initial={false}>
                          {checkedToday && (
                            <motion.svg
                              key="chk"
                              viewBox="0 0 12 12"
                              className="h-3 w-3"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              initial={{ opacity: 0, scale: 0.7 }}
                              animate={{ opacity: 1, scale: 1 }}
                              exit={{ opacity: 0, scale: 0.7 }}
                              transition={{ duration: 0.14, ease: EASE_SETTLE }}
                            >
                              <motion.path
                                d="M2.5 6.2L4.9 8.6L9.6 3.5"
                                initial={{ pathLength: 0 }}
                                animate={{ pathLength: 1 }}
                                transition={{ duration: 0.18, ease: EASE_SETTLE }}
                              />
                            </motion.svg>
                          )}
                        </AnimatePresence>
                      </span>
                    </motion.button>
                  );
                })}

                </div>
              )
            )}

            {dailyTab === 'journal' && (
              <div className="space-y-2.5">
                {journalEntries.map((entry: VaultEntry) => (
                  <div
                    key={entry.id}
                    className="py-2 border-b last:border-b-0 border-[var(--border-subtle)] space-y-1"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[var(--text-primary)]">{entry.title}</span>
                      <span className="font-mono text-[11px] text-[var(--text-muted)]">
                        {entry.createdDate}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{entry.body}</p>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => onOpenQuickCapture('inbox')}
                  className="text-xs font-medium text-[var(--accent-primary)] hover:underline"
                >
                  + Write reflection
                </button>
              </div>
            )}

            {dailyTab === 'reading' && (
              <div className="divide-y divide-[var(--border-subtle)]">
                {readingEntries.map((item) => (
                  <div key={item.id} className="py-2 flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-medium text-[var(--text-primary)]">{item.title}</p>
                      <p className="text-xs text-[var(--text-secondary)] mt-0.5">{item.body}</p>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-[var(--bg-sunken)] border border-[var(--border-subtle)] text-[11px] font-medium text-[var(--text-muted)] whitespace-nowrap">
                      {item.topic}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {dailyTab === 'inbox' && (
              <div className="divide-y divide-[var(--border-subtle)]">
                {inboxEntries.map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-3 py-2">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[var(--text-primary)] truncate">
                        {item.title}
                      </p>
                      <p className="text-xs text-[var(--text-muted)] truncate">{item.body}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate('inbox')}
                      className="text-xs font-medium text-[var(--accent-primary)] hover:underline whitespace-nowrap"
                    >
                      Triage →
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right Utility Rail: Focus + Solar Arc + Calendar + Scratchpad */}
        <div className="lg:col-span-4 divide-y divide-[var(--border-subtle)]">
          <div className="p-3.5 bg-[var(--bg-elevated)]/40">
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

          <div className="p-3.5">
            <MiniMonthCalendar
              tasks={data.tasks}
              selectedDate={selectedCalendarDate}
              weekStartsOn={preferences.weekStartsOn}
              onSelectDate={(iso) => {
                setSelectedCalendarDate(iso);
                setTaskTab('today');
              }}
            />
          </div>

          <section aria-label="Daily Scratchpad" className="p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xs font-semibold text-[var(--text-primary)]">
                Scratchpad
              </h3>
              <span className="text-[11px] font-mono text-[var(--text-muted)]">Auto-saved</span>
            </div>
            <textarea
              aria-label="Daily quick notes scratchpad"
              rows={3}
              value={scratchpad}
              onChange={(e) => setScratchpad(e.target.value)}
              placeholder="Rapid notes, sprint focus, reminders..."
              className="ui-input w-full px-2.5 py-2 text-xs leading-relaxed"
            />
          </section>
        </div>
      </div>

      <details className="group rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-medium text-[var(--text-primary)] marker:hidden">
          <span>Plan your week and explore life areas</span>
          <span className="text-xs text-[var(--text-muted)] transition-transform group-open:rotate-180">⌄</span>
        </summary>
        <div className="space-y-3 border-t border-[var(--border-subtle)] p-3">
      {/* Weekly Schedule Grid (7-Column Drag & Drop) */}
      <Surface aria-label="This Week Schedule" padding="none" className="overflow-hidden">
        <div className="px-4 py-3 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div>
                <h2 className="font-display text-[13px] font-semibold text-[var(--text-primary)]">Weekly schedule</h2>
                <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                  {new Date(weekDays[0].iso + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} – {new Date(weekDays[6].iso + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                </p>
              </div>
              <div className="flex items-center rounded border border-[var(--border-subtle)] overflow-hidden">
                <button type="button" aria-label="Previous week" onClick={() => setWeekOffset((v) => v - 1)} className="p-2 hover:bg-[var(--bg-hover)] text-[var(--text-secondary)]"><ArrowLeft className="h-3.5 w-3.5" /></button>
                <button type="button" onClick={() => setWeekOffset(0)} className="px-2.5 py-1.5 text-[11px] font-medium border-x border-[var(--border-subtle)] hover:bg-[var(--bg-hover)]">Today</button>
                <button type="button" aria-label="Next week" onClick={() => setWeekOffset((v) => v + 1)} className="p-2 hover:bg-[var(--bg-hover)] text-[var(--text-secondary)]"><ArrowRight className="h-3.5 w-3.5" /></button>
              </div>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-[var(--text-secondary)]">
              <span><strong className="text-[var(--text-primary)] tabular-nums">{weekDays.reduce((n, day) => n + data.tasks.filter((t) => t.dueDate === day.iso && t.status !== 'done').length, 0)}</strong> open</span>
              <span><strong className="text-[var(--text-primary)] tabular-nums">{weekDays.reduce((n, day) => n + data.tasks.filter((t) => t.dueDate === day.iso && t.status === 'done').length, 0)}</strong> done</span>
              <span className="hidden sm:inline">Drag to reschedule</span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--text-secondary)]">
            {data.projects
              .filter((p: ProjectOrGoal) => p.status === 'in_progress')
              .slice(0, 2)
              .map((p) => (
                <span key={p.id} className="truncate max-w-[260px]">
                  <strong className="font-mono text-[11px] text-[var(--accent-primary)]">
                    {p.quarter}
                  </strong>{' '}
                  {p.title}
                </span>
              ))}
            <button
              type="button"
              onClick={() => onNavigate('projects')}
              className="text-xs font-medium text-[var(--accent-primary)] hover:underline"
            >
              Roadmap →
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 divide-y sm:divide-y-0 sm:divide-x divide-[var(--border-subtle)]">
          {weekDays.map((day) => {
            const dayTasks = data.tasks.filter((t) => t.dueDate === day.iso);
            const isToday = day.iso === todayIso;
            const isDragTarget = dragOverDateIso === day.iso;
            return (
              <div
                key={day.iso}
                data-week-day={day.iso}
                onDragEnter={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  if (dragOverDateIso !== day.iso) {
                    setDragOverDateIso(day.iso);
                  }
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  if (dragOverDateIso !== day.iso) {
                    setDragOverDateIso(day.iso);
                  }
                }}
                onDragLeave={() => {
                  if (dragOverDateIso === day.iso) {
                    setDragOverDateIso(null);
                  }
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const droppedId = e.dataTransfer.getData('text/plain') || draggingTaskId;
                  setDragOverDateIso(null);
                  setDraggingTaskId(null);
                  if (droppedId) {
                    onRescheduleTask(droppedId, day.iso);
                  }
                }}
                className={`p-3 space-y-2 min-h-[116px] transition-colors ${
                  isDragTarget
                    ? 'bg-[var(--accent-primary-soft)] ring-1 ring-inset ring-[var(--accent-primary)]'
                    : isToday
                      ? 'bg-[var(--bg-sunken)]/70'
                      : ''
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCalendarDate(day.iso);
                    setTaskTab('today');
                  }}
                  aria-label={`View tasks for ${day.label} ${day.dayNum}`}
                  className={`w-full flex items-center justify-between rounded-md px-1.5 py-1 -mx-1.5 text-left transition-colors hover:bg-[var(--bg-hover)] ${selectedCalendarDate === day.iso ? 'ring-1 ring-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/5' : ''}`}
                >
                  <span className="text-[11px] font-medium text-[var(--text-muted)]">{day.label}</span>
                  <span className={`font-mono text-xs font-semibold tabular-nums ${isToday ? 'text-[var(--accent-primary)]' : 'text-[var(--text-primary)]'}`}>{day.dayNum}</span>
                </button>
                <div className="flex items-center justify-between px-0.5">
                  <span className="text-[10px] text-[var(--text-muted)]">{dayTasks.length} {dayTasks.length === 1 ? 'task' : 'tasks'}</span>
                  <span className="text-[10px] text-[var(--text-muted)]">{dayTasks.filter((t) => t.status === 'done').length} done</span>
                </div>
                <div className="h-1 rounded-full bg-[var(--bg-hover)] overflow-hidden">
                  <div className="h-full rounded-full bg-[var(--accent-primary)] transition-all" style={{ width: `${dayTasks.length ? dayTasks.filter((t) => t.status === 'done').length / dayTasks.length * 100 : 0}%` }} />
                </div>
                <div className="space-y-1">
                  {dayTasks.length === 0 ? (
                    <p className="text-[11px] text-[var(--text-muted)]/60">—</p>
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
                        title="Click to toggle or drag to reschedule"
                        className={`w-full text-left text-[11px] leading-snug py-1 px-1.5 rounded transition-colors hover:bg-[var(--bg-hover)] cursor-grab active:cursor-grabbing ${
                          t.status === 'done'
                            ? 'line-through text-[var(--text-muted)]'
                            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        } ${draggingTaskId === t.id ? 'opacity-40' : ''}`}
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
      </Surface>

      {/* Life Areas — evidence-based execution balance */}
      <Surface aria-label="Life Areas and execution balance" padding="none" className="overflow-hidden">
        <div className="px-4 py-3 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
          <SectionHeader
            title="Life Areas"
            subtitle="See where work is moving, where it is waiting, and where you have not started tracking yet."
            rightSlot={
              <ActionButton variant="ghost" size="xs" onClick={() => onNavigate('projects')}>
                All Goals &amp; Projects →
              </ActionButton>
            }
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[minmax(250px,0.85fr)_minmax(0,1.7fr)]">
          <div className="p-3 sm:p-4 border-b lg:border-b-0 lg:border-r border-[var(--border-subtle)]">
            <div className="flex items-center justify-between gap-2 mb-1">
              <h3 className="text-xs font-semibold text-[var(--text-primary)]">Execution balance</h3>
              <span className="text-[10px] font-mono text-[var(--text-muted)]">RECORDED WORK</span>
            </div>
            <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
              Completion across recorded tasks and project steps. This is execution data, not a rating of your life.
            </p>
            {executionWheelPoints.length >= 3 ? (
              <div className="pt-1">
                <WheelOfLifeRadar points={executionWheelPoints} compact />
              </div>
            ) : (
              <div className="min-h-[170px] flex flex-col items-center justify-center text-center px-4">
                <span className="text-2xl font-display text-[var(--text-muted)]">—</span>
                <p className="text-xs text-[var(--text-secondary)] mt-2">Not enough tracked areas yet</p>
                <p className="text-[11px] text-[var(--text-muted)] mt-1">Add tasks or project steps in at least three areas to build this view.</p>
              </div>
            )}
            <p className="text-[10px] text-[var(--text-muted)] text-center">
              Areas without recorded work are intentionally left out, not scored as zero.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2">
            {lifeAreaInsights.map(({ area, execution }) => (
              <button
                key={area.id}
                type="button"
                onClick={() => handleAreaClick(area.id)}
                className="group text-left p-3.5 border-b sm:border-r border-[var(--border-subtle)] hover:bg-[var(--bg-hover)] transition-colors space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="font-display text-xs font-semibold text-[var(--text-primary)]">{area.name}</h3>
                    <p className="text-[11px] text-[var(--text-secondary)] line-clamp-1 mt-0.5">{area.description}</p>
                  </div>
                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)] opacity-0 group-hover:opacity-100 transition-opacity" />
                </div>

                {execution.completionRate !== null ? (
                  <>
                    <div className="flex items-end justify-between gap-2">
                      <span className="text-[11px] text-[var(--text-muted)]">Recorded execution</span>
                      <span className="font-mono text-sm font-semibold tabular-nums text-[var(--text-primary)]">{execution.completionRate}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[var(--bg-hover)] overflow-hidden">
                      <div className="h-full rounded-full bg-[var(--accent-primary)] transition-all duration-500" style={{ width: `${execution.completionRate}%` }} />
                    </div>
                  </>
                ) : (
                  <p className="text-[11px] text-[var(--text-muted)] py-1">No tracked execution yet</p>
                )}

                <div className="flex flex-wrap gap-x-3 gap-y-1 font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
                  <span>{execution.goals} goals</span>
                  <span>{execution.projects} projects</span>
                  <span>{execution.openTasks} open tasks</span>
                </div>
              </button>
            ))}
          </div>
        </div>
      </Surface>
        </div>
      </details>
        </>
      )}
    </div>
  );
};
