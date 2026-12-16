import {
  AgencyClient,
  FinanceEntry,
  ProjectOrGoal,
  ScheduleItemType,
  TaskItem,
  VaultEntry,
} from '../types/os';

export type WeeklyFilterGroup =
  | 'all'
  | 'tasks_focus'
  | 'events'
  | 'cross_os';

export type WeeklyEntryKind =
  | 'task'
  | 'event'
  | 'appointment'
  | 'focus'
  | 'exam'
  | 'project'
  | 'client'
  | 'finance'
  | 'gym'
  | 'followup';

export interface WeeklyScheduleEntry {
  id: string;
  date: string;
  title: string;
  subtitle: string;
  kind: WeeklyEntryKind;
  startTime?: string; // HH:MM
  durationMinutes?: number;
  completed?: boolean;
  priority?: TaskItem['priority'];
  domain?: TaskItem['domain'];
  task?: TaskItem;
  notes?: string;
}

export interface DayCapacitySummary {
  totalItems: number;
  openTasksCount: number;
  completedTasksCount: number;
  scheduledMinutes: number;
  loadLevel: 'free' | 'light' | 'balanced' | 'heavy';
  loadPercent: number;
  label: string;
}

const VALID_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const VALID_TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function isValidIsoDate(val?: string | null): val is string {
  return Boolean(val && VALID_DATE_RE.test(val));
}

export function isValidTime24(val?: string | null): val is string {
  return Boolean(val && VALID_TIME_RE.test(val.trim()));
}

export function formatScheduleTime(
  time24?: string,
  format: '12h' | '24h' = '24h',
): string | null {
  if (!isValidTime24(time24)) return null;
  const [hStr, mStr] = time24.trim().split(':');
  const hrs = Number(hStr);
  const mins = Number(mStr);
  if (format === '24h') {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
  }
  const period = hrs >= 12 ? 'PM' : 'AM';
  const displayHr = hrs % 12 === 0 ? 12 : hrs % 12;
  return `${displayHr}:${String(mins).padStart(2, '0')} ${period}`;
}

export function formatDurationLabel(minutes?: number): string | null {
  if (typeof minutes !== 'number' || !Number.isFinite(minutes) || minutes <= 0) {
    return null;
  }
  if (minutes < 60) return `${Math.round(minutes)}m`;
  const hrs = Math.floor(minutes / 60);
  const rem = Math.round(minutes % 60);
  return rem === 0 ? `${hrs}h` : `${hrs}h ${rem}m`;
}

export function resolveTaskEntryKind(task: TaskItem): WeeklyEntryKind {
  if (task.isExam) return 'exam';
  const type: ScheduleItemType | undefined = task.itemType;
  if (type === 'event') return 'event';
  if (type === 'appointment') return 'appointment';
  if (type === 'focus') return 'focus';
  return 'task';
}

export function buildWeeklyEntriesByDate(params: {
  weekDates: string[];
  tasks: TaskItem[];
  projects?: ProjectOrGoal[];
  clients?: AgencyClient[];
  finance?: FinanceEntry[];
  vault?: VaultEntry[];
  filterGroup?: WeeklyFilterGroup;
}): Map<string, WeeklyScheduleEntry[]> {
  const {
    weekDates,
    tasks,
    projects = [],
    clients = [],
    finance = [],
    vault = [],
    filterGroup = 'all',
  } = params;

  const dateSet = new Set(weekDates);
  const byDate = new Map<string, WeeklyScheduleEntry[]>();
  for (const iso of weekDates) byDate.set(iso, []);

  const push = (entry: WeeklyScheduleEntry) => {
    const bucket = byDate.get(entry.date);
    if (bucket) bucket.push(entry);
  };

  for (const task of tasks) {
    if (!isValidIsoDate(task.dueDate) || !dateSet.has(task.dueDate)) continue;
    const kind = resolveTaskEntryKind(task);
    if (
      filterGroup === 'tasks_focus' &&
      kind !== 'task' &&
      kind !== 'focus' &&
      kind !== 'exam'
    ) {
      continue;
    }
    if (
      filterGroup === 'events' &&
      kind !== 'event' &&
      kind !== 'appointment' &&
      kind !== 'exam'
    ) {
      continue;
    }
    if (filterGroup === 'cross_os' && kind === 'task') {
      continue;
    }
    push({
      id: `task-${task.id}`,
      date: task.dueDate,
      title: task.title,
      subtitle:
        kind === 'exam'
          ? 'Academic exam'
          : kind === 'event'
            ? 'Calendar event'
            : kind === 'appointment'
              ? 'Appointment'
              : kind === 'focus'
                ? 'Focus block'
                : task.domain === 'agency'
                  ? 'Agency task'
                  : task.domain === 'student'
                    ? 'Study task'
                    : 'Task',
      kind,
      startTime: task.startTime,
      durationMinutes: task.durationMinutes,
      completed: task.status === 'done',
      priority: task.priority,
      domain: task.domain,
      task,
      notes: task.notes,
    });
  }

  if (filterGroup === 'all' || filterGroup === 'cross_os') {
    for (const project of projects) {
      if (!isValidIsoDate(project.dueDate) || !dateSet.has(project.dueDate)) continue;
      push({
        id: `project-${project.id}`,
        date: project.dueDate,
        title: project.title,
        subtitle:
          project.kind === 'milestone'
            ? 'Milestone due'
            : project.kind === 'goal'
              ? 'Goal target'
              : 'Project due',
        kind: 'project',
        completed: project.status === 'completed',
        domain: project.domain,
      });
    }

    for (const client of clients) {
      if (
        client.stage === 'completed' ||
        !isValidIsoDate(client.nextActionDate) ||
        !dateSet.has(client.nextActionDate)
      ) {
        continue;
      }
      push({
        id: `client-${client.id}`,
        date: client.nextActionDate,
        title: client.nextAction || `${client.company} follow-up`,
        subtitle: [client.company, client.name].filter(Boolean).join(' · ') || 'Agency follow-up',
        kind: 'client',
        domain: 'agency',
      });
    }

    for (const entry of finance) {
      if (!isValidIsoDate(entry.date) || !dateSet.has(entry.date)) continue;
      push({
        id: `finance-${entry.id}`,
        date: entry.date,
        title: entry.title,
        subtitle: `${entry.txType === 'income' ? 'Income' : entry.txType === 'expense' ? 'Expense' : 'Balance'} · ${entry.category}`,
        kind: 'finance',
      });
    }

    for (const entry of vault) {
      if (
        entry.kind === 'contact' &&
        isValidIsoDate(entry.contactFollowUpDate) &&
        dateSet.has(entry.contactFollowUpDate)
      ) {
        push({
          id: `followup-${entry.id}`,
          date: entry.contactFollowUpDate,
          title: `Follow up: ${entry.title}`,
          subtitle:
            [entry.contactRole, entry.contactOrganization].filter(Boolean).join(' · ') ||
            'Personal CRM',
          kind: 'followup',
        });
      }
    }

    const gymPlan = vault.find(
      (entry) =>
        entry.kind === 'health' &&
        entry.areaId === 'health_fitness' &&
        entry.topic === 'Gym Programme' &&
        entry.status !== 'archived',
    );
    if (gymPlan) {
      try {
        const parsed = JSON.parse(gymPlan.body) as {
          days?: Array<{ rest?: boolean; title?: string; focus?: string }>;
        };
        if (Array.isArray(parsed.days)) {
          for (const iso of weekDates) {
            const d = new Date(`${iso}T12:00:00`);
            const planDay = parsed.days[(d.getDay() + 6) % 7];
            if (planDay && !planDay.rest) {
              push({
                id: `gym-plan-${iso}`,
                date: iso,
                title: planDay.title || 'Training session',
                subtitle: planDay.focus || 'Gym split',
                kind: 'gym',
              });
            }
          }
        }
      } catch {
        // Ignore malformed programme body
      }
    }
  }

  for (const [iso, list] of byDate.entries()) {
    list.sort((a, b) => {
      const aHasTime = isValidTime24(a.startTime);
      const bHasTime = isValidTime24(b.startTime);
      if (aHasTime && !bHasTime) return -1;
      if (!aHasTime && bHasTime) return 1;
      if (aHasTime && bHasTime) {
        const cmp = a.startTime!.localeCompare(b.startTime!);
        if (cmp !== 0) return cmp;
      }
      if (Boolean(a.completed) !== Boolean(b.completed)) {
        return a.completed ? 1 : -1;
      }
      return a.title.localeCompare(b.title);
    });
    byDate.set(iso, list);
  }

  return byDate;
}

export function calculateDayCapacity(entries: WeeklyScheduleEntry[]): DayCapacitySummary {
  const totalItems = entries.length;
  const openTasks = entries.filter((e) => !e.completed);
  const completedTasksCount = entries.filter((e) => e.completed).length;

  let scheduledMinutes = 0;
  for (const entry of openTasks) {
    if (typeof entry.durationMinutes === 'number' && entry.durationMinutes > 0) {
      scheduledMinutes += entry.durationMinutes;
    } else if (entry.kind === 'event' || entry.kind === 'appointment') {
      scheduledMinutes += 45;
    } else if (entry.kind === 'focus') {
      scheduledMinutes += 50;
    } else {
      scheduledMinutes += 25;
    }
  }

  // Cap gauge against a practical 6-hour (360m) scheduled deep-capacity benchmark
  const loadPercent =
    totalItems === 0 ? 0 : Math.min(100, Math.max(10, Math.round((scheduledMinutes / 360) * 100)));

  let loadLevel: DayCapacitySummary['loadLevel'] = 'free';
  let label = 'Open day';
  if (openTasks.length === 0 && completedTasksCount > 0) {
    loadLevel = 'free';
    label = 'Cleared';
  } else if (scheduledMinutes >= 240 || openTasks.length >= 6) {
    loadLevel = 'heavy';
    label = 'Full load';
  } else if (scheduledMinutes >= 100 || openTasks.length >= 3) {
    loadLevel = 'balanced';
    label = 'Balanced';
  } else if (openTasks.length > 0) {
    loadLevel = 'light';
    label = 'Light';
  }

  return {
    totalItems,
    openTasksCount: openTasks.length,
    completedTasksCount,
    scheduledMinutes,
    loadLevel,
    loadPercent,
    label,
  };
}
