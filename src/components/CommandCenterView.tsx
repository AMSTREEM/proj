import React, { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, Check, GripVertical, Pencil, Trash2, X } from 'lucide-react';
import { LIFE_AREAS } from '../data/seedData';
import {
  CurrencyCode,
  DomainType,
  HabitItem,
  ProjectOrGoal,
  TaskItem,
  TaskPriority,
  VaultEntry,
  WorkspaceData,
  WorkspaceView,
} from '../types/os';
import {
  addDaysIso,
  calculateAgencyMetrics,
  calculateAreaSummary,
  calculateDailyProgress,
  calculateFinanceSummary,
  calculateGPA,
  ConstellationDomain,
  formatCurrency,
  getSolarWindowInfo,
  getWeekDaysIso,
  makeSafeId,
  toLocalIsoDate,
} from '../utils/osLogic';
import { FocusPomodoroWidget } from './FocusPomodoroWidget';
import { QuickCaptureTab } from './QuickCaptureModal';
import {
  ExecutionMomentumChart,
  LifeConstellationMap,
  MiniMonthCalendar,
} from './VisualCharts';

interface CommandCenterViewProps {
  data: WorkspaceData;
  currencyCode: CurrencyCode;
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

const SCRATCHPAD_STORAGE_KEY = 'arcos_2027_scratchpad_v1';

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

export const CommandCenterView: React.FC<CommandCenterViewProps> = ({
  data,
  currencyCode,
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
  const todayIso = toLocalIsoDate();
  const tomorrowIso = addDaysIso(todayIso, 1);
  const monthPrefix = todayIso.slice(0, 7);

  const [taskTab, setTaskTab] = useState<TaskTab>('today');
  const [dailyTab, setDailyTab] = useState<DailyInboxTab>('habits');
  const [selectedCalendarDate, setSelectedCalendarDate] = useState<string>(todayIso);
  const [domainFilter, setDomainFilter] = useState<ConstellationDomain | null>(null);
  const [solarHour, setSolarHour] = useState<number>(() => currentLocalSolarHour());
  const [solarScrubbed, setSolarScrubbed] = useState(false);

  const [inlineTaskTitle, setInlineTaskTitle] = useState('');
  const [inlineTaskDomain, setInlineTaskDomain] = useState<DomainType>('life');
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDueDate, setEditDueDate] = useState('');
  const [editDomain, setEditDomain] = useState<DomainType>('life');
  const [draggingTaskId, setDraggingTaskId] = useState<string | null>(null);
  const [dragOverDateIso, setDragOverDateIso] = useState<string | null>(null);
  const [scratchpad, setScratchpad] = useState<string>(() => {
    try {
      return window.localStorage.getItem(SCRATCHPAD_STORAGE_KEY) ?? '';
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

  const progress = useMemo(
    () => calculateDailyProgress(data.tasks, data.habits, todayIso),
    [data.tasks, data.habits, todayIso],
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
  const weekDays = useMemo(() => getWeekDaysIso(todayIso), [todayIso]);

  const solarWindow = useMemo(() => getSolarWindowInfo(solarHour), [solarHour]);

  const domainAllocation = useMemo(() => {
    const open = data.tasks.filter((t) => t.status !== 'done');
    const total = Math.max(1, open.length);
    const life = open.filter((t) => t.domain === 'life').length;
    const student = open.filter((t) => t.domain === 'student').length;
    const agencyCount = open.filter((t) => t.domain === 'agency').length;
    return {
      totalOpen: open.length,
      life,
      student,
      agency: agencyCount,
      lifePct: Math.round((life / total) * 100),
      studentPct: Math.round((student / total) * 100),
      agencyPct: Math.round((agencyCount / total) * 100),
    };
  }, [data.tasks]);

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
      priority: taskTab === 'now' ? 'now' : taskTab === 'quick' ? 'quick' : 'normal',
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
    });
    setEditingTaskId(null);
  };

  const goodHabits = data.habits.filter((h) => h.polarity === 'good');
  const journalEntries = data.vault.filter((v) => v.kind === 'journal');
  const readingEntries = data.vault.filter((v) => v.kind === 'book' || v.kind === 'resource');
  const inboxEntries = data.vault.filter((v) => v.kind === 'inbox');

  const handleAreaClick = (areaId: string) => {
    if (areaId === 'studies') onNavigate('student');
    else if (areaId === 'business_agency') onNavigate('agency');
    else if (areaId === 'finances') onNavigate('finance');
    else if (areaId === 'health_fitness') onNavigate('habits');
    else if (areaId === 'knowledge') onNavigate('vault');
    else onNavigate('projects');
  };

  const domainTag = (d: DomainType) =>
    d === 'agency' ? 'AGENCY' : d === 'student' ? 'ACADEMICS' : 'PERSONAL';

  const formattedToday = new Date().toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });

  return (
    <div className="border border-zinc-200 dark:border-[#141416] bg-white dark:bg-[#000000]">
      {/* Compact Editorial Masthead */}
      <section className="px-4 sm:px-5 py-3 border-b border-zinc-200 dark:border-[#141416] flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
          <h2 className="text-base sm:text-lg font-semibold tracking-[-0.025em] text-zinc-950 dark:text-[#FAFAFA]">
            2027 Operating System
          </h2>
          <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-zinc-500 dark:text-[#71717A]">
            {formattedToday} · {data.displayName}
          </span>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('reset')}
          className="font-mono text-[10px] uppercase tracking-[0.08em] text-zinc-600 dark:text-[#A1A1AA] hover:text-[#EF4444] dark:hover:text-[#EF4444] transition-colors whitespace-nowrap"
        >
          Review Audit ({data.weeklyResetDoneIds.length}/6) →
        </button>
      </section>

      {/* Seamless 4-Column KPI Strip */}
      <section
        aria-label="Daily Progress"
        className="grid grid-cols-2 lg:grid-cols-4 border-b border-zinc-200 dark:border-[#141416]"
      >
        <div className="px-4 py-3.5 space-y-1 border-r border-b lg:border-b-0 border-zinc-200 dark:border-[#141416]">
          <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-zinc-500 dark:text-[#71717A]">
            Daily Completion
          </p>
          <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-0.5 sm:gap-2">
            <span
              data-testid="daily-progress-percent"
              className="font-mono text-xl sm:text-2xl font-semibold tabular-nums text-zinc-950 dark:text-[#FAFAFA]"
            >
              {progress.overallPercent}%
            </span>
            <span className="font-mono text-[10.5px] tabular-nums text-zinc-500 dark:text-[#71717A] whitespace-nowrap">
              <span data-testid="daily-tasks-ratio">
                {progress.tasksCompletedToday}/{progress.tasksTotalToday}
              </span>{' '}
              T ·{' '}
              <span data-testid="daily-habits-ratio">
                {progress.habitsCompletedToday}/{progress.habitsTotal}
              </span>{' '}
              H
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('student')}
          className="px-4 py-3.5 space-y-1 text-left border-b lg:border-b-0 lg:border-r border-zinc-200 dark:border-[#141416] hover:bg-zinc-50 dark:hover:bg-[#09090B] transition-colors"
        >
          <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-zinc-500 dark:text-[#71717A]">
            Academic Standing
          </p>
          <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-0.5 sm:gap-2">
            <span className="font-mono text-xl sm:text-2xl font-semibold tabular-nums text-zinc-950 dark:text-[#FAFAFA]">
              {gpa.gpa.toFixed(2)}
            </span>
            <span className="font-mono text-[10.5px] tabular-nums text-zinc-500 dark:text-[#71717A] whitespace-nowrap">
              {gpa.totalCredits} CR
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('agency')}
          className="px-4 py-3.5 space-y-1 text-left border-r border-zinc-200 dark:border-[#141416] hover:bg-zinc-50 dark:hover:bg-[#09090B] transition-colors"
        >
          <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-zinc-500 dark:text-[#71717A]">
            Agency Retainer MRR
          </p>
          <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-0.5 sm:gap-2">
            <span className="font-mono text-xl sm:text-2xl font-semibold tabular-nums text-zinc-950 dark:text-[#FAFAFA]">
              {formatCurrency(agency.monthlyRecurringRevenue, currencyCode)}
            </span>
            <span className="font-mono text-[10.5px] tabular-nums text-zinc-500 dark:text-[#71717A] whitespace-nowrap">
              {formatCurrency(agency.pipelineValue, currencyCode, { compact: true })} PIPE
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('finance')}
          className="px-4 py-3.5 space-y-1 text-left hover:bg-zinc-50 dark:hover:bg-[#09090B] transition-colors"
        >
          <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-zinc-500 dark:text-[#71717A]">
            Net Balance
          </p>
          <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-0.5 sm:gap-2">
            <span className="font-mono text-xl sm:text-2xl font-semibold tabular-nums text-zinc-950 dark:text-[#FAFAFA]">
              {formatCurrency(finance.totalBalance, currencyCode)}
            </span>
            <span
              className={`font-mono text-[10.5px] tabular-nums whitespace-nowrap ${
                finance.monthlyNet >= 0
                  ? 'text-zinc-900 dark:text-[#FAFAFA]'
                  : 'text-[#EF4444]'
              }`}
            >
              {formatCurrency(finance.monthlyNet, currencyCode, { compact: true, signed: true })} MO
            </span>
          </div>
        </button>
      </section>

      {/* Architectural Visual Telemetry Sheet: Oscilloscope + Live Life Constellation */}
      <section
        aria-label="Visual Telemetry"
        className="grid grid-cols-1 lg:grid-cols-12 border-b border-zinc-200 dark:border-[#141416] divide-y lg:divide-y-0 lg:divide-x divide-zinc-200 dark:divide-[#141416]"
      >
        <div className="lg:col-span-7 p-4 sm:p-5 flex flex-col justify-between gap-4">
          <ExecutionMomentumChart habits={data.habits} tasks={data.tasks} daysCount={14} />

          {/* Slim 4px Open Workload Distribution Hairline Bar */}
          <div className="pt-3 border-t border-zinc-200 dark:border-[#141416] space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-zinc-500 dark:text-[#71717A]">
                Open Workload · {domainAllocation.totalOpen} Active
              </span>
              <div className="flex flex-wrap items-center gap-3 font-mono text-[10px] uppercase tracking-[0.06em] tabular-nums text-zinc-500 dark:text-[#71717A]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 bg-zinc-400 dark:bg-[#52525B]" />
                  PERSONAL {domainAllocation.life}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 bg-zinc-700 dark:bg-[#FAFAFA]" />
                  ACADEMICS {domainAllocation.student}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 bg-[#EF4444]" />
                  AGENCY {domainAllocation.agency}
                </span>
              </div>
            </div>
            <div className="h-1 w-full bg-zinc-100 dark:bg-[#141416] overflow-hidden flex">
              <div
                className="bg-zinc-400 dark:bg-[#52525B] transition-all duration-300"
                style={{ width: `${domainAllocation.lifePct}%` }}
                title={`Personal: ${domainAllocation.lifePct}%`}
              />
              <div
                className="bg-zinc-700 dark:bg-[#FAFAFA] transition-all duration-300"
                style={{ width: `${domainAllocation.studentPct}%` }}
                title={`Academics: ${domainAllocation.studentPct}%`}
              />
              <div
                className="bg-[#EF4444] transition-all duration-300"
                style={{ width: `${domainAllocation.agencyPct}%` }}
                title={`Agency: ${domainAllocation.agencyPct}%`}
              />
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 p-4 sm:p-5 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-[0.06em] text-zinc-900 dark:text-[#FAFAFA]">
                Life Constellation
              </h3>
              <p className="text-[11px] font-mono text-zinc-500 dark:text-[#71717A]">
                Live Goals, Projects &amp; Tasks graph
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('projects')}
              className="font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-500 dark:text-[#71717A] hover:text-[#EF4444] dark:hover:text-[#EF4444] whitespace-nowrap"
            >
              Roadmap →
            </button>
          </div>

          <LifeConstellationMap
            projects={data.projects}
            tasks={data.tasks}
            activeDomainFilter={domainFilter}
            onSelectDomainFilter={setDomainFilter}
          />
        </div>
      </section>

      {/* Main 2-Column Architectural Execution Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 border-b border-zinc-200 dark:border-[#141416] divide-y lg:divide-y-0 lg:divide-x divide-zinc-200 dark:divide-[#141416]">
        {/* Left Primary Column (8 cols): Today's Queue + Daily Check-In */}
        <div className="lg:col-span-8 divide-y divide-zinc-200 dark:divide-[#141416]">
          {/* Today's Queue */}
          <section aria-label="Today's Tasks" className="p-4 sm:p-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xs font-semibold uppercase tracking-[0.06em] text-zinc-900 dark:text-[#FAFAFA]">
                  {selectedCalendarDate !== todayIso && taskTab === 'today'
                    ? `Queue · ${selectedCalendarDate}`
                    : "Today's Queue"}
                </h2>
                {domainFilter && (
                  <button
                    type="button"
                    onClick={() => setDomainFilter(null)}
                    className="font-mono text-[10px] uppercase tracking-[0.06em] text-[#EF4444] hover:underline"
                  >
                    [{domainTag(domainFilter)} ×]
                  </button>
                )}
                {solarScrubbed && (
                  <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-500 dark:text-[#71717A]">
                    · Window: {solarWindow.windowLabel}
                  </span>
                )}
                {selectedCalendarDate !== todayIso && (
                  <button
                    type="button"
                    onClick={() => setSelectedCalendarDate(todayIso)}
                    className="font-mono text-[10px] uppercase tracking-[0.06em] text-[#EF4444] hover:underline"
                  >
                    Reset Today
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-0.5 border border-zinc-200 dark:border-[#1F1F23] bg-zinc-50 dark:bg-[#050505] rounded-[2px] p-0.5">
                {(
                  [
                    { id: 'today', label: 'Today' },
                    { id: 'now', label: 'Priority' },
                    { id: 'quick', label: 'Quick' },
                    { id: 'tomorrow', label: 'Tomorrow' },
                    { id: 'overdue', label: 'Overdue' },
                    { id: 'done', label: 'Done' },
                  ] as { id: TaskTab; label: string }[]
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setSelectedCalendarDate(todayIso);
                      setTaskTab(t.id);
                    }}
                    className={`px-2 py-1 font-mono text-[10px] uppercase tracking-[0.04em] rounded-[2px] transition-colors whitespace-nowrap shrink-0 ${
                      taskTab === t.id
                        ? 'bg-zinc-900 text-white dark:bg-[#141416] dark:text-[#FAFAFA]'
                        : 'text-zinc-500 hover:text-zinc-900 dark:text-[#71717A] dark:hover:text-[#FAFAFA]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <form onSubmit={handleInlineAddTask} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                aria-label="Quick add task"
                value={inlineTaskTitle}
                onChange={(e) => setInlineTaskTitle(e.target.value)}
                placeholder="Add task across Personal, Academics, or Agency..."
                className="flex-1 min-w-0 rounded-[2px] border border-zinc-200 dark:border-[#1F1F23] bg-zinc-50 dark:bg-[#09090B] px-3 py-1.5 text-xs text-zinc-900 dark:text-[#FAFAFA] placeholder:text-zinc-400 dark:placeholder:text-[#52525B] focus:outline-none focus:border-[#EF4444]"
              />
              <div className="flex gap-2">
                <select
                  aria-label="Quick add task domain"
                  value={domainFilter ?? inlineTaskDomain}
                  onChange={(e) => {
                    setDomainFilter(null);
                    setInlineTaskDomain(e.target.value as DomainType);
                  }}
                  className="flex-1 sm:flex-none rounded-[2px] border border-zinc-200 dark:border-[#1F1F23] bg-zinc-50 dark:bg-[#09090B] px-2.5 py-1.5 font-mono text-[11px] text-zinc-800 dark:text-[#FAFAFA]"
                >
                  <option value="life">PERSONAL</option>
                  <option value="student">ACADEMICS</option>
                  <option value="agency">AGENCY</option>
                </select>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 rounded-[3px] font-mono text-[11px] uppercase tracking-[0.06em] border border-zinc-300 dark:border-[#27272A] bg-zinc-900 text-white dark:bg-[#09090B] dark:text-[#FAFAFA] hover:border-[#EF4444] transition-colors whitespace-nowrap shrink-0"
                >
                  Add Task
                </button>
              </div>
            </form>

            {filteredTasks.length === 0 ? (
              <div className="py-6 text-center font-mono text-[11px] text-zinc-500 dark:text-[#71717A]">
                NO TASKS MATCHING THIS VIEW
              </div>
            ) : (
              <ul className="divide-y divide-zinc-100 dark:divide-[#141416]">
                {filteredTasks.map((task) => {
                  const isDone = task.status === 'done';
                  const isEditing = editingTaskId === task.id;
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
                          className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 rounded-[2px] border border-zinc-300 dark:border-[#27272A] bg-zinc-50 dark:bg-[#09090B] p-2"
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
                            className="flex-1 min-w-0 rounded-[2px] border border-zinc-200 dark:border-[#1F1F23] bg-white dark:bg-[#000000] px-2.5 py-1 text-xs text-zinc-900 dark:text-[#FAFAFA] focus:outline-none focus:border-[#EF4444]"
                          />
                          <div className="flex flex-wrap items-center gap-1.5">
                            <select
                              aria-label="Edit task domain"
                              value={editDomain}
                              onChange={(e) => setEditDomain(e.target.value as DomainType)}
                              className="rounded-[2px] border border-zinc-200 dark:border-[#1F1F23] bg-white dark:bg-[#000000] px-2 py-1 font-mono text-[11px] text-zinc-800 dark:text-[#FAFAFA]"
                            >
                              <option value="life">PERSONAL</option>
                              <option value="student">ACADEMICS</option>
                              <option value="agency">AGENCY</option>
                            </select>
                            <input
                              type="date"
                              aria-label="Edit task due date"
                              value={editDueDate}
                              onChange={(e) => setEditDueDate(e.target.value)}
                              className="rounded-[2px] border border-zinc-200 dark:border-[#1F1F23] bg-white dark:bg-[#000000] px-2 py-1 text-[11px] font-mono text-zinc-800 dark:text-[#FAFAFA]"
                            />
                            <button
                              type="submit"
                              className="px-2.5 py-1 rounded-[2px] font-mono text-[11px] border border-[#EF4444] bg-[#09090B] text-[#FAFAFA]"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingTaskId(null)}
                              aria-label="Cancel task edit"
                              className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-[#FAFAFA]"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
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
                      className={`flex items-center justify-between gap-3 py-2.5 px-1 -mx-1 transition-colors group ${
                        matchesSolarWindow
                          ? 'bg-[#EF4444]/[0.05] border-l-2 border-[#EF4444] pl-2'
                          : ''
                      } ${draggingTaskId === task.id ? 'opacity-50' : ''}`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <GripVertical
                          className="h-3.5 w-3.5 text-zinc-300 dark:text-[#27272A] opacity-0 group-hover:opacity-100 transition-opacity shrink-0 hidden sm:block cursor-grab"
                          aria-hidden="true"
                        />
                        <button
                          type="button"
                          onClick={() => onToggleTask(task.id)}
                          aria-label={`Toggle task ${task.title}`}
                          aria-pressed={isDone}
                          className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-[2px] border transition-all ${
                            isDone
                              ? 'bg-[#EF4444]/15 border-[#EF4444] text-[#EF4444]'
                              : 'border-zinc-300 dark:border-[#27272A] bg-white dark:bg-[#09090B] hover:border-zinc-500 dark:hover:border-[#52525B]'
                          }`}
                        >
                          {isDone && <Check className="h-2.5 w-2.5" />}
                        </button>
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => beginEditTask(task)}
                            title="Click to edit title or date"
                            className={`text-left text-[13px] truncate block max-w-full hover:text-[#EF4444] transition-colors ${
                              isDone
                                ? 'line-through text-zinc-400 dark:text-[#52525B]'
                                : 'text-zinc-900 dark:text-[#FAFAFA]'
                            }`}
                          >
                            {task.title}
                          </button>
                          <p className="font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-500 dark:text-[#71717A] flex items-center gap-1.5 sm:hidden">
                            <span>{domainTag(task.domain)}</span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{task.dueDate}</span>
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onCycleTaskPriority(task.id)}
                          title="Click to cycle priority"
                          className={`hidden sm:inline-block font-mono text-[10px] uppercase tracking-[0.06em] transition-colors ${
                            task.priority === 'now'
                              ? 'text-[#EF4444] font-semibold'
                              : 'text-zinc-500 dark:text-[#71717A] hover:text-zinc-900 dark:hover:text-[#FAFAFA]'
                          }`}
                        >
                          {PRIORITY_CYCLE_LABEL[task.priority]}
                        </button>
                        <button
                          type="button"
                          onClick={() => beginEditTask(task)}
                          className="hidden sm:inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-500 dark:text-[#71717A] hover:text-zinc-900 dark:hover:text-[#FAFAFA] transition-colors"
                          title="Edit domain or due date"
                        >
                          <span>{domainTag(task.domain)}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{task.dueDate.slice(5)}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => beginEditTask(task)}
                          aria-label={`Edit task ${task.title}`}
                          className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-[#FAFAFA] opacity-60 group-hover:opacity-100 transition-opacity"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteTask(task.id)}
                          aria-label={`Delete task ${task.title}`}
                          className="p-1 text-zinc-400 hover:text-[#EF4444] opacity-60 group-hover:opacity-100 transition-opacity"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Daily Check-In */}
          <section aria-label="Daily Inbox" className="p-4 sm:p-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xs font-semibold uppercase tracking-[0.06em] text-zinc-900 dark:text-[#FAFAFA]">
                Daily Check-In
              </h2>
              <div className="flex flex-wrap items-center gap-0.5 border border-zinc-200 dark:border-[#1F1F23] bg-zinc-50 dark:bg-[#050505] rounded-[2px] p-0.5">
                {(
                  [
                    { id: 'habits', label: 'Habits' },
                    { id: 'journal', label: 'Journal' },
                    { id: 'reading', label: 'Reading' },
                    { id: 'inbox', label: `Inbox (${inboxEntries.length})` },
                  ] as { id: DailyInboxTab; label: string }[]
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setDailyTab(t.id)}
                    className={`px-2 py-1 font-mono text-[10px] uppercase tracking-[0.04em] rounded-[2px] transition-colors whitespace-nowrap shrink-0 ${
                      dailyTab === t.id
                        ? 'bg-zinc-900 text-white dark:bg-[#141416] dark:text-[#FAFAFA]'
                        : 'text-zinc-500 hover:text-zinc-900 dark:text-[#71717A] dark:hover:text-[#FAFAFA]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {dailyTab === 'habits' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6">
                {goodHabits.map((habit: HabitItem) => {
                  const checkedToday = habit.completedDates.includes(todayIso);
                  return (
                    <button
                      key={habit.id}
                      type="button"
                      onClick={() => onToggleHabitToday(habit.id)}
                      aria-pressed={checkedToday}
                      className="flex items-center justify-between gap-3 py-2 border-b border-zinc-100 dark:border-[#141416] text-left hover:bg-zinc-50 dark:hover:bg-[#09090B] px-1 transition-colors"
                    >
                      <div className="min-w-0">
                        <p
                          className={`text-xs font-medium truncate ${
                            checkedToday
                              ? 'text-zinc-400 dark:text-[#52525B] line-through'
                              : 'text-zinc-900 dark:text-[#FAFAFA]'
                          }`}
                        >
                          {habit.title}
                        </p>
                        <p className="font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-500 dark:text-[#71717A]">
                          {habit.category} · {habit.completedDates.length}D
                        </p>
                      </div>
                      <span
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-[2px] border transition-all ${
                          checkedToday
                            ? 'bg-[#EF4444]/15 border-[#EF4444] text-[#EF4444] shadow-[0_0_8px_rgba(239,68,68,0.2)]'
                            : 'border-zinc-300 dark:border-[#27272A] bg-white dark:bg-[#09090B]'
                        }`}
                      >
                        {checkedToday && <Check className="h-2.5 w-2.5" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {dailyTab === 'journal' && (
              <div className="space-y-2.5">
                {journalEntries.map((entry: VaultEntry) => (
                  <div
                    key={entry.id}
                    className="py-2 border-b last:border-b-0 border-zinc-100 dark:border-[#141416] space-y-1"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-zinc-900 dark:text-[#FAFAFA]">{entry.title}</span>
                      <span className="font-mono text-[10px] text-zinc-500 dark:text-[#71717A]">
                        {entry.createdDate}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-600 dark:text-[#A1A1AA] leading-relaxed">{entry.body}</p>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => onOpenQuickCapture('inbox')}
                  className="font-mono text-[10px] uppercase tracking-[0.06em] text-[#EF4444] hover:underline"
                >
                  + Write reflection
                </button>
              </div>
            )}

            {dailyTab === 'reading' && (
              <div className="divide-y divide-zinc-100 dark:divide-[#141416]">
                {readingEntries.map((item) => (
                  <div key={item.id} className="py-2 flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-medium text-zinc-900 dark:text-[#FAFAFA]">{item.title}</p>
                      <p className="text-xs text-zinc-500 dark:text-[#71717A] mt-0.5">{item.body}</p>
                    </div>
                    <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-500 dark:text-[#71717A] whitespace-nowrap">
                      {item.topic}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {dailyTab === 'inbox' && (
              <div className="divide-y divide-zinc-100 dark:divide-[#141416]">
                {inboxEntries.map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-3 py-2">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-zinc-900 dark:text-[#FAFAFA] truncate">
                        {item.title}
                      </p>
                      <p className="text-xs text-zinc-500 dark:text-[#71717A] truncate">{item.body}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate('inbox')}
                      className="font-mono text-[10px] uppercase tracking-[0.06em] text-[#EF4444] hover:underline whitespace-nowrap"
                    >
                      Triage →
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right Telemetry Rail (4 cols): Focus + Solar Arc + Calendar + Scratchpad */}
        <div className="lg:col-span-4 divide-y divide-zinc-200 dark:divide-[#141416]">
          <div className="p-4 sm:p-5">
            <FocusPomodoroWidget
              showSolarArc
              solarHour={solarHour}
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

          <div className="p-4 sm:p-5">
            <MiniMonthCalendar
              tasks={data.tasks}
              selectedDate={selectedCalendarDate}
              onSelectDate={(iso) => {
                setSelectedCalendarDate(iso);
                setTaskTab('today');
              }}
            />
          </div>

          <section aria-label="Daily Scratchpad" className="p-4 sm:p-5 space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="font-mono text-[10px] uppercase tracking-[0.08em] text-zinc-500 dark:text-[#71717A]">
                Scratchpad
              </h3>
              <span className="font-mono text-[10px] text-zinc-400 dark:text-[#52525B]">
                LOCAL SYNC
              </span>
            </div>
            <textarea
              aria-label="Daily quick notes scratchpad"
              rows={3}
              value={scratchpad}
              onChange={(e) => setScratchpad(e.target.value)}
              placeholder="Rapid notes, phone numbers, sprint focus..."
              className="w-full rounded-[2px] border border-zinc-200 dark:border-[#1F1F23] bg-zinc-50 dark:bg-[#09090B] px-2.5 py-2 text-xs leading-relaxed text-zinc-900 dark:text-[#FAFAFA] placeholder:text-zinc-400 dark:placeholder:text-[#52525B] focus:outline-none focus:border-[#EF4444]"
            />
          </section>
        </div>
      </div>

      {/* Unified Weekly Schedule Grid (7-Column Hairline Matrix) */}
      <section
        aria-label="This Week Schedule"
        className="border-b border-zinc-200 dark:border-[#141416]"
      >
        <div className="px-4 sm:px-5 py-3 border-b border-zinc-200 dark:border-[#141416] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <h2 className="text-xs font-semibold uppercase tracking-[0.06em] text-zinc-900 dark:text-[#FAFAFA]">
              This Week
            </h2>
            <span className="hidden sm:inline font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-400 dark:text-[#52525B]">
              Drag tasks between columns to reschedule
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs text-zinc-500 dark:text-[#71717A]">
            {data.projects
              .filter((p: ProjectOrGoal) => p.status === 'in_progress')
              .slice(0, 2)
              .map((p) => (
                <span key={p.id} className="truncate max-w-[260px] text-[11px]">
                  <strong className="font-mono text-[10px] text-zinc-800 dark:text-[#FAFAFA]">
                    {p.quarter}
                  </strong>{' '}
                  {p.title}
                </span>
              ))}
            <button
              type="button"
              onClick={() => onNavigate('projects')}
              className="font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-800 dark:text-[#FAFAFA] hover:text-[#EF4444]"
            >
              Roadmap →
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 divide-y sm:divide-y-0 sm:divide-x divide-zinc-200 dark:divide-[#141416]">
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
                    ? 'bg-[#EF4444]/[0.08] ring-1 ring-inset ring-[#EF4444]/60'
                    : isToday
                      ? 'bg-zinc-50 dark:bg-[#050505]'
                      : ''
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-500 dark:text-[#71717A]">
                    {day.label}
                  </span>
                  <span
                    className={`font-mono text-xs font-semibold tabular-nums ${
                      isToday ? 'text-[#EF4444]' : 'text-zinc-800 dark:text-[#FAFAFA]'
                    }`}
                  >
                    {day.dayNum}
                  </span>
                </div>
                <div className="space-y-1">
                  {dayTasks.length === 0 ? (
                    <p className="font-mono text-[10px] text-zinc-300 dark:text-[#27272A]">—</p>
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
                        className={`w-full text-left text-[11px] leading-snug py-0.5 transition-colors hover:text-[#EF4444] cursor-grab active:cursor-grabbing ${
                          t.status === 'done'
                            ? 'line-through text-zinc-400 dark:text-[#52525B]'
                            : 'text-zinc-700 dark:text-[#A1A1AA]'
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
      </section>

      {/* Architectural Domains Matrix (4x2 Hairline Directory) */}
      <section aria-label="Life Areas and Topics">
        <div className="px-4 sm:px-5 py-3 border-b border-zinc-200 dark:border-[#141416] flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-[0.06em] text-zinc-900 dark:text-[#FAFAFA]">
            Domains &amp; Areas
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('projects')}
            className="font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-600 dark:text-[#71717A] hover:text-[#EF4444]"
          >
            All Goals &amp; Projects →
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
          {LIFE_AREAS.map((area, idx) => {
            const summary = calculateAreaSummary(area.id, data.projects, data.tasks);
            return (
              <button
                key={area.id}
                type="button"
                onClick={() => handleAreaClick(area.id)}
                className={`group text-left p-4 hover:bg-zinc-50 dark:hover:bg-[#050505] transition-colors space-y-1.5 border-zinc-200 dark:border-[#141416] ${
                  idx < 4 ? 'lg:border-b' : ''
                } ${idx % 4 !== 3 ? 'lg:border-r' : ''} ${idx < 6 ? 'sm:border-b' : ''} ${
                  idx % 2 === 0 ? 'sm:border-r lg:border-r' : 'sm:border-r-0'
                } border-b last:border-b-0 sm:last:border-b-0`}
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-zinc-900 dark:text-[#FAFAFA]">
                    {area.name}
                  </h3>
                  <ArrowUpRight className="h-3.5 w-3.5 text-[#EF4444] opacity-0 group-hover:opacity-100 transition-opacity" />
                </div>
                <p className="text-[11px] text-zinc-500 dark:text-[#71717A] line-clamp-1">
                  {area.description}
                </p>
                <p className="font-mono text-[10px] uppercase tracking-[0.06em] tabular-nums text-zinc-500 dark:text-[#52525B] pt-1">
                  {summary.goals}G · {summary.projects}P · {summary.openTasks} OPEN
                </p>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
