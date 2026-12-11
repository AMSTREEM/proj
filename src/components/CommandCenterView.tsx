import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight, CheckCircle2, Flame, GripVertical, Pencil, Plus, Trash2, X } from 'lucide-react';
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
import { EASE_SETTLE, SPRING_TACTILE } from '../utils/motionConfig';
import { DEFAULT_PREFERENCES, WorkspacePreferences } from '../utils/preferences';
import { FocusPomodoroWidget } from './FocusPomodoroWidget';
import {
  ClipPathStageReveal,
  MotionProgressBar,
  SegmentedControl,
  TactileCheckbox,
} from './MotionPrimitives';
import {
  ActionButton,
  CommandCenterSkeleton,
  EmptyState,
  Keycap,
  SectionHeader,
  Surface,
} from './DesignSystem';
import { QuickCaptureTab } from './QuickCaptureModal';
import { MiniMonthCalendar, WheelOfLifeRadar } from './VisualCharts';

interface CommandCenterViewProps {
  data: WorkspaceData;
  currencyCode: CurrencyCode;
  enabledModules: OptionalModuleId[];
  preferences?: WorkspacePreferences;
  isLoading?: boolean;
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

type TaskTab = 'today' | 'now' | 'quick' | 'done' | 'tomorrow' | 'overdue';
type DailyInboxTab = 'habits' | 'journal' | 'reading' | 'inbox';

const SCRATCHPAD_STORAGE_KEY = 'kairos_scratchpad_v1';
const LEGACY_SCRATCHPAD_STORAGE_KEY = 'arcos_2027_scratchpad_v1';

const PRIORITY_CYCLE_LABEL: Record<TaskPriority, string> = {
  now: 'NOW',
  high: 'HIGH',
  normal: 'STD',
  quick: 'QUICK',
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
  isLoading = false,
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
  const [domainTouched, setDomainTouched] = useState(false);
  const [priorityTouched, setPriorityTouched] = useState(false);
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

  const smartDefaults = useMemo(
    () =>
      getSmartTaskDefaults({
        tasks: data.tasks,
        activeTab: taskTab,
        domainFilter,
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
      domainFilter,
      enabledModules,
      solarWindow.preferredDomain,
      solarHour,
      todayIso,
      tomorrowIso,
      selectedCalendarDate,
      preferences.defaultTaskPriority,
    ],
  );

  useEffect(() => {
    if (!domainTouched) {
      setInlineTaskDomain(smartDefaults.domain);
    }
  }, [domainTouched, smartDefaults.domain]);

  useEffect(() => {
    if (!priorityTouched) {
      setInlineTaskPriority(smartDefaults.priority);
    }
  }, [priorityTouched, smartDefaults.priority]);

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
      priority: inlineTaskPriority,
      dueDate: smartDefaults.dueDate,
      areaId: areaByDomain[targetDomain],
      isExam: false,
    });
    setInlineTaskTitle('');
    setDomainTouched(false);
    setPriorityTouched(false);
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
        'Health & Training': 'Health',
        'Environment': 'Environment',
        'Reference Archive': 'Archive',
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

  const formattedToday = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });

  const directoryItems: { code: string; label: string; meta: string; view: WorkspaceView }[] = [
    { code: '01', label: 'Daily Habits Matrix', meta: 'Recurring schedule & logs', view: 'habits' },
    { code: '02', label: 'Training & Recovery', meta: 'Weekly split & session log', view: 'health' },
    { code: '03', label: 'Master Calendar', meta: 'Deadlines, bills & blocks', view: 'calendar' },
    { code: '04', label: 'Projects & Milestones', meta: 'Quarterly deliverables', view: 'projects' },
    ...(academicsEnabled ? [{ code: '05', label: 'Academics & GPA', meta: 'Courses & exams', view: 'student' as const }] : []),
    ...(agencyEnabled ? [{ code: '06', label: 'Agency Pipeline', meta: 'Retainers & outreach', view: 'agency' as const }] : []),
    ...(financeEnabled ? [{ code: '07', label: 'Cashflow Ledger', meta: 'Accounts & monthly net', view: 'finance' as const }] : []),
  ];

  const topLeadTask = data.tasks.find((t) => t.dueDate === todayIso && t.status !== 'done' && t.priority === 'now')
    ?? data.tasks.find((t) => t.dueDate === todayIso && t.status !== 'done');

  const celebrationMessage = momentum.isFullClear
    ? 'All daily blocks cleared — momentum locked'
    : momentum.tasksCleared
      ? 'Today queue cleared'
      : momentum.habitsCleared
        ? 'Daily habits complete'
        : null;

  if (isLoading) {
    return <CommandCenterSkeleton />;
  }

  return (
    <ClipPathStageReveal className="oryn-module oryn-module--today space-y-3.5">
      {isFirstRun ? (
        <motion.section
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, ease: EASE_SETTLE }}
          aria-label="Workspace initialization"
          className="grid grid-cols-1 lg:grid-cols-[1.35fr_1fr] rounded-[12px] squircle-surface border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y lg:divide-y-0 lg:divide-x divide-[var(--border-subtle)] overflow-hidden"
        >
          {/* Left Hero Column */}
          <div className="p-5 sm:p-7 flex flex-col justify-between gap-6">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2">
                <span className="ui-section-label">Daily Operations</span>
                <span className="font-mono text-[10px] text-[var(--text-muted)] tabular-nums">{todayIso}</span>
              </div>
              <h2 className="font-display text-4xl sm:text-5xl font-normal tracking-[-0.035em] leading-[1.02] text-[var(--text-primary)] max-w-xl [text-wrap:balance]">
                Structure the day in plain sight.
              </h2>
              <p className="max-w-lg text-sm leading-relaxed text-[var(--text-secondary)]">
                Log one deliverable for {smartDefaults.dueLabel.toLowerCase()} to start your momentum streak.
              </p>
            </div>

            <div className="space-y-2.5">
              <form onSubmit={handleInlineAddTask} className="flex flex-col sm:flex-row gap-2">
                <input
                  autoFocus
                  type="text"
                  aria-label="First scheduled task"
                  value={inlineTaskTitle}
                  onChange={(e) => setInlineTaskTitle(e.target.value)}
                  placeholder="Enter a concrete deliverable or task"
                  className="ui-input min-w-0 flex-1 px-3 py-2 text-xs"
                />
                <ActionButton type="submit" variant="primary" size="md" disabled={!inlineTaskTitle.trim()}>
                  <span>Add Priority</span>
                  <Keycap tone="accent">↵</Keycap>
                </ActionButton>
              </form>

              <div className="flex flex-wrap items-center gap-4 pt-1 font-mono text-[11px]">
                <button
                  type="button"
                  onClick={() => onOpenQuickCapture('task')}
                  className="inline-flex items-center gap-1.5 text-[var(--text-primary)] underline underline-offset-4 hover:text-[var(--text-secondary)]"
                >
                  <span>Open structured capture</span>
                  <Keycap>C</Keycap>
                </button>
                {onOpenDataModal && (
                  <button
                    type="button"
                    onClick={onOpenDataModal}
                    className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  >
                    Import JSON or load sample dataset
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Right Directory Column */}
          <div className="bg-[var(--bg-canvas)] flex flex-col justify-between divide-y divide-[var(--border-subtle)]">
            <div className="px-4 py-2.5 flex items-center justify-between">
              <span className="ui-section-label">Active Modules</span>
              <span className="font-mono text-[10px] text-[var(--text-muted)] tabular-nums">{directoryItems.length} ready</span>
            </div>
            <div className="divide-y divide-[var(--border-subtle)] flex-1">
              {directoryItems.map((item) => (
                <button
                  key={item.view}
                  type="button"
                  onClick={() => onNavigate(item.view)}
                  className="w-full px-4 py-2 flex items-center justify-between gap-3 text-left hover:bg-[var(--bg-surface)] transition-colors group"
                >
                  <div className="flex items-baseline gap-3 min-w-0">
                    <span className="font-mono text-[10px] tabular-nums text-[var(--text-muted)]">{item.code}</span>
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[var(--text-primary)] truncate">{item.label}</p>
                      <p className="text-[11px] text-[var(--text-muted)] truncate">{item.meta}</p>
                    </div>
                  </div>
                  <ArrowUpRight className="h-3.5 w-3.5 text-[var(--text-muted)] group-hover:text-[var(--text-primary)] shrink-0" />
                </button>
              ))}
            </div>
            <div className="px-4 py-2 flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-1"><Keycap>⌘K</Keycap> Command menu</span>
              <span className="inline-flex items-center gap-1"><Keycap>C</Keycap> New record</span>
              <span className="inline-flex items-center gap-1"><Keycap>1–9</Keycap> Views</span>
            </div>
          </div>
        </motion.section>
      ) : (
        <>
          {/* Asymmetric Split-Screen Hero + Daily Momentum + Live Ledger */}
          <section
            aria-label="Daily overview and metrics"
            className="grid grid-cols-1 lg:grid-cols-[1.28fr_1fr] rounded-[12px] squircle-surface border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y lg:divide-y-0 lg:divide-x divide-[var(--border-subtle)] overflow-hidden"
          >
            <div className="p-4 sm:p-5 flex flex-col justify-between gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="ui-section-label">
                  {solarWindow.windowLabel} · {todayIso}
                </span>
                <span className="font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
                  {activeScopeNames.join(' · ')}
                </span>
              </div>

              <div>
                <h2 className="font-display text-3xl sm:text-4xl font-normal tracking-[-0.03em] leading-[1.03] text-[var(--text-primary)] [text-wrap:balance]">
                  {formattedToday}
                </h2>
                {topLeadTask ? (
                  <button
                    type="button"
                    onClick={() => onToggleTask(topLeadTask.id)}
                    title="Click to complete lead priority"
                    className="mt-1.5 inline-flex items-center gap-2 text-left text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent-primary)] shrink-0" aria-hidden="true" />
                    <span className="truncate">Next priority: <strong className="font-medium text-[var(--text-primary)]">{topLeadTask.title}</strong></span>
                  </button>
                ) : (
                  <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
                    {progress.tasksTotalToday === 0
                      ? 'Add your first priority below to shape today.'
                      : 'All scheduled tasks complete for today.'}
                  </p>
                )}
              </div>

              {/* Duolingo-Inspired Progressive Daily Momentum & Micro-Celebration */}
              <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold tabular-nums text-[var(--text-primary)]">
                      <Flame className={`h-3.5 w-3.5 ${momentum.startedToday ? 'text-[var(--accent-primary)]' : 'text-[var(--text-muted)]'}`} />
                      <span>{momentum.streakDays}d streak</span>
                    </span>
                    <span className="text-[var(--border-strong)]" aria-hidden="true">·</span>
                    <span className="font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
                      {momentum.blocksDoneCount}/3 daily blocks
                    </span>
                  </div>

                  <div className="flex items-center gap-1" aria-label="Daily momentum blocks">
                    {[
                      { key: 'start', label: 'Started', done: momentum.startedToday },
                      { key: 'tasks', label: 'Tasks', done: momentum.tasksCleared },
                      { key: 'habits', label: 'Habits', done: momentum.habitsCleared },
                    ].map((block) => (
                      <span
                        key={block.key}
                        className={`px-1.5 py-0.5 rounded-[5px] border font-mono text-[9px] uppercase tracking-[0.04em] transition-colors ${
                          block.done
                            ? 'bg-[var(--text-primary)] border-[var(--text-primary)] text-[var(--bg-surface)] font-medium'
                            : 'bg-[var(--bg-sunken)] border-[var(--border-subtle)] text-[var(--text-muted)]'
                        }`}
                      >
                        {block.label}
                      </span>
                    ))}
                  </div>
                </div>

                <MotionProgressBar
                  percent={momentum.overallPercent}
                  accent={momentum.isFullClear ? 'success' : 'neutral'}
                  heightClass="h-1.5"
                />

                <AnimatePresence initial={false}>
                  {celebrationMessage && (
                    <motion.div
                      initial={{ opacity: 0, y: 4, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -2, scale: 0.98 }}
                      transition={SPRING_TACTILE}
                      role="status"
                      className="flex items-center justify-between gap-2 rounded-[8px] border border-[var(--semantic-success)]/30 bg-[var(--semantic-success)]/8 px-2.5 py-1.5 text-[11px] font-medium text-[var(--text-primary)]"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <CheckCircle2 className="h-3.5 w-3.5 text-[var(--semantic-success)] shrink-0" />
                        <span>{celebrationMessage}</span>
                      </span>
                      <span className="font-mono text-[10px] tabular-nums text-[var(--semantic-success)]">
                        {momentum.overallPercent}%
                      </span>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>

            {/* Right Asymmetric 2-Column Hairline Ledger (Never 3-column card grid) */}
            <div className="grid grid-cols-2 divide-x divide-y divide-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <div className="min-w-0 p-3.5 flex flex-col justify-between gap-2">
                <span className="ui-section-label">Daily Completion</span>
                <div>
                  <span
                    data-testid="daily-progress-percent"
                    className="font-mono text-2xl font-medium tabular-nums text-[var(--text-primary)]"
                  >
                    {progress.overallPercent}%
                  </span>
                  <p className="font-mono text-[10px] tabular-nums text-[var(--text-muted)] mt-0.5">
                    <span data-testid="daily-tasks-ratio">
                      {progress.tasksCompletedToday}/{progress.tasksTotalToday}
                    </span>{' '}
                    tasks ·{' '}
                    <span data-testid="daily-habits-ratio">
                      {progress.habitsCompletedToday}/{progress.habitsTotal}
                    </span>{' '}
                    habits
                  </p>
                </div>
              </div>

              {academicsEnabled ? (
                <button
                  type="button"
                  onClick={() => onNavigate('student')}
                  className="min-w-0 text-left p-3.5 flex flex-col justify-between gap-2 hover:bg-[var(--bg-hover)] transition-colors"
                >
                  <span className="ui-section-label">Academic GPA</span>
                  <div>
                    <span className="font-mono text-2xl font-medium tabular-nums text-[var(--text-primary)]">
                      {gpa.gpa.toFixed(2)}
                    </span>
                    <p className="font-mono text-[10px] tabular-nums text-[var(--text-muted)] mt-0.5">
                      {gpa.totalCredits} credits · {data.studyStreak}d streak
                    </p>
                  </div>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onNavigate('habits')}
                  className="min-w-0 text-left p-3.5 flex flex-col justify-between gap-2 hover:bg-[var(--bg-hover)] transition-colors"
                >
                  <span className="ui-section-label">Habit Matrix</span>
                  <div>
                    <span className="font-mono text-2xl font-medium tabular-nums text-[var(--text-primary)]">
                      {goodHabits.length}
                    </span>
                    <p className="font-mono text-[10px] tabular-nums text-[var(--text-muted)] mt-0.5">
                      tracked daily protocols
                    </p>
                  </div>
                </button>
              )}

              {agencyEnabled ? (
                <button
                  type="button"
                  onClick={() => onNavigate('agency')}
                  className="min-w-0 text-left p-3.5 flex flex-col justify-between gap-2 hover:bg-[var(--bg-hover)] transition-colors"
                >
                  <span className="ui-section-label">Agency MRR</span>
                  <div>
                    <span className="font-mono text-xl font-medium tabular-nums text-[var(--text-primary)] truncate block">
                      {formatCurrency(agency.monthlyRecurringRevenue, currencyCode)}
                    </span>
                    <p className="font-mono text-[10px] tabular-nums text-[var(--text-muted)] mt-0.5">
                      {formatCurrency(agency.pipelineValue, currencyCode, { compact: true })} pipeline
                    </p>
                  </div>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onNavigate('projects')}
                  className="min-w-0 text-left p-3.5 flex flex-col justify-between gap-2 hover:bg-[var(--bg-hover)] transition-colors"
                >
                  <span className="ui-section-label">Active Goals</span>
                  <div>
                    <span className="font-mono text-xl font-medium tabular-nums text-[var(--text-primary)]">
                      {data.projects.filter((p) => p.status === 'in_progress').length}
                    </span>
                    <p className="font-mono text-[10px] tabular-nums text-[var(--text-muted)] mt-0.5">
                      in execution
                    </p>
                  </div>
                </button>
              )}

              {financeEnabled ? (
                <button
                  type="button"
                  onClick={() => onNavigate('finance')}
                  className="min-w-0 text-left p-3.5 flex flex-col justify-between gap-2 hover:bg-[var(--bg-hover)] transition-colors"
                >
                  <span className="ui-section-label">Net Balance</span>
                  <div>
                    <span className="font-mono text-xl font-medium tabular-nums text-[var(--text-primary)] truncate block">
                      {formatCurrency(finance.totalBalance, currencyCode)}
                    </span>
                    <p
                      className={`font-mono text-[10px] tabular-nums mt-0.5 ${
                        finance.monthlyNet >= 0
                          ? 'text-[var(--semantic-success)]'
                          : 'text-[var(--semantic-danger)]'
                      }`}
                    >
                      {formatCurrency(finance.monthlyNet, currencyCode, { compact: true, signed: true })}/mo
                    </p>
                  </div>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onNavigate('inbox')}
                  className="min-w-0 text-left p-3.5 flex flex-col justify-between gap-2 hover:bg-[var(--bg-hover)] transition-colors"
                >
                  <span className="ui-section-label">Inbox Queue</span>
                  <div>
                    <span className="font-mono text-xl font-medium tabular-nums text-[var(--text-primary)]">
                      {inboxEntries.length}
                    </span>
                    <p className="font-mono text-[10px] tabular-nums text-[var(--text-muted)] mt-0.5">
                      awaiting triage
                    </p>
                  </div>
                </button>
              )}
            </div>
          </section>

          {/* Main 2-Column Structural Execution Grid */}
          <div className="rounded-[12px] squircle-surface border border-[var(--border-subtle)] bg-[var(--bg-surface)] grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[var(--border-subtle)] overflow-hidden">
            {/* Left Column: Today's Queue + Daily Check-In */}
            <div className="lg:col-span-8 divide-y divide-[var(--border-subtle)]">
              <section aria-label="Today's Tasks" className="p-3.5 sm:p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-display text-xl text-[var(--text-primary)]">
                      {selectedCalendarDate !== todayIso && taskTab === 'today'
                        ? `Queue · ${selectedCalendarDate}`
                        : 'Execution Queue'}
                    </h2>
                    {domainFilter && (
                      <button
                        type="button"
                        onClick={() => setDomainFilter(null)}
                        className="px-2 py-0.5 border border-[var(--border-strong)] bg-[var(--bg-sunken)] font-mono text-[10px] text-[var(--text-primary)]"
                      >
                        {domainBadgeStyle(domainFilter).label} ×
                      </button>
                    )}
                    {solarScrubbed && (
                      <span className="text-[10px] font-mono text-[var(--text-muted)]">
                        · {solarWindow.windowLabel}
                      </span>
                    )}
                    {selectedCalendarDate !== todayIso && (
                      <button
                        type="button"
                        onClick={() => setSelectedCalendarDate(todayIso)}
                        className="font-mono text-[10px] text-[var(--text-primary)] underline underline-offset-4"
                      >
                        Return to Today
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
                  <div className="flex items-center justify-between gap-2 px-3 py-1.5 border border-[var(--border-subtle)] border-l-2 border-l-[var(--semantic-danger)] bg-[var(--bg-sunken)] text-[11px]">
                    <span className="text-[var(--text-primary)]">
                      <strong className="font-mono tabular-nums text-[var(--semantic-danger)]">
                        {overdueCount}
                      </strong>{' '}
                      overdue {overdueCount === 1 ? 'task requires' : 'tasks require'} rescheduling
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCalendarDate(todayIso);
                        setTaskTab('overdue');
                      }}
                      className="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--semantic-danger)] underline underline-offset-4 whitespace-nowrap"
                    >
                      Review overdue
                    </button>
                  </div>
                )}

                <form onSubmit={handleInlineAddTask} className="flex flex-col sm:flex-row gap-1.5">
                  <div className="relative flex-1 min-w-0">
                    <input
                      type="text"
                      aria-label="Quick add task"
                      value={inlineTaskTitle}
                      onChange={(e) => setInlineTaskTitle(e.target.value)}
                      placeholder={`Add task (${smartDefaults.dueLabel})`}
                      className="ui-input w-full px-2.5 py-1.5 pr-16 text-xs"
                    />
                    <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 font-mono text-[10px] text-[var(--text-muted)]">
                      {smartDefaults.dueLabel}
                    </span>
                  </div>
                  <div className="flex gap-1.5">
                    <select
                      aria-label="Quick add task priority"
                      value={inlineTaskPriority}
                      onChange={(e) => {
                        setPriorityTouched(true);
                        setInlineTaskPriority(e.target.value as TaskPriority);
                      }}
                      className="ui-input px-2 py-1.5 font-mono text-[11px]"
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
                        setDomainTouched(true);
                        setInlineTaskDomain(e.target.value as DomainType);
                      }}
                      className="ui-input flex-1 sm:flex-none px-2 py-1.5 font-mono text-[11px]"
                    >
                      <option value="life">Personal</option>
                      {academicsEnabled && <option value="student">Academics</option>}
                      {agencyEnabled && <option value="agency">Agency</option>}
                    </select>
                    <ActionButton type="submit" variant="primary" size="sm">
                      <Plus className="h-3.5 w-3.5" />
                      <span>Add</span>
                      <Keycap tone="accent">↵</Keycap>
                    </ActionButton>
                  </div>
                </form>

                {filteredTasks.length === 0 ? (
                  <EmptyState
                    title="No tasks in this queue"
                    description="Enter a task above or switch tabs to inspect scheduled work."
                  />
                ) : (
                  <ul className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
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
                                className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 border border-[var(--border-strong)] bg-[var(--bg-sunken)] p-2"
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
                                    className="ui-input px-2 py-1 font-mono text-[11px]"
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
                                    className="ui-input px-2 py-1 text-[11px] font-mono"
                                  />
                                  <select aria-label="Edit task priority" value={editPriority} onChange={(e) => setEditPriority(e.target.value as TaskPriority)} className="ui-input px-2 py-1 font-mono text-[11px]">
                                    <option value="now">Now</option>
                                    <option value="high">High</option>
                                    <option value="normal">Standard</option>
                                    <option value="quick">Quick</option>
                                  </select>
                                  <select aria-label="Edit task status" value={editStatus} onChange={(e) => setEditStatus(e.target.value as TaskStatus)} className="ui-input px-2 py-1 font-mono text-[11px]">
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
                            className={`flex items-center justify-between gap-3 py-2 px-1.5 transition-colors group ${
                              matchesSolarWindow
                                ? 'bg-[var(--bg-elevated)] border-l-2 border-l-[var(--text-primary)]'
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
                                    className="h-1.5 w-1.5 shrink-0"
                                    style={{ backgroundColor: badge.colorVar }}
                                    aria-hidden="true"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => beginEditTask(task)}
                                    title="Click to edit title or date"
                                    className={`text-left text-[13px] truncate block max-w-full hover:underline underline-offset-2 transition-colors ${
                                      isDone
                                        ? 'line-through text-[var(--text-muted)]'
                                        : 'text-[var(--text-primary)] font-medium'
                                    }`}
                                  >
                                    {task.title}
                                  </button>
                                </div>
                                <p className="text-[10px] font-mono text-[var(--text-muted)] flex items-center gap-1.5 sm:hidden mt-0.5">
                                  <span>{badge.label}</span>
                                  <span aria-hidden="true">·</span>
                                  <span className="tabular-nums">{task.dueDate}</span>
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              {!isDone && (
                                <button
                                  type="button"
                                  onClick={() => onUpdateTask(task.id, { status: task.status === 'doing' ? 'todo' : 'doing' })}
                                  title={task.status === 'doing' ? 'Move back to to-do' : 'Start this task'}
                                  className="hidden sm:inline-flex px-1.5 py-0.5 font-mono text-[10px] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors"
                                >
                                  {task.status === 'doing' ? 'ACTIVE' : 'START'}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onCycleTaskPriority(task.id)}
                                title="Click to cycle priority"
                                className={`hidden sm:inline-block px-1.5 py-0.5 font-mono text-[10px] border transition-colors ${
                                  task.priority === 'now'
                                    ? 'bg-[var(--text-primary)] border-[var(--text-primary)] text-[var(--bg-surface)]'
                                    : 'bg-[var(--bg-sunken)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                                }`}
                              >
                                {PRIORITY_CYCLE_LABEL[task.priority]}
                              </button>
                              <button
                                type="button"
                                onClick={() => beginEditTask(task)}
                                className="hidden sm:inline-flex items-center gap-1.5 font-mono text-[10px] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
                                title="Edit domain or due date"
                              >
                                <span>{badge.label}</span>
                                <span aria-hidden="true">·</span>
                                <span className="tabular-nums">{task.dueDate.slice(5)}</span>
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
              <section aria-label="Daily Inbox" className="p-3.5 sm:p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-lg text-[var(--text-primary)]">Daily Check-In</h3>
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
                    <div className="border border-[var(--border-subtle)] bg-[var(--bg-sunken)] px-4 py-5 text-center">
                      <p className="font-display text-base text-[var(--text-primary)]">No daily habits configured.</p>
                      <p className="mt-1 text-xs text-[var(--text-muted)]">Add a recurring protocol in the Habit Matrix to begin logging check-offs.</p>
                      <button type="button" onClick={() => onNavigate('habits')} className="mt-3 font-mono text-[11px] text-[var(--text-primary)] underline underline-offset-4">
                        Open Habit Matrix
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 border border-[var(--border-subtle)] divide-y sm:divide-y-0 divide-[var(--border-subtle)]">
                      {goodHabits.map((habit: HabitItem, idx) => {
                        const checkedToday = habit.completedDates.includes(todayIso);
                        return (
                          <motion.button
                            key={habit.id}
                            type="button"
                            whileTap={{ scale: 0.99 }}
                            onClick={() => onToggleHabitToday(habit.id)}
                            aria-pressed={checkedToday}
                            className={`flex items-center justify-between gap-3 px-3 py-2 border-b border-[var(--border-subtle)] sm:odd:border-r text-left transition-colors ${
                              checkedToday
                                ? 'bg-[var(--bg-elevated)]'
                                : 'bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)]'
                            } ${idx >= goodHabits.length - (goodHabits.length % 2 === 0 ? 2 : 1) ? 'sm:border-b-0' : ''}`}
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
                              <p className="font-mono text-[10px] text-[var(--text-muted)] mt-0.5">
                                {habit.category} ·{' '}
                                <span className="tabular-nums">{habit.completedDates.length}d</span>
                              </p>
                            </div>
                            <span
                              className={`flex h-4 w-4 shrink-0 items-center justify-center border transition-colors ${
                                checkedToday
                                  ? 'bg-[var(--text-primary)] border-[var(--text-primary)] text-[var(--bg-surface)]'
                                  : 'border-[var(--border-default)] bg-[var(--bg-surface)]'
                              }`}
                            >
                              <AnimatePresence initial={false}>
                                {checkedToday && (
                                  <motion.svg
                                    key="chk"
                                    viewBox="0 0 12 12"
                                    className="h-2.5 w-2.5"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="2"
                                    strokeLinecap="square"
                                    strokeLinejoin="miter"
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
                          <span className="font-mono text-[10px] text-[var(--text-muted)]">
                            {entry.createdDate}
                          </span>
                        </div>
                        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{entry.body}</p>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() => onOpenQuickCapture('inbox')}
                      className="font-mono text-[11px] text-[var(--text-primary)] underline underline-offset-4"
                    >
                      + Log daily entry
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
                        <span className="px-2 py-0.5 bg-[var(--bg-sunken)] border border-[var(--border-subtle)] font-mono text-[10px] text-[var(--text-muted)] whitespace-nowrap">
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
                          className="font-mono text-[11px] text-[var(--text-primary)] underline underline-offset-4 whitespace-nowrap"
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
              <div className="p-3.5 bg-[var(--bg-surface)]">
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
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-base text-[var(--text-primary)]">
                    Scratchpad
                  </h3>
                  {scratchpad.trim() && onAddVault && (
                    <button
                      type="button"
                      onClick={() => {
                        const raw = scratchpad.trim();
                        if (!raw) return;
                        const firstLine = raw.split('\n')[0].slice(0, 90);
                        onAddVault({
                          id: makeSafeId('vault'),
                          kind: 'inbox',
                          title: firstLine,
                          body: raw,
                          topic: 'Scratchpad',
                          areaId: 'personal_dev',
                          favorite: false,
                          status: 'to_review',
                          createdDate: todayIso,
                        });
                        setScratchpad('');
                      }}
                      className="font-mono text-[10px] text-[var(--text-primary)] underline underline-offset-4 hover:text-[var(--text-secondary)]"
                    >
                      Save to Inbox
                    </button>
                  )}
                </div>
                <textarea
                  aria-label="Daily quick notes scratchpad"
                  rows={2}
                  value={scratchpad}
                  onChange={(e) => setScratchpad(e.target.value)}
                  placeholder="Quick working note..."
                  className="ui-input w-full px-2.5 py-1.5 text-xs leading-relaxed"
                />
              </section>
            </div>
          </div>

          <details className="group rounded-[12px] squircle-surface border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-2.5 font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--text-secondary)] hover:text-[var(--text-primary)] marker:hidden">
              <span>Weekly Schedule &amp; Life Areas Matrix</span>
              <span className="text-xs text-[var(--text-muted)] transition-transform group-open:rotate-180">⌄</span>
            </summary>
            <div className="space-y-3 border-t border-[var(--border-subtle)] p-3.5">
              {/* Weekly Schedule Grid (7-Column Drag & Drop) */}
              <Surface aria-label="This Week Schedule" padding="none" className="overflow-hidden">
                <div className="px-4 py-3 border-b border-[var(--border-subtle)] bg-[var(--bg-sunken)] space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div>
                        <h2 className="font-display text-lg text-[var(--text-primary)]">Weekly schedule</h2>
                        <p className="font-mono text-[10px] text-[var(--text-muted)] mt-0.5">
                          {new Date(weekDays[0].iso + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} – {new Date(weekDays[6].iso + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                        </p>
                      </div>
                      <div className="flex items-center rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
                        <button type="button" aria-label="Previous week" onClick={() => setWeekOffset((v) => v - 1)} className="p-1.5 hover:bg-[var(--bg-hover)] text-[var(--text-secondary)]"><ArrowLeft className="h-3.5 w-3.5" /></button>
                        <button type="button" onClick={() => setWeekOffset(0)} className="px-2.5 py-1 font-mono text-[10px] border-x border-[var(--border-subtle)] hover:bg-[var(--bg-hover)]">TODAY</button>
                        <button type="button" aria-label="Next week" onClick={() => setWeekOffset((v) => v + 1)} className="p-1.5 hover:bg-[var(--bg-hover)] text-[var(--text-secondary)]"><ArrowRight className="h-3.5 w-3.5" /></button>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 font-mono text-[10px] text-[var(--text-secondary)]">
                      <span><strong className="text-[var(--text-primary)] tabular-nums">{weekDays.reduce((n, day) => n + data.tasks.filter((t) => t.dueDate === day.iso && t.status !== 'done').length, 0)}</strong> OPEN</span>
                      <span><strong className="text-[var(--text-primary)] tabular-nums">{weekDays.reduce((n, day) => n + data.tasks.filter((t) => t.dueDate === day.iso && t.status === 'done').length, 0)}</strong> DONE</span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--text-secondary)]">
                    {data.projects
                      .filter((p: ProjectOrGoal) => p.status === 'in_progress')
                      .slice(0, 2)
                      .map((p) => (
                        <span key={p.id} className="truncate max-w-[260px]">
                          <strong className="font-mono text-[10px] text-[var(--text-primary)]">
                            {p.quarter}
                          </strong>{' '}
                          {p.title}
                        </span>
                      ))}
                    <button
                      type="button"
                      onClick={() => onNavigate('projects')}
                      className="font-mono text-[11px] text-[var(--text-primary)] underline underline-offset-4"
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
                    const pct = dayTasks.length ? Math.round((dayTasks.filter((t) => t.status === 'done').length / dayTasks.length) * 100) : 0;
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
                            ? 'bg-[var(--bg-elevated)] ring-1 ring-inset ring-[var(--border-strong)]'
                            : isToday
                              ? 'bg-[var(--bg-sunken)]'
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
                          className={`w-full flex items-center justify-between px-1 py-0.5 text-left transition-colors hover:bg-[var(--bg-hover)] ${
                            selectedCalendarDate === day.iso ? 'border border-[var(--border-strong)] bg-[var(--bg-surface)]' : ''
                          }`}
                        >
                          <span className="font-mono text-[10px] uppercase text-[var(--text-muted)]">{day.label}</span>
                          <span className={`font-mono text-xs font-semibold tabular-nums ${isToday ? 'underline underline-offset-2 text-[var(--text-primary)]' : 'text-[var(--text-primary)]'}`}>{day.dayNum}</span>
                        </button>
                        <div className="flex items-center justify-between font-mono text-[10px] text-[var(--text-muted)]">
                          <span>{dayTasks.length}t</span>
                          <span>{dayTasks.filter((t) => t.status === 'done').length}d</span>
                        </div>
                        <MotionProgressBar percent={pct} accent="neutral" heightClass="h-1" />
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
                                className={`w-full text-left text-[11px] leading-snug py-0.5 px-1 transition-colors hover:bg-[var(--bg-hover)] cursor-grab active:cursor-grabbing ${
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
                <div className="px-4 py-3 border-b border-[var(--border-subtle)] bg-[var(--bg-sunken)]">
                  <SectionHeader
                    title="Life Areas"
                    subtitle="Recorded execution progress across configured domains"
                    rightSlot={
                      <ActionButton variant="ghost" size="xs" onClick={() => onNavigate('projects')}>
                        All Goals &amp; Projects →
                      </ActionButton>
                    }
                  />
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-[minmax(250px,0.85fr)_minmax(0,1.7fr)]">
                  <div className="p-3 sm:p-4 border-b lg:border-b-0 lg:border-r border-[var(--border-subtle)]">
                    <h3 className="font-display text-base text-[var(--text-primary)] mb-1">Execution balance</h3>
                    {executionWheelPoints.length >= 3 ? (
                      <div className="pt-1">
                        <WheelOfLifeRadar points={executionWheelPoints} compact />
                      </div>
                    ) : (
                      <div className="min-h-[170px] flex flex-col items-center justify-center text-center px-4">
                        <span className="text-2xl font-display text-[var(--text-muted)]">—</span>
                        <p className="text-xs text-[var(--text-secondary)] mt-2">Not enough tracked areas yet</p>
                        <p className="text-[11px] text-[var(--text-muted)] mt-1">Record tasks or steps in at least three areas.</p>
                      </div>
                    )}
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
                            <h3 className="font-display text-base text-[var(--text-primary)]">{area.name}</h3>
                            <p className="text-[11px] text-[var(--text-secondary)] line-clamp-1 mt-0.5">{area.description}</p>
                          </div>
                          <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-primary)] opacity-0 group-hover:opacity-100 transition-opacity" />
                        </div>

                        {execution.completionRate !== null ? (
                          <>
                            <div className="flex items-end justify-between gap-2">
                              <span className="text-[10px] font-mono uppercase text-[var(--text-muted)]">Recorded execution</span>
                              <span className="font-mono text-sm font-medium tabular-nums text-[var(--text-primary)]">{execution.completionRate}%</span>
                            </div>
                            <MotionProgressBar percent={execution.completionRate} accent="neutral" heightClass="h-1" />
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
    </ClipPathStageReveal>
  );
};
