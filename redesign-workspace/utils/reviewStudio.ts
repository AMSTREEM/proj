import { LIFE_AREAS } from '../data/seedData';
import {
  CurrencyCode,
  DomainType,
  OptionalModuleId,
  ProjectOrGoal,
  TaskItem,
  WorkspaceData,
} from '../types/os';
import {
  addDaysIso,
  calculateAreaExecutionSummary,
  calculateProjectProgress,
  formatCurrency,
  getWeekDaysIso,
  isModuleEnabled,
  makeSafeId,
  toLocalIsoDate,
} from './osLogic';

export type ReviewHorizon = 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'annual';

export interface HorizonMeta {
  id: ReviewHorizon;
  label: string;
  shortLabel: string;
  comparisonLabel: string;
  winsPrompt: string;
  lessonsPrompt: string;
  bottleneckPrompt: string;
  nextFocusPrompt: string;
}

export const REVIEW_HORIZONS: HorizonMeta[] = [
  {
    id: 'daily',
    label: 'Daily',
    shortLabel: 'Day',
    comparisonLabel: 'vs previous day',
    winsPrompt: 'What moved forward meaningfully today?',
    lessonsPrompt: 'What signal or observation stood out today?',
    bottleneckPrompt: 'Where did momentum stall or scatter today?',
    nextFocusPrompt: 'Non-negotiable priority for tomorrow morning',
  },
  {
    id: 'weekly',
    label: 'Weekly',
    shortLabel: 'Week',
    comparisonLabel: 'vs prior week',
    winsPrompt: 'Key wins and shipped work this week',
    lessonsPrompt: 'Systems & habits that compounded well',
    bottleneckPrompt: 'Primary friction, carry-over, or distraction',
    nextFocusPrompt: 'Top commitments for next week',
  },
  {
    id: 'monthly',
    label: 'Monthly',
    shortLabel: 'Month',
    comparisonLabel: 'vs prior month',
    winsPrompt: 'Defining milestones achieved this month',
    lessonsPrompt: 'Patterns in energy, habits, and cashflow',
    bottleneckPrompt: 'Recurring bottlenecks that slowed delivery',
    nextFocusPrompt: 'Core theme and targets for next month',
  },
  {
    id: 'quarterly',
    label: 'Quarterly',
    shortLabel: 'Quarter',
    comparisonLabel: 'vs prior quarter',
    winsPrompt: 'Major outcomes & project breakthroughs this quarter',
    lessonsPrompt: 'Strategic lessons across projects & commitments',
    bottleneckPrompt: 'Misaligned priorities or capacity leaks',
    nextFocusPrompt: 'Headline objectives for next quarter',
  },
  {
    id: 'annual',
    label: 'Annual',
    shortLabel: 'Year',
    comparisonLabel: 'vs prior year',
    winsPrompt: 'Year-defining accomplishments & transformations',
    lessonsPrompt: 'Principles & habits worth locking in permanently',
    bottleneckPrompt: 'Structural drags or dropped commitments',
    nextFocusPrompt: 'North-star direction for the coming year',
  },
];

export function getHorizonMeta(horizon: ReviewHorizon): HorizonMeta {
  return REVIEW_HORIZONS.find((h) => h.id === horizon) ?? REVIEW_HORIZONS[1];
}

export interface HorizonBounds {
  horizon: ReviewHorizon;
  anchorIso: string;
  periodKey: string;
  startIso: string;
  endIso: string;
  prevStartIso: string;
  prevEndIso: string;
  title: string;
  prevTitle: string;
  comparisonLabel: string;
  totalDays: number;
  elapsedDays: number;
}

function parseIsoMidday(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0);
}

function countDaysInclusive(startIso: string, endIso: string): number {
  if (endIso < startIso) return 0;
  const start = parseIsoMidday(startIso).getTime();
  const end = parseIsoMidday(endIso).getTime();
  return Math.max(1, Math.round((end - start) / 86_400_000) + 1);
}

export function shiftHorizonAnchor(
  anchorIso: string,
  horizon: ReviewHorizon,
  delta: number,
): string {
  const dt = parseIsoMidday(anchorIso);
  switch (horizon) {
    case 'daily':
      return addDaysIso(anchorIso, delta);
    case 'weekly':
      return addDaysIso(anchorIso, delta * 7);
    case 'monthly': {
      const targetMonth = dt.getMonth() + delta;
      const moved = new Date(dt.getFullYear(), targetMonth, 1, 12, 0, 0);
      const maxDay = new Date(moved.getFullYear(), moved.getMonth() + 1, 0).getDate();
      moved.setDate(Math.min(dt.getDate(), maxDay));
      return toLocalIsoDate(moved);
    }
    case 'quarterly': {
      const targetMonth = dt.getMonth() + delta * 3;
      const moved = new Date(dt.getFullYear(), targetMonth, 1, 12, 0, 0);
      const maxDay = new Date(moved.getFullYear(), moved.getMonth() + 1, 0).getDate();
      moved.setDate(Math.min(dt.getDate(), maxDay));
      return toLocalIsoDate(moved);
    }
    case 'annual': {
      const moved = new Date(dt.getFullYear() + delta, dt.getMonth(), 1, 12, 0, 0);
      const maxDay = new Date(moved.getFullYear(), moved.getMonth() + 1, 0).getDate();
      moved.setDate(Math.min(dt.getDate(), maxDay));
      return toLocalIsoDate(moved);
    }
  }
}

export function getHorizonBounds(
  anchorIso: string,
  horizon: ReviewHorizon,
  todayIso: string = anchorIso,
): HorizonBounds {
  const meta = getHorizonMeta(horizon);
  const dt = parseIsoMidday(anchorIso);
  const year = dt.getFullYear();
  const month = dt.getMonth();

  let startIso = anchorIso;
  let endIso = anchorIso;
  let prevStartIso = anchorIso;
  let prevEndIso = anchorIso;
  let periodKey = `${horizon}:${anchorIso}`;
  let title = '';
  let prevTitle = '';

  if (horizon === 'daily') {
    startIso = anchorIso;
    endIso = anchorIso;
    prevStartIso = addDaysIso(anchorIso, -1);
    prevEndIso = prevStartIso;
    periodKey = `daily:${anchorIso}`;
    title = dt.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
    prevTitle = parseIsoMidday(prevStartIso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  } else if (horizon === 'weekly') {
    const days = getWeekDaysIso(anchorIso, 'mon');
    startIso = days[0].iso;
    endIso = days[6].iso;
    prevStartIso = addDaysIso(startIso, -7);
    prevEndIso = addDaysIso(endIso, -7);
    periodKey = `weekly:${startIso}`;
    const s = parseIsoMidday(startIso);
    const e = parseIsoMidday(endIso);
    title =
      s.getMonth() === e.getMonth()
        ? `${s.toLocaleDateString('en-US', { month: 'short' })} ${s.getDate()} – ${e.getDate()}, ${e.getFullYear()}`
        : `${s.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} – ${e.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}, ${e.getFullYear()}`;
    const ps = parseIsoMidday(prevStartIso);
    prevTitle = `${ps.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} week`;
  } else if (horizon === 'monthly') {
    startIso = toLocalIsoDate(new Date(year, month, 1, 12));
    endIso = toLocalIsoDate(new Date(year, month + 1, 0, 12));
    prevStartIso = toLocalIsoDate(new Date(year, month - 1, 1, 12));
    prevEndIso = toLocalIsoDate(new Date(year, month, 0, 12));
    periodKey = `monthly:${startIso.slice(0, 7)}`;
    title = dt.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    prevTitle = parseIsoMidday(prevStartIso).toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
  } else if (horizon === 'quarterly') {
    const q = Math.floor(month / 3); // 0..3
    const qStartMonth = q * 3;
    startIso = toLocalIsoDate(new Date(year, qStartMonth, 1, 12));
    endIso = toLocalIsoDate(new Date(year, qStartMonth + 3, 0, 12));
    const prevQStart = new Date(year, qStartMonth - 3, 1, 12);
    const prevQEnd = new Date(year, qStartMonth, 0, 12);
    prevStartIso = toLocalIsoDate(prevQStart);
    prevEndIso = toLocalIsoDate(prevQEnd);
    const qNum = q + 1;
    const prevQNum = prevQStart.getMonth() / 3 + 1;
    periodKey = `quarterly:${year}-Q${qNum}`;
    title = `Q${qNum} ${year}`;
    prevTitle = `Q${prevQNum} ${prevQStart.getFullYear()}`;
  } else {
    startIso = `${year}-01-01`;
    endIso = `${year}-12-31`;
    prevStartIso = `${year - 1}-01-01`;
    prevEndIso = `${year - 1}-12-31`;
    periodKey = `annual:${year}`;
    title = `Year ${year}`;
    prevTitle = `${year - 1}`;
  }

  const totalDays = countDaysInclusive(startIso, endIso);
  const clampedEnd = todayIso < endIso ? todayIso : endIso;
  const elapsedDays = clampedEnd < startIso ? 0 : countDaysInclusive(startIso, clampedEnd);

  return {
    horizon,
    anchorIso,
    periodKey,
    startIso,
    endIso,
    prevStartIso,
    prevEndIso,
    title,
    prevTitle,
    comparisonLabel: meta.comparisonLabel,
    totalDays,
    elapsedDays,
  };
}

export interface DiagnosticItem {
  id: string;
  kind: 'task' | 'project' | 'client' | 'followup';
  sourceId: string;
  title: string;
  detail: string;
  dueDate: string;
  domain: DomainType;
  reason: 'overdue' | 'due_today' | 'stalled_goal' | 'followup_due';
  priority?: TaskItem['priority'];
}

export interface AreaScorePoint {
  areaId: string;
  label: string;
  score: number;
  completedUnits: number;
  trackedUnits: number;
}

export interface TimelineBucket {
  label: string;
  tasksDone: number;
  tasksDue: number;
  habitLogs: number;
  gymSessions: number;
}

export interface HorizonMetrics {
  bounds: HorizonBounds;
  tasks: {
    dueCount: number;
    completedCount: number;
    openCount: number;
    overdueCount: number;
    priorityOpenCount: number;
    prevDueCount: number;
    prevCompletedCount: number;
    completionRate: number | null;
    prevCompletionRate: number | null;
    rateDelta: number | null;
  };
  habits: {
    loggedSessions: number;
    prevLoggedSessions: number;
    scheduledSessions: number;
    explicitMissed: number;
    unknownSessions: number;
    adherenceRate: number | null;
    prevAdherenceRate: number | null;
    adherenceDelta: number | null;
  };
  gym: {
    sessionsCount: number;
    prevSessionsCount: number;
    delta: number;
  };
  finance: {
    enabled: boolean;
    income: number;
    expense: number;
    net: number;
    prevNet: number;
    netDelta: number;
    entryCount: number;
  };
  projects: {
    totalActive: number;
    completedCount: number;
    stalledCount: number;
    avgProgress: number | null;
    stalledProjects: ProjectOrGoal[];
  };
  diagnostics: {
    overdueCount: number;
    dueTodayCount: number;
    inboxWaitingCount: number;
    staleTasksCount: number;
    overdueFollowupsCount: number;
    triageQueue: DiagnosticItem[];
  };
  areaRadar: AreaScorePoint[];
  timeline: TimelineBucket[];
}

function enumerateIsoRange(startIso: string, endIso: string): string[] {
  const days: string[] = [];
  let cursor = startIso;
  let guard = 0;
  while (cursor <= endIso && guard < 400) {
    days.push(cursor);
    cursor = addDaysIso(cursor, 1);
    guard += 1;
  }
  return days;
}

function summarizeHabitRange(
  data: WorkspaceData,
  startIso: string,
  endIso: string,
  clampMaxIso: string,
) {
  const effectiveEnd = clampMaxIso < endIso ? clampMaxIso : endIso;
  const goodHabits = data.habits.filter((h) => h.polarity === 'good');

  let loggedSessions = 0;
  for (const habit of goodHabits) {
    for (const iso of habit.completedDates) {
      if (iso >= startIso && iso <= endIso) {
        loggedSessions += 1;
      }
    }
  }

  let scheduledSessions = 0;
  let classified = 0;
  let completedScheduled = 0;
  let explicitMissed = 0;

  if (effectiveEnd >= startIso) {
    const days = enumerateIsoRange(startIso, effectiveEnd);
    for (const habit of goodHabits) {
      if (!habit.scheduleDays?.length || !habit.trackingStartDate) continue;
      const doneSet = new Set(habit.completedDates);
      const missedSet = new Set(habit.missedDates ?? []);
      for (const iso of days) {
        if (iso < habit.trackingStartDate) continue;
        const weekday = parseIsoMidday(iso).getDay();
        if (!habit.scheduleDays.includes(weekday)) continue;
        scheduledSessions += 1;
        if (doneSet.has(iso)) {
          classified += 1;
          completedScheduled += 1;
        } else if (missedSet.has(iso)) {
          classified += 1;
          explicitMissed += 1;
        }
      }
    }
  }

  const adherenceRate =
    classified > 0 ? Math.round((completedScheduled / classified) * 100) : null;

  return {
    loggedSessions,
    scheduledSessions,
    explicitMissed,
    unknownSessions: Math.max(0, scheduledSessions - classified),
    adherenceRate,
  };
}

function buildTimelineBuckets(
  data: WorkspaceData,
  bounds: HorizonBounds,
): TimelineBucket[] {
  const goodHabits = data.habits.filter((h) => h.polarity === 'good');
  const gymLogs = data.vault.filter(
    (v) => v.kind === 'health' && v.areaId === 'health_fitness' && v.topic === 'Gym Session',
  );

  if (bounds.horizon === 'daily') {
    const domains: { id: DomainType; label: string }[] = [
      { id: 'life', label: 'Personal' },
      { id: 'student', label: 'Academics' },
      { id: 'agency', label: 'Agency' },
    ];
    return domains.map((d) => {
      const domTasks = data.tasks.filter(
        (t) => t.dueDate === bounds.startIso && t.domain === d.id,
      );
      return {
        label: d.label,
        tasksDue: domTasks.length,
        tasksDone: domTasks.filter((t) => t.status === 'done').length,
        habitLogs:
          d.id === 'life'
            ? goodHabits.filter((h) => h.completedDates.includes(bounds.startIso)).length
            : 0,
        gymSessions:
          d.id === 'life'
            ? gymLogs.filter((g) => g.createdDate === bounds.startIso).length
            : 0,
      };
    });
  }

  if (bounds.horizon === 'weekly') {
    return getWeekDaysIso(bounds.startIso, 'mon').map((day) => {
      const dayTasks = data.tasks.filter((t) => t.dueDate === day.iso);
      return {
        label: `${day.label} ${day.dayNum}`,
        tasksDue: dayTasks.length,
        tasksDone: dayTasks.filter((t) => t.status === 'done').length,
        habitLogs: goodHabits.filter((h) => h.completedDates.includes(day.iso)).length,
        gymSessions: gymLogs.filter((g) => g.createdDate === day.iso).length,
      };
    });
  }

  if (bounds.horizon === 'monthly') {
    const buckets: TimelineBucket[] = [];
    let cursor = bounds.startIso;
    let idx = 1;
    while (cursor <= bounds.endIso) {
      const endSlice = addDaysIso(cursor, 6);
      const bEnd = endSlice > bounds.endIso ? bounds.endIso : endSlice;
      const inSliceTasks = data.tasks.filter((t) => t.dueDate >= cursor && t.dueDate <= bEnd);
      let habitLogs = 0;
      for (const h of goodHabits) {
        habitLogs += h.completedDates.filter((d) => d >= cursor && d <= bEnd).length;
      }
      const gymSessions = gymLogs.filter(
        (g) => g.createdDate >= cursor && g.createdDate <= bEnd,
      ).length;
      buckets.push({
        label: `Wk ${idx}`,
        tasksDue: inSliceTasks.length,
        tasksDone: inSliceTasks.filter((t) => t.status === 'done').length,
        habitLogs,
        gymSessions,
      });
      cursor = addDaysIso(bEnd, 1);
      idx += 1;
    }
    return buckets;
  }

  // Quarterly (3 months) or Annual (12 months)
  const startDt = parseIsoMidday(bounds.startIso);
  const monthCount = bounds.horizon === 'quarterly' ? 3 : 12;
  const buckets: TimelineBucket[] = [];
  for (let i = 0; i < monthCount; i += 1) {
    const mDate = new Date(startDt.getFullYear(), startDt.getMonth() + i, 1, 12);
    const prefix = toLocalIsoDate(mDate).slice(0, 7);
    const mTasks = data.tasks.filter((t) => t.dueDate.startsWith(prefix));
    let habitLogs = 0;
    for (const h of goodHabits) {
      habitLogs += h.completedDates.filter((d) => d.startsWith(prefix)).length;
    }
    const gymSessions = gymLogs.filter((g) => g.createdDate.startsWith(prefix)).length;
    buckets.push({
      label: mDate.toLocaleDateString('en-US', { month: 'short' }),
      tasksDue: mTasks.length,
      tasksDone: mTasks.filter((t) => t.status === 'done').length,
      habitLogs,
      gymSessions,
    });
  }
  return buckets;
}

export function computeHorizonMetrics(options: {
  data: WorkspaceData;
  horizon: ReviewHorizon;
  anchorIso: string;
  todayIso: string;
  enabledModules?: OptionalModuleId[];
}): HorizonMetrics {
  const { data, horizon, anchorIso, todayIso, enabledModules } = options;
  const bounds = getHorizonBounds(anchorIso, horizon, todayIso);
  const academicsEnabled = isModuleEnabled(enabledModules, 'academics');
  const agencyEnabled = isModuleEnabled(enabledModules, 'agency');
  const financeEnabled = isModuleEnabled(enabledModules, 'finance');

  const activeTasks = data.tasks.filter((t) => {
    if (t.domain === 'student' && !academicsEnabled) return false;
    if (t.domain === 'agency' && !agencyEnabled) return false;
    return true;
  });

  const inCurrentTasks = activeTasks.filter(
    (t) => t.dueDate >= bounds.startIso && t.dueDate <= bounds.endIso,
  );
  const inPrevTasks = activeTasks.filter(
    (t) => t.dueDate >= bounds.prevStartIso && t.dueDate <= bounds.prevEndIso,
  );

  const dueCount = inCurrentTasks.length;
  const completedCount = inCurrentTasks.filter((t) => t.status === 'done').length;
  const openCount = inCurrentTasks.filter((t) => t.status !== 'done').length;
  const prevDueCount = inPrevTasks.length;
  const prevCompletedCount = inPrevTasks.filter((t) => t.status === 'done').length;
  const completionRate = dueCount > 0 ? Math.round((completedCount / dueCount) * 100) : null;
  const prevCompletionRate =
    prevDueCount > 0 ? Math.round((prevCompletedCount / prevDueCount) * 100) : null;
  const rateDelta =
    completionRate !== null && prevCompletionRate !== null
      ? completionRate - prevCompletionRate
      : null;

  const overdueTasksList = activeTasks.filter(
    (t) => Boolean(t.dueDate) && t.dueDate < todayIso && t.status !== 'done',
  );
  const dueTodayTasks = activeTasks.filter(
    (t) => t.dueDate === todayIso && t.status !== 'done',
  );

  // Habits comparison
  const curHabits = summarizeHabitRange(data, bounds.startIso, bounds.endIso, todayIso);
  const prevHabits = summarizeHabitRange(data, bounds.prevStartIso, bounds.prevEndIso, bounds.prevEndIso);
  const adherenceDelta =
    curHabits.adherenceRate !== null && prevHabits.adherenceRate !== null
      ? curHabits.adherenceRate - prevHabits.adherenceRate
      : null;

  // Gym comparison
  const gymLogs = data.vault.filter(
    (v) => v.kind === 'health' && v.areaId === 'health_fitness' && v.topic === 'Gym Session',
  );
  const gymCur = gymLogs.filter(
    (g) => g.createdDate >= bounds.startIso && g.createdDate <= bounds.endIso,
  ).length;
  const gymPrev = gymLogs.filter(
    (g) => g.createdDate >= bounds.prevStartIso && g.createdDate <= bounds.prevEndIso,
  ).length;

  // Finance comparison inside bounds
  const txInRange = (start: string, end: string) =>
    data.finance.filter(
      (f) => f.entryType === 'transaction' && f.date >= start && f.date <= end,
    );
  const curTx = txInRange(bounds.startIso, bounds.endIso);
  const prevTx = txInRange(bounds.prevStartIso, bounds.prevEndIso);
  const income = curTx
    .filter((t) => t.txType === 'income')
    .reduce((sum, t) => sum + t.amount, 0);
  const expense = curTx
    .filter((t) => t.txType === 'expense')
    .reduce((sum, t) => sum + t.amount, 0);
  const prevIncome = prevTx
    .filter((t) => t.txType === 'income')
    .reduce((sum, t) => sum + t.amount, 0);
  const prevExpense = prevTx
    .filter((t) => t.txType === 'expense')
    .reduce((sum, t) => sum + t.amount, 0);
  const net = Math.round((income - expense) * 100) / 100;
  const prevNet = Math.round((prevIncome - prevExpense) * 100) / 100;

  // Projects & goals
  const visibleProjects = data.projects.filter((p) => {
    if (p.domain === 'student' && !academicsEnabled) return false;
    if (p.domain === 'agency' && !agencyEnabled) return false;
    return true;
  });
  const measuredProgress = visibleProjects
    .map((p) => calculateProjectProgress(p, data.tasks))
    .filter((v): v is number => v !== null);
  const avgProgress =
    measuredProgress.length > 0
      ? Math.round(measuredProgress.reduce((s, v) => s + v, 0) / measuredProgress.length)
      : null;

  const stalledProjects = visibleProjects.filter((p) => {
    if (p.status === 'completed' || p.status === 'on_hold') return false;
    const hasOpenTasks = data.tasks.some((t) => t.projectId === p.id && t.status !== 'done');
    const overdue = Boolean(p.dueDate) && p.dueDate < todayIso;
    const pendingSteps = p.actionSteps.length > (p.completedActionStepIds?.length ?? 0);
    return overdue || (!hasOpenTasks && !pendingSteps);
  });

  // Follow-ups & Inbox diagnostics
  const inboxWaitingCount = data.vault.filter((v) => v.kind === 'inbox').length;
  const overdueClients = agencyEnabled
    ? data.clients.filter(
        (c) =>
          c.stage !== 'completed' &&
          Boolean(c.nextActionDate) &&
          c.nextActionDate <= todayIso,
      )
    : [];
  const overdueContacts = data.vault.filter(
    (v) =>
      v.kind === 'contact' &&
      v.status !== 'archived' &&
      Boolean(v.contactFollowUpDate) &&
      (v.contactFollowUpDate as string) <= todayIso,
  );
  const staleCutoff = addDaysIso(todayIso, -7);
  const staleTasksCount = overdueTasksList.filter((t) => t.dueDate <= staleCutoff).length;

  const triageQueue: DiagnosticItem[] = [
    ...overdueTasksList
      .slice()
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
      .map((t) => ({
        id: `task:${t.id}`,
        kind: 'task' as const,
        sourceId: t.id,
        title: t.title,
        detail: `Due ${t.dueDate} · ${t.priority.toUpperCase()}`,
        dueDate: t.dueDate,
        domain: t.domain,
        reason: 'overdue' as const,
        priority: t.priority,
      })),
    ...dueTodayTasks.map((t) => ({
      id: `today:${t.id}`,
      kind: 'task' as const,
      sourceId: t.id,
      title: t.title,
      detail: `Due today · ${t.priority.toUpperCase()}`,
      dueDate: t.dueDate,
      domain: t.domain,
      reason: 'due_today' as const,
      priority: t.priority,
    })),
    ...stalledProjects.map((p) => ({
      id: `proj:${p.id}`,
      kind: 'project' as const,
      sourceId: p.id,
      title: p.title,
      detail: `${p.quarter} · ${p.dueDate < todayIso ? `Target passed (${p.dueDate})` : 'No active next task'}`,
      dueDate: p.dueDate,
      domain: p.domain,
      reason: 'stalled_goal' as const,
    })),
    ...overdueClients.map((c) => ({
      id: `client:${c.id}`,
      kind: 'client' as const,
      sourceId: c.id,
      title: c.nextAction || `Follow up: ${c.company}`,
      detail: `${c.company} · Scheduled ${c.nextActionDate}`,
      dueDate: c.nextActionDate,
      domain: 'agency' as DomainType,
      reason: 'followup_due' as const,
    })),
    ...overdueContacts.map((v) => ({
      id: `contact:${v.id}`,
      kind: 'followup' as const,
      sourceId: v.id,
      title: `Reach out: ${v.title}`,
      detail: `${v.contactOrganization || 'Personal CRM'} · Due ${v.contactFollowUpDate}`,
      dueDate: v.contactFollowUpDate || todayIso,
      domain: 'life' as DomainType,
      reason: 'followup_due' as const,
    })),
  ];

  const shortLabels: Record<string, string> = {
    personal_dev: 'Growth',
    business_agency: 'Agency',
    studies: 'Studies',
    health_fitness: 'Health',
    finances: 'Finance',
    relationships: 'Social',
    environment: 'Space',
    knowledge: 'Vault',
  };
  const areaRadar: AreaScorePoint[] = LIFE_AREAS.flatMap((area) => {
    if (area.domain === 'student' && !academicsEnabled) return [];
    if (area.domain === 'agency' && !agencyEnabled) return [];
    const summary = calculateAreaExecutionSummary(area.id, data.projects, data.tasks);
    if (summary.completionRate === null) return [];
    return [
      {
        areaId: area.id,
        label: shortLabels[area.id] ?? area.name,
        score: summary.completionRate,
        completedUnits: summary.completedUnits,
        trackedUnits: summary.trackedUnits,
      },
    ];
  });

  return {
    bounds,
    tasks: {
      dueCount,
      completedCount,
      openCount,
      overdueCount: overdueTasksList.length,
      priorityOpenCount: activeTasks.filter(
        (t) => t.status !== 'done' && (t.priority === 'now' || t.priority === 'high'),
      ).length,
      prevDueCount,
      prevCompletedCount,
      completionRate,
      prevCompletionRate,
      rateDelta,
    },
    habits: {
      loggedSessions: curHabits.loggedSessions,
      prevLoggedSessions: prevHabits.loggedSessions,
      scheduledSessions: curHabits.scheduledSessions,
      explicitMissed: curHabits.explicitMissed,
      unknownSessions: curHabits.unknownSessions,
      adherenceRate: curHabits.adherenceRate,
      prevAdherenceRate: prevHabits.adherenceRate,
      adherenceDelta,
    },
    gym: {
      sessionsCount: gymCur,
      prevSessionsCount: gymPrev,
      delta: gymCur - gymPrev,
    },
    finance: {
      enabled: financeEnabled,
      income: Math.round(income * 100) / 100,
      expense: Math.round(expense * 100) / 100,
      net,
      prevNet,
      netDelta: Math.round((net - prevNet) * 100) / 100,
      entryCount: curTx.length,
    },
    projects: {
      totalActive: visibleProjects.filter((p) => p.status !== 'completed').length,
      completedCount: visibleProjects.filter((p) => p.status === 'completed').length,
      stalledCount: stalledProjects.length,
      avgProgress,
      stalledProjects,
    },
    diagnostics: {
      overdueCount: overdueTasksList.length,
      dueTodayCount: dueTodayTasks.length,
      inboxWaitingCount,
      staleTasksCount,
      overdueFollowupsCount: overdueClients.length + overdueContacts.length,
      triageQueue,
    },
    areaRadar,
    timeline: buildTimelineBuckets(data, bounds),
  };
}

// ============================================================================
// REVIEW REFLECTION ARCHIVE & LEGACY MIGRATION
// ============================================================================

export interface ReviewReflectionEntry {
  id: string;
  horizon: ReviewHorizon;
  periodKey: string;
  periodTitle: string;
  updatedAt: string;
  wins: string;
  lessons: string;
  bottleneck: string;
  nextFocus: string;
  savedToVaultId?: string;
}

export interface ReviewArchiveStore {
  entriesByKey: Record<string, ReviewReflectionEntry>;
}

const REVIEW_ARCHIVE_KEY = 'oryn_review_archive_v1';
const LEGACY_WEEKLY_KEY = 'kairos_weekly_reflection_v1';

export function getReviewArchiveStorageKey(scope?: string | null): string {
  return `${REVIEW_ARCHIVE_KEY}:${scope || 'local'}`;
}

export function readReviewArchive(scope?: string | null): ReviewArchiveStore {
  if (typeof window === 'undefined') return { entriesByKey: {} };
  try {
    const raw = window.localStorage.getItem(getReviewArchiveStorageKey(scope));
    if (!raw) return { entriesByKey: {} };
    const parsed = JSON.parse(raw) as Partial<ReviewArchiveStore> | null;
    const entriesByKey =
      parsed?.entriesByKey && typeof parsed.entriesByKey === 'object'
        ? parsed.entriesByKey
        : {};
    return { entriesByKey };
  } catch {
    return { entriesByKey: {} };
  }
}

export function writeReviewArchive(
  scope: string | null | undefined,
  store: ReviewArchiveStore,
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getReviewArchiveStorageKey(scope), JSON.stringify(store));
  } catch {
    // Ignore storage quota errors
  }
}

export function readLegacyWeeklyReflection(weekStartIso: string): {
  wins: string;
  bottleneck: string;
  nextFocus: string;
} | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw =
      window.localStorage.getItem(`${LEGACY_WEEKLY_KEY}:${weekStartIso}`) ??
      window.localStorage.getItem(LEGACY_WEEKLY_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      wins?: string;
      bottleneck?: string;
      nextWeekFocus?: string;
    } | null;
    if (!parsed) return null;
    if (!parsed.wins && !parsed.bottleneck && !parsed.nextWeekFocus) return null;
    return {
      wins: parsed.wins ?? '',
      bottleneck: parsed.bottleneck ?? '',
      nextFocus: parsed.nextWeekFocus ?? '',
    };
  } catch {
    return null;
  }
}

export function upsertReviewEntry(
  store: ReviewArchiveStore,
  input: Omit<ReviewReflectionEntry, 'id' | 'updatedAt'> & { id?: string; updatedAt?: string },
): ReviewArchiveStore {
  const existing = store.entriesByKey[input.periodKey];
  const entry: ReviewReflectionEntry = {
    id: existing?.id ?? input.id ?? makeSafeId('rev'),
    horizon: input.horizon,
    periodKey: input.periodKey,
    periodTitle: input.periodTitle,
    updatedAt: input.updatedAt ?? new Date().toISOString(),
    wins: input.wins,
    lessons: input.lessons,
    bottleneck: input.bottleneck,
    nextFocus: input.nextFocus,
    savedToVaultId: input.savedToVaultId ?? existing?.savedToVaultId,
  };
  return {
    entriesByKey: {
      ...store.entriesByKey,
      [input.periodKey]: entry,
    },
  };
}

export function listArchivedReviews(store: ReviewArchiveStore): ReviewReflectionEntry[] {
  return Object.values(store.entriesByKey)
    .filter((entry) =>
      Boolean(
        entry.wins.trim() ||
          entry.lessons.trim() ||
          entry.bottleneck.trim() ||
          entry.nextFocus.trim(),
      ),
    )
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function formatReviewForVault(
  entry: Pick<ReviewReflectionEntry, 'horizon' | 'periodTitle' | 'wins' | 'lessons' | 'bottleneck' | 'nextFocus'>,
  metrics: HorizonMetrics,
  currencyCode: CurrencyCode,
): string {
  const lines = [
    `${getHorizonMeta(entry.horizon).label} Review — ${entry.periodTitle}`,
    `Period: ${metrics.bounds.startIso} to ${metrics.bounds.endIso}`,
    '',
    'Recorded Metrics:',
    `- Tasks completed: ${metrics.tasks.completedCount}/${metrics.tasks.dueCount}${metrics.tasks.completionRate !== null ? ` (${metrics.tasks.completionRate}%)` : ''}`,
    `- Habit check-ins logged: ${metrics.habits.loggedSessions}${metrics.habits.adherenceRate !== null ? ` (${metrics.habits.adherenceRate}% scheduled adherence)` : ''}`,
    `- Gym sessions recorded: ${metrics.gym.sessionsCount}`,
    ...(metrics.finance.enabled
      ? [
          `- Recorded cashflow net: ${formatCurrency(metrics.finance.net, currencyCode, { signed: true })} (In ${formatCurrency(metrics.finance.income, currencyCode)} / Out ${formatCurrency(metrics.finance.expense, currencyCode)})`,
        ]
      : []),
    `- Carry-over overdue tasks: ${metrics.diagnostics.overdueCount}`,
    '',
    'Reflection:',
    `Wins: ${entry.wins.trim() || '—'}`,
    `Lessons: ${entry.lessons.trim() || '—'}`,
    `Obstacles: ${entry.bottleneck.trim() || '—'}`,
    `Next Commitments: ${entry.nextFocus.trim() || '—'}`,
  ];
  return lines.join('\n');
}
