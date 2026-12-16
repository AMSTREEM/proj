import {
  OptionalModuleId,
  ProjectOrGoal,
  ReviewHorizon,
  ReviewLifeAreaScores,
  ReviewRecord,
  TaskItem,
  WorkspaceData,
} from '../types/os';
import {
  addDaysIso,
  calculateFinanceSummary,
  calculateGPA,
  calculateProjectProgress,
  isModuleEnabled,
  toLocalIsoDate,
} from './osLogic';
import { WeekStartDay } from './preferences';

export interface ReviewPeriodBounds {
  horizon: ReviewHorizon;
  periodKey: string;
  periodLabel: string;
  shortLabel: string;
  startDate: string;
  endDate: string;
  anchorIso: string;
  previousAnchorIso: string;
  nextAnchorIso: string;
  isCurrentPeriod: boolean;
}

export interface ReviewChecklistStep {
  id: string;
  title: string;
  detail: string;
}

export interface PeriodActivityBucket {
  label: string;
  tasksCompleted: number;
  habitsLogged: number;
}

export interface PeriodMetricsSnapshot {
  tasksDue: number;
  tasksCompleted: number;
  tasksOpen: number;
  completionRate: number | null;
  habitCheckIns: number;
  habitPossible: number;
  habitAdherenceRate: number | null;
  vaultEntriesCreated: number;
  financeIncome: number;
  financeExpense: number;
  financeNet: number;
}

export interface ReviewAnalyticsBundle {
  current: PeriodMetricsSnapshot;
  previous: PeriodMetricsSnapshot;
  overdueTasks: TaskItem[];
  unfinishedTasks: TaskItem[];
  stalledProjects: ProjectOrGoal[];
  avgGoalProgress: number | null;
  activeGpa: number | null;
  activeMrr: number;
  clientFollowUpsInPeriod: number;
  activitySeries: PeriodActivityBucket[];
}

function parseIsoDateLocal(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y || new Date().getFullYear(), (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

function formatDateLocal(iso: string, opts: Intl.DateTimeFormatOptions): string {
  return parseIsoDateLocal(iso).toLocaleDateString('en-US', opts);
}

function getMonthLastDay(year: number, monthIndexZero: number): string {
  const last = new Date(year, monthIndexZero + 1, 0, 12, 0, 0, 0);
  return toLocalIsoDate(last);
}

export function getReviewPeriodBounds(
  horizon: ReviewHorizon,
  anchorIso: string,
  weekStartsOn: WeekStartDay = 'mon',
  todayIso: string = toLocalIsoDate(),
): ReviewPeriodBounds {
  const anchor = parseIsoDateLocal(anchorIso);
  const year = anchor.getFullYear();
  const monthIdx = anchor.getMonth();

  if (horizon === 'daily') {
    const iso = toLocalIsoDate(anchor);
    return {
      horizon,
      periodKey: `D_${iso}`,
      periodLabel: formatDateLocal(iso, {
        weekday: 'long',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }),
      shortLabel: formatDateLocal(iso, { month: 'short', day: 'numeric' }),
      startDate: iso,
      endDate: iso,
      anchorIso: iso,
      previousAnchorIso: addDaysIso(iso, -1),
      nextAnchorIso: addDaysIso(iso, 1),
      isCurrentPeriod: iso === todayIso,
    };
  }

  if (horizon === 'weekly') {
    const startOffset = weekStartsOn === 'sun' ? -anchor.getDay() : -((anchor.getDay() + 6) % 7);
    const startDate = addDaysIso(toLocalIsoDate(anchor), startOffset);
    const endDate = addDaysIso(startDate, 6);
    const startFmt = formatDateLocal(startDate, { month: 'short', day: 'numeric' });
    const endFmt = formatDateLocal(endDate, { month: 'short', day: 'numeric', year: 'numeric' });
    return {
      horizon,
      periodKey: `W_${startDate}`,
      periodLabel: `Week of ${startFmt} – ${endFmt}`,
      shortLabel: `${startFmt} – ${formatDateLocal(endDate, { month: 'short', day: 'numeric' })}`,
      startDate,
      endDate,
      anchorIso: startDate,
      previousAnchorIso: addDaysIso(startDate, -7),
      nextAnchorIso: addDaysIso(startDate, 7),
      isCurrentPeriod: todayIso >= startDate && todayIso <= endDate,
    };
  }

  if (horizon === 'monthly') {
    const monthStr = String(monthIdx + 1).padStart(2, '0');
    const startDate = `${year}-${monthStr}-01`;
    const endDate = getMonthLastDay(year, monthIdx);
    const prevDate = new Date(year, monthIdx - 1, 1, 12, 0, 0, 0);
    const nextDate = new Date(year, monthIdx + 1, 1, 12, 0, 0, 0);
    return {
      horizon,
      periodKey: `M_${year}-${monthStr}`,
      periodLabel: formatDateLocal(startDate, { month: 'long', year: 'numeric' }),
      shortLabel: formatDateLocal(startDate, { month: 'short', year: 'numeric' }),
      startDate,
      endDate,
      anchorIso: startDate,
      previousAnchorIso: toLocalIsoDate(prevDate),
      nextAnchorIso: toLocalIsoDate(nextDate),
      isCurrentPeriod: todayIso >= startDate && todayIso <= endDate,
    };
  }

  if (horizon === 'quarterly') {
    const quarterNum = Math.floor(monthIdx / 3) + 1;
    const startMonthIdx = (quarterNum - 1) * 3;
    const endMonthIdx = startMonthIdx + 2;
    const startDate = `${year}-${String(startMonthIdx + 1).padStart(2, '0')}-01`;
    const endDate = getMonthLastDay(year, endMonthIdx);
    const prevQuarter = new Date(year, startMonthIdx - 3, 1, 12, 0, 0, 0);
    const nextQuarter = new Date(year, startMonthIdx + 3, 1, 12, 0, 0, 0);
    const spanText = `${formatDateLocal(startDate, { month: 'short' })} – ${formatDateLocal(endDate, { month: 'short' })}`;
    return {
      horizon,
      periodKey: `Q_${year}-Q${quarterNum}`,
      periodLabel: `Q${quarterNum} ${year} · ${spanText}`,
      shortLabel: `Q${quarterNum} ${year}`,
      startDate,
      endDate,
      anchorIso: startDate,
      previousAnchorIso: toLocalIsoDate(prevQuarter),
      nextAnchorIso: toLocalIsoDate(nextQuarter),
      isCurrentPeriod: todayIso >= startDate && todayIso <= endDate,
    };
  }

  const startDate = `${year}-01-01`;
  const endDate = `${year}-12-31`;
  return {
    horizon: 'annual',
    periodKey: `Y_${year}`,
    periodLabel: `Annual Review · ${year}`,
    shortLabel: `${year}`,
    startDate,
    endDate,
    anchorIso: startDate,
    previousAnchorIso: `${year - 1}-01-01`,
    nextAnchorIso: `${year + 1}-01-01`,
    isCurrentPeriod: todayIso >= startDate && todayIso <= endDate,
  };
}

export function buildReviewId(horizon: ReviewHorizon, periodKey: string): string {
  const safeKey = periodKey.replace(/[^a-zA-Z0-9_-]/g, '_');
  return `rev_${horizon}_${safeKey}`.slice(0, 120);
}

export function buildDefaultReviewRecord(
  bounds: ReviewPeriodBounds,
  todayIso: string = toLocalIsoDate(),
): ReviewRecord {
  return {
    id: buildReviewId(bounds.horizon, bounds.periodKey),
    horizon: bounds.horizon,
    periodKey: bounds.periodKey,
    periodLabel: bounds.periodLabel,
    startDate: bounds.startDate,
    endDate: bounds.endDate,
    status: 'in_progress',
    stepDoneIds: [],
    wins: [],
    lessons: [],
    obstacles: [],
    decisions: [],
    nextPriorities: [],
    reflectionSummary: '',
    updatedDate: todayIso,
  };
}

export function getHorizonChecklist(
  horizon: ReviewHorizon,
  enabledModules: OptionalModuleId[],
): ReviewChecklistStep[] {
  const academicsOn = isModuleEnabled(enabledModules, 'academics');
  const agencyOn = isModuleEnabled(enabledModules, 'agency');
  const financeOn = isModuleEnabled(enabledModules, 'finance');

  if (horizon === 'daily') {
    return [
      {
        id: 'daily_inbox',
        title: 'Clear loose daily captures',
        detail: 'Route any unprocessed inbox items into tasks or vault references.',
      },
      {
        id: 'daily_close',
        title: 'Reconcile unfinished tasks',
        detail: 'Close completed work and move unfinished items intentionally.',
      },
      {
        id: 'daily_anchor',
        title: 'Pick tomorrow’s anchor priority',
        detail: 'Commit to one non-negotiable deep work block for tomorrow.',
      },
    ];
  }

  if (horizon === 'weekly') {
    return [
      {
        id: 'wk_inbox',
        title: 'Empty Inbox & reconcile captures',
        detail: 'Process waiting notes into scheduled tasks, projects, or Vault references.',
      },
      {
        id: 'wk_tasks',
        title: 'Audit unfinished & overdue commitments',
        detail: 'Reschedule carry-overs and lock next week’s priority runway.',
      },
      ...(academicsOn
        ? [
            {
              id: 'wk_academics',
              title: 'Verify coursework & upcoming exams',
              detail: 'Check lab deadlines, readings, and assessment prep blocks.',
            },
          ]
        : []),
      ...(agencyOn
        ? [
            {
              id: 'wk_agency',
              title: 'Follow up on client deliverables & pipeline',
              detail: 'Send status updates and confirm next action dates across active accounts.',
            },
          ]
        : []),
      ...(financeOn
        ? [
            {
              id: 'wk_finance',
              title: 'Reconcile cash ledger & subscriptions',
              detail: 'Log weekly expenses and verify active recurring charges.',
            },
          ]
        : []),
      {
        id: 'wk_habits',
        title: 'Calibrate habits & set next-week focus',
        detail: 'Review adherence patterns and define concrete next-week priorities.',
      },
    ];
  }

  if (horizon === 'monthly') {
    return [
      {
        id: 'mo_trajectory',
        title: 'Inspect monthly execution & habit trend',
        detail: 'Spot which routines compounded and where consistency dipped.',
      },
      {
        id: 'mo_projects',
        title: 'Prune or advance active projects',
        detail: 'Unblock stalled milestones and close completed initiatives.',
      },
      ...(financeOn
        ? [
            {
              id: 'mo_finance',
              title: 'Close monthly P&L and reserve allocation',
              detail: 'Review net cashflow, burn rate, and savings transfers.',
            },
          ]
        : []),
      {
        id: 'mo_lessons',
        title: 'Distill key lessons & recurring bottlenecks',
        detail: 'Document root causes behind friction before rolling into next month.',
      },
      {
        id: 'mo_priorities',
        title: 'Lock top outcomes for next month',
        detail: 'Translate decisions into 3 concrete priorities.',
      },
    ];
  }

  if (horizon === 'quarterly') {
    return [
      {
        id: 'qtr_goals',
        title: 'Score quarterly goals & milestone completion',
        detail: 'Evaluate progress on every Q-scoped project and goal.',
      },
      {
        id: 'qtr_balance',
        title: 'Rebalance Wheel of Life domains',
        detail: 'Rate health, growth, work, finances, and relationships honestly.',
      },
      {
        id: 'qtr_cuts',
        title: 'Eliminate low-leverage commitments',
        detail: 'Archive stale goals or obligations creating chronic drag.',
      },
      {
        id: 'qtr_next',
        title: 'Architect next quarter’s roadmap',
        detail: 'Set 2–3 high-impact bets and supporting weekly rhythms.',
      },
    ];
  }

  return [
    {
      id: 'yr_wins',
      title: 'Archive defining annual milestones',
      detail: 'Record the pivotal achievements, deliverables, and breakthroughs of the year.',
    },
    {
      id: 'yr_systems',
      title: 'Audit foundational habits & operating systems',
      detail: 'Keep the routines that generated sustained output and retire noisy ones.',
    },
    {
      id: 'yr_architecture',
      title: 'Review financial & career trajectory',
      detail: 'Assess income growth, reserves, academic standing, and client leverage.',
    },
    {
      id: 'yr_horizon',
      title: 'Define annual theme & core horizons',
      detail: 'Establish clear standards and non-negotiable priorities for the year ahead.',
    },
  ];
}

function enumerateDatesInRange(startIso: string, endIso: string, maxDays = 62): string[] {
  const start = parseIsoDateLocal(startIso);
  const end = parseIsoDateLocal(endIso);
  const dates: string[] = [];
  const cursor = new Date(start);
  while (cursor <= end && dates.length < maxDays) {
    dates.push(toLocalIsoDate(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return dates;
}

function computeSnapshotForRange(
  data: WorkspaceData,
  startDate: string,
  endDate: string,
  todayIso: string,
): PeriodMetricsSnapshot {
  const rangeEndCap = endDate < todayIso ? endDate : todayIso;
  const tasksInRange = data.tasks.filter((t) => t.dueDate >= startDate && t.dueDate <= endDate);
  const completedTasks = tasksInRange.filter((t) => t.status === 'done');
  const openTasks = tasksInRange.filter((t) => t.status !== 'done');
  const completionRate =
    tasksInRange.length > 0 ? Math.round((completedTasks.length / tasksInRange.length) * 100) : null;

  const goodHabits = data.habits.filter((h) => h.polarity === 'good');
  let habitCheckIns = 0;
  for (const h of goodHabits) {
    for (const d of h.completedDates) {
      if (d >= startDate && d <= endDate) habitCheckIns += 1;
    }
  }

  const startMs = parseIsoDateLocal(startDate).getTime();
  const capMs = parseIsoDateLocal(rangeEndCap >= startDate ? rangeEndCap : startDate).getTime();
  const elapsedDays = Math.max(1, Math.round((capMs - startMs) / 86400000) + 1);
  const habitPossible = goodHabits.length * elapsedDays;
  const habitAdherenceRate =
    habitPossible > 0 ? Math.min(100, Math.round((habitCheckIns / habitPossible) * 100)) : null;

  const vaultEntriesCreated = data.vault.filter(
    (v) => v.createdDate && v.createdDate >= startDate && v.createdDate <= endDate,
  ).length;

  let financeIncome = 0;
  let financeExpense = 0;
  for (const entry of data.finance) {
    if (entry.entryType === 'transaction' && entry.date >= startDate && entry.date <= endDate) {
      if (entry.txType === 'income') financeIncome += entry.amount;
      else if (entry.txType === 'expense') financeExpense += entry.amount;
    }
  }

  return {
    tasksDue: tasksInRange.length,
    tasksCompleted: completedTasks.length,
    tasksOpen: openTasks.length,
    completionRate,
    habitCheckIns,
    habitPossible,
    habitAdherenceRate,
    vaultEntriesCreated,
    financeIncome,
    financeExpense,
    financeNet: financeIncome - financeExpense,
  };
}

function buildActivitySeries(
  data: WorkspaceData,
  bounds: ReviewPeriodBounds,
): PeriodActivityBucket[] {
  const goodHabits = data.habits.filter((h) => h.polarity === 'good');

  if (bounds.horizon === 'daily' || bounds.horizon === 'weekly' || bounds.horizon === 'monthly') {
    const days = enumerateDatesInRange(bounds.startDate, bounds.endDate, 31);
    return days.map((iso) => {
      const tasksCompleted = data.tasks.filter(
        (t) => t.dueDate === iso && t.status === 'done',
      ).length;
      const habitsLogged = goodHabits.filter((h) => h.completedDates.includes(iso)).length;
      const label =
        bounds.horizon === 'weekly'
          ? formatDateLocal(iso, { weekday: 'short' })
          : iso.slice(8, 10);
      return { label, tasksCompleted, habitsLogged };
    });
  }

  // Monthly buckets for quarterly and annual horizons
  const startMonth = Number(bounds.startDate.slice(5, 7)) - 1;
  const endMonth = Number(bounds.endDate.slice(5, 7)) - 1;
  const year = Number(bounds.startDate.slice(0, 4));
  const buckets: PeriodActivityBucket[] = [];
  for (let m = startMonth; m <= endMonth; m += 1) {
    const prefix = `${year}-${String(m + 1).padStart(2, '0')}`;
    const tasksCompleted = data.tasks.filter(
      (t) => t.dueDate.startsWith(prefix) && t.status === 'done',
    ).length;
    let habitsLogged = 0;
    for (const h of goodHabits) {
      habitsLogged += h.completedDates.filter((d) => d.startsWith(prefix)).length;
    }
    const label = new Date(year, m, 1, 12, 0, 0, 0).toLocaleDateString('en-US', { month: 'short' });
    buckets.push({ label, tasksCompleted, habitsLogged });
  }
  return buckets;
}

export function aggregatePeriodAnalytics(
  data: WorkspaceData,
  bounds: ReviewPeriodBounds,
  prevBounds: ReviewPeriodBounds,
  enabledModules: OptionalModuleId[],
  todayIso: string = toLocalIsoDate(),
): ReviewAnalyticsBundle {
  const current = computeSnapshotForRange(data, bounds.startDate, bounds.endDate, todayIso);
  const previous = computeSnapshotForRange(
    data,
    prevBounds.startDate,
    prevBounds.endDate,
    todayIso,
  );

  // If monthly or longer and no specific date transactions match, fall back to month finance summary when inspecting current month
  if (
    bounds.horizon === 'monthly' &&
    current.financeIncome === 0 &&
    current.financeExpense === 0
  ) {
    const fallbackMonth = calculateFinanceSummary(data.finance, bounds.startDate.slice(0, 7));
    current.financeIncome = fallbackMonth.monthlyIncome;
    current.financeExpense = fallbackMonth.monthlyExpense;
    current.financeNet = fallbackMonth.monthlyNet;
  }

  const overdueTasks = data.tasks
    .filter((t) => t.dueDate < todayIso && t.status !== 'done')
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  const unfinishedTasks = data.tasks
    .filter((t) => t.dueDate >= bounds.startDate && t.dueDate <= bounds.endDate && t.status !== 'done')
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  const stalledProjects = data.projects.filter(
    (p) =>
      p.status === 'on_hold' ||
      (p.status === 'in_progress' && Boolean(p.dueDate) && p.dueDate < todayIso),
  );

  const measuredProjects = data.projects
    .map((p) => calculateProjectProgress(p, data.tasks))
    .filter((v): v is number => v !== null);
  const avgGoalProgress =
    measuredProjects.length > 0
      ? Math.round(measuredProjects.reduce((sum, v) => sum + v, 0) / measuredProjects.length)
      : null;

  const activeGpa = isModuleEnabled(enabledModules, 'academics')
    ? calculateGPA(data.courses, data.gpaScale).gpa
    : null;

  const activeMrr = isModuleEnabled(enabledModules, 'agency')
    ? data.clients
        .filter((c) => c.stage === 'active')
        .reduce((sum, c) => sum + c.monthlyValue, 0)
    : 0;

  const clientFollowUpsInPeriod = isModuleEnabled(enabledModules, 'agency')
    ? data.clients.filter(
        (c) =>
          c.stage !== 'completed' &&
          c.nextActionDate >= bounds.startDate &&
          c.nextActionDate <= bounds.endDate,
      ).length
    : 0;

  return {
    current,
    previous,
    overdueTasks,
    unfinishedTasks,
    stalledProjects,
    avgGoalProgress,
    activeGpa,
    activeMrr,
    clientFollowUpsInPeriod,
    activitySeries: buildActivitySeries(data, bounds),
  };
}

export const LIFE_AREA_SCORE_META: Array<{
  key: keyof ReviewLifeAreaScores;
  label: string;
  shortLabel: string;
}> = [
  { key: 'personal_dev', label: 'Personal Growth', shortLabel: 'Growth' },
  { key: 'health', label: 'Health & Training', shortLabel: 'Health' },
  { key: 'agency', label: 'Work & Agency', shortLabel: 'Work' },
  { key: 'studies', label: 'Studies & Craft', shortLabel: 'Studies' },
  { key: 'finance', label: 'Finances', shortLabel: 'Finance' },
  { key: 'relationships', label: 'Relationships', shortLabel: 'Social' },
];

export interface FocusBlockInput {
  id: string;
  date: string;
  durationMin: number;
  done: boolean;
}

export interface PeriodFocusTelemetry {
  loggedMinutes: number;
  plannedMinutes: number;
  timedBlocksCount: number;
  completedBlocksCount: number;
  gymSessionsCount: number;
  formattedLoggedHours: string | null;
}

export function formatMinutesAsHoursLabel(minutes: number): string {
  const hours = minutes / 60;
  return hours >= 10 ? `${Math.round(hours)}h` : `${hours.toFixed(1)}h`;
}

export function computePeriodFocusTelemetry(
  data: WorkspaceData,
  startDate: string,
  endDate: string,
  focusBlocks: FocusBlockInput[] = [],
): PeriodFocusTelemetry {
  let loggedMinutes = 0;
  let plannedMinutes = 0;
  let timedBlocksCount = 0;
  let completedBlocksCount = 0;

  for (const task of data.tasks) {
    if (task.dueDate < startDate || task.dueDate > endDate) continue;
    if (typeof task.durationMinutes === 'number' && task.durationMinutes > 0) {
      timedBlocksCount += 1;
      plannedMinutes += task.durationMinutes;
      if (task.status === 'done') {
        loggedMinutes += task.durationMinutes;
        completedBlocksCount += 1;
      }
    }
  }

  for (const block of focusBlocks) {
    if (!block.date || block.date < startDate || block.date > endDate) continue;
    const dur = Number.isFinite(block.durationMin) && block.durationMin > 0 ? block.durationMin : 0;
    if (dur <= 0) continue;
    timedBlocksCount += 1;
    plannedMinutes += dur;
    if (block.done) {
      loggedMinutes += dur;
      completedBlocksCount += 1;
    }
  }

  const gymSessionsCount = data.vault.filter(
    (v) => v.kind === 'health' && Boolean(v.createdDate) && v.createdDate >= startDate && v.createdDate <= endDate,
  ).length;

  return {
    loggedMinutes,
    plannedMinutes,
    timedBlocksCount,
    completedBlocksCount,
    gymSessionsCount,
    formattedLoggedHours: timedBlocksCount > 0 ? formatMinutesAsHoursLabel(loggedMinutes) : null,
  };
}

export interface HabitPeriodAdherenceRow {
  id: string;
  title: string;
  category: string;
  completedCount: number;
  expectedCount: number;
  adherencePct: number | null;
}

export function computeHabitPeriodAdherence(
  data: WorkspaceData,
  startDate: string,
  endDate: string,
  todayIso: string = toLocalIsoDate(),
): HabitPeriodAdherenceRow[] {
  const effectiveEnd = endDate < todayIso ? endDate : todayIso;
  const days =
    effectiveEnd >= startDate ? enumerateDatesInRange(startDate, effectiveEnd, 366) : [];

  return data.habits
    .filter((h) => h.polarity === 'good')
    .map((habit) => {
      const completedInBounds = habit.completedDates.filter(
        (d) => d >= startDate && d <= endDate,
      ).length;

      let expectedCount = 0;
      const startFloor =
        habit.trackingStartDate && habit.trackingStartDate > startDate
          ? habit.trackingStartDate
          : startDate;
      for (const iso of days) {
        if (iso < startFloor) continue;
        if (Array.isArray(habit.scheduleDays) && habit.scheduleDays.length > 0) {
          const dow = parseIsoDateLocal(iso).getDay();
          if (habit.scheduleDays.includes(dow)) expectedCount += 1;
        } else {
          expectedCount += 1;
        }
      }

      const adherencePct =
        expectedCount > 0
          ? Math.min(100, Math.round((completedInBounds / expectedCount) * 100))
          : completedInBounds > 0
            ? 100
            : null;

      return {
        id: habit.id,
        title: habit.title,
        category: habit.category,
        completedCount: completedInBounds,
        expectedCount,
        adherencePct,
      };
    });
}

export interface LegacyReviewEntryLike {
  horizon: ReviewHorizon;
  periodKey: string;
  periodTitle: string;
  wins: string;
  lessons: string;
  bottleneck: string;
  nextFocus: string;
  updatedAt?: string;
}

export function normalizeLegacyPeriodKey(horizon: ReviewHorizon, rawPeriodKey: string): string {
  const clean = rawPeriodKey.trim();
  if (/^[DWMQY]_/.test(clean)) return clean.slice(0, 32);
  const colonIdx = clean.indexOf(':');
  const suffix = colonIdx >= 0 ? clean.slice(colonIdx + 1) : clean;
  const prefixMap: Record<ReviewHorizon, string> = {
    daily: 'D',
    weekly: 'W',
    monthly: 'M',
    quarterly: 'Q',
    annual: 'Y',
  };
  return `${prefixMap[horizon]}_${suffix}`.slice(0, 32);
}

function splitLegacyTextToList(text: string): string[] {
  return text
    .split(/\r?\n|•/)
    .map((line) => line.replace(/^[-*\s]+/, '').trim().slice(0, 240))
    .filter(Boolean)
    .slice(0, 15);
}

export function convertLegacyArchiveEntryToRecord(
  entry: LegacyReviewEntryLike,
  todayIso: string = toLocalIsoDate(),
): ReviewRecord {
  const canonicalKey = normalizeLegacyPeriodKey(entry.horizon, entry.periodKey);
  const anchorMatch = canonicalKey.match(/_(\d{4}-\d{2}-\d{2})$/);
  const monthMatch = canonicalKey.match(/_(\d{4}-\d{2})$/);
  const quarterMatch = canonicalKey.match(/_(\d{4})-Q([1-4])$/);
  const yearMatch = canonicalKey.match(/_(\d{4})$/);

  let anchorIso = todayIso;
  if (anchorMatch) anchorIso = anchorMatch[1];
  else if (monthMatch) anchorIso = `${monthMatch[1]}-01`;
  else if (quarterMatch) {
    const qMonth = String((Number(quarterMatch[2]) - 1) * 3 + 1).padStart(2, '0');
    anchorIso = `${quarterMatch[1]}-${qMonth}-01`;
  } else if (yearMatch) {
    anchorIso = `${yearMatch[1]}-01-01`;
  }

  const bounds = getReviewPeriodBounds(entry.horizon, anchorIso, 'mon', todayIso);
  const updatedDate =
    entry.updatedAt && /^\d{4}-\d{2}-\d{2}/.test(entry.updatedAt)
      ? entry.updatedAt.slice(0, 10)
      : todayIso;

  return {
    id: buildReviewId(entry.horizon, bounds.periodKey),
    horizon: entry.horizon,
    periodKey: bounds.periodKey,
    periodLabel: entry.periodTitle || bounds.periodLabel,
    startDate: bounds.startDate,
    endDate: bounds.endDate,
    status: 'completed',
    stepDoneIds: [],
    wins: splitLegacyTextToList(entry.wins),
    lessons: splitLegacyTextToList(entry.lessons),
    obstacles: splitLegacyTextToList(entry.bottleneck),
    decisions: [],
    nextPriorities: splitLegacyTextToList(entry.nextFocus),
    reflectionSummary: '',
    updatedDate,
  };
}

export function mergeReviewsWithLegacyArchive(
  firestoreReviews: ReviewRecord[] | undefined,
  legacyEntries: LegacyReviewEntryLike[],
  todayIso: string = toLocalIsoDate(),
): ReviewRecord[] {
  const byKey = new Map<string, ReviewRecord>();
  for (const legacy of legacyEntries) {
    const converted = convertLegacyArchiveEntryToRecord(legacy, todayIso);
    const hasAnyContent =
      converted.wins.length > 0 ||
      converted.lessons.length > 0 ||
      converted.obstacles.length > 0 ||
      converted.nextPriorities.length > 0 ||
      converted.reflectionSummary.trim().length > 0;
    if (hasAnyContent) {
      byKey.set(converted.periodKey, converted);
    }
  }
  for (const record of firestoreReviews ?? []) {
    byKey.set(record.periodKey, record);
  }
  return Array.from(byKey.values()).sort((a, b) => b.startDate.localeCompare(a.startDate));
}

export interface HorizonPromptSpec {
  horizon: ReviewHorizon;
  label: string;
  depthTag: string;
  cadenceDescription: string;
  winsTitle: string;
  winsPlaceholder: string;
  obstaclesTitle: string;
  obstaclesPlaceholder: string;
  lessonsTitle: string;
  lessonsPlaceholder: string;
  decisionsTitle: string;
  decisionsPlaceholder: string;
  prioritiesTitle: string;
  prioritiesPlaceholder: string;
  summaryTitle: string;
  summaryPlaceholder: string;
  triageActionLabel: string;
  showRatings: boolean;
  showAreaScores: boolean;
}

export function getHorizonPromptSpec(horizon: ReviewHorizon): HorizonPromptSpec {
  switch (horizon) {
    case 'daily':
      return {
        horizon,
        label: 'Daily',
        depthTag: 'Closeout',
        cadenceDescription: 'Rapid end-of-day closeout: ship log, carry-over cleanup, and tomorrow’s first block.',
        winsTitle: 'Wins & Proof',
        winsPlaceholder: 'Shipped deliverable or meaningful step closed today...',
        obstaclesTitle: 'Friction & Interruptions',
        obstaclesPlaceholder: 'What broke deep work or caused carry-over today...',
        lessonsTitle: 'Key Signal',
        lessonsPlaceholder: 'One crisp observation to carry into tomorrow...',
        decisionsTitle: 'Adjustments',
        decisionsPlaceholder: 'Small rule or schedule adjustment for tomorrow...',
        prioritiesTitle: 'Tomorrow’s Non-Negotiable Priorities',
        prioritiesPlaceholder: 'Define tomorrow’s #1 anchor block...',
        summaryTitle: 'Daily Closeout Note',
        summaryPlaceholder: 'Brief note on energy, pacing, and mental closure for today...',
        triageActionLabel: 'Tomorrow',
        showRatings: false,
        showAreaScores: false,
      };
    case 'weekly':
      return {
        horizon,
        label: 'Weekly',
        depthTag: 'Operational Reset',
        cadenceDescription: 'Weekly execution audit: clear backlog, inspect habit consistency, and lock next week’s runway.',
        winsTitle: 'Wins & Proof',
        winsPlaceholder: 'Concrete milestone, shipped work, or habit streak this week...',
        obstaclesTitle: 'Friction & Root Causes',
        obstaclesPlaceholder: 'Recurring bottleneck, missed commitment, or scope creep...',
        lessonsTitle: 'Key Lessons',
        lessonsPlaceholder: 'System or workflow pattern worth keeping or changing...',
        decisionsTitle: 'Operational Decisions',
        decisionsPlaceholder: 'Cut, delegate, or reschedule decision for next week...',
        prioritiesTitle: 'Next Week’s Anchor Priorities',
        prioritiesPlaceholder: 'Commit to a deliverable or outcome for next week...',
        summaryTitle: 'Weekly Synthesis',
        summaryPlaceholder: 'Overall operational narrative for the week...',
        triageActionLabel: 'Next wk',
        showRatings: true,
        showAreaScores: false,
      };
    case 'monthly':
      return {
        horizon,
        label: 'Monthly',
        depthTag: 'Trajectory Audit',
        cadenceDescription: 'Monthly trend audit: habit compounding, financial net, project momentum, and course correction.',
        winsTitle: 'Milestones & Proof',
        winsPlaceholder: 'Major outcome completed or KPI shifted this month...',
        obstaclesTitle: 'Friction & System Leaks',
        obstaclesPlaceholder: 'Where time, cash, or attention leaked repeatedly...',
        lessonsTitle: 'Key Lessons',
        lessonsPlaceholder: 'Pattern across habits, coursework, clients, or spending...',
        decisionsTitle: 'System Decisions',
        decisionsPlaceholder: 'Stop doing / start doing / double down decision...',
        prioritiesTitle: 'Next Month’s Outcomes',
        prioritiesPlaceholder: 'Headline target for the coming month...',
        summaryTitle: 'Monthly Synthesis',
        summaryPlaceholder: 'Concise assessment of trajectory and momentum this month...',
        triageActionLabel: 'Next wk',
        showRatings: true,
        showAreaScores: false,
      };
    case 'quarterly':
      return {
        horizon,
        label: 'Quarterly',
        depthTag: 'Strategic Calibration',
        cadenceDescription: 'Quarterly calibration: Wheel of Life balance, goal completion, and next-quarter strategic bets.',
        winsTitle: 'Breakthroughs & Proof',
        winsPlaceholder: 'Quarter-defining deliverable, revenue milestone, or grade target...',
        obstaclesTitle: 'Structural Bottlenecks',
        obstaclesPlaceholder: 'Misaligned goal or recurring drag across the quarter...',
        lessonsTitle: 'Strategic Lessons',
        lessonsPlaceholder: 'High-leverage insight shaping your next 90 days...',
        decisionsTitle: 'Strategic Cuts & Bets',
        decisionsPlaceholder: 'What gets retired or promoted next quarter...',
        prioritiesTitle: 'Next Quarter’s Core Bets',
        prioritiesPlaceholder: '2–3 non-negotiable 90-day outcomes...',
        summaryTitle: 'Quarterly Memo',
        summaryPlaceholder: 'Executive summary of the quarter and strategic pivot...',
        triageActionLabel: 'Next wk',
        showRatings: true,
        showAreaScores: true,
      };
    case 'annual':
      return {
        horizon,
        label: 'Annual',
        depthTag: 'Horizon Architecture',
        cadenceDescription: 'Annual synthesis: defining chapters, permanent operating principles, and next-year architecture.',
        winsTitle: 'Defining Achievements',
        winsPlaceholder: 'Pivotal milestone or transformation anchored this year...',
        obstaclesTitle: 'Chronic Drags Retired',
        obstaclesPlaceholder: 'Patterns, obligations, or traps to leave behind...',
        lessonsTitle: 'Permanent Principles',
        lessonsPlaceholder: 'Operating principle earned through lived proof this year...',
        decisionsTitle: 'Architectural Decisions',
        decisionsPlaceholder: 'Multi-quarter standard or commitment to lock in...',
        prioritiesTitle: 'North-Star Annual Priorities',
        prioritiesPlaceholder: 'Core pillar or horizon goal for next year...',
        summaryTitle: 'Annual Letter & Narrative',
        summaryPlaceholder: 'Long-view reflection on growth, discipline, and direction...',
        triageActionLabel: 'Next wk',
        showRatings: true,
        showAreaScores: true,
      };
  }
}
