import {
  AgencyClient,
  CurrencyCode,
  DomainType,
  FinanceEntry,
  GpaScale,
  HabitItem,
  OptionalModuleId,
  ProjectOrGoal,
  ReviewRecord,
  SmartCaptureDefaults,
  StudentCourse,
  TaskItem,
  TaskPriority,
  VaultEntry,
  VaultKind,
  WorkspaceData,
  WorkspaceView,
} from '../types/os';

export const OPTIONAL_MODULE_IDS: OptionalModuleId[] = ['academics', 'agency', 'finance'];
export const DEFAULT_ENABLED_MODULES: OptionalModuleId[] = ['academics', 'agency', 'finance'];

export function normalizeEnabledModules(raw?: unknown): OptionalModuleId[] {
  if (!Array.isArray(raw)) return [...DEFAULT_ENABLED_MODULES];
  const valid = new Set<OptionalModuleId>();
  for (const item of raw) {
    if (item === 'academics' || item === 'agency' || item === 'finance') {
      valid.add(item);
    }
  }
  return OPTIONAL_MODULE_IDS.filter((id) => valid.has(id));
}

export function isModuleEnabled(
  enabledModules: OptionalModuleId[] | undefined,
  moduleId: OptionalModuleId,
): boolean {
  if (!enabledModules) return true;
  return enabledModules.includes(moduleId);
}

export interface CurrencyMeta {
  code: CurrencyCode;
  symbol: string;
  name: string;
  rateFromUsd: number;
}

export const SUPPORTED_CURRENCIES: CurrencyMeta[] = [
  { code: 'USD', symbol: '$', name: 'US Dollar', rateFromUsd: 1 },
  { code: 'NGN', symbol: '₦', name: 'Nigerian Naira', rateFromUsd: 1550 },
  { code: 'GBP', symbol: '£', name: 'British Pound', rateFromUsd: 0.79 },
  { code: 'EUR', symbol: '€', name: 'Euro', rateFromUsd: 0.92 },
  { code: 'CAD', symbol: 'C$', name: 'Canadian Dollar', rateFromUsd: 1.38 },
  { code: 'GHS', symbol: '₵', name: 'Ghanaian Cedi', rateFromUsd: 15.5 },
  { code: 'KES', symbol: 'KSh ', name: 'Kenyan Shilling', rateFromUsd: 129 },
  { code: 'ZAR', symbol: 'R', name: 'South African Rand', rateFromUsd: 18.1 },
  { code: 'INR', symbol: '₹', name: 'Indian Rupee', rateFromUsd: 84.5 },
  { code: 'JPY', symbol: '¥', name: 'Japanese Yen', rateFromUsd: 151 },
];

export function getCurrencyMeta(code?: CurrencyCode): CurrencyMeta {
  return SUPPORTED_CURRENCIES.find((c) => c.code === code) ?? SUPPORTED_CURRENCIES[0];
}

export function formatCurrency(
  amount: number,
  code: CurrencyCode = 'USD',
  options?: { compact?: boolean; signed?: boolean },
): string {
  const meta = getCurrencyMeta(code);
  const safeVal = Number.isFinite(amount) ? amount : 0;
  const abs = Math.abs(safeVal);
  const prefix =
    safeVal < 0 ? '-' : options?.signed && safeVal > 0 ? '+' : '';

  if (options?.compact) {
    if (abs >= 1_000_000) {
      return `${prefix}${meta.symbol}${(abs / 1_000_000).toFixed(1)}M`;
    }
    if (abs >= 1_000) {
      return `${prefix}${meta.symbol}${(abs / 1_000).toFixed(1)}k`;
    }
  }

  return `${prefix}${meta.symbol}${Math.round(abs).toLocaleString('en-US')}`;
}

export function convertCurrencyAmount(
  amount: number,
  from: CurrencyCode = 'USD',
  to: CurrencyCode = 'USD',
): number {
  if (from === to || !Number.isFinite(amount)) return amount;
  const fromRate = getCurrencyMeta(from).rateFromUsd;
  const toRate = getCurrencyMeta(to).rateFromUsd;
  return Math.round((amount / fromRate) * toRate);
}

export const SCHEMA_LIMITS = {
  titleMax: 180,
  taskTitleMax: 200,
  habitTitleMax: 140,
  bodyMax: 4000,
  shortMax: 64,
  mediumMax: 128,
  urlMax: 500,
  completedDatesMax: 62,
  actionStepsMax: 15,
  weeklyResetMax: 20,
} as const;

export function sanitizeText(value: string, maxLength: number): string {
  return value.replace(/\s+/g, ' ').trim().slice(0, maxLength);
}

export function sanitizeMultilineText(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function makeSafeId(prefix: string): string {
  const randomPart = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${randomPart}`;
}

export function toLocalIsoDate(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDaysIso(baseIso: string, offsetDays: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + offsetDays);
  return toLocalIsoDate(dt);
}

export function getMonthDaysIso(year: number, monthIndexZeroBased: number): string[] {
  const daysInMonth = new Date(year, monthIndexZeroBased + 1, 0).getDate();
  const list: string[] = [];
  for (let day = 1; day <= daysInMonth; day += 1) {
    const mm = String(monthIndexZeroBased + 1).padStart(2, '0');
    const dd = String(day).padStart(2, '0');
    list.push(`${year}-${mm}-${dd}`);
  }
  return list;
}

export function getWeekDaysIso(
  anchorIso: string,
  weekStartsOn: 'mon' | 'sun' = 'mon',
): { iso: string; label: string; dayNum: string }[] {
  const [y, m, d] = anchorIso.split('-').map(Number);
  const anchor = new Date(y, (m || 1) - 1, d || 1);
  const dayOfWeek = anchor.getDay(); // 0=Sun..6=Sat
  const startOffset = weekStartsOn === 'sun' ? -dayOfWeek : dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const labels =
    weekStartsOn === 'sun'
      ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
      : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  return labels.map((label, idx) => {
    const dt = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() + startOffset + idx);
    return {
      iso: toLocalIsoDate(dt),
      label,
      dayNum: String(dt.getDate()),
    };
  });
}

export interface DailyProgressSummary {
  tasksTotalToday: number;
  tasksCompletedToday: number;
  habitsTotal: number;
  habitsCompletedToday: number;
  overallPercent: number;
}

export function calculateDailyProgress(
  tasks: TaskItem[],
  habits: HabitItem[],
  todayIso: string,
): DailyProgressSummary {
  const todayTasks = tasks.filter((t) => t.dueDate === todayIso || (t.status !== 'done' && t.priority === 'now'));
  const tasksTotalToday = todayTasks.length;
  const tasksCompletedToday = todayTasks.filter((t) => t.status === 'done').length;

  const goodHabits = habits.filter((h) => h.polarity === 'good');
  const habitsTotal = goodHabits.length;
  const habitsCompletedToday = goodHabits.filter((h) => h.completedDates.includes(todayIso)).length;

  const totalItems = tasksTotalToday + habitsTotal;
  const completedItems = tasksCompletedToday + habitsCompletedToday;
  const overallPercent = totalItems === 0 ? 0 : Math.round((completedItems / totalItems) * 100);

  return {
    tasksTotalToday,
    tasksCompletedToday,
    habitsTotal,
    habitsCompletedToday,
    overallPercent,
  };
}

export interface HabitCategoryMetric {
  category: string;
  completed: number;
  target: number;
  percent: number;
}

export interface HabitStatsSummary {
  totalCheckoffs: number;
  overallPercent: number;
  dailyCounts: { iso: string; day: number; count: number; percent: number }[];
  byCategory: HabitCategoryMetric[];
  bestStreak: number;
}

export function computeHabitStreak(completedDates: string[], anchorIso: string): number {
  const dateSet = new Set(completedDates);
  let streak = 0;
  let cursor = anchorIso;
  if (!dateSet.has(cursor)) {
    const yesterday = addDaysIso(anchorIso, -1);
    if (!dateSet.has(yesterday)) return 0;
    cursor = yesterday;
  }
  while (dateSet.has(cursor) && streak < 365) {
    streak += 1;
    cursor = addDaysIso(cursor, -1);
  }
  return streak;
}

export function calculateHabitStats(
  habits: HabitItem[],
  monthDays: string[],
  anchorIso: string,
): HabitStatsSummary {
  const goodHabits = habits.filter((h) => h.polarity === 'good');
  const monthSet = new Set(monthDays);
  const elapsedDays = monthDays.filter((d) => d <= anchorIso);
  const activeDayCount = Math.max(1, elapsedDays.length);

  let totalCheckoffs = 0;
  let bestStreak = 0;

  for (const h of goodHabits) {
    const inMonth = h.completedDates.filter((d) => monthSet.has(d)).length;
    totalCheckoffs += inMonth;
    const streak = computeHabitStreak(h.completedDates, anchorIso);
    if (streak > bestStreak) bestStreak = streak;
  }

  const maxPossible = goodHabits.length * activeDayCount;
  const overallPercent = maxPossible === 0 ? 0 : Math.min(100, Math.round((totalCheckoffs / maxPossible) * 100));

  const dailyCounts = monthDays.map((iso, index) => {
    const count = goodHabits.filter((h) => h.completedDates.includes(iso)).length;
    const percent = goodHabits.length === 0 ? 0 : Math.round((count / goodHabits.length) * 100);
    return { iso, day: index + 1, count, percent };
  });

  const categoryMap = new Map<string, { completed: number; target: number }>();
  for (const h of goodHabits) {
    const prev = categoryMap.get(h.category) ?? { completed: 0, target: 0 };
    const inMonth = h.completedDates.filter((d) => monthSet.has(d)).length;
    categoryMap.set(h.category, {
      completed: prev.completed + inMonth,
      target: prev.target + Math.min(h.targetDaysPerMonth, activeDayCount),
    });
  }

  const byCategory: HabitCategoryMetric[] = Array.from(categoryMap.entries()).map(([category, vals]) => ({
    category,
    completed: vals.completed,
    target: Math.max(1, vals.target),
    percent: Math.min(100, Math.round((vals.completed / Math.max(1, vals.target)) * 100)),
  }));

  return {
    totalCheckoffs,
    overallPercent,
    dailyCounts,
    byCategory,
    bestStreak,
  };
}

export interface GpaSummary {
  gpa: number;
  totalCredits: number;
  standingLabel: string;
}

export function calculateGPA(courses: StudentCourse[], scale: GpaScale): GpaSummary {
  if (courses.length === 0) {
    return { gpa: 0, totalCredits: 0, standingLabel: 'No courses added' };
  }
  let weightedSum = 0;
  let totalCredits = 0;
  for (const course of courses) {
    const credits = Math.max(0, course.credits);
    weightedSum += course.gradePoints * credits;
    totalCredits += credits;
  }
  if (totalCredits === 0) {
    return { gpa: 0, totalCredits: 0, standingLabel: 'No credits' };
  }
  const gpa = Number((weightedSum / totalCredits).toFixed(2));
  let standingLabel = 'Good Standing';
  if (scale === '4.0') {
    if (gpa >= 3.7) standingLabel = "Dean's List Honors";
    else if (gpa >= 3.3) standingLabel = 'High Merit';
    else if (gpa < 2.0) standingLabel = 'Academic Focus Needed';
  } else {
    // 5.0_ph where 1.00 is highest, 3.00 passing
    if (gpa <= 1.45) standingLabel = 'Summa / University Scholar';
    else if (gpa <= 1.75) standingLabel = "Dean's List Honors";
    else if (gpa > 3.0) standingLabel = 'Academic Focus Needed';
  }
  return { gpa, totalCredits, standingLabel };
}

export interface FinanceSummary {
  totalBalance: number;
  monthlyIncome: number;
  monthlyExpense: number;
  monthlyNet: number;
  monthlySubscriptions: number;
  expenseByCategory: { category: string; amount: number; percent: number }[];
  incomeByCategory: { category: string; amount: number; percent: number }[];
}

export function calculateFinanceSummary(entries: FinanceEntry[], monthPrefix: string): FinanceSummary {
  const accounts = entries.filter((e) => e.entryType === 'account');
  const transactions = entries.filter((e) => e.entryType === 'transaction');
  const subscriptions = entries.filter((e) => e.entryType === 'subscription');

  const startingAccountsBalance = accounts.reduce((acc, item) => acc + item.amount, 0);

  let monthlyIncome = 0;
  let monthlyExpense = 0;
  let allTimeDelta = 0;

  const expCat = new Map<string, number>();
  const incCat = new Map<string, number>();

  for (const tx of transactions) {
    if (tx.txType === 'income') {
      allTimeDelta += tx.amount;
      if (tx.date.startsWith(monthPrefix)) {
        monthlyIncome += tx.amount;
        incCat.set(tx.category, (incCat.get(tx.category) ?? 0) + tx.amount);
      }
    } else if (tx.txType === 'expense') {
      allTimeDelta -= tx.amount;
      if (tx.date.startsWith(monthPrefix)) {
        monthlyExpense += tx.amount;
        expCat.set(tx.category, (expCat.get(tx.category) ?? 0) + tx.amount);
      }
    }
  }

  const monthlySubscriptions = subscriptions.reduce((sum, sub) => {
    const monthlyEquivalent = sub.cadence === 'yearly' ? sub.amount / 12 : sub.amount;
    return sum + monthlyEquivalent;
  }, 0);

  const buildBreakdown = (map: Map<string, number>, total: number) =>
    Array.from(map.entries())
      .map(([category, amount]) => ({
        category,
        amount: Math.round(amount * 100) / 100,
        percent: total <= 0 ? 0 : Math.round((amount / total) * 100),
      }))
      .sort((a, b) => b.amount - a.amount);

  return {
    totalBalance: Math.round((startingAccountsBalance + allTimeDelta) * 100) / 100,
    monthlyIncome: Math.round(monthlyIncome * 100) / 100,
    monthlyExpense: Math.round(monthlyExpense * 100) / 100,
    monthlyNet: Math.round((monthlyIncome - monthlyExpense) * 100) / 100,
    monthlySubscriptions: Math.round(monthlySubscriptions * 100) / 100,
    expenseByCategory: buildBreakdown(expCat, monthlyExpense),
    incomeByCategory: buildBreakdown(incCat, monthlyIncome),
  };
}

export function getProjectActionStepIds(project: ProjectOrGoal): string[] {
  return project.actionSteps.map((_, index) => project.actionStepIds?.[index] ?? `${project.id}-step-${index + 1}`);
}

/** Returns null when there is no measurable work; never invents a progress percentage. */
export function calculateProjectProgress(project: ProjectOrGoal, tasks: TaskItem[]): number | null {
  if (project.status === 'completed') return 100;
  const linked = tasks.filter((task) => task.projectId === project.id);
  const stepIds = getProjectActionStepIds(project);
  const measurableUnits = linked.length + stepIds.length;
  if (measurableUnits === 0) return null;
  const doneTasks = linked.filter((task) => task.status === 'done').length;
  const doneSteps = stepIds.filter((id) => project.completedActionStepIds?.includes(id)).length;
  return Math.round(((doneTasks + doneSteps) / measurableUnits) * 100);
}

export interface AgencyMetricsSummary {
  activeRetainers: number;
  monthlyRecurringRevenue: number;
  pipelineValue: number;
  leadsCount: number;
}

export function calculateAgencyMetrics(clients: AgencyClient[]): AgencyMetricsSummary {
  const active = clients.filter((c) => c.stage === 'active');
  const pipeline = clients.filter((c) => c.stage === 'lead' || c.stage === 'discovery' || c.stage === 'proposal');
  return {
    activeRetainers: active.length,
    monthlyRecurringRevenue: active.reduce((sum, c) => sum + c.monthlyValue, 0),
    pipelineValue: pipeline.reduce((sum, c) => sum + c.monthlyValue, 0),
    leadsCount: pipeline.length,
  };
}

export interface AreaExecutionSummary {
  goals: number;
  projects: number;
  openTasks: number;
  totalTasks: number;
  completedTasks: number;
  trackedUnits: number;
  completedUnits: number;
  completionRate: number | null;
}

/** Measures recorded execution only; areas without recorded work remain unscored. */
export function calculateAreaExecutionSummary(
  areaId: string,
  projects: ProjectOrGoal[],
  tasks: TaskItem[],
): AreaExecutionSummary {
  const areaProjects = projects.filter((project) => project.areaId === areaId);
  const goals = areaProjects.filter((project) => project.kind === 'goal' || project.kind === 'milestone').length;
  const projectCount = areaProjects.filter((project) => project.kind === 'project').length;
  const areaTasks = tasks.filter((task) => task.areaId === areaId);
  const projectIds = new Set(areaProjects.map((project) => project.id));
  const standaloneTasks = areaTasks.filter((task) => !task.projectId || !projectIds.has(task.projectId));
  let trackedUnits = standaloneTasks.length;
  let completedUnits = standaloneTasks.filter((task) => task.status === 'done').length;

  for (const project of areaProjects) {
    const linkedTasks = areaTasks.filter((task) => task.projectId === project.id);
    const stepIds = getProjectActionStepIds(project);
    const units = linkedTasks.length + stepIds.length;
    if (units === 0 && project.status === 'completed') {
      trackedUnits += 1;
      completedUnits += 1;
      continue;
    }
    trackedUnits += units;
    completedUnits += project.status === 'completed'
      ? units
      : linkedTasks.filter((task) => task.status === 'done').length +
        stepIds.filter((id) => project.completedActionStepIds?.includes(id)).length;
  }

  return {
    goals,
    projects: projectCount,
    openTasks: areaTasks.filter((task) => task.status !== 'done').length,
    totalTasks: areaTasks.length,
    completedTasks: areaTasks.filter((task) => task.status === 'done').length,
    trackedUnits,
    completedUnits,
    completionRate: trackedUnits > 0 ? Math.round((completedUnits / trackedUnits) * 100) : null,
  };
}

export function calculateAreaSummary(
  areaId: string,
  projects: ProjectOrGoal[],
  tasks: TaskItem[],
): { goals: number; projects: number; openTasks: number } {
  const areaProjects = projects.filter((p) => p.areaId === areaId);
  const goals = areaProjects.filter((p) => p.kind === 'goal' || p.kind === 'milestone').length;
  const projCount = areaProjects.filter((p) => p.kind === 'project').length;
  const openTasks = tasks.filter((t) => t.areaId === areaId && t.status !== 'done').length;
  return { goals, projects: projCount, openTasks };
}

export function rescheduleTaskInList(
  tasks: TaskItem[],
  taskId: string,
  nextDueDate: string,
): { nextTasks: TaskItem[]; updatedTask?: TaskItem; previousDueDate?: string } {
  let updatedTask: TaskItem | undefined;
  let previousDueDate: string | undefined;
  const cleanDate = sanitizeText(nextDueDate, 32);
  if (!cleanDate) return { nextTasks: tasks };

  const nextTasks = tasks.map((t) => {
    if (t.id !== taskId) return t;
    if (t.dueDate === cleanDate) return t;
    previousDueDate = t.dueDate;
    updatedTask = { ...t, dueDate: cleanDate };
    return updatedTask;
  });
  return { nextTasks, updatedTask, previousDueDate };
}

export function createBlankWorkspaceData(options?: {
  displayName?: string;
  theme?: 'dark' | 'light';
  currencyCode?: CurrencyCode;
  gpaScale?: GpaScale;
  enabledModules?: OptionalModuleId[];
}): WorkspaceData {
  return {
    displayName: sanitizeText(options?.displayName || 'Workspace Owner', 120) || 'Workspace Owner',
    theme: options?.theme ?? 'dark',
    currencyCode: options?.currencyCode ?? 'USD',
    gpaScale: options?.gpaScale ?? '4.0',
    studyStreak: 0,
    weeklyResetDoneIds: [],
    enabledModules: normalizeEnabledModules(options?.enabledModules),
    tasks: [],
    habits: [],
    projects: [],
    courses: [],
    clients: [],
    finance: [],
    vault: [],
    reviews: [],
  };
}

export function validateImportedWorkspace(raw: unknown): WorkspaceData | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Record<string, unknown>;
  if (
    !Array.isArray(candidate.tasks) ||
    !Array.isArray(candidate.habits) ||
    !Array.isArray(candidate.projects) ||
    !Array.isArray(candidate.courses) ||
    !Array.isArray(candidate.clients) ||
    !Array.isArray(candidate.finance) ||
    !Array.isArray(candidate.vault)
  ) {
    return null;
  }

  const validCurrency = SUPPORTED_CURRENCIES.some((c) => c.code === candidate.currencyCode)
    ? (candidate.currencyCode as CurrencyCode)
    : 'USD';

  return {
    displayName:
      typeof candidate.displayName === 'string' && candidate.displayName.trim()
        ? sanitizeText(candidate.displayName, 120)
        : 'Workspace Owner',
    theme: candidate.theme === 'light' ? 'light' : 'dark',
    currencyCode: validCurrency,
    gpaScale: candidate.gpaScale === '5.0_ph' ? '5.0_ph' : '4.0',
    studyStreak: clampNumber(Number(candidate.studyStreak ?? 0), 0, 5000),
    weeklyResetDoneIds: Array.isArray(candidate.weeklyResetDoneIds)
      ? candidate.weeklyResetDoneIds
          .filter((id): id is string => typeof id === 'string')
          .slice(0, SCHEMA_LIMITS.weeklyResetMax)
      : [],
    enabledModules: normalizeEnabledModules(candidate.enabledModules),
    tasks: candidate.tasks as TaskItem[],
    habits: candidate.habits as HabitItem[],
    projects: candidate.projects as ProjectOrGoal[],
    courses: candidate.courses as StudentCourse[],
    clients: candidate.clients as AgencyClient[],
    finance: candidate.finance as FinanceEntry[],
    vault: candidate.vault as VaultEntry[],
    ...(Array.isArray(candidate.reviews) ? { reviews: candidate.reviews as ReviewRecord[] } : {}),
  };
}

// ============================================================================
// SURGICAL TELEMETRY INSTRUMENTS — PURE TESTABLE GEOMETRY & STATE LOGIC
// ============================================================================

export type ConstellationDomain = 'life' | 'student' | 'agency';

export interface ConstellationAnchor {
  domain: ConstellationDomain;
  label: string;
  x: number;
  y: number;
  openTasks: number;
  projectCount: number;
  goalCount: number;
}

export interface ConstellationNode {
  id: string;
  title: string;
  kind: 'goal' | 'project' | 'task';
  domain: ConstellationDomain;
  x: number;
  y: number;
  radius: number;
  done: boolean;
  meta: string;
}

export interface ConstellationEdge {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  domain: ConstellationDomain;
}

export interface ConstellationGraph {
  width: number;
  height: number;
  anchors: ConstellationAnchor[];
  nodes: ConstellationNode[];
  edges: ConstellationEdge[];
}

function deterministicHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function buildConstellationGraph(
  projects: ProjectOrGoal[],
  tasks: TaskItem[],
  enabledModules?: OptionalModuleId[],
): ConstellationGraph {
  // A wider graph coordinate space prevents nodes from bunching together
  // when the constellation is displayed inside a dashboard panel.
  const width = 520;
  const height = 320;

  const anchorCoords: Record<ConstellationDomain, { label: string; x: number; y: number }> = {
    life: { label: 'PERSONAL', x: 104, y: 218 },
    student: { label: 'ACADEMICS', x: 260, y: 76 },
    agency: { label: 'AGENCY', x: 416, y: 218 },
  };

  const activeDomains: ConstellationDomain[] = (['life', 'student', 'agency'] as ConstellationDomain[]).filter(
    (domain) => {
      if (domain === 'student') return isModuleEnabled(enabledModules, 'academics');
      if (domain === 'agency') return isModuleEnabled(enabledModules, 'agency');
      return true;
    },
  );

  const anchors: ConstellationAnchor[] = activeDomains.map((domain) => {
    const domProjects = projects.filter((p) => p.domain === domain);
    const openTasks = tasks.filter((t) => t.domain === domain && t.status !== 'done').length;
    return {
      domain,
      label: anchorCoords[domain].label,
      x: anchorCoords[domain].x,
      y: anchorCoords[domain].y,
      openTasks,
      projectCount: domProjects.filter((p) => p.kind === 'project').length,
      goalCount: domProjects.filter((p) => p.kind === 'goal' || p.kind === 'milestone').length,
    };
  });

  const nodes: ConstellationNode[] = [];
  const edges: ConstellationEdge[] = [];
  const projectPositions = new Map<string, { x: number; y: number }>();

  // Plot Projects and Goals around their domain anchor
  activeDomains.forEach((domain) => {
    const anchor = anchorCoords[domain];
    const domItems = projects.filter((p) => p.domain === domain).slice(0, 10);
    domItems.forEach((proj, idx) => {
      const isGoal = proj.kind === 'goal' || proj.kind === 'milestone';
      const baseAngle = domain === 'student' ? Math.PI * 0.5 : domain === 'life' ? Math.PI * 1.15 : -Math.PI * 0.15;
      const spread = ((idx - (domItems.length - 1) / 2) * 0.62) + ((deterministicHash(proj.id) % 100) / 500 - 0.1);
      const angle = baseAngle + spread;
      const dist = isGoal ? 48 + (idx % 2) * 12 : 64 + (idx % 3) * 10;
      const x = clampNumber(Math.round(anchor.x + Math.cos(angle) * dist), 24, width - 24);
      const y = clampNumber(Math.round(anchor.y + Math.sin(angle) * dist), 28, height - 28);

      projectPositions.set(proj.id, { x, y });
      nodes.push({
        id: proj.id,
        title: proj.title,
        kind: isGoal ? 'goal' : 'project',
        domain,
        x,
        y,
        radius: isGoal ? 4 : 2.5,
        done: proj.status === 'completed',
        meta: `${proj.quarter} · ${isGoal ? 'Goal' : 'Project'}`,
      });
      edges.push({
        id: `edge-${domain}-${proj.id}`,
        x1: anchor.x,
        y1: anchor.y,
        x2: x,
        y2: y,
        domain,
      });
    });
  });

  // Plot Tasks linked to projects or directly orbiting domain anchors
  activeDomains.forEach((domain) => {
    const anchor = anchorCoords[domain];
    const domTasks = tasks.filter((t) => t.domain === domain).slice(0, 14);
    domTasks.forEach((task, idx) => {
      const parentPos = task.projectId ? projectPositions.get(task.projectId) : undefined;
      const origin = parentPos ?? anchor;
      const h = deterministicHash(task.id);
      const angle = ((idx * 137.5 + (h % 60)) * Math.PI) / 180;
      const dist = parentPos ? 22 + (idx % 3) * 7 : 34 + (idx % 4) * 10;
      const x = clampNumber(Math.round(origin.x + Math.cos(angle) * dist), 20, width - 20);
      const y = clampNumber(Math.round(origin.y + Math.sin(angle) * dist), 24, height - 24);

      nodes.push({
        id: task.id,
        title: task.title,
        kind: 'task',
        domain,
        x,
        y,
        radius: 1.5,
        done: task.status === 'done',
        meta: `${task.dueDate} · ${task.status === 'done' ? 'Done' : 'Open'}`,
      });
      edges.push({
        id: `edge-task-${task.id}`,
        x1: origin.x,
        y1: origin.y,
        x2: x,
        y2: y,
        domain,
      });
    });
  });

  // Connect active domain anchors faintly
  for (let i = 0; i < activeDomains.length; i += 1) {
    for (let j = i + 1; j < activeDomains.length; j += 1) {
      const a = activeDomains[i];
      const b = activeDomains[j];
      edges.push({
        id: `triad-${a}-${b}`,
        x1: anchorCoords[a].x,
        y1: anchorCoords[a].y,
        x2: anchorCoords[b].x,
        y2: anchorCoords[b].y,
        domain: a,
      });
    }
  }

  return { width, height, anchors, nodes, edges };
}

export const SOLAR_MIN_HOUR = 6;
export const SOLAR_MAX_HOUR = 24;

/** Maps hour [6..24] to SVG upper-semicircle angle [180..0] degrees. */
export function solarTimeToAngle(hourFloat: number): number {
  const clamped = clampNumber(hourFloat, SOLAR_MIN_HOUR, SOLAR_MAX_HOUR);
  const ratio = (clamped - SOLAR_MIN_HOUR) / (SOLAR_MAX_HOUR - SOLAR_MIN_HOUR);
  return 180 - ratio * 180;
}

/** Maps upper-semicircle angle [180..0] degrees back to decimal hour [6..24]. */
export function solarAngleToTime(angleDeg: number): number {
  const clampedAngle = clampNumber(angleDeg, 0, 180);
  const ratio = (180 - clampedAngle) / 180;
  const rawHour = SOLAR_MIN_HOUR + ratio * (SOLAR_MAX_HOUR - SOLAR_MIN_HOUR);
  return Math.round(rawHour * 4) / 4; // snap to 15-minute telemetry ticks
}

export function formatDecimalTime(
  hourFloat: number,
  timeFormat: '12h' | '24h' = '24h',
): string {
  const clamped = clampNumber(hourFloat, SOLAR_MIN_HOUR, SOLAR_MAX_HOUR);
  if (timeFormat === '12h') {
    if (clamped >= 24) return '12:00 AM';
    const rawHrs = Math.floor(clamped);
    const mins = Math.round((clamped - rawHrs) * 60);
    const normalizedHrs = mins === 60 ? (rawHrs + 1) % 24 : rawHrs;
    const normalizedMins = mins === 60 ? 0 : mins;
    const period = normalizedHrs >= 12 ? 'PM' : 'AM';
    const displayHr = normalizedHrs % 12 === 0 ? 12 : normalizedHrs % 12;
    return `${displayHr}:${String(normalizedMins).padStart(2, '0')} ${period}`;
  }
  if (clamped >= 24) return '24:00';
  const hrs = Math.floor(clamped);
  const mins = Math.round((clamped - hrs) * 60);
  return `${String(hrs).padStart(2, '0')}:${String(mins === 60 ? 0 : mins).padStart(2, '0')}`;
}

export interface SolarWindowInfo {
  timeLabel: string;
  windowLabel: string;
  preferredDomain: ConstellationDomain;
  preferredPriority: TaskItem['priority'];
}

export function getSolarWindowInfo(
  hourFloat: number,
  timeFormat: '12h' | '24h' = '24h',
): SolarWindowInfo {
  const clamped = clampNumber(hourFloat, SOLAR_MIN_HOUR, SOLAR_MAX_HOUR);
  const timeLabel = formatDecimalTime(clamped, timeFormat);
  if (clamped < 9) {
    return {
      timeLabel,
      windowLabel: 'DAWN PREP & RITUAL',
      preferredDomain: 'life',
      preferredPriority: 'quick',
    };
  }
  if (clamped < 12.5) {
    return {
      timeLabel,
      windowLabel: 'MORNING DEEP WORK',
      preferredDomain: 'agency',
      preferredPriority: 'now',
    };
  }
  if (clamped < 15.5) {
    return {
      timeLabel,
      windowLabel: 'MIDDAY EXECUTION',
      preferredDomain: 'student',
      preferredPriority: 'high',
    };
  }
  if (clamped < 19) {
    return {
      timeLabel,
      windowLabel: 'AFTERNOON SPRINT',
      preferredDomain: 'agency',
      preferredPriority: 'now',
    };
  }
  if (clamped < 22) {
    return {
      timeLabel,
      windowLabel: 'EVENING REVIEW & STUDY',
      preferredDomain: 'student',
      preferredPriority: 'normal',
    };
  }
  return {
    timeLabel,
    windowLabel: 'NIGHT SHUTDOWN',
    preferredDomain: 'life',
    preferredPriority: 'quick',
  };
}

export interface HabitWeeklyInsight {
  scheduled: number;
  classified: number;
  completed: number;
  missed: number;
  completionRate: number | null;
  byDay: { day: string; scheduled: number; completed: number; missed: number; unknown: number }[];
}

/**
 * Summarizes only scheduled sessions inside the habit's explicit tracking window.
 * Unknown dates are not treated as misses; legacy habits without schedule metadata
 * are excluded until the owner configures a schedule and start date.
 */
export function calculateHabitWeeklyInsight(
  habits: HabitItem[],
  weekDays: string[],
  anchorIso: string,
): HabitWeeklyInsight {
  const labels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const byDay = labels.map((day) => ({ day, scheduled: 0, completed: 0, missed: 0, unknown: 0 }));
  let scheduled = 0;
  let classified = 0;
  let completed = 0;
  let missed = 0;

  for (const habit of habits) {
    if (habit.polarity !== 'good' || !habit.scheduleDays?.length || !habit.trackingStartDate) continue;
    const done = new Set(habit.completedDates);
    const missedSet = new Set(habit.missedDates ?? []);
    for (const iso of weekDays) {
      if (iso > anchorIso || iso < habit.trackingStartDate) continue;
      const weekday = new Date(iso + 'T12:00:00').getDay();
      if (!habit.scheduleDays.includes(weekday)) continue;
      scheduled += 1;
      byDay[weekday].scheduled += 1;
      if (done.has(iso)) {
        completed += 1;
        classified += 1;
        byDay[weekday].completed += 1;
      } else if (missedSet.has(iso)) {
        missed += 1;
        classified += 1;
        byDay[weekday].missed += 1;
      } else {
        byDay[weekday].unknown += 1;
      }
    }
  }

  return {
    scheduled,
    classified,
    completed,
    missed,
    completionRate: classified === 0 ? null : Math.round((completed / classified) * 100),
    byDay,
  };
}

export interface HabitBehaviorRecord {
  habitId: string;
  title: string;
  category: string;
  completed: number;
  missed: number;
  unknown: number;
  classified: number;
  completionRate: number | null;
  recentRate: number | null;
  previousRate: number | null;
  trendDelta: number | null;
}

export interface HabitBehaviorInsights {
  records: HabitBehaviorRecord[];
  mostConsistent: HabitBehaviorRecord | null;
  needsAttention: HabitBehaviorRecord | null;
  improving: HabitBehaviorRecord | null;
  declining: HabitBehaviorRecord | null;
  sampleDays: number;
}

/**
 * Compares each scheduled build habit over a rolling window. Only explicit
 * completed/missed outcomes count; unknown sessions are reported separately.
 * Trend comparisons require at least two classified sessions in each half.
 */
export function calculateHabitBehaviorInsights(
  habits: HabitItem[],
  anchorIso: string,
  sampleDays = 28,
): HabitBehaviorInsights {
  const safeDays = Math.max(2, Math.min(180, Math.floor(sampleDays)));
  const midpoint = Math.floor(safeDays / 2);
  const records: HabitBehaviorRecord[] = [];

  for (const habit of habits) {
    if (habit.polarity !== 'good' || !habit.scheduleDays?.length || !habit.trackingStartDate) continue;
    const completedDates = new Set(habit.completedDates ?? []);
    const missedDates = new Set(habit.missedDates ?? []);
    let completed = 0;
    let missed = 0;
    let unknown = 0;
    let recentCompleted = 0;
    let recentMissed = 0;
    let previousCompleted = 0;
    let previousMissed = 0;

    for (let offset = safeDays - 1; offset >= 0; offset -= 1) {
      const date = addDaysIso(anchorIso, -offset);
      if (date < habit.trackingStartDate) continue;
      const weekday = new Date(date + 'T12:00:00').getDay();
      if (!habit.scheduleDays.includes(weekday)) continue;
      const isRecent = offset < midpoint;
      if (completedDates.has(date)) {
        completed += 1;
        if (isRecent) recentCompleted += 1;
        else previousCompleted += 1;
      } else if (missedDates.has(date)) {
        missed += 1;
        if (isRecent) recentMissed += 1;
        else previousMissed += 1;
      } else {
        unknown += 1;
      }
    }

    const classified = completed + missed;
    const recentClassified = recentCompleted + recentMissed;
    const previousClassified = previousCompleted + previousMissed;
    const recentRate = recentClassified >= 2 ? Math.round((recentCompleted / recentClassified) * 100) : null;
    const previousRate = previousClassified >= 2 ? Math.round((previousCompleted / previousClassified) * 100) : null;
    records.push({
      habitId: habit.id,
      title: habit.title,
      category: habit.category,
      completed,
      missed,
      unknown,
      classified,
      completionRate: classified === 0 ? null : Math.round((completed / classified) * 100),
      recentRate,
      previousRate,
      trendDelta: recentRate === null || previousRate === null ? null : recentRate - previousRate,
    });
  }

  const ranked = records.filter((record) => record.classified >= 3 && record.completionRate !== null);
  const byRate = [...ranked].sort((a, b) => (b.completionRate ?? 0) - (a.completionRate ?? 0));
  const trends = ranked.filter((record) => record.trendDelta !== null);
  const improving = [...trends].filter((record) => (record.trendDelta ?? 0) > 0).sort((a, b) => (b.trendDelta ?? 0) - (a.trendDelta ?? 0))[0] ?? null;
  const declining = [...trends].filter((record) => (record.trendDelta ?? 0) < 0).sort((a, b) => (a.trendDelta ?? 0) - (b.trendDelta ?? 0))[0] ?? null;

  return {
    records: records.sort((a, b) => (b.classified - a.classified) || a.title.localeCompare(b.title)),
    mostConsistent: byRate[0] ?? null,
    needsAttention: byRate.length ? byRate[byRate.length - 1] : null,
    improving,
    declining,
    sampleDays: safeDays,
  };
}

export interface HabitStreakCell {
  iso: string;
  done: boolean;
  linkLeft: boolean;
  linkRight: boolean;
}

export function computeStreakSegments(
  completedDates: string[],
  visibleDays: string[],
): HabitStreakCell[] {
  const doneSet = new Set(completedDates);
  return visibleDays.map((iso, idx) => {
    const done = doneSet.has(iso);
    const prevDone = idx > 0 && doneSet.has(visibleDays[idx - 1]);
    const nextDone = idx < visibleDays.length - 1 && doneSet.has(visibleDays[idx + 1]);
    return {
      iso,
      done,
      linkLeft: done && prevDone,
      linkRight: done && nextDone,
    };
  });
}

export interface CourseRingSegment {
  course: StudentCourse;
  creditSharePct: number;
  startAngleDeg: number;
  endAngleDeg: number;
  gpaContribution: number;
  standingRatio: number;
}

export function computeCourseRingSegments(
  courses: StudentCourse[],
  scale: GpaScale,
): CourseRingSegment[] {
  const totalCredits = courses.reduce((sum, c) => sum + Math.max(0.5, c.credits), 0);
  if (totalCredits <= 0 || courses.length === 0) return [];

  let cursor = 0;
  return courses.map((course) => {
    const credits = Math.max(0.5, course.credits);
    const share = credits / totalCredits;
    const span = share * 360;
    const startAngleDeg = cursor;
    const endAngleDeg = cursor + span;
    cursor = endAngleDeg;

    const standingRatio =
      scale === '4.0'
        ? clampNumber(course.gradePoints / 4.0, 0, 1)
        : clampNumber((5.0 - course.gradePoints) / 4.0, 0, 1);

    return {
      course,
      creditSharePct: Math.round(share * 100),
      startAngleDeg,
      endAngleDeg,
      gpaContribution: Number(((course.gradePoints * credits) / totalCredits).toFixed(2)),
      standingRatio,
    };
  });
}

export function getShortcutNavigationOrder(
  enabledModules: OptionalModuleId[] | undefined,
): WorkspaceView[] {
  const academicsEnabled = isModuleEnabled(enabledModules, 'academics');
  const agencyEnabled = isModuleEnabled(enabledModules, 'agency');
  const financeEnabled = isModuleEnabled(enabledModules, 'finance');

  return [
    'command',
    'habits',
    'health',
    'calendar',
    'inbox',
    'projects',
    'vault',
    'contacts',
    'reset',
    'settings',
    ...(academicsEnabled ? (['student'] as const) : []),
    ...(agencyEnabled ? (['agency'] as const) : []),
    ...(financeEnabled ? (['finance'] as const) : []),
  ];
}

export interface DailyMomentumSummary {
  streakDays: number;
  tasksCompletedToday: number;
  tasksTotalToday: number;
  habitsCompletedToday: number;
  habitsTotal: number;
  tasksCleared: boolean;
  habitsCleared: boolean;
  startedToday: boolean;
  blocksDoneCount: number;
  overallPercent: number;
  isFullClear: boolean;
}

export function calculateDailyMomentum(
  tasks: TaskItem[],
  habits: HabitItem[],
  todayIso: string,
): DailyMomentumSummary {
  const daily = calculateDailyProgress(tasks, habits, todayIso);

  const activeDates = new Set<string>();
  for (const task of tasks) {
    if (task.status === 'done' && task.dueDate) {
      activeDates.add(task.dueDate);
    }
  }
  for (const habit of habits) {
    if (habit.polarity !== 'good') continue;
    for (const dt of habit.completedDates ?? []) {
      activeDates.add(dt);
    }
  }

  let streakDays = 0;
  let cursor = activeDates.has(todayIso) ? todayIso : addDaysIso(todayIso, -1);
  for (let i = 0; i < 365; i += 1) {
    if (!activeDates.has(cursor)) break;
    streakDays += 1;
    cursor = addDaysIso(cursor, -1);
  }

  const tasksCleared = daily.tasksTotalToday > 0 && daily.tasksCompletedToday === daily.tasksTotalToday;
  const habitsCleared = daily.habitsTotal > 0 && daily.habitsCompletedToday === daily.habitsTotal;
  const startedToday = daily.tasksCompletedToday > 0 || daily.habitsCompletedToday > 0;
  const blocksDoneCount =
    (startedToday ? 1 : 0) + (tasksCleared ? 1 : 0) + (habitsCleared ? 1 : 0);

  const hasTargets = daily.tasksTotalToday + daily.habitsTotal > 0;
  const isFullClear =
    hasTargets &&
    (daily.tasksTotalToday === 0 || tasksCleared) &&
    (daily.habitsTotal === 0 || habitsCleared);

  return {
    streakDays,
    tasksCompletedToday: daily.tasksCompletedToday,
    tasksTotalToday: daily.tasksTotalToday,
    habitsCompletedToday: daily.habitsCompletedToday,
    habitsTotal: daily.habitsTotal,
    tasksCleared,
    habitsCleared,
    startedToday,
    blocksDoneCount,
    overallPercent: daily.overallPercent,
    isFullClear,
  };
}

export interface SmartTaskDefaults {
  domain: DomainType;
  priority: TaskPriority;
  dueDate: string;
  dueLabel: string;
}

export function getSmartTaskDefaults(options: {
  tasks: TaskItem[];
  activeTab: string;
  domainFilter: DomainType | null;
  enabledModules: OptionalModuleId[] | undefined;
  solarPreferredDomain: DomainType;
  solarHour: number;
  todayIso: string;
  tomorrowIso: string;
  selectedDate: string;
  fallbackPriority: TaskPriority;
}): SmartTaskDefaults {
  const {
    tasks,
    activeTab,
    domainFilter,
    enabledModules,
    solarPreferredDomain,
    solarHour,
    todayIso,
    tomorrowIso,
    selectedDate,
    fallbackPriority,
  } = options;

  const academicsEnabled = isModuleEnabled(enabledModules, 'academics');
  const agencyEnabled = isModuleEnabled(enabledModules, 'agency');

  const isDomainEnabled = (d: DomainType) =>
    d === 'life' || (d === 'student' && academicsEnabled) || (d === 'agency' && agencyEnabled);

  const domain: DomainType =
    domainFilter && isDomainEnabled(domainFilter)
      ? domainFilter
      : isDomainEnabled(solarPreferredDomain)
        ? solarPreferredDomain
        : 'life';

  const dueDate =
    activeTab === 'tomorrow'
      ? tomorrowIso
      : selectedDate && selectedDate !== todayIso && activeTab === 'today'
        ? selectedDate
        : todayIso;

  const dueLabel =
    dueDate === todayIso ? 'Today' : dueDate === tomorrowIso ? 'Tomorrow' : dueDate.slice(5);

  let priority: TaskPriority = fallbackPriority;
  if (activeTab === 'now') {
    priority = 'now';
  } else if (activeTab === 'quick') {
    priority = 'quick';
  } else {
    const openTargetTasks = tasks.filter((t) => t.dueDate === dueDate && t.status !== 'done');
    const hasNow = openTargetTasks.some((t) => t.priority === 'now');
    const highCount = openTargetTasks.filter((t) => t.priority === 'high').length;
    if (!hasNow) {
      priority = 'now';
    } else if (solarHour >= 17) {
      priority = 'quick';
    } else if (highCount < 2) {
      priority = 'high';
    }
  }

  return { domain, priority, dueDate, dueLabel };
}

// ============================================================================
// SYNC IDEMPOTENCY & CONTEXTUAL QUICK-CAPTURE DEFAULTS
// ============================================================================

const FIRESTORE_DOC_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

function stableSerialize(value: unknown): string {
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'string') return JSON.stringify(value);
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) {
    return `[${value.map((entry) => stableSerialize(entry)).join(',')}]`;
  }
  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => a.localeCompare(b));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableSerialize(v)}`).join(',')}}`;
  }
  return JSON.stringify(String(value));
}

/** Dual 32-bit FNV-1a hash encoded in base36 for deterministic client-side idempotency keys. */
export function hashIdempotencyInput(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= code ^ (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const part1 = (h1 >>> 0).toString(36).padStart(7, '0');
  const part2 = (h2 >>> 0).toString(36).padStart(7, '0');
  return `${part1}${part2}`;
}

export function buildIdempotencyKey(parts: ReadonlyArray<unknown>): string {
  const serialized = parts.map((part) => stableSerialize(part)).join('|');
  return `idem_${hashIdempotencyInput(serialized)}`;
}

/** Generates a deterministic Firestore-rules-compliant ID matching ^[a-zA-Z0-9_-]{1,128}$. */
export function makeIdempotentDocId(prefix: string, seed: string): string {
  const safePrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'doc';
  const digest = hashIdempotencyInput(seed);
  return `${safePrefix}_${digest}`.slice(0, 128);
}

/** Preserves valid Firestore doc IDs and deterministically rewrites invalid/oversized ones. */
export function ensureValidFirestoreId(prefix: string, candidateId: string, fallbackSeed: string): string {
  const trimmed = candidateId.trim();
  if (FIRESTORE_DOC_ID_RE.test(trimmed)) return trimmed;
  return makeIdempotentDocId(prefix, `${trimmed}|${fallbackSeed}`);
}

export interface IdempotencyRegistry {
  run<T>(
    key: string,
    operation: () => Promise<T>,
    options?: { ttlMs?: number; resourceKey?: string },
  ): Promise<T>;
  isPending(key: string): boolean;
  clear(key?: string): void;
}

/**
 * Deduplicates concurrent writes and rapid duplicate retries by client idempotency key.
 * When a different mutation touches the same resourceKey, the prior completed key for that
 * resource is cleared so quick state reversals (toggle/undo/re-delete) always propagate.
 * Failed promises are evicted immediately so recovery retries always execute.
 */
export function createIdempotencyRegistry(
  defaultTtlMs = 15_000,
  nowFn: () => number = () => Date.now(),
): IdempotencyRegistry {
  const inFlight = new Map<string, Promise<unknown>>();
  const completedAt = new Map<string, number>();
  const lastResourceKey = new Map<string, string>();

  const pruneCompleted = (now: number) => {
    if (completedAt.size <= 400) return;
    for (const [entryKey, timestamp] of completedAt.entries()) {
      if (now - timestamp >= defaultTtlMs) {
        completedAt.delete(entryKey);
      }
    }
    if (completedAt.size > 500) {
      const oldest = Array.from(completedAt.keys()).slice(0, completedAt.size - 400);
      for (const oldKey of oldest) completedAt.delete(oldKey);
    }
  };

  return {
    run<T>(
      key: string,
      operation: () => Promise<T>,
      options?: { ttlMs?: number; resourceKey?: string },
    ): Promise<T> {
      const resourceKey = options?.resourceKey;
      if (resourceKey) {
        const previousKey = lastResourceKey.get(resourceKey);
        if (previousKey && previousKey !== key) {
          completedAt.delete(previousKey);
        }
        lastResourceKey.set(resourceKey, key);
      }

      const existing = inFlight.get(key);
      if (existing) {
        return existing as Promise<T>;
      }
      const ttlMs = options?.ttlMs ?? defaultTtlMs;
      const now = nowFn();
      const finished = completedAt.get(key);
      if (finished !== undefined && ttlMs > 0 && now - finished < ttlMs) {
        return Promise.resolve(undefined as T);
      }

      let rawPromise: Promise<T>;
      try {
        rawPromise = Promise.resolve(operation());
      } catch (syncError) {
        return Promise.reject(syncError);
      }

      const promise = rawPromise.then(
          (result) => {
            inFlight.delete(key);
            const doneAt = nowFn();
            completedAt.set(key, doneAt);
            pruneCompleted(doneAt);
            return result;
          },
          (error) => {
            inFlight.delete(key);
            completedAt.delete(key);
            throw error;
          },
        );

      inFlight.set(key, promise);
      return promise;
    },
    isPending(key: string): boolean {
      return inFlight.has(key);
    },
    clear(key?: string): void {
      if (key === undefined) {
        inFlight.clear();
        completedAt.clear();
        lastResourceKey.clear();
        return;
      }
      inFlight.delete(key);
      completedAt.delete(key);
    },
  };
}

export function getDefaultAreaForDomain(domain: DomainType): string {
  if (domain === 'student') return 'studies';
  if (domain === 'agency') return 'agency';
  return 'personal_dev';
}

const DOMAIN_DISPLAY_LABELS: Record<DomainType, string> = {
  life: 'Personal',
  student: 'Academics',
  agency: 'Agency',
};

const PRIORITY_DISPLAY_LABELS: Record<TaskPriority, string> = {
  now: 'Now',
  high: 'High',
  normal: 'Normal',
  quick: 'Quick',
};

export function getSmartQuickCaptureDefaults(options: {
  activeView?: WorkspaceView;
  requestedTab?: SmartCaptureDefaults['tab'];
  useViewTab?: boolean;
  tasks?: TaskItem[];
  enabledModules?: OptionalModuleId[];
  fallbackPriority?: TaskPriority;
  todayIso?: string;
  hour?: number;
}): SmartCaptureDefaults {
  const {
    activeView = 'command',
    requestedTab,
    useViewTab = false,
    tasks = [],
    enabledModules,
    fallbackPriority = 'normal',
    todayIso = toLocalIsoDate(),
    hour = new Date().getHours(),
  } = options;

  const academicsEnabled = isModuleEnabled(enabledModules, 'academics');
  const agencyEnabled = isModuleEnabled(enabledModules, 'agency');
  const financeEnabled = isModuleEnabled(enabledModules, 'finance');

  const isTabAllowed = (candidate: SmartCaptureDefaults['tab']): boolean => {
    if (candidate === 'client') return agencyEnabled;
    if (candidate === 'finance') return financeEnabled;
    return true;
  };

  const solarWindow = getSolarWindowInfo(clampNumber(hour, SOLAR_MIN_HOUR, SOLAR_MAX_HOUR));

  let domainFilter: DomainType | null = null;
  let areaOverride: string | null = null;
  let viewTab: SmartCaptureDefaults['tab'] = 'task';
  let vaultKind: VaultKind = 'inbox';
  let habitCategory = 'Productivity';

  switch (activeView) {
    case 'student':
      if (academicsEnabled) {
        domainFilter = 'student';
        areaOverride = 'studies';
      }
      break;
    case 'agency':
      if (agencyEnabled) {
        domainFilter = 'agency';
        areaOverride = 'agency';
      }
      break;
    case 'finance':
      domainFilter = 'life';
      areaOverride = 'finance';
      viewTab = financeEnabled ? 'finance' : 'task';
      break;
    case 'habits':
      domainFilter = 'life';
      areaOverride = 'personal_dev';
      viewTab = 'habit';
      break;
    case 'inbox':
      domainFilter = 'life';
      areaOverride = 'personal_dev';
      viewTab = 'inbox';
      vaultKind = 'inbox';
      break;
    case 'vault':
      domainFilter = 'life';
      areaOverride = 'knowledge';
      viewTab = 'inbox';
      vaultKind = 'note';
      break;
    case 'health':
      domainFilter = 'life';
      areaOverride = 'health';
      vaultKind = 'health';
      habitCategory = 'Health';
      break;
    case 'contacts':
      domainFilter = 'life';
      areaOverride = 'relationships';
      vaultKind = 'contact';
      break;
    default:
      break;
  }

  const tomorrowIso = addDaysIso(todayIso, 1);
  const taskDefaults = getSmartTaskDefaults({
    tasks,
    activeTab: 'today',
    domainFilter,
    enabledModules,
    solarPreferredDomain: solarWindow.preferredDomain,
    solarHour: hour,
    todayIso,
    tomorrowIso,
    selectedDate: todayIso,
    fallbackPriority,
  });

  const preferredTab = useViewTab ? viewTab : (requestedTab ?? viewTab);
  const tab: SmartCaptureDefaults['tab'] = isTabAllowed(preferredTab) ? preferredTab : 'task';
  const areaId = areaOverride ?? getDefaultAreaForDomain(taskDefaults.domain);

  const summaryLabel =
    tab === 'task'
      ? `Today · ${DOMAIN_DISPLAY_LABELS[taskDefaults.domain]} · ${PRIORITY_DISPLAY_LABELS[taskDefaults.priority]}`
      : tab === 'finance'
        ? 'Today · Transaction ledger'
        : tab === 'habit'
          ? `${habitCategory} · Daily tracker`
          : tab === 'client'
            ? 'Today · Agency pipeline'
            : `Today · ${vaultKind === 'inbox' ? 'Inbox' : vaultKind === 'note' ? 'Knowledge Vault' : vaultKind}`;

  return {
    tab,
    domain: taskDefaults.domain,
    areaId,
    priority: taskDefaults.priority,
    dueDate: todayIso,
    vaultKind,
    habitCategory,
    summaryLabel,
  };
}




