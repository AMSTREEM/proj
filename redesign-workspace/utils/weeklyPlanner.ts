import {
  DomainType,
  OptionalModuleId,
  TaskItem,
  WorkspaceData,
  WorkspaceView,
} from '../types/os';
import {
  addDaysIso,
  getWeekDaysIso,
  isModuleEnabled,
  makeSafeId,
} from './osLogic';
import { EntityTone } from './workspaceUiHelpers';

export type PlannerPeriod = 'all-day' | 'morning' | 'afternoon' | 'evening';

export type PlannerItemType =
  | 'task'
  | 'exam'
  | 'project'
  | 'client'
  | 'followup'
  | 'finance'
  | 'gym'
  | 'focus';

export type ScheduledBlockKind = 'focus' | 'event' | 'appointment';

export type ScheduleCategory = 'event' | 'task' | 'appointment' | 'focus';

export interface PlannerPeriodMeta {
  id: PlannerPeriod;
  label: string;
  windowLabel: string;
}

export const PLANNER_PERIODS: PlannerPeriodMeta[] = [
  { id: 'all-day', label: 'All-day', windowLabel: 'Milestones & bills' },
  { id: 'morning', label: 'Morning', windowLabel: '06:00 – 12:00' },
  { id: 'afternoon', label: 'Afternoon', windowLabel: '12:00 – 17:30' },
  { id: 'evening', label: 'Evening', windowLabel: '17:30 – 22:30' },
];

export interface FocusBlock {
  id: string;
  date: string;
  period: Exclude<PlannerPeriod, 'all-day'>;
  title: string;
  durationMin: number;
  domain: DomainType;
  done: boolean;
  startMinutes?: number;
  blockKind?: ScheduledBlockKind;
  notes?: string;
  location?: string;
  isAllDay?: boolean;
}

export interface PlannerSlotOverride {
  period: PlannerPeriod;
  durationMin?: number;
  startMinutes?: number;
  notes?: string;
}

export interface PlannerOverrides {
  slots: Record<string, PlannerSlotOverride>;
  focusBlocks: FocusBlock[];
}

export interface PlannerItem {
  id: string;
  sourceId?: string;
  kind: PlannerItemType;
  scheduleCategory: ScheduleCategory;
  date: string;
  period: PlannerPeriod;
  startMinutes?: number;
  durationMin: number;
  title: string;
  subtitle: string;
  notes?: string;
  location?: string;
  domain: DomainType;
  priority?: TaskItem['priority'];
  completed: boolean;
  entityTone: EntityTone;
  canToggle: boolean;
  canReschedule: boolean;
  canChangePeriod: boolean;
  targetView: WorkspaceView;
}

export interface WeekDaySummary {
  iso: string;
  label: string;
  dayNum: string;
  totalItems: number;
  completedItems: number;
  committedMinutes: number;
  openPeriods: Exclude<PlannerPeriod, 'all-day'>[];
  busyPeriods: Exclude<PlannerPeriod, 'all-day'>[];
}

const PLANNER_STORAGE_PREFIX = 'oryn_planner_slots_v1';

export function getPlannerStorageKey(scope?: string | null): string {
  return `${PLANNER_STORAGE_PREFIX}:${scope || 'local'}`;
}

export function readPlannerOverrides(scope?: string | null): PlannerOverrides {
  if (typeof window === 'undefined') {
    return { slots: {}, focusBlocks: [] };
  }
  try {
    const raw = window.localStorage.getItem(getPlannerStorageKey(scope));
    if (!raw) return { slots: {}, focusBlocks: [] };
    const parsed = JSON.parse(raw) as Partial<PlannerOverrides> | null;
    const slots = parsed?.slots && typeof parsed.slots === 'object' ? parsed.slots : {};
    const focusBlocks = Array.isArray(parsed?.focusBlocks) ? parsed.focusBlocks : [];
    return { slots, focusBlocks };
  } catch {
    return { slots: {}, focusBlocks: [] };
  }
}

export function writePlannerOverrides(
  scope: string | null | undefined,
  next: PlannerOverrides,
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getPlannerStorageKey(scope), JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
}

export function shiftWeekAnchor(anchorIso: string, deltaWeeks: number): string {
  return addDaysIso(anchorIso, deltaWeeks * 7);
}

export function formatWeekRangeLabel(
  weekDays: { iso: string; label: string; dayNum: string }[],
): string {
  if (weekDays.length === 0) return '';
  const start = new Date(weekDays[0].iso + 'T12:00:00');
  const end = new Date(weekDays[weekDays.length - 1].iso + 'T12:00:00');
  const sameMonth = start.getMonth() === end.getMonth() && start.getFullYear() === end.getFullYear();
  const sameYear = start.getFullYear() === end.getFullYear();
  if (sameMonth) {
    return `${start.toLocaleDateString('en-US', { month: 'short' })} ${start.getDate()} – ${end.getDate()}, ${end.getFullYear()}`;
  }
  if (sameYear) {
    return `${start.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} – ${end.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}, ${end.getFullYear()}`;
  }
  return `${start.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} – ${end.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`;
}

export function defaultPeriodForTask(task: TaskItem): PlannerPeriod {
  if (task.isExam || task.priority === 'now' || task.priority === 'high') {
    return 'morning';
  }
  if (task.priority === 'quick') {
    return 'evening';
  }
  return 'afternoon';
}

export function defaultDurationForTask(task: TaskItem): number {
  if (task.isExam) return 90;
  if (task.priority === 'now') return 60;
  if (task.priority === 'high') return 45;
  if (task.priority === 'quick') return 20;
  return 30;
}

const VALID_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

interface GymDayPlan {
  rest?: boolean;
  title?: string;
  focus?: string;
}

export function buildWeeklyPlannerItems(options: {
  data: WorkspaceData;
  weekDays: { iso: string; label: string; dayNum: string }[];
  enabledModules?: OptionalModuleId[];
  overrides?: PlannerOverrides;
}): PlannerItem[] {
  const { data, weekDays, enabledModules, overrides } = options;
  const weekSet = new Set(weekDays.map((d) => d.iso));
  const slotMap = overrides?.slots ?? {};
  const academicsEnabled = isModuleEnabled(enabledModules, 'academics');
  const agencyEnabled = isModuleEnabled(enabledModules, 'agency');
  const financeEnabled = isModuleEnabled(enabledModules, 'finance');

  const items: PlannerItem[] = [];

  // 1. Tasks & Academic Exams
  for (const task of data.tasks) {
    if (!VALID_DATE_RE.test(task.dueDate) || !weekSet.has(task.dueDate)) continue;
    if (task.domain === 'student' && !academicsEnabled) continue;
    if (task.domain === 'agency' && !agencyEnabled) continue;
    const itemKey = `task:${task.id}`;
    const slotOverride = slotMap[itemKey];
    const kind: PlannerItemType = task.isExam ? 'exam' : 'task';
    const entityTone: EntityTone = task.isExam
      ? 'student'
      : task.domain === 'agency'
        ? 'agency'
        : task.domain === 'student'
          ? 'student'
          : 'life';
    items.push({
      id: itemKey,
      sourceId: task.id,
      kind,
      scheduleCategory: task.isExam ? 'event' : 'task',
      date: task.dueDate,
      period: slotOverride?.period ?? defaultPeriodForTask(task),
      startMinutes: slotOverride?.startMinutes,
      durationMin: slotOverride?.durationMin ?? defaultDurationForTask(task),
      title: task.title,
      subtitle: task.isExam
        ? 'Academic exam'
        : task.domain === 'agency'
          ? 'Agency action'
          : task.domain === 'student'
            ? 'Study task'
            : 'Personal task',
      notes: slotOverride?.notes,
      domain: task.domain,
      priority: task.priority,
      completed: task.status === 'done',
      entityTone,
      canToggle: true,
      canReschedule: true,
      canChangePeriod: true,
      targetView: task.isExam || task.domain === 'student' ? 'student' : 'command',
    });
  }

  // 2. Projects & Goals milestones due in week
  for (const project of data.projects) {
    if (!VALID_DATE_RE.test(project.dueDate) || !weekSet.has(project.dueDate)) continue;
    if (project.domain === 'student' && !academicsEnabled) continue;
    if (project.domain === 'agency' && !agencyEnabled) continue;
    const itemKey = `project:${project.id}`;
    const slotOverride = slotMap[itemKey];
    items.push({
      id: itemKey,
      sourceId: project.id,
      kind: 'project',
      scheduleCategory: 'event',
      date: project.dueDate,
      period: slotOverride?.period ?? 'all-day',
      startMinutes: slotOverride?.startMinutes,
      durationMin: slotOverride?.durationMin ?? 0,
      title: project.title,
      subtitle: `${project.quarter} · ${project.kind === 'milestone' ? 'Milestone' : project.kind === 'goal' ? 'Goal target' : 'Project target'}`,
      notes: slotOverride?.notes,
      domain: project.domain,
      completed: project.status === 'completed',
      entityTone: project.domain === 'agency' ? 'agency' : project.domain === 'student' ? 'student' : 'life',
      canToggle: false,
      canReschedule: false,
      canChangePeriod: true,
      targetView: 'projects',
    });
  }

  // 3. Agency Client next actions
  if (agencyEnabled) {
    for (const client of data.clients) {
      if (client.stage === 'completed') continue;
      if (!VALID_DATE_RE.test(client.nextActionDate) || !weekSet.has(client.nextActionDate)) continue;
      const itemKey = `client:${client.id}`;
      const slotOverride = slotMap[itemKey];
      items.push({
        id: itemKey,
        sourceId: client.id,
        kind: 'client',
        scheduleCategory: 'appointment',
        date: client.nextActionDate,
        period: slotOverride?.period ?? 'afternoon',
        startMinutes: slotOverride?.startMinutes,
        durationMin: slotOverride?.durationMin ?? 30,
        title: client.nextAction || `Follow up: ${client.company}`,
        subtitle: [client.company, client.name].filter(Boolean).join(' · ') || 'Agency follow-up',
        notes: slotOverride?.notes,
        domain: 'agency',
        completed: false,
        entityTone: 'agency',
        canToggle: false,
        canReschedule: false,
        canChangePeriod: true,
        targetView: 'agency',
      });
    }
  }

  // 4. Personal CRM Follow-ups
  for (const entry of data.vault) {
    if (entry.kind !== 'contact' || entry.status === 'archived') continue;
    if (!entry.contactFollowUpDate || !VALID_DATE_RE.test(entry.contactFollowUpDate)) continue;
    if (!weekSet.has(entry.contactFollowUpDate)) continue;
    const itemKey = `followup:${entry.id}`;
    const slotOverride = slotMap[itemKey];
    items.push({
      id: itemKey,
      sourceId: entry.id,
      kind: 'followup',
      scheduleCategory: 'appointment',
      date: entry.contactFollowUpDate,
      period: slotOverride?.period ?? 'evening',
      startMinutes: slotOverride?.startMinutes,
      durationMin: slotOverride?.durationMin ?? 20,
      title: `Check in: ${entry.title}`,
      subtitle: [entry.contactOrganization, entry.contactRole].filter(Boolean).join(' · ') || 'Personal CRM',
      notes: slotOverride?.notes,
      domain: 'life',
      completed: false,
      entityTone: 'life',
      canToggle: false,
      canReschedule: false,
      canChangePeriod: true,
      targetView: 'contacts',
    });
  }

  // 5. Dated Finance records (bills / income / subscriptions with exact dates)
  if (financeEnabled) {
    for (const entry of data.finance) {
      if (!VALID_DATE_RE.test(entry.date) || !weekSet.has(entry.date)) continue;
      const itemKey = `finance:${entry.id}`;
      const slotOverride = slotMap[itemKey];
      items.push({
        id: itemKey,
        sourceId: entry.id,
        kind: 'finance',
        scheduleCategory: 'event',
        date: entry.date,
        period: slotOverride?.period ?? 'all-day',
        startMinutes: slotOverride?.startMinutes,
        durationMin: slotOverride?.durationMin ?? 0,
        title: entry.title,
        subtitle: `${entry.txType === 'income' ? 'Income' : entry.txType === 'expense' ? 'Expense' : 'Balance'} · ${entry.category}`,
        notes: slotOverride?.notes,
        domain: 'life',
        completed: false,
        entityTone: 'finance',
        canToggle: false,
        canReschedule: false,
        canChangePeriod: true,
        targetView: 'finance',
      });
    }
  }

  // 6. Gym Split Programme + Logged Gym Sessions
  const gymSessionsInWeek = new Set<string>();
  for (const entry of data.vault) {
    if (
      entry.kind === 'health' &&
      entry.areaId === 'health_fitness' &&
      entry.topic === 'Gym Session' &&
      VALID_DATE_RE.test(entry.createdDate) &&
      weekSet.has(entry.createdDate)
    ) {
      gymSessionsInWeek.add(entry.createdDate);
      const itemKey = `gym-session:${entry.id}`;
      const slotOverride = slotMap[itemKey];
      items.push({
        id: itemKey,
        sourceId: entry.id,
        kind: 'gym',
        scheduleCategory: 'event',
        date: entry.createdDate,
        period: slotOverride?.period ?? 'morning',
        startMinutes: slotOverride?.startMinutes,
        durationMin: slotOverride?.durationMin ?? 60,
        title: entry.title,
        subtitle: 'Logged gym session',
        notes: slotOverride?.notes,
        domain: 'life',
        completed: true,
        entityTone: 'health',
        canToggle: false,
        canReschedule: false,
        canChangePeriod: true,
        targetView: 'health',
      });
    }
  }

  const gymPlan = data.vault.find(
    (entry) =>
      entry.kind === 'health' &&
      entry.areaId === 'health_fitness' &&
      entry.topic === 'Gym Programme' &&
      entry.status !== 'archived',
  );
  if (gymPlan) {
    try {
      const parsed = JSON.parse(gymPlan.body) as { days?: GymDayPlan[] };
      if (Array.isArray(parsed.days)) {
        for (const dayMeta of weekDays) {
          if (gymSessionsInWeek.has(dayMeta.iso)) continue;
          const dt = new Date(dayMeta.iso + 'T12:00:00');
          const mondayIdx = (dt.getDay() + 6) % 7;
          const planDay = parsed.days[mondayIdx];
          if (!planDay || planDay.rest) continue;
          const itemKey = `gym-plan:${dayMeta.iso}`;
          const slotOverride = slotMap[itemKey];
          items.push({
            id: itemKey,
            kind: 'gym',
            scheduleCategory: 'event',
            date: dayMeta.iso,
            period: slotOverride?.period ?? 'morning',
            startMinutes: slotOverride?.startMinutes,
            durationMin: slotOverride?.durationMin ?? 55,
            title: planDay.title || 'Training session',
            subtitle: planDay.focus || 'Weekly split',
            notes: slotOverride?.notes,
            domain: 'life',
            completed: false,
            entityTone: 'health',
            canToggle: false,
            canReschedule: false,
            canChangePeriod: true,
            targetView: 'health',
          });
        }
      }
    } catch {
      // Ignore malformed gym programme payload
    }
  }

  // 7. User-created Custom Focus Blocks, Events & Appointments
  for (const block of overrides?.focusBlocks ?? []) {
    if (!weekSet.has(block.date)) continue;
    const blockKind: ScheduledBlockKind = block.blockKind ?? 'focus';
    const isAllDay = Boolean(block.isAllDay);
    const defaultSubtitle =
      blockKind === 'event'
        ? block.location?.trim() || 'Scheduled event'
        : blockKind === 'appointment'
          ? block.location?.trim() || 'Appointment'
          : `${block.durationMin}m deep focus block`;
    const tone: EntityTone =
      blockKind === 'event'
        ? block.domain === 'student'
          ? 'student'
          : 'life'
        : blockKind === 'appointment'
          ? 'agency'
          : 'accent';

    items.push({
      id: `focus:${block.id}`,
      sourceId: block.id,
      kind: 'focus',
      scheduleCategory: blockKind,
      date: block.date,
      period: isAllDay ? 'all-day' : block.period,
      startMinutes: isAllDay ? undefined : block.startMinutes,
      durationMin: isAllDay ? 0 : block.durationMin,
      title: block.title,
      subtitle: defaultSubtitle,
      notes: block.notes,
      location: block.location,
      domain: block.domain,
      completed: block.done,
      entityTone: tone,
      canToggle: true,
      canReschedule: true,
      canChangePeriod: true,
      targetView: 'command',
    });
  }

  // Deterministic clean sorting within each cell: incomplete first, priority, then title
  const prioWeight: Record<string, number> = { now: 0, high: 1, normal: 2, quick: 3 };
  return items.sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    if (a.completed !== b.completed) return a.completed ? 1 : -1;
    const pa = a.priority ? prioWeight[a.priority] ?? 2 : 2;
    const pb = b.priority ? prioWeight[b.priority] ?? 2 : 2;
    if (pa !== pb) return pa - pb;
    return a.title.localeCompare(b.title);
  });
}

export function summarizeWeekLoad(
  weekDays: { iso: string; label: string; dayNum: string }[],
  items: PlannerItem[],
): WeekDaySummary[] {
  const timedPeriods: Exclude<PlannerPeriod, 'all-day'>[] = ['morning', 'afternoon', 'evening'];
  return weekDays.map((day) => {
    const dayItems = items.filter((item) => item.date === day.iso);
    const completedItems = dayItems.filter((item) => item.completed).length;
    const committedMinutes = dayItems.reduce((sum, item) => sum + item.durationMin, 0);
    const busyPeriods = timedPeriods.filter((period) =>
      dayItems.some((item) => item.period === period && !item.completed),
    );
    const openPeriods = timedPeriods.filter((period) => !busyPeriods.includes(period));
    return {
      iso: day.iso,
      label: day.label,
      dayNum: day.dayNum,
      totalItems: dayItems.length,
      completedItems,
      committedMinutes,
      openPeriods,
      busyPeriods,
    };
  });
}

function inferPeriodFromMinutes(startMinutes?: number): Exclude<PlannerPeriod, 'all-day'> {
  if (typeof startMinutes !== 'number' || !Number.isFinite(startMinutes)) return 'morning';
  if (startMinutes < 12 * 60) return 'morning';
  if (startMinutes < 17 * 60 + 30) return 'afternoon';
  return 'evening';
}

export function createFocusBlock(input: {
  date: string;
  period?: Exclude<PlannerPeriod, 'all-day'>;
  title: string;
  durationMin?: number;
  domain?: DomainType;
  startMinutes?: number;
  blockKind?: ScheduledBlockKind;
  notes?: string;
  location?: string;
  isAllDay?: boolean;
}): FocusBlock {
  const resolvedPeriod = input.period ?? inferPeriodFromMinutes(input.startMinutes);
  return {
    id: makeSafeId('focus'),
    date: input.date,
    period: resolvedPeriod,
    title: input.title.trim(),
    durationMin: Math.max(15, Math.min(240, input.durationMin ?? 60)),
    domain: input.domain ?? 'life',
    done: false,
    startMinutes: input.startMinutes,
    blockKind: input.blockKind ?? 'focus',
    notes: input.notes?.trim() || undefined,
    location: input.location?.trim() || undefined,
    isAllDay: Boolean(input.isAllDay),
  };
}

export function buildWeekGridForAnchor(anchorIso: string) {
  return getWeekDaysIso(anchorIso, 'mon');
}
