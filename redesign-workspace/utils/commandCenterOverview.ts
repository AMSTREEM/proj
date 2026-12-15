import {
  HabitItem,
  OptionalModuleId,
  ProjectOrGoal,
  TaskItem,
  WorkspaceData,
} from '../types/os';
import { calculateProjectProgress, isModuleEnabled } from './osLogic';
import { PLANNER_PERIODS, PlannerItem, PlannerPeriod, PlannerPeriodMeta } from './weeklyPlanner';

export interface DailyWorkloadBrief {
  openPrioritiesToday: number;
  completedToday: number;
  overdueCount: number;
  scheduledBlocksToday: number;
  committedMinutesToday: number;
  openHabitsToday: number;
  habitsTotal: number;
  summarySegments: string[];
}

export interface TimelineBand {
  meta: PlannerPeriodMeta;
  items: PlannerItem[];
}

export interface ActiveProjectMomentum {
  project: ProjectOrGoal;
  progressPercent: number | null;
  openTaskCount: number;
  totalTaskCount: number;
}

const GENERIC_WORKSPACE_NAMES = new Set(['workspace', 'oryn', 'my workspace', 'default']);

/** Returns an editorial time-of-day greeting, optionally personalized with displayName. */
export function getTimeOfDayGreeting(hour: number, displayName?: string): string {
  const normalizedHour = Number.isFinite(hour) ? hour : 12;
  const base =
    normalizedHour < 12
      ? 'Good morning'
      : normalizedHour < 17
        ? 'Good afternoon'
        : 'Good evening';

  const cleanName = (displayName ?? '').trim();
  if (!cleanName || GENERIC_WORKSPACE_NAMES.has(cleanName.toLowerCase())) {
    return base;
  }
  const firstToken = cleanName.split(/\s+/)[0] ?? cleanName;
  return `${base}, ${firstToken}`;
}

/** Formats duration in minutes cleanly without inflating tiny spans. */
export function formatCommittedDuration(totalMinutes: number): string {
  const mins = Math.max(0, Math.round(totalMinutes));
  if (mins === 0) return '0m';
  const hours = Math.floor(mins / 60);
  const rem = mins % 60;
  if (hours === 0) return `${rem}m`;
  if (rem === 0) return `${hours}h`;
  return `${hours}h ${rem}m`;
}

/** Computes honest real-data workload counts for the Overview header brief. */
export function buildDailyWorkloadBrief(options: {
  data: WorkspaceData;
  todayIso: string;
  targetDateIso: string;
  dayPlannerItems: PlannerItem[];
}): DailyWorkloadBrief {
  const { data, todayIso, targetDateIso, dayPlannerItems } = options;

  const targetTasks = data.tasks.filter(
    (t) =>
      t.dueDate === targetDateIso ||
      (targetDateIso === todayIso && t.status !== 'done' && t.priority === 'now'),
  );
  const openPrioritiesToday = targetTasks.filter((t) => t.status !== 'done').length;
  const completedToday = targetTasks.filter((t) => t.status === 'done').length;
  const overdueCount = data.tasks.filter(
    (t) => t.dueDate < todayIso && t.status !== 'done',
  ).length;

  const openPlannerBlocks = dayPlannerItems.filter((item) => !item.completed);
  const scheduledBlocksToday = openPlannerBlocks.length;
  const committedMinutesToday = openPlannerBlocks.reduce(
    (sum, item) => sum + Math.max(0, item.durationMin),
    0,
  );

  const goodHabits = data.habits.filter((h) => h.polarity === 'good');
  const habitsTotal = goodHabits.length;
  const openHabitsToday = goodHabits.filter(
    (h) => !h.completedDates.includes(todayIso),
  ).length;

  const summarySegments: string[] = [];
  if (openPrioritiesToday > 0) {
    summarySegments.push(
      `${openPrioritiesToday} open ${openPrioritiesToday === 1 ? 'priority' : 'priorities'}`,
    );
  }
  if (scheduledBlocksToday > 0) {
    const durationPart =
      committedMinutesToday > 0 ? ` (${formatCommittedDuration(committedMinutesToday)})` : '';
    summarySegments.push(
      `${scheduledBlocksToday} scheduled ${scheduledBlocksToday === 1 ? 'block' : 'blocks'}${durationPart}`,
    );
  }
  if (openHabitsToday > 0) {
    summarySegments.push(
      `${openHabitsToday} ${openHabitsToday === 1 ? 'habit' : 'habits'} left`,
    );
  }

  return {
    openPrioritiesToday,
    completedToday,
    overdueCount,
    scheduledBlocksToday,
    committedMinutesToday,
    openHabitsToday,
    habitsTotal,
    summarySegments,
  };
}

/** Groups a day's planner items into chronological timeline bands (Morning -> Afternoon -> Evening -> All-day). */
export function groupDayTimeline(
  items: PlannerItem[],
  targetDateIso: string,
): TimelineBand[] {
  const periodOrder: PlannerPeriod[] = ['morning', 'afternoon', 'evening', 'all-day'];
  const dayItems = items.filter((item) => item.date === targetDateIso);

  const bands: TimelineBand[] = [];
  for (const periodId of periodOrder) {
    const meta = PLANNER_PERIODS.find((p) => p.id === periodId);
    if (!meta) continue;
    const periodItems = dayItems.filter((item) => item.period === periodId);
    if (periodItems.length > 0) {
      bands.push({ meta, items: periodItems });
    }
  }
  return bands;
}

/** Selects active projects needing attention and sorts habits (incomplete today first). */
export function selectActiveMomentum(options: {
  projects: ProjectOrGoal[];
  tasks: TaskItem[];
  habits: HabitItem[];
  todayIso: string;
  enabledModules?: OptionalModuleId[];
  maxProjects?: number;
}): {
  activeProjects: ActiveProjectMomentum[];
  orderedHabits: HabitItem[];
} {
  const { projects, tasks, habits, todayIso, enabledModules, maxProjects = 4 } = options;
  const academicsEnabled = isModuleEnabled(enabledModules, 'academics');
  const agencyEnabled = isModuleEnabled(enabledModules, 'agency');

  const statusRank: Record<ProjectOrGoal['status'], number> = {
    in_progress: 0,
    not_started: 1,
    on_hold: 2,
    completed: 3,
  };

  const activeProjects: ActiveProjectMomentum[] = projects
    .filter((p) => {
      if (p.status === 'completed' || p.status === 'on_hold') return false;
      if (p.domain === 'student' && !academicsEnabled) return false;
      if (p.domain === 'agency' && !agencyEnabled) return false;
      return true;
    })
    .sort((a, b) => {
      const rankDiff = statusRank[a.status] - statusRank[b.status];
      if (rankDiff !== 0) return rankDiff;
      if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) {
        return a.dueDate.localeCompare(b.dueDate);
      }
      if (a.dueDate && !b.dueDate) return -1;
      if (!a.dueDate && b.dueDate) return 1;
      return a.title.localeCompare(b.title);
    })
    .slice(0, maxProjects)
    .map((project) => {
      const linked = tasks.filter((t) => t.projectId === project.id);
      const openTaskCount = linked.filter((t) => t.status !== 'done').length;
      return {
        project,
        progressPercent: calculateProjectProgress(project, tasks),
        openTaskCount,
        totalTaskCount: linked.length,
      };
    });

  const goodHabits = habits.filter((h) => h.polarity === 'good');
  const orderedHabits = [...goodHabits].sort((a, b) => {
    const aDone = a.completedDates.includes(todayIso) ? 1 : 0;
    const bDone = b.completedDates.includes(todayIso) ? 1 : 0;
    if (aDone !== bDone) return aDone - bDone;
    return a.title.localeCompare(b.title);
  });

  return { activeProjects, orderedHabits };
}
