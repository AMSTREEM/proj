import { LIFE_AREAS } from '../data/seedData';
import {
  AgencyClient,
  ClientStage,
  CurrencyCode,
  DomainType,
  FinanceEntry,
  GpaScale,
  HabitItem,
  OptionalModuleId,
  ProjectOrGoal,
  StudentCourse,
  TaskItem,
  VaultEntry,
  WorkspaceData,
} from '../types/os';
import {
  addDaysIso,
  calculateFinanceSummary,
  calculateGPA,
  calculateProjectProgress,
  clampNumber,
  formatCurrency,
  isModuleEnabled,
} from './osLogic';
import type {
  PeriodFocusTelemetry,
  ReviewAnalyticsBundle,
  ReviewPeriodBounds,
} from './reviewStudioLogic';
import { PlannerItem, PlannerPeriod } from './weeklyPlanner';
import {
  defaultStartMinutesForPeriod,
  TIMELINE_END_MINUTES,
  TIMELINE_START_MINUTES,
} from './weeklyScheduleGrid';

// ============================================================================
// 1. DAILY CAPACITY & FOCUS TIMELINE RIBBON MODEL
// ============================================================================

export type RibbonBlockKind = 'focus' | 'event' | 'appointment' | 'task';

export interface DailyRibbonBlock {
  id: string;
  title: string;
  subtitle: string;
  kind: RibbonBlockKind;
  domain: DomainType;
  startMinutes: number;
  endMinutes: number;
  durationMin: number;
  hasExplicitTime: boolean;
  completed: boolean;
  leftPct: number;
  widthPct: number;
  laneRow: number; // 0 or 1 when overlapping on horizontal ribbon
}

export interface DailyRibbonOpenWindow {
  id: string;
  startMinutes: number;
  endMinutes: number;
  durationMin: number;
  isDeepWork: boolean; // >= 60m
  leftPct: number;
  widthPct: number;
}

export interface DailyCapacityRibbonModel {
  startMinutes: number;
  endMinutes: number;
  blocks: DailyRibbonBlock[];
  openWindows: DailyRibbonOpenWindow[];
  nowMarkerPct: number | null;
  nowMinutes: number;
  scheduledMinutes: number;
  focusMinutes: number;
  eventMinutes: number;
  appointmentMinutes: number;
  taskMinutes: number;
  freeDeepWorkMinutes: number;
  largestOpenWindowMinutes: number;
  allDayCount: number;
}

export function buildDailyCapacityRibbonModel(options: {
  plannerItems: PlannerItem[];
  selectedDateIso: string;
  todayIso: string;
  nowMinutes: number;
  startHour?: number;
  endHour?: number;
}): DailyCapacityRibbonModel {
  const startMin = (options.startHour ?? 6) * 60;
  const endMin = (options.endHour ?? 23) * 60;
  const spanMin = Math.max(60, endMin - startMin);

  const dayItems = options.plannerItems.filter((item) => item.date === options.selectedDateIso);
  let allDayCount = 0;
  const rawTimed: PlannerItem[] = [];

  for (const item of dayItems) {
    if (item.period === 'all-day' || item.durationMin <= 0) {
      allDayCount += 1;
    } else {
      rawTimed.push(item);
    }
  }

  const periodOffsets: Record<Exclude<PlannerPeriod, 'all-day'>, number> = {
    morning: 0,
    afternoon: 0,
    evening: 0,
  };

  const blocks: DailyRibbonBlock[] = rawTimed
    .map((item) => {
      const timedPeriod = item.period === 'all-day' ? 'morning' : item.period;
      const hasExplicitTime =
        typeof item.startMinutes === 'number' && Number.isFinite(item.startMinutes);
      const baseStart = hasExplicitTime
        ? (item.startMinutes as number)
        : defaultStartMinutesForPeriod(timedPeriod, periodOffsets[timedPeriod]++);

      const clampedStart = Math.max(startMin, Math.min(endMin - 15, Math.round(baseStart)));
      const durationMin = Math.max(15, item.durationMin);
      const clampedEnd = Math.min(endMin, clampedStart + durationMin);
      const leftPct = ((clampedStart - startMin) / spanMin) * 100;
      const widthPct = Math.max(1.5, ((clampedEnd - clampedStart) / spanMin) * 100);

      const kind: RibbonBlockKind =
        item.scheduleCategory === 'focus'
          ? 'focus'
          : item.scheduleCategory === 'appointment'
            ? 'appointment'
            : item.scheduleCategory === 'event'
              ? 'event'
              : 'task';

      return {
        id: item.id,
        title: item.title,
        subtitle: item.subtitle,
        kind,
        domain: item.domain,
        startMinutes: clampedStart,
        endMinutes: clampedEnd,
        durationMin,
        hasExplicitTime,
        completed: item.completed,
        leftPct,
        widthPct,
        laneRow: 0,
      };
    })
    .sort((a, b) => a.startMinutes - b.startMinutes || b.durationMin - a.durationMin);

  // Assign staggered laneRow (0 or 1) when horizontal intervals overlap
  const rowEnds = [0, 0];
  for (const block of blocks) {
    if (block.startMinutes >= rowEnds[0]) {
      block.laneRow = 0;
      rowEnds[0] = block.endMinutes;
    } else if (block.startMinutes >= rowEnds[1]) {
      block.laneRow = 1;
      rowEnds[1] = block.endMinutes;
    } else {
      block.laneRow = rowEnds[0] <= rowEnds[1] ? 0 : 1;
      rowEnds[block.laneRow] = Math.max(rowEnds[block.laneRow], block.endMinutes);
    }
  }

  // Merge occupied intervals to derive real free windows
  const occupied = blocks
    .map((b) => ({ start: b.startMinutes, end: b.endMinutes }))
    .sort((a, b) => a.start - b.start);

  const merged: { start: number; end: number }[] = [];
  for (const iv of occupied) {
    const prev = merged[merged.length - 1];
    if (!prev || iv.start > prev.end) {
      merged.push({ ...iv });
    } else {
      prev.end = Math.max(prev.end, iv.end);
    }
  }

  const openWindows: DailyRibbonOpenWindow[] = [];
  let cursor = startMin;
  for (const occ of merged) {
    if (occ.start - cursor >= 30) {
      const durationMin = occ.start - cursor;
      openWindows.push({
        id: `open:${cursor}-${occ.start}`,
        startMinutes: cursor,
        endMinutes: occ.start,
        durationMin,
        isDeepWork: durationMin >= 60,
        leftPct: ((cursor - startMin) / spanMin) * 100,
        widthPct: (durationMin / spanMin) * 100,
      });
    }
    cursor = Math.max(cursor, occ.end);
  }
  if (endMin - cursor >= 30) {
    const durationMin = endMin - cursor;
    openWindows.push({
      id: `open:${cursor}-${endMin}`,
      startMinutes: cursor,
      endMinutes: endMin,
      durationMin,
      isDeepWork: durationMin >= 60,
      leftPct: ((cursor - startMin) / spanMin) * 100,
      widthPct: (durationMin / spanMin) * 100,
    });
  }

  let focusMinutes = 0;
  let eventMinutes = 0;
  let appointmentMinutes = 0;
  let taskMinutes = 0;
  for (const b of blocks) {
    if (b.kind === 'focus') focusMinutes += b.durationMin;
    else if (b.kind === 'event') eventMinutes += b.durationMin;
    else if (b.kind === 'appointment') appointmentMinutes += b.durationMin;
    else taskMinutes += b.durationMin;
  }

  const scheduledMinutes = merged.reduce((sum, iv) => sum + (iv.end - iv.start), 0);
  const deepWorkWindows = openWindows.filter((w) => w.isDeepWork);
  const freeDeepWorkMinutes = deepWorkWindows.reduce((sum, w) => sum + w.durationMin, 0);
  const largestOpenWindowMinutes = openWindows.reduce(
    (max, w) => Math.max(max, w.durationMin),
    0,
  );

  const isToday = options.selectedDateIso === options.todayIso;
  const nowMarkerPct =
    isToday && options.nowMinutes >= startMin && options.nowMinutes <= endMin
      ? ((options.nowMinutes - startMin) / spanMin) * 100
      : null;

  return {
    startMinutes: startMin,
    endMinutes: endMin,
    blocks,
    openWindows,
    nowMarkerPct,
    nowMinutes: options.nowMinutes,
    scheduledMinutes,
    focusMinutes,
    eventMinutes,
    appointmentMinutes,
    taskMinutes,
    freeDeepWorkMinutes,
    largestOpenWindowMinutes,
    allDayCount,
  };
}

// ============================================================================
// 2. GOAL-TO-MILESTONE DEPENDENCY & TRAJECTORY GRAPH MODEL
// ============================================================================

export type DependencyNodeKind = 'goal' | 'milestone' | 'task';

export interface DependencyGraphNode {
  id: string;
  sourceId: string;
  kind: DependencyNodeKind;
  title: string;
  subtitle: string;
  domain: DomainType;
  areaId: string;
  quarter?: string;
  dueDate?: string;
  statusLabel: string;
  completed: boolean;
  overdue: boolean;
  progressPct: number | null;
  column: 0 | 1 | 2;
  x: number;
  y: number;
  width: number;
  height: number;
  projectRef?: ProjectOrGoal;
  taskRef?: TaskItem;
}

export interface DependencyGraphEdge {
  id: string;
  sourceId: string;
  targetId: string;
  domain: DomainType;
  completed: boolean;
}

export interface GoalDependencyGraphModel {
  nodes: DependencyGraphNode[];
  edges: DependencyGraphEdge[];
  connectedByNodeId: Record<string, string[]>;
  width: number;
  height: number;
  goalCount: number;
  milestoneCount: number;
  taskCount: number;
}

export function buildGoalDependencyGraph(options: {
  projects: ProjectOrGoal[];
  tasks: TaskItem[];
  todayIso: string;
  domainFilter?: DomainType | 'all';
}): GoalDependencyGraphModel {
  const { projects, tasks, todayIso, domainFilter = 'all' } = options;

  const filteredProjects = projects.filter((p) =>
    domainFilter === 'all' ? true : p.domain === domainFilter,
  );
  const filteredTasks = tasks.filter((t) =>
    domainFilter === 'all' ? true : t.domain === domainFilter,
  );

  const goals = filteredProjects.filter((p) => p.kind === 'goal');
  const milestonesAndProjects = filteredProjects.filter((p) => p.kind !== 'goal');

  const width = 920;
  const colPositions: Record<0 | 1 | 2, { x: number; w: number }> = {
    0: { x: 16, w: 264 },
    1: { x: 328, w: 264 },
    2: { x: 640, w: 264 },
  };
  const nodeHeight = 42;
  const rowGap = 8;
  const topPad = 30;

  const nodes: DependencyGraphNode[] = [];
  const edges: DependencyGraphEdge[] = [];

  const goalSlice = goals.slice(0, 8);
  const milestoneList: {
    nodeId: string;
    sourceId: string;
    title: string;
    subtitle: string;
    domain: DomainType;
    areaId: string;
    quarter?: string;
    dueDate?: string;
    statusLabel: string;
    completed: boolean;
    overdue: boolean;
    progressPct: number | null;
    projectRef?: ProjectOrGoal;
    parentGoalIds: string[];
  }[] = [];

  // Map projects/milestones to matching goals by same areaId (or domain fallback)
  for (const proj of milestonesAndProjects.slice(0, 12)) {
    const pct = calculateProjectProgress(proj, tasks);
    // Give each milestone one clear parent to keep the dependency graph readable.
    // Prefer an exact life-area match, then fall back to the first goal in the same domain.
    const parentGoal = goalSlice.find((g) => g.areaId === proj.areaId);
    const fallbackGoal =
      parentGoal ?? goalSlice.find((g) => g.domain === proj.domain);

    milestoneList.push({
      nodeId: `ms:${proj.id}`,
      sourceId: proj.id,
      title: proj.title,
      subtitle: `${proj.quarter} · ${proj.kind === 'milestone' ? 'Milestone' : 'Project'}`,
      domain: proj.domain,
      areaId: proj.areaId,
      quarter: proj.quarter,
      dueDate: proj.dueDate,
      statusLabel: proj.status.replace('_', ' '),
      completed: proj.status === 'completed',
      overdue: proj.status !== 'completed' && proj.dueDate < todayIso,
      progressPct: pct,
      projectRef: proj,
      parentGoalIds: fallbackGoal ? [`goal:${fallbackGoal.id}`] : [],
    });
  }

  // If a goal has no milestone/project in column 1, surface its top action steps as milestone nodes
  for (const goal of goalSlice) {
    const goalNodeId = `goal:${goal.id}`;
    const alreadyConnected = milestoneList.some((m) => m.parentGoalIds.includes(goalNodeId));
    if (!alreadyConnected && goal.actionSteps.length > 0) {
      goal.actionSteps.slice(0, 2).forEach((stepTitle, idx) => {
        const stepId = goal.actionStepIds?.[idx] ?? `${goal.id}-step-${idx}`;
        const isStepDone = goal.completedActionStepIds?.includes(stepId) ?? false;
        milestoneList.push({
          nodeId: `step:${goal.id}:${stepId}`,
          sourceId: goal.id,
          title: stepTitle,
          subtitle: `${goal.quarter} · Action milestone`,
          domain: goal.domain,
          areaId: goal.areaId,
          quarter: goal.quarter,
          dueDate: goal.dueDate,
          statusLabel: isStepDone ? 'completed' : 'in progress',
          completed: isStepDone,
          overdue: !isStepDone && goal.dueDate < todayIso,
          progressPct: isStepDone ? 100 : 0,
          projectRef: goal,
          parentGoalIds: [goalNodeId],
        });
      });
    }
  }

  const cappedMilestones = milestoneList.slice(0, 12);

  // Select linked tasks (prefer explicit projectId match, then areaId match for active tasks)
  const linkedTasksPool: {
    task: TaskItem;
    parentNodeId: string;
  }[] = [];
  const seenTaskIds = new Set<string>();

  for (const task of filteredTasks) {
    if (linkedTasksPool.length >= 14) break;
    if (task.projectId) {
      const targetMilestone = cappedMilestones.find((m) => m.sourceId === task.projectId);
      const targetGoal = goalSlice.find((g) => g.id === task.projectId);
      if (targetMilestone) {
        seenTaskIds.add(task.id);
        linkedTasksPool.push({ task, parentNodeId: targetMilestone.nodeId });
      } else if (targetGoal) {
        seenTaskIds.add(task.id);
        linkedTasksPool.push({ task, parentNodeId: `goal:${targetGoal.id}` });
      }
    }
  }

  for (const task of filteredTasks) {
    if (linkedTasksPool.length >= 12) break;
    if (seenTaskIds.has(task.id)) continue;
    const areaMilestone = cappedMilestones.find((m) => m.areaId === task.areaId);
    if (areaMilestone) {
      seenTaskIds.add(task.id);
      linkedTasksPool.push({ task, parentNodeId: areaMilestone.nodeId });
    }
  }

  const maxRows = Math.max(1, goalSlice.length, cappedMilestones.length, linkedTasksPool.length);
  const height = Math.max(216, topPad + maxRows * (nodeHeight + rowGap) + 12);

  const computeCenteredY = (index: number, count: number) => {
    if (count <= 0) return topPad;
    const totalColHeight = count * nodeHeight + (count - 1) * rowGap;
    const available = height - topPad - 12;
    const offset = Math.max(0, (available - totalColHeight) / 2);
    return topPad + offset + index * (nodeHeight + rowGap);
  };

  goalSlice.forEach((goal, idx) => {
    const pct = calculateProjectProgress(goal, tasks);
    nodes.push({
      id: `goal:${goal.id}`,
      sourceId: goal.id,
      kind: 'goal',
      title: goal.title,
      subtitle: `${goal.quarter} · Goal`,
      domain: goal.domain,
      areaId: goal.areaId,
      quarter: goal.quarter,
      dueDate: goal.dueDate,
      statusLabel: goal.status.replace('_', ' '),
      completed: goal.status === 'completed',
      overdue: goal.status !== 'completed' && goal.dueDate < todayIso,
      progressPct: pct,
      column: 0,
      x: colPositions[0].x,
      y: computeCenteredY(idx, goalSlice.length),
      width: colPositions[0].w,
      height: nodeHeight,
      projectRef: goal,
    });
  });

  cappedMilestones.forEach((ms, idx) => {
    nodes.push({
      id: ms.nodeId,
      sourceId: ms.sourceId,
      kind: 'milestone',
      title: ms.title,
      subtitle: ms.subtitle,
      domain: ms.domain,
      areaId: ms.areaId,
      quarter: ms.quarter,
      dueDate: ms.dueDate,
      statusLabel: ms.statusLabel,
      completed: ms.completed,
      overdue: ms.overdue,
      progressPct: ms.progressPct,
      column: 1,
      x: colPositions[1].x,
      y: computeCenteredY(idx, cappedMilestones.length),
      width: colPositions[1].w,
      height: nodeHeight,
      projectRef: ms.projectRef,
    });

    ms.parentGoalIds.forEach((gId) => {
      edges.push({
        id: `e:${gId}->${ms.nodeId}`,
        sourceId: gId,
        targetId: ms.nodeId,
        domain: ms.domain,
        completed: ms.completed,
      });
    });
  });

  linkedTasksPool.forEach(({ task, parentNodeId }, idx) => {
    const taskNodeId = `task:${task.id}`;
    nodes.push({
      id: taskNodeId,
      sourceId: task.id,
      kind: 'task',
      title: task.title,
      subtitle: `${task.priority === 'now' ? 'Now' : task.priority === 'high' ? 'High' : 'Task'} · ${task.dueDate}`,
      domain: task.domain,
      areaId: task.areaId,
      dueDate: task.dueDate,
      statusLabel: task.status === 'done' ? 'done' : task.status === 'doing' ? 'doing' : 'to do',
      completed: task.status === 'done',
      overdue: task.status !== 'done' && task.dueDate < todayIso,
      progressPct: task.status === 'done' ? 100 : 0,
      column: 2,
      x: colPositions[2].x,
      y: computeCenteredY(idx, linkedTasksPool.length),
      width: colPositions[2].w,
      height: nodeHeight,
      taskRef: task,
    });

    edges.push({
      id: `e:${parentNodeId}->${taskNodeId}`,
      sourceId: parentNodeId,
      targetId: taskNodeId,
      domain: task.domain,
      completed: task.status === 'done',
    });
  });

  // Build transitive upstream + downstream connected node sets so hovering a Goal illuminates its full chain
  const forward = new Map<string, string[]>();
  const backward = new Map<string, string[]>();
  for (const edge of edges) {
    forward.set(edge.sourceId, [...(forward.get(edge.sourceId) ?? []), edge.targetId]);
    backward.set(edge.targetId, [...(backward.get(edge.targetId) ?? []), edge.sourceId]);
  }

  const connectedByNodeId: Record<string, string[]> = {};
  for (const node of nodes) {
    const visited = new Set<string>([node.id]);
    const walkDown = [node.id];
    while (walkDown.length > 0) {
      const cur = walkDown.pop() as string;
      for (const nxt of forward.get(cur) ?? []) {
        if (!visited.has(nxt)) {
          visited.add(nxt);
          walkDown.push(nxt);
        }
      }
    }
    const walkUp = [node.id];
    while (walkUp.length > 0) {
      const cur = walkUp.pop() as string;
      for (const prev of backward.get(cur) ?? []) {
        if (!visited.has(prev)) {
          visited.add(prev);
          walkUp.push(prev);
        }
      }
    }
    connectedByNodeId[node.id] = Array.from(visited);
  }

  return {
    nodes,
    edges,
    connectedByNodeId,
    width,
    height,
    goalCount: goalSlice.length,
    milestoneCount: cappedMilestones.length,
    taskCount: linkedTasksPool.length,
  };
}

// ============================================================================
// 3. KNOWLEDGE CONSTELLATION MAP MODEL
// ============================================================================

export type ConstellationEdgeType = 'area' | 'topic' | 'project';

export interface ConstellationClusterHub {
  id: string;
  areaId: string;
  label: string;
  domain: DomainType;
  x: number;
  y: number;
  count: number;
}

export interface ConstellationVaultNode {
  id: string;
  entryId: string;
  title: string;
  kind: VaultEntry['kind'];
  topic: string;
  areaId: string;
  domain: DomainType;
  favorite: boolean;
  createdDate: string;
  x: number;
  y: number;
  radius: number;
  degree: number;
  entry: VaultEntry;
}

export interface ConstellationProjectAnchor {
  id: string;
  projectId: string;
  title: string;
  domain: DomainType;
  areaId: string;
  x: number;
  y: number;
}

export interface ConstellationLinkEdge {
  id: string;
  sourceId: string;
  targetId: string;
  edgeType: ConstellationEdgeType;
  label?: string;
}

export interface KnowledgeConstellationModel {
  width: number;
  height: number;
  clusters: ConstellationClusterHub[];
  nodes: ConstellationVaultNode[];
  projectAnchors: ConstellationProjectAnchor[];
  edges: ConstellationLinkEdge[];
  connectedByNodeId: Record<string, string[]>;
}

export function buildKnowledgeConstellationModel(options: {
  entries: VaultEntry[];
  projects?: ProjectOrGoal[];
}): KnowledgeConstellationModel {
  const { entries, projects = [] } = options;
  const width = 760;
  const height = 280;
  const cx = width / 2;
  const cy = height / 2;

  const usableEntries = entries.filter((e) => e.kind !== 'inbox').slice(0, 48);
  const byArea = new Map<string, VaultEntry[]>();
  for (const entry of usableEntries) {
    const areaKey = entry.areaId || 'knowledge';
    byArea.set(areaKey, [...(byArea.get(areaKey) ?? []), entry]);
  }

  const areaIds = Array.from(byArea.keys());
  const clusters: ConstellationClusterHub[] = [];
  const nodes: ConstellationVaultNode[] = [];
  const projectAnchors: ConstellationProjectAnchor[] = [];
  const edges: ConstellationLinkEdge[] = [];

  const hubRadius = areaIds.length <= 1 ? 0 : Math.min(102, 58 + areaIds.length * 7);

  areaIds.forEach((areaId, idx) => {
    const areaInfo = LIFE_AREAS.find((a) => a.id === areaId);
    const domain: DomainType = areaInfo?.domain ?? 'life';
    const label = areaInfo?.name ?? areaId;
    const angle =
      areaIds.length === 1 ? -Math.PI / 2 : -Math.PI / 2 + (idx / areaIds.length) * Math.PI * 2;
    const hx = cx + hubRadius * Math.cos(angle);
    const hy = cy + hubRadius * Math.sin(angle);
    const areaEntries = byArea.get(areaId) ?? [];
    const clusterId = `cluster:${areaId}`;

    clusters.push({
      id: clusterId,
      areaId,
      label,
      domain,
      x: hx,
      y: hy,
      count: areaEntries.length,
    });

    const ringCount = areaEntries.length;
    areaEntries.forEach((entry, nIdx) => {
      const localAngle = angle + ((nIdx + 0.5) / Math.max(1, ringCount) - 0.5) * Math.PI * 1.45;
      const dist = 30 + (nIdx % 3) * 15;
      const nx = Math.max(32, Math.min(width - 32, hx + dist * Math.cos(localAngle)));
      const ny = Math.max(26, Math.min(height - 26, hy + dist * Math.sin(localAngle)));
      const nodeId = `note:${entry.id}`;

      nodes.push({
        id: nodeId,
        entryId: entry.id,
        title: entry.title,
        kind: entry.kind,
        topic: entry.topic || 'General',
        areaId,
        domain,
        favorite: entry.favorite,
        createdDate: entry.createdDate,
        x: nx,
        y: ny,
        radius: entry.favorite ? 4.5 : 3.2,
        degree: 1,
        entry,
      });

      edges.push({
        id: `area:${clusterId}->${nodeId}`,
        sourceId: clusterId,
        targetId: nodeId,
        edgeType: 'area',
      });
    });
  });

  // Connect entries sharing the exact normalized topic (other than generic 'general')
  const topicBuckets = new Map<string, ConstellationVaultNode[]>();
  for (const node of nodes) {
    const norm = node.topic.trim().toLowerCase();
    if (!norm || norm === 'general') continue;
    topicBuckets.set(norm, [...(topicBuckets.get(norm) ?? []), node]);
  }
  for (const [topicKey, group] of topicBuckets.entries()) {
    if (group.length < 2) continue;
    for (let i = 0; i < group.length - 1; i += 1) {
      edges.push({
        id: `topic:${topicKey}:${group[i].id}->${group[i + 1].id}`,
        sourceId: group[i].id,
        targetId: group[i + 1].id,
        edgeType: 'topic',
        label: group[i].topic,
      });
    }
  }

  // Link notes to matching active/recent projects by areaId or keyword overlap
  const activeProjects = projects.slice(0, 12);
  activeProjects.forEach((proj, pIdx) => {
    const matchingNotes = nodes.filter((node) => {
      if (node.areaId === proj.areaId) return true;
      const words = proj.title
        .toLowerCase()
        .split(/\s+/)
        .filter((w) => w.length >= 4);
      const hay = `${node.title} ${node.topic} ${node.entry.body}`.toLowerCase();
      return words.some((w) => hay.includes(w));
    });
    if (matchingNotes.length === 0) return;

    const cluster = clusters.find((c) => c.areaId === proj.areaId);
    const baseAngle = cluster
      ? Math.atan2(cluster.y - cy, cluster.x - cx)
      : (pIdx / Math.max(1, activeProjects.length)) * Math.PI * 2;
    const anchorRadius = Math.max(36, hubRadius - 32);
    const px = Math.max(36, Math.min(width - 36, cx + anchorRadius * Math.cos(baseAngle + 0.22)));
    const py = Math.max(28, Math.min(height - 28, cy + anchorRadius * Math.sin(baseAngle + 0.22)));
    const anchorId = `project:${proj.id}`;

    projectAnchors.push({
      id: anchorId,
      projectId: proj.id,
      title: proj.title,
      domain: proj.domain,
      areaId: proj.areaId,
      x: px,
      y: py,
    });

    matchingNotes.slice(0, 4).forEach((noteNode) => {
      edges.push({
        id: `proj:${anchorId}->${noteNode.id}`,
        sourceId: anchorId,
        targetId: noteNode.id,
        edgeType: 'project',
        label: proj.title,
      });
    });
  });

  // Compute node degree & connected neighborhood lookup
  const adj = new Map<string, Set<string>>();
  for (const edge of edges) {
    if (!adj.has(edge.sourceId)) adj.set(edge.sourceId, new Set());
    if (!adj.has(edge.targetId)) adj.set(edge.targetId, new Set());
    adj.get(edge.sourceId)?.add(edge.targetId);
    adj.get(edge.targetId)?.add(edge.sourceId);
  }

  for (const node of nodes) {
    node.degree = adj.get(node.id)?.size ?? 0;
  }

  const connectedByNodeId: Record<string, string[]> = {};
  for (const [id, set] of adj.entries()) {
    connectedByNodeId[id] = [id, ...Array.from(set)];
  }

  return {
    width,
    height,
    clusters,
    nodes,
    projectAnchors,
    edges,
    connectedByNodeId,
  };
}

export { TIMELINE_END_MINUTES, TIMELINE_START_MINUTES };

// ============================================================================
// 4. REVIEW STUDIO — MULTI-DOMAIN EXECUTION RADAR MODEL
// ============================================================================

export type ExecutionRadarDomainId = 'tasks' | 'habits' | 'focus' | 'goals' | 'finance_study';

export interface ExecutionRadarAxis {
  id: ExecutionRadarDomainId;
  label: string;
  shortLabel: string;
  currentScore: number; // 0..100
  previousScore: number; // 0..100
  deltaScore: number; // currentScore - previousScore
  currentDisplay: string;
  previousDisplay: string;
  deltaDisplay: string;
  detail: string;
  hasCurrentData: boolean;
  hasPreviousData: boolean;
}

export interface ExecutionRadarModel {
  axes: ExecutionRadarAxis[];
  currentOverallAvg: number | null;
  previousOverallAvg: number | null;
  overallDeltaPts: number | null;
  currentPeriodLabel: string;
  previousPeriodLabel: string;
  activeDomainCount: number;
}

function formatSignedPtsDelta(diff: number, hasCurrent: boolean, hasPrevious: boolean): string {
  if (!hasCurrent && !hasPrevious) return '—';
  if (hasCurrent && !hasPrevious) return 'New';
  if (diff === 0) return '0 pts';
  return `${diff > 0 ? '+' : ''}${diff} pts`;
}

function formatHoursDecimal(minutes: number): string {
  const hours = minutes / 60;
  return `${hours.toFixed(1)}h`;
}

function computeFinanceRetentionScore(income: number, expense: number): {
  score: number;
  hasData: boolean;
  marginPct: number | null;
} {
  if (income > 0) {
    const marginPct = Math.round(((income - expense) / income) * 100);
    return {
      score: Math.max(0, Math.min(100, marginPct)),
      hasData: true,
      marginPct,
    };
  }
  if (expense > 0) {
    return { score: 0, hasData: true, marginPct: -100 };
  }
  return { score: 0, hasData: false, marginPct: null };
}

function computeProjectProgressAsOf(
  project: ProjectOrGoal,
  tasks: TaskItem[],
  asOfDateIso: string,
): number | null {
  const linkedTasks = tasks.filter((t) => t.projectId === project.id);
  const eligibleTasks = linkedTasks.filter((t) => !t.dueDate || t.dueDate <= asOfDateIso);

  if (eligibleTasks.length > 0) {
    const done = eligibleTasks.filter((t) => t.status === 'done').length;
    return Math.round((done / eligibleTasks.length) * 100);
  }
  if (linkedTasks.length > 0) {
    // Project only has tasks scheduled after asOfDateIso
    return 0;
  }
  if (project.status === 'completed' && project.dueDate && project.dueDate > asOfDateIso) {
    return Math.min(90, calculateProjectProgress(project, tasks) ?? 50);
  }
  return calculateProjectProgress(project, tasks);
}

export function buildExecutionRadarModel(options: {
  data: WorkspaceData;
  bounds: ReviewPeriodBounds;
  prevBounds: ReviewPeriodBounds;
  analytics: ReviewAnalyticsBundle;
  focusTelemetry: PeriodFocusTelemetry;
  prevFocusTelemetry: PeriodFocusTelemetry;
  enabledModules: OptionalModuleId[];
  currencyCode?: CurrencyCode;
  domainFilter?: 'all' | DomainType;
}): ExecutionRadarModel {
  const {
    data,
    bounds,
    prevBounds,
    analytics,
    focusTelemetry,
    prevFocusTelemetry,
    enabledModules,
    currencyCode = 'USD',
    domainFilter = 'all',
  } = options;

  // 1. Tasks axis
  const taskHasCur = analytics.current.tasksDue > 0;
  const taskHasPrev = analytics.previous.tasksDue > 0;
  const taskCurScore = analytics.current.completionRate ?? 0;
  const taskPrevScore = analytics.previous.completionRate ?? 0;
  const tasksAxis: ExecutionRadarAxis = {
    id: 'tasks',
    label: 'Tasks',
    shortLabel: 'Tasks',
    currentScore: taskCurScore,
    previousScore: taskPrevScore,
    deltaScore: taskCurScore - taskPrevScore,
    currentDisplay: taskHasCur
      ? `${taskCurScore}% (${analytics.current.tasksCompleted}/${analytics.current.tasksDue})`
      : 'No tasks',
    previousDisplay: taskHasPrev
      ? `${taskPrevScore}% (${analytics.previous.tasksCompleted}/${analytics.previous.tasksDue})`
      : 'No tasks',
    deltaDisplay: formatSignedPtsDelta(taskCurScore - taskPrevScore, taskHasCur, taskHasPrev),
    detail: 'Completion rate of tasks scheduled in the period',
    hasCurrentData: taskHasCur,
    hasPreviousData: taskHasPrev,
  };

  // 2. Habits axis
  const habitHasCur = analytics.current.habitPossible > 0;
  const habitHasPrev = analytics.previous.habitPossible > 0;
  const habitCurScore = analytics.current.habitAdherenceRate ?? 0;
  const habitPrevScore = analytics.previous.habitAdherenceRate ?? 0;
  const habitsAxis: ExecutionRadarAxis = {
    id: 'habits',
    label: 'Habits',
    shortLabel: 'Habits',
    currentScore: habitCurScore,
    previousScore: habitPrevScore,
    deltaScore: habitCurScore - habitPrevScore,
    currentDisplay: habitHasCur
      ? `${habitCurScore}% (${analytics.current.habitCheckIns}/${analytics.current.habitPossible})`
      : 'No habits',
    previousDisplay: habitHasPrev
      ? `${habitPrevScore}% (${analytics.previous.habitCheckIns}/${analytics.previous.habitPossible})`
      : 'No habits',
    deltaDisplay: formatSignedPtsDelta(habitCurScore - habitPrevScore, habitHasCur, habitHasPrev),
    detail: 'Positive habit check-ins against elapsed period days',
    hasCurrentData: habitHasCur,
    hasPreviousData: habitHasPrev,
  };

  // 3. Focus Hours axis
  const focusHasCur = focusTelemetry.plannedMinutes > 0;
  const focusHasPrev = prevFocusTelemetry.plannedMinutes > 0;
  const focusCurScore = focusHasCur
    ? Math.min(100, Math.round((focusTelemetry.loggedMinutes / focusTelemetry.plannedMinutes) * 100))
    : 0;
  const focusPrevScore = focusHasPrev
    ? Math.min(
        100,
        Math.round((prevFocusTelemetry.loggedMinutes / prevFocusTelemetry.plannedMinutes) * 100),
      )
    : 0;
  const loggedDiffHours = (focusTelemetry.loggedMinutes - prevFocusTelemetry.loggedMinutes) / 60;
  const focusDeltaLabel =
    !focusHasCur && !focusHasPrev
      ? '—'
      : focusHasCur && !focusHasPrev
        ? `+${formatHoursDecimal(focusTelemetry.loggedMinutes)}`
        : `${loggedDiffHours > 0 ? '+' : ''}${loggedDiffHours.toFixed(1)}h`;

  const focusAxis: ExecutionRadarAxis = {
    id: 'focus',
    label: 'Focus Hours',
    shortLabel: 'Focus',
    currentScore: focusCurScore,
    previousScore: focusPrevScore,
    deltaScore: focusCurScore - focusPrevScore,
    currentDisplay: focusHasCur
      ? `${formatHoursDecimal(focusTelemetry.loggedMinutes)} / ${formatHoursDecimal(focusTelemetry.plannedMinutes)}`
      : '0.0h logged',
    previousDisplay: focusHasPrev
      ? `${formatHoursDecimal(prevFocusTelemetry.loggedMinutes)} / ${formatHoursDecimal(prevFocusTelemetry.plannedMinutes)}`
      : '0.0h logged',
    deltaDisplay: focusDeltaLabel,
    detail: 'Completed vs planned focus blocks and timed tasks',
    hasCurrentData: focusHasCur,
    hasPreviousData: focusHasPrev,
  };

  // 4. Goals axis
  const scopedProjects = data.projects.filter((p) => {
    if (domainFilter !== 'all' && p.domain !== domainFilter) return false;
    if (p.domain === 'student' && !isModuleEnabled(enabledModules, 'academics')) return false;
    if (p.domain === 'agency' && !isModuleEnabled(enabledModules, 'agency')) return false;
    return true;
  });
  const curGoalScores = scopedProjects
    .map((p) => calculateProjectProgress(p, data.tasks))
    .filter((v): v is number => v !== null);
  const prevGoalScores = scopedProjects
    .map((p) => computeProjectProgressAsOf(p, data.tasks, prevBounds.endDate))
    .filter((v): v is number => v !== null);

  const goalsHasCur = curGoalScores.length > 0;
  const goalsHasPrev = prevGoalScores.length > 0;
  const goalsCurScore = goalsHasCur
    ? Math.round(curGoalScores.reduce((s, v) => s + v, 0) / curGoalScores.length)
    : 0;
  const goalsPrevScore = goalsHasPrev
    ? Math.round(prevGoalScores.reduce((s, v) => s + v, 0) / prevGoalScores.length)
    : 0;
  const doneGoalsCount = scopedProjects.filter((p) => p.status === 'completed').length;

  const goalsAxis: ExecutionRadarAxis = {
    id: 'goals',
    label: 'Goals',
    shortLabel: 'Goals',
    currentScore: goalsCurScore,
    previousScore: goalsPrevScore,
    deltaScore: goalsCurScore - goalsPrevScore,
    currentDisplay: goalsHasCur
      ? `${goalsCurScore}% (${doneGoalsCount}/${scopedProjects.length} done)`
      : 'No goals',
    previousDisplay: goalsHasPrev ? `${goalsPrevScore}% baseline` : 'No goals',
    deltaDisplay: formatSignedPtsDelta(goalsCurScore - goalsPrevScore, goalsHasCur, goalsHasPrev),
    detail: 'Average milestone and project progress across active goals',
    hasCurrentData: goalsHasCur,
    hasPreviousData: goalsHasPrev,
  };

  // 5. Finance / Study axis (strictly module-gated & data-backed)
  const financeOn = isModuleEnabled(enabledModules, 'finance');
  const academicsOn = isModuleEnabled(enabledModules, 'academics');

  const curFin = computeFinanceRetentionScore(
    analytics.current.financeIncome,
    analytics.current.financeExpense,
  );
  // Previous month fallback parity if monthly horizon
  let prevFinIncome = analytics.previous.financeIncome;
  let prevFinExpense = analytics.previous.financeExpense;
  if (bounds.horizon === 'monthly' && prevFinIncome === 0 && prevFinExpense === 0) {
    const prevMonthSummary = calculateFinanceSummary(
      data.finance,
      prevBounds.startDate.slice(0, 7),
    );
    prevFinIncome = prevMonthSummary.monthlyIncome;
    prevFinExpense = prevMonthSummary.monthlyExpense;
  }
  const prevFin = computeFinanceRetentionScore(prevFinIncome, prevFinExpense);

  const curStudyTasks = data.tasks.filter(
    (t) =>
      t.domain === 'student' &&
      t.dueDate >= bounds.startDate &&
      t.dueDate <= bounds.endDate,
  );
  const prevStudyTasks = data.tasks.filter(
    (t) =>
      t.domain === 'student' &&
      t.dueDate >= prevBounds.startDate &&
      t.dueDate <= prevBounds.endDate,
  );
  const curStudyDone = curStudyTasks.filter((t) => t.status === 'done').length;
  const prevStudyDone = prevStudyTasks.filter((t) => t.status === 'done').length;
  const maxGpa = data.gpaScale === '5.0_ph' ? 5.0 : 4.0;
  const activeGpa = academicsOn ? calculateGPA(data.courses, data.gpaScale).gpa : null;
  const gpaScore = activeGpa !== null ? Math.min(100, Math.round((activeGpa / maxGpa) * 100)) : null;

  const studyHasCur = academicsOn && (curStudyTasks.length > 0 || gpaScore !== null);
  const studyHasPrev = academicsOn && (prevStudyTasks.length > 0 || gpaScore !== null);
  const studyCurScore =
    curStudyTasks.length > 0
      ? Math.round((curStudyDone / curStudyTasks.length) * 100)
      : (gpaScore ?? 0);
  const studyPrevScore =
    prevStudyTasks.length > 0
      ? Math.round((prevStudyDone / prevStudyTasks.length) * 100)
      : (gpaScore ?? 0);

  let fifthAxis: ExecutionRadarAxis;
  if (domainFilter === 'student' || (academicsOn && !financeOn)) {
    fifthAxis = {
      id: 'finance_study',
      label: 'Study',
      shortLabel: 'Study',
      currentScore: studyCurScore,
      previousScore: studyPrevScore,
      deltaScore: studyCurScore - studyPrevScore,
      currentDisplay:
        curStudyTasks.length > 0
          ? `${studyCurScore}% (${curStudyDone}/${curStudyTasks.length})${activeGpa !== null ? ` · GPA ${activeGpa.toFixed(2)}` : ''}`
          : activeGpa !== null
            ? `GPA ${activeGpa.toFixed(2)}`
            : 'No study logs',
      previousDisplay:
        prevStudyTasks.length > 0
          ? `${studyPrevScore}% (${prevStudyDone}/${prevStudyTasks.length})`
          : activeGpa !== null
            ? `GPA ${activeGpa.toFixed(2)}`
            : 'No study logs',
      deltaDisplay: formatSignedPtsDelta(
        studyCurScore - studyPrevScore,
        studyHasCur,
        studyHasPrev,
      ),
      detail: 'Coursework task execution rate & active GPA standing',
      hasCurrentData: studyHasCur,
      hasPreviousData: studyHasPrev,
    };
  } else if (financeOn && (!academicsOn || domainFilter === 'life' || domainFilter === 'agency')) {
    const netDiff = analytics.current.financeNet - (prevFinIncome - prevFinExpense);
    fifthAxis = {
      id: 'finance_study',
      label: 'Finance',
      shortLabel: 'Finance',
      currentScore: curFin.score,
      previousScore: prevFin.score,
      deltaScore: curFin.score - prevFin.score,
      currentDisplay: curFin.hasData
        ? `${formatCurrency(analytics.current.financeNet, currencyCode, { compact: true, signed: true })} (${curFin.score}% margin)`
        : 'No ledger entries',
      previousDisplay: prevFin.hasData
        ? `${formatCurrency(prevFinIncome - prevFinExpense, currencyCode, { compact: true, signed: true })} (${prevFin.score}% margin)`
        : 'No ledger entries',
      deltaDisplay:
        !curFin.hasData && !prevFin.hasData
          ? '—'
          : formatCurrency(netDiff, currencyCode, { compact: true, signed: true }),
      detail: 'Cash retention ratio from recorded inflow vs outflow',
      hasCurrentData: curFin.hasData,
      hasPreviousData: prevFin.hasData,
    };
  } else if (financeOn && academicsOn) {
    const curParts = [
      ...(curFin.hasData ? [curFin.score] : []),
      ...(studyHasCur ? [studyCurScore] : []),
    ];
    const prevParts = [
      ...(prevFin.hasData ? [prevFin.score] : []),
      ...(studyHasPrev ? [studyPrevScore] : []),
    ];
    const hasCur = curParts.length > 0;
    const hasPrev = prevParts.length > 0;
    const curCombo = hasCur
      ? Math.round(curParts.reduce((s, v) => s + v, 0) / curParts.length)
      : 0;
    const prevCombo = hasPrev
      ? Math.round(prevParts.reduce((s, v) => s + v, 0) / prevParts.length)
      : 0;
    const curBits: string[] = [];
    if (curFin.hasData) {
      curBits.push(
        `Net ${formatCurrency(analytics.current.financeNet, currencyCode, { compact: true, signed: true })}`,
      );
    }
    if (curStudyTasks.length > 0) {
      curBits.push(`Study ${curStudyDone}/${curStudyTasks.length}`);
    } else if (activeGpa !== null) {
      curBits.push(`GPA ${activeGpa.toFixed(2)}`);
    }
    const prevBits: string[] = [];
    if (prevFin.hasData) {
      prevBits.push(
        `Net ${formatCurrency(prevFinIncome - prevFinExpense, currencyCode, { compact: true, signed: true })}`,
      );
    }
    if (prevStudyTasks.length > 0) {
      prevBits.push(`Study ${prevStudyDone}/${prevStudyTasks.length}`);
    } else if (activeGpa !== null) {
      prevBits.push(`GPA ${activeGpa.toFixed(2)}`);
    }

    fifthAxis = {
      id: 'finance_study',
      label: 'Finance / Study',
      shortLabel: 'Fin / Study',
      currentScore: curCombo,
      previousScore: prevCombo,
      deltaScore: curCombo - prevCombo,
      currentDisplay: curBits.length > 0 ? curBits.join(' · ') : 'No logs',
      previousDisplay: prevBits.length > 0 ? prevBits.join(' · ') : 'No logs',
      deltaDisplay: formatSignedPtsDelta(curCombo - prevCombo, hasCur, hasPrev),
      detail: 'Blended cash margin & coursework execution score',
      hasCurrentData: hasCur,
      hasPreviousData: hasPrev,
    };
  } else {
    // Both optional modules disabled: track Vault & Health output honestly
    const curNotes = analytics.current.vaultEntriesCreated;
    const prevNotes = analytics.previous.vaultEntriesCreated;
    const hasCur = curNotes > 0;
    const hasPrev = prevNotes > 0;
    const curScore = hasCur ? Math.min(100, curNotes * 20) : 0;
    const prevScore = hasPrev ? Math.min(100, prevNotes * 20) : 0;
    const noteDiff = curNotes - prevNotes;
    fifthAxis = {
      id: 'finance_study',
      label: 'Knowledge',
      shortLabel: 'Vault',
      currentScore: curScore,
      previousScore: prevScore,
      deltaScore: curScore - prevScore,
      currentDisplay: `${curNotes} notes`,
      previousDisplay: `${prevNotes} notes`,
      deltaDisplay:
        !hasCur && !hasPrev ? '—' : `${noteDiff > 0 ? '+' : ''}${noteDiff} notes`,
      detail: 'Captured knowledge & health entries in period',
      hasCurrentData: hasCur,
      hasPreviousData: hasPrev,
    };
  }

  const axes: ExecutionRadarAxis[] = [tasksAxis, habitsAxis, focusAxis, goalsAxis, fifthAxis];
  const curActiveAxes = axes.filter((a) => a.hasCurrentData);
  const prevActiveAxes = axes.filter((a) => a.hasPreviousData);

  const currentOverallAvg =
    curActiveAxes.length > 0
      ? Math.round(
          curActiveAxes.reduce((sum, a) => sum + a.currentScore, 0) / curActiveAxes.length,
        )
      : null;
  const previousOverallAvg =
    prevActiveAxes.length > 0
      ? Math.round(
          prevActiveAxes.reduce((sum, a) => sum + a.previousScore, 0) / prevActiveAxes.length,
        )
      : null;

  return {
    axes,
    currentOverallAvg,
    previousOverallAvg,
    overallDeltaPts:
      currentOverallAvg !== null && previousOverallAvg !== null
        ? currentOverallAvg - previousOverallAvg
        : null,
    currentPeriodLabel: bounds.shortLabel,
    previousPeriodLabel: prevBounds.shortLabel,
    activeDomainCount: curActiveAxes.length,
  };
}

// ============================================================================
// 5. REVIEW STUDIO — TASK FLOW & CARRY-OVER SANKEY MODEL
// ============================================================================

export type TaskFlowOutcomeId = 'completed_on_time' | 'rescheduled_carried' | 'dropped';

export interface TaskFlowSampleItem {
  id: string;
  title: string;
  dueDate: string;
  subLabel: string;
}

export interface TaskFlowStream {
  id: TaskFlowOutcomeId;
  label: string;
  shortLabel: string;
  count: number;
  pctOfCommitted: number;
  breakdownText: string;
  items: TaskFlowSampleItem[];
  tone: 'success' | 'warning' | 'danger';
}

export interface TaskFlowSankeyModel {
  totalCommitted: number;
  scheduledInPeriodCount: number;
  carriedInOverdueCount: number;
  inboxTriagedCount: number;
  archivedDroppedCount: number;
  completedOnTimeCount: number;
  rescheduledCarriedCount: number;
  droppedCount: number;
  onTimeRatePct: number | null;
  carryOverRatePct: number | null;
  bottleneckSummary: string;
  streams: TaskFlowStream[];
}

export function buildTaskFlowSankeyModel(options: {
  tasks: TaskItem[];
  vault: VaultEntry[];
  bounds: ReviewPeriodBounds;
  domainFilter?: 'all' | DomainType;
  enabledModules?: OptionalModuleId[];
}): TaskFlowSankeyModel {
  const {
    tasks,
    vault,
    bounds,
    domainFilter = 'all',
    enabledModules = ['academics', 'agency', 'finance'],
  } = options;

  const academicsOn = isModuleEnabled(enabledModules, 'academics');
  const agencyOn = isModuleEnabled(enabledModules, 'agency');

  const scopedTasks = tasks.filter((t) => {
    if (t.domain === 'student' && !academicsOn) return false;
    if (t.domain === 'agency' && !agencyOn) return false;
    if (domainFilter !== 'all' && t.domain !== domainFilter) return false;
    return true;
  });

  const periodTasks = scopedTasks.filter(
    (t) => t.dueDate >= bounds.startDate && t.dueDate <= bounds.endDate,
  );
  const completedInPeriod = periodTasks.filter((t) => t.status === 'done');
  const unfinishedInPeriod = periodTasks.filter((t) => t.status !== 'done');

  // Overdue items carried in from prior dates and still unresolved
  const overdueCarriedIn = scopedTasks.filter(
    (t) => Boolean(t.dueDate) && t.dueDate < bounds.startDate && t.status !== 'done',
  );

  // Tasks triaged back to Inbox or dropped/archived during this review period
  const triageVaultInPeriod = vault.filter((v) => {
    if (v.topic !== 'Carry-over Triage') return false;
    if (!v.createdDate || v.createdDate < bounds.startDate || v.createdDate > bounds.endDate) {
      return false;
    }
    if (domainFilter !== 'all') {
      const areaDomain = LIFE_AREAS.find((a) => a.id === v.areaId)?.domain ?? 'life';
      if (areaDomain !== domainFilter) return false;
    }
    return true;
  });

  const inboxTriagedActive = triageVaultInPeriod.filter((v) => v.status !== 'archived');
  const droppedTriage = triageVaultInPeriod.filter((v) => v.status === 'archived');

  const completedCount = completedInPeriod.length;
  const carriedCount =
    unfinishedInPeriod.length + overdueCarriedIn.length + inboxTriagedActive.length;
  const droppedCount = droppedTriage.length;
  const totalCommitted = completedCount + carriedCount + droppedCount;

  const pct = (count: number) =>
    totalCommitted > 0 ? Math.round((count / totalCommitted) * 100) : 0;

  const carriedBreakdownParts: string[] = [];
  if (unfinishedInPeriod.length > 0) {
    carriedBreakdownParts.push(`${unfinishedInPeriod.length} open in period`);
  }
  if (overdueCarriedIn.length > 0) {
    carriedBreakdownParts.push(`${overdueCarriedIn.length} overdue carried in`);
  }
  if (inboxTriagedActive.length > 0) {
    carriedBreakdownParts.push(`${inboxTriagedActive.length} moved to Inbox`);
  }

  const carriedItems: TaskFlowSampleItem[] = [
    ...overdueCarriedIn.map((t) => ({
      id: t.id,
      title: t.title,
      dueDate: t.dueDate,
      subLabel: `Carried from ${t.dueDate}`,
    })),
    ...unfinishedInPeriod.map((t) => ({
      id: t.id,
      title: t.title,
      dueDate: t.dueDate,
      subLabel: `Open · due ${t.dueDate}`,
    })),
    ...inboxTriagedActive.map((v) => ({
      id: v.id,
      title: v.title,
      dueDate: v.createdDate,
      subLabel: `Triaged to Inbox · ${v.createdDate}`,
    })),
  ];

  const completedItems: TaskFlowSampleItem[] = completedInPeriod.map((t) => ({
    id: t.id,
    title: t.title,
    dueDate: t.dueDate,
    subLabel: `Completed · due ${t.dueDate}`,
  }));

  const droppedItems: TaskFlowSampleItem[] = droppedTriage.map((v) => ({
    id: v.id,
    title: v.title,
    dueDate: v.createdDate,
    subLabel: `Dropped / archived · ${v.createdDate}`,
  }));

  const onTimeRatePct = totalCommitted > 0 ? pct(completedCount) : null;
  const carryOverRatePct = totalCommitted > 0 ? pct(carriedCount) : null;

  let bottleneckSummary = 'No task commitments recorded for this period.';
  if (totalCommitted > 0) {
    if (carriedCount === 0 && droppedCount === 0) {
      bottleneckSummary = `100% of ${totalCommitted} commitments closed cleanly without carry-over.`;
    } else if (overdueCarriedIn.length > 0) {
      bottleneckSummary = `${carriedCount} of ${totalCommitted} commitments carried over, including ${overdueCarriedIn.length} overdue item${overdueCarriedIn.length === 1 ? '' : 's'} from prior periods.`;
    } else if (carriedCount > completedCount) {
      bottleneckSummary = `${carriedCount} of ${totalCommitted} commitments remain open or rescheduled (${pct(carriedCount)}% carry-over load).`;
    } else {
      bottleneckSummary = `${completedCount} closed on schedule (${pct(completedCount)}%) while ${carriedCount} carried over and ${droppedCount} dropped.`;
    }
  }

  return {
    totalCommitted,
    scheduledInPeriodCount: periodTasks.length,
    carriedInOverdueCount: overdueCarriedIn.length,
    inboxTriagedCount: inboxTriagedActive.length,
    archivedDroppedCount: droppedCount,
    completedOnTimeCount: completedCount,
    rescheduledCarriedCount: carriedCount,
    droppedCount,
    onTimeRatePct,
    carryOverRatePct,
    bottleneckSummary,
    streams: [
      {
        id: 'completed_on_time',
        label: 'Completed On-Time',
        shortLabel: 'On-Time',
        count: completedCount,
        pctOfCommitted: pct(completedCount),
        breakdownText:
          completedCount > 0
            ? `${completedCount} scheduled task${completedCount === 1 ? '' : 's'} closed within ${bounds.shortLabel}`
            : 'No completed tasks in period',
        items: completedItems,
        tone: 'success',
      },
      {
        id: 'rescheduled_carried',
        label: 'Rescheduled / Carried Over',
        shortLabel: 'Carried Over',
        count: carriedCount,
        pctOfCommitted: pct(carriedCount),
        breakdownText:
          carriedBreakdownParts.length > 0
            ? carriedBreakdownParts.join(' · ')
            : 'Zero carry-over bottleneck',
        items: carriedItems,
        tone: 'warning',
      },
      {
        id: 'dropped',
        label: 'Dropped',
        shortLabel: 'Dropped',
        count: droppedCount,
        pctOfCommitted: pct(droppedCount),
        breakdownText:
          droppedCount > 0
            ? `${droppedCount} commitment${droppedCount === 1 ? '' : 's'} pruned during triage`
            : 'No dropped commitments recorded',
        items: droppedItems,
        tone: 'danger',
      },
    ],
  };
}

// ============================================================================
// 6. HABITS — 30-DAY CONSISTENCY WAVEFORM & STREAK RHYTHM MODEL
// ============================================================================

export interface HabitWaveformDay {
  iso: string;
  shortDate: string;
  weekdayShort: string;
  weekdayIndex: number; // 0=Mon..6=Sun
  completedCount: number;
  scheduledCount: number;
  missedCount: number;
  slipCount: number;
  completionRatePct: number;
  rolling7AvgPct: number;
  streakMomentum: number;
  completedTitles: string[];
  slipTitles: string[];
}

export interface HabitWeekdayStat {
  weekdayIndex: number;
  label: string;
  avgRatePct: number;
  totalCheckoffs: number;
  totalScheduled: number;
  daysObserved: number;
}

export interface HabitWaveformModel {
  days: HabitWaveformDay[];
  weekdayProfile: HabitWeekdayStat[];
  strongestDay: HabitWeekdayStat | null;
  weakestDay: HabitWeekdayStat | null;
  totalCheckoffs: number;
  totalSlips: number;
  activeDaysCount: number;
  currentStreakDays: number;
  avgCompletionPct: number | null;
  goodHabitCount: number;
  badHabitCount: number;
  hasAnyLogs: boolean;
}

const WEEKDAY_MON_FIRST = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

export function buildHabitWaveformModel(options: {
  habits: HabitItem[];
  todayIso: string;
  daysCount?: number;
}): HabitWaveformModel {
  const { habits, todayIso, daysCount = 30 } = options;
  const safeDays = clampNumber(Math.floor(daysCount), 7, 90);
  const goodHabits = habits.filter((h) => h.polarity === 'good');
  const badHabits = habits.filter((h) => h.polarity === 'bad');

  const rawDays: Omit<HabitWaveformDay, 'rolling7AvgPct' | 'streakMomentum'>[] = [];
  let totalCheckoffs = 0;
  let totalSlips = 0;
  let activeDaysCount = 0;

  for (let offset = safeDays - 1; offset >= 0; offset -= 1) {
    const iso = addDaysIso(todayIso, -offset);
    const dt = new Date(`${iso}T12:00:00`);
    const jsDay = dt.getDay(); // 0=Sun..6=Sat
    const weekdayIndex = (jsDay + 6) % 7; // 0=Mon..6=Sun

    const completedTitles: string[] = [];
    const slipTitles: string[] = [];
    let scheduledCount = 0;
    let missedCount = 0;

    for (const h of goodHabits) {
      const doneToday = h.completedDates.includes(iso);
      if (doneToday) completedTitles.push(h.title);
      if (h.missedDates?.includes(iso)) missedCount += 1;

      if (h.scheduleDays && h.scheduleDays.length > 0) {
        const afterStart = !h.trackingStartDate || iso >= h.trackingStartDate;
        if (afterStart && h.scheduleDays.includes(jsDay)) {
          scheduledCount += 1;
        } else if (doneToday) {
          // Include bonus unscheduled completions so rate stays bounded
          scheduledCount += 1;
        }
      } else {
        scheduledCount += 1;
      }
    }

    for (const h of badHabits) {
      if (h.completedDates.includes(iso)) {
        slipTitles.push(h.title);
      }
    }

    const completedCount = completedTitles.length;
    const slipCount = slipTitles.length;
    totalCheckoffs += completedCount;
    totalSlips += slipCount;
    if (completedCount > 0) activeDaysCount += 1;

    const completionRatePct =
      scheduledCount > 0
        ? Math.min(100, Math.round((completedCount / scheduledCount) * 100))
        : 0;

    rawDays.push({
      iso,
      shortDate: iso.slice(5),
      weekdayShort: WEEKDAY_MON_FIRST[weekdayIndex],
      weekdayIndex,
      completedCount,
      scheduledCount,
      missedCount,
      slipCount,
      completionRatePct,
      completedTitles,
      slipTitles,
    });
  }

  let runningStreak = 0;
  const days: HabitWaveformDay[] = rawDays.map((day, idx) => {
    runningStreak = day.completedCount > 0 ? runningStreak + 1 : 0;
    const winStart = Math.max(0, idx - 6);
    const winSlice = rawDays.slice(winStart, idx + 1);
    const rollingSum = winSlice.reduce((sum, item) => sum + item.completionRatePct, 0);
    return {
      ...day,
      rolling7AvgPct: Math.round(rollingSum / Math.max(1, winSlice.length)),
      streakMomentum: runningStreak,
    };
  });

  // Trailing streak ending at todayIso (or yesterday if today not yet logged)
  let currentStreakDays = 0;
  if (days.length > 0) {
    let cursorIdx = days[days.length - 1].completedCount > 0 ? days.length - 1 : days.length - 2;
    while (cursorIdx >= 0 && days[cursorIdx].completedCount > 0) {
      currentStreakDays += 1;
      cursorIdx -= 1;
    }
  }

  const weekdayBuckets = WEEKDAY_MON_FIRST.map((label, weekdayIndex) => ({
    weekdayIndex,
    label,
    totalCheckoffs: 0,
    totalScheduled: 0,
    daysObserved: 0,
  }));

  for (const day of days) {
    if (day.scheduledCount > 0) {
      const b = weekdayBuckets[day.weekdayIndex];
      b.totalCheckoffs += day.completedCount;
      b.totalScheduled += day.scheduledCount;
      b.daysObserved += 1;
    }
  }

  const weekdayProfile: HabitWeekdayStat[] = weekdayBuckets.map((b) => ({
    weekdayIndex: b.weekdayIndex,
    label: b.label,
    avgRatePct:
      b.totalScheduled > 0 ? Math.min(100, Math.round((b.totalCheckoffs / b.totalScheduled) * 100)) : 0,
    totalCheckoffs: b.totalCheckoffs,
    totalScheduled: b.totalScheduled,
    daysObserved: b.daysObserved,
  }));

  const hasAnyLogs = totalCheckoffs > 0 || totalSlips > 0;
  const rankedWeekdays = weekdayProfile.filter((w) => w.totalScheduled > 0);
  const sortedBest = [...rankedWeekdays].sort(
    (a, b) => b.avgRatePct - a.avgRatePct || b.totalCheckoffs - a.totalCheckoffs,
  );
  const strongestDay = hasAnyLogs && sortedBest.length > 0 ? sortedBest[0] : null;
  const weakestDay =
    hasAnyLogs && sortedBest.length > 1 ? sortedBest[sortedBest.length - 1] : null;

  const avgCompletionPct =
    goodHabits.length > 0 && hasAnyLogs
      ? Math.round(days.reduce((sum, d) => sum + d.completionRatePct, 0) / days.length)
      : null;

  return {
    days,
    weekdayProfile,
    strongestDay,
    weakestDay,
    totalCheckoffs,
    totalSlips,
    activeDaysCount,
    currentStreakDays,
    avgCompletionPct,
    goodHabitCount: goodHabits.length,
    badHabitCount: badHabits.length,
    hasAnyLogs,
  };
}

// ============================================================================
// 7. FINANCE — CASHFLOW VELOCITY & RUNWAY SPARK-FLOW MODEL
// ============================================================================

export interface FinanceSparkPoint {
  iso: string;
  label: string;
  inflow: number;
  outflow: number;
  net: number;
  cumulativeNet: number;
  txCount: number;
  topDescription: string;
}

export interface FinanceCategoryShare {
  category: string;
  amount: number;
  percent: number;
}

export interface FinanceSparkFlowModel {
  currencyCode: CurrencyCode;
  points: FinanceSparkPoint[];
  totalBalance: number;
  monthlyIncome: number;
  monthlyExpense: number;
  monthlyNet: number;
  monthlySubscriptions: number;
  runwayMonths: number | null;
  runwayStatus: 'cash_positive' | 'burn_runway' | 'depleted' | 'no_flow';
  runwayLabel: string;
  inflowSharePct: number;
  outflowSharePct: number;
  savingsRatePct: number | null;
  topExpenseCategories: FinanceCategoryShare[];
  hasTransactions: boolean;
}

export function buildFinanceSparkFlowModel(options: {
  entries: FinanceEntry[];
  currencyCode: CurrencyCode;
  todayIso: string;
}): FinanceSparkFlowModel {
  const { entries, currencyCode, todayIso } = options;
  const monthPrefix = todayIso.slice(0, 7);
  const summary = calculateFinanceSummary(entries, monthPrefix);

  const transactions = entries
    .filter((e) => e.entryType === 'transaction' && Boolean(e.date))
    .sort((a, b) => a.date.localeCompare(b.date));

  // Anchor a 30-day window ending on todayIso (or latest recorded transaction if older history only)
  const latestTxDate = transactions[transactions.length - 1]?.date;
  const anchorEndIso =
    latestTxDate && latestTxDate < addDaysIso(todayIso, -29) ? latestTxDate : todayIso;
  const windowStartIso = addDaysIso(anchorEndIso, -29);

  const byIso = new Map<
    string,
    { inflow: number; outflow: number; txCount: number; topAmount: number; topDescription: string }
  >();
  for (const tx of transactions) {
    if (tx.date < windowStartIso || tx.date > anchorEndIso) continue;
    const prev = byIso.get(tx.date) ?? {
      inflow: 0,
      outflow: 0,
      txCount: 0,
      topAmount: -1,
      topDescription: '',
    };
    if (tx.txType === 'income') prev.inflow += tx.amount;
    else if (tx.txType === 'expense') prev.outflow += tx.amount;
    prev.txCount += 1;
    if (tx.amount > prev.topAmount) {
      prev.topAmount = tx.amount;
      prev.topDescription = tx.title;
    }
    byIso.set(tx.date, prev);
  }

  let cumulativeNet = 0;
  const points: FinanceSparkPoint[] = [];
  for (let i = 29; i >= 0; i -= 1) {
    const iso = addDaysIso(anchorEndIso, -i);
    const dayData = byIso.get(iso);
    const inflow = Math.round((dayData?.inflow ?? 0) * 100) / 100;
    const outflow = Math.round((dayData?.outflow ?? 0) * 100) / 100;
    const net = Math.round((inflow - outflow) * 100) / 100;
    cumulativeNet = Math.round((cumulativeNet + net) * 100) / 100;
    points.push({
      iso,
      label: iso.slice(5),
      inflow,
      outflow,
      net,
      cumulativeNet,
      txCount: dayData?.txCount ?? 0,
      topDescription: dayData?.topDescription || 'No activity',
    });
  }

  const totalFlow = Math.max(0, summary.monthlyIncome) + Math.max(0, summary.monthlyExpense);
  const inflowSharePct =
    totalFlow > 0 ? Math.round((Math.max(0, summary.monthlyIncome) / totalFlow) * 100) : 0;
  const outflowSharePct = totalFlow > 0 ? 100 - inflowSharePct : 0;
  const savingsRatePct =
    summary.monthlyIncome > 0
      ? Math.round((summary.monthlyNet / summary.monthlyIncome) * 100)
      : null;

  // Runway computed honestly from liquid balance and monthly net burn / fixed subscriptions
  const effectiveNetBurn =
    summary.monthlyNet < 0
      ? Math.abs(summary.monthlyNet)
      : summary.monthlyIncome === 0 && summary.monthlySubscriptions > 0
        ? summary.monthlySubscriptions
        : 0;

  let runwayMonths: number | null = null;
  let runwayStatus: FinanceSparkFlowModel['runwayStatus'] = 'no_flow';
  let runwayLabel = 'Awaiting cashflow';

  if (effectiveNetBurn > 0) {
    if (summary.totalBalance > 0) {
      runwayMonths = Number((summary.totalBalance / effectiveNetBurn).toFixed(1));
      runwayStatus = 'burn_runway';
      runwayLabel = `${runwayMonths} mo runway`;
    } else {
      runwayMonths = 0;
      runwayStatus = 'depleted';
      runwayLabel = '0.0 mo reserve';
    }
  } else if (summary.monthlyIncome > 0 || summary.monthlyExpense > 0) {
    runwayStatus = 'cash_positive';
    runwayLabel = 'Cashflow positive';
  }

  // Group top 3 expense categories + "Other" when >= 4 categories exist
  const exp = summary.expenseByCategory;
  let topExpenseCategories: FinanceCategoryShare[] = exp.slice(0, 4);
  if (exp.length > 4) {
    const top3 = exp.slice(0, 3);
    const restAmount = exp.slice(3).reduce((s, item) => s + item.amount, 0);
    const restPercent = Math.max(
      1,
      100 - top3.reduce((s, item) => s + item.percent, 0),
    );
    topExpenseCategories = [
      ...top3,
      { category: 'Other', amount: Math.round(restAmount * 100) / 100, percent: restPercent },
    ];
  }

  return {
    currencyCode,
    points,
    totalBalance: summary.totalBalance,
    monthlyIncome: summary.monthlyIncome,
    monthlyExpense: summary.monthlyExpense,
    monthlyNet: summary.monthlyNet,
    monthlySubscriptions: summary.monthlySubscriptions,
    runwayMonths,
    runwayStatus,
    runwayLabel,
    inflowSharePct,
    outflowSharePct,
    savingsRatePct,
    topExpenseCategories,
    hasTransactions: transactions.length > 0,
  };
}

// ============================================================================
// 8. AGENCY CRM — DEAL PIPELINE FUNNEL & WEIGHTED VALUE FLOW MODEL
// ============================================================================

export type AgencyFunnelStageId = 'lead' | 'proposal' | 'active' | 'completed';

export interface AgencyFunnelStage {
  id: AgencyFunnelStageId;
  filterStage: ClientStage;
  label: string;
  count: number;
  rawValue: number;
  weightedValue: number;
  cumulativeReachCount: number;
  conversionFromPrevPct: number | null;
  detailText: string;
  topClients: { id: string; company: string; monthlyValue: number; stage: ClientStage }[];
}

export interface AgencyFunnelModel {
  stages: AgencyFunnelStage[];
  totalDeals: number;
  rawOpenPipeline: number;
  weightedOpenPipeline: number;
  activeMrr: number;
  projectedRunRate: number;
  closedValue: number;
  leadToActiveConversionPct: number | null;
}

export function buildAgencyFunnelModel(options: {
  clients: AgencyClient[];
  currencyCode: CurrencyCode;
}): AgencyFunnelModel {
  const { clients } = options;

  const leadClients = clients.filter((c) => c.stage === 'lead');
  const discoveryClients = clients.filter((c) => c.stage === 'discovery');
  const proposalClients = clients.filter((c) => c.stage === 'proposal');
  const midFunnelClients = [...discoveryClients, ...proposalClients];
  const activeClients = clients.filter((c) => c.stage === 'active');
  const closedClients = clients.filter((c) => c.stage === 'completed');

  const sumVal = (list: AgencyClient[]) => list.reduce((s, c) => s + Math.max(0, c.monthlyValue), 0);

  const leadRaw = sumVal(leadClients);
  const leadWeighted = Math.round(leadRaw * 0.15);

  const midRaw = sumVal(midFunnelClients);
  const midWeighted = Math.round(
    sumVal(discoveryClients) * 0.3 + sumVal(proposalClients) * 0.55,
  );

  const activeRaw = sumVal(activeClients);
  const closedRaw = sumVal(closedClients);

  // Cumulative funnel reach ensures conversion stays in 0..100% even when deals enter mid-funnel
  const reachClosed = closedClients.length;
  const reachActive = activeClients.length + reachClosed;
  const reachProposal = midFunnelClients.length + reachActive;
  const reachLead = leadClients.length + reachProposal;

  const midDetailParts: string[] = [];
  if (discoveryClients.length > 0) midDetailParts.push(`${discoveryClients.length} discovery`);
  if (proposalClients.length > 0) midDetailParts.push(`${proposalClients.length} proposal`);

  const stages: AgencyFunnelStage[] = [
    {
      id: 'lead',
      filterStage: 'lead',
      label: 'Lead',
      count: leadClients.length,
      rawValue: leadRaw,
      weightedValue: leadWeighted,
      cumulativeReachCount: reachLead,
      conversionFromPrevPct: null,
      detailText: `${leadClients.length} prospect${leadClients.length === 1 ? '' : 's'} (15% wt)`,
      topClients: [...leadClients].sort((a, b) => b.monthlyValue - a.monthlyValue).slice(0, 3),
    },
    {
      id: 'proposal',
      filterStage: proposalClients.length > 0 ? 'proposal' : 'discovery',
      label: 'Proposal',
      count: midFunnelClients.length,
      rawValue: midRaw,
      weightedValue: midWeighted,
      cumulativeReachCount: reachProposal,
      conversionFromPrevPct:
        reachLead > 0 ? Math.round((reachProposal / reachLead) * 100) : null,
      detailText:
        midDetailParts.length > 0
          ? `${midDetailParts.join(' · ')} (30–55% wt)`
          : '0 in discovery/proposal',
      topClients: [...midFunnelClients].sort((a, b) => b.monthlyValue - a.monthlyValue).slice(0, 3),
    },
    {
      id: 'active',
      filterStage: 'active',
      label: 'Active',
      count: activeClients.length,
      rawValue: activeRaw,
      weightedValue: activeRaw,
      cumulativeReachCount: reachActive,
      conversionFromPrevPct:
        reachProposal > 0 ? Math.round((reachActive / reachProposal) * 100) : null,
      detailText: `${activeClients.length} live retainer${activeClients.length === 1 ? '' : 's'} (100% wt)`,
      topClients: [...activeClients].sort((a, b) => b.monthlyValue - a.monthlyValue).slice(0, 3),
    },
    {
      id: 'completed',
      filterStage: 'completed',
      label: 'Closed',
      count: closedClients.length,
      rawValue: closedRaw,
      weightedValue: closedRaw,
      cumulativeReachCount: reachClosed,
      conversionFromPrevPct:
        reachActive > 0 ? Math.round((reachClosed / reachActive) * 100) : null,
      detailText: `${closedClients.length} completed engagement${closedClients.length === 1 ? '' : 's'}`,
      topClients: [...closedClients].sort((a, b) => b.monthlyValue - a.monthlyValue).slice(0, 3),
    },
  ];

  const rawOpenPipeline = leadRaw + midRaw;
  const weightedOpenPipeline = leadWeighted + midWeighted;

  return {
    stages,
    totalDeals: clients.length,
    rawOpenPipeline,
    weightedOpenPipeline,
    activeMrr: activeRaw,
    projectedRunRate: activeRaw + weightedOpenPipeline,
    closedValue: closedRaw,
    leadToActiveConversionPct:
      reachLead > 0 ? Math.round((reachActive / reachLead) * 100) : null,
  };
}

// ============================================================================
// 9. ACADEMICS — COURSE LOAD & GRADE TRAJECTORY CURVE MODEL
// ============================================================================

export interface AcademicCoursePoint {
  courseId: string;
  code: string;
  name: string;
  semester: string;
  credits: number;
  creditSharePct: number;
  gradePoints: number;
  letterGrade: string;
  cumulativeGpa: number;
  courseStrengthPct: number;
  cumulativeStrengthPct: number;
  openTasksCount: number;
  upcomingExamsCount: number;
}

export interface AcademicDeadlineMarker {
  id: string;
  title: string;
  dueDate: string;
  courseCode: string;
  isExam: boolean;
  overdue: boolean;
  daysOffset: number;
}

export interface AcademicTrajectoryModel {
  gpaScale: GpaScale;
  overallGpa: number;
  overallStrengthPct: number;
  totalCredits: number;
  standingLabel: string;
  points: AcademicCoursePoint[];
  deadlines: AcademicDeadlineMarker[];
  overdueCount: number;
  upcomingExamCount: number;
  upcomingWorkCount: number;
}

function normalizeGpaToStrengthPct(gpa: number, scale: GpaScale): number {
  if (scale === '4.0') {
    return Math.round(clampNumber((gpa / 4.0) * 100, 0, 100));
  }
  return Math.round(clampNumber(((5.0 - gpa) / 4.0) * 100, 0, 100));
}

export function buildAcademicTrajectoryModel(options: {
  courses: StudentCourse[];
  tasks: TaskItem[];
  gpaScale: GpaScale;
  todayIso: string;
}): AcademicTrajectoryModel {
  const { courses, tasks, gpaScale, todayIso } = options;
  const summary = calculateGPA(courses, gpaScale);
  const studentTasks = tasks.filter((t) => t.domain === 'student');
  const openStudentTasks = studentTasks.filter((t) => t.status !== 'done');
  const totalCredits = courses.reduce((sum, c) => sum + Math.max(0.5, c.credits), 0);

  let runningWeightedSum = 0;
  let runningCredits = 0;
  const points: AcademicCoursePoint[] = courses.map((course) => {
    const credits = Math.max(0.5, course.credits);
    runningWeightedSum += course.gradePoints * credits;
    runningCredits += credits;
    const cumulativeGpa = Number((runningWeightedSum / Math.max(0.5, runningCredits)).toFixed(2));
    const linkedOpen = openStudentTasks.filter((t) => t.courseId === course.id);

    return {
      courseId: course.id,
      code: course.code,
      name: course.name,
      semester: course.semester || 'Current',
      credits: course.credits,
      creditSharePct: totalCredits > 0 ? Math.round((credits / totalCredits) * 100) : 0,
      gradePoints: course.gradePoints,
      letterGrade: course.letterGrade,
      cumulativeGpa,
      courseStrengthPct: normalizeGpaToStrengthPct(course.gradePoints, gpaScale),
      cumulativeStrengthPct: normalizeGpaToStrengthPct(cumulativeGpa, gpaScale),
      openTasksCount: linkedOpen.length,
      upcomingExamsCount: linkedOpen.filter((t) => t.isExam).length,
    };
  });

  const todayMs = new Date(`${todayIso}T12:00:00`).getTime();
  const horizonIso = addDaysIso(todayIso, 21);

  const deadlines: AcademicDeadlineMarker[] = openStudentTasks
    .filter((t) => t.dueDate <= horizonIso)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .map((task) => {
      const course = courses.find((c) => c.id === task.courseId);
      const dueMs = new Date(`${task.dueDate}T12:00:00`).getTime();
      const daysOffset = Math.round((dueMs - todayMs) / 86_400_000);
      return {
        id: task.id,
        title: task.title,
        dueDate: task.dueDate,
        courseCode: course?.code ?? 'GEN',
        isExam: Boolean(task.isExam),
        overdue: task.dueDate < todayIso,
        daysOffset,
      };
    });

  return {
    gpaScale,
    overallGpa: summary.gpa,
    overallStrengthPct:
      courses.length > 0 ? normalizeGpaToStrengthPct(summary.gpa, gpaScale) : 0,
    totalCredits: summary.totalCredits,
    standingLabel: summary.standingLabel,
    points,
    deadlines,
    overdueCount: openStudentTasks.filter((t) => t.dueDate < todayIso).length,
    upcomingExamCount: openStudentTasks.filter((t) => t.isExam).length,
    upcomingWorkCount: openStudentTasks.length,
  };
}

// ============================================================================
// 10. GYM — WEEKLY TRAINING VOLUME & MUSCLE-SPLIT BALANCE MODEL
// ============================================================================

export interface GymPlanDayInput {
  day: number; // 0=Mon..6=Sun
  title: string;
  focus: string;
  exercises: string[];
  rest: boolean;
}

export interface GymWeekdayVolumeNode {
  dayIndex: number; // 0=Mon..6=Sun
  shortDay: string;
  title: string;
  focus: string;
  rest: boolean;
  exerciseCount: number;
  logged28dCount: number;
  loggedTotalCount: number;
  isToday: boolean;
}

export interface GymFocusShare {
  focus: string;
  dayCount: number;
  exerciseCount: number;
  sharePct: number;
}

export interface GymVolumeBalanceModel {
  days: GymWeekdayVolumeNode[];
  focusSplit: GymFocusShare[];
  trainingDaysCount: number;
  restDaysCount: number;
  totalWeeklyExercises: number;
  maxDailyExercises: number;
  logged28dSessions: number;
  totalSessions: number;
}

export function buildGymVolumeBalanceModel(options: {
  planDays: GymPlanDayInput[];
  sessions: VaultEntry[];
  todayIso: string;
}): GymVolumeBalanceModel {
  const { planDays, sessions, todayIso } = options;
  const todayDayIndex = (new Date(`${todayIso}T12:00:00`).getDay() + 6) % 7;
  const start28Iso = addDaysIso(todayIso, -27);

  const logged28dByDay = new Array<number>(7).fill(0);
  const loggedTotalByDay = new Array<number>(7).fill(0);
  let logged28dSessions = 0;

  for (const session of sessions) {
    if (!session.createdDate) continue;
    const idx = (new Date(`${session.createdDate}T12:00:00`).getDay() + 6) % 7;
    loggedTotalByDay[idx] += 1;
    if (session.createdDate >= start28Iso && session.createdDate <= todayIso) {
      logged28dByDay[idx] += 1;
      logged28dSessions += 1;
    }
  }

  const normalizedDays: GymWeekdayVolumeNode[] = WEEKDAY_MON_FIRST.map((shortDay, idx) => {
    const src = planDays.find((d) => d.day === idx) ?? planDays[idx];
    const rest = src ? Boolean(src.rest) : idx === 6;
    const exerciseCount = rest || !src ? 0 : src.exercises.length;
    return {
      dayIndex: idx,
      shortDay,
      title: src?.title || (rest ? 'Rest & recover' : 'Workout'),
      focus: src?.focus || (rest ? 'Recovery' : 'Strength'),
      rest,
      exerciseCount,
      logged28dCount: logged28dByDay[idx],
      loggedTotalCount: loggedTotalByDay[idx],
      isToday: idx === todayDayIndex,
    };
  });

  const trainingDays = normalizedDays.filter((d) => !d.rest);
  const trainingDaysCount = trainingDays.length;
  const restDaysCount = 7 - trainingDaysCount;
  const totalWeeklyExercises = trainingDays.reduce((s, d) => s + d.exerciseCount, 0);
  const maxDailyExercises = Math.max(1, ...normalizedDays.map((d) => d.exerciseCount));

  // Build muscle/focus split from active training days (or fallback to all 7 days when none active)
  const focusSource = trainingDays.length > 0 ? trainingDays : normalizedDays;
  const focusBuckets = new Map<string, { focus: string; dayCount: number; exerciseCount: number; weight: number }>();

  for (const d of focusSource) {
    const cleanFocus = (d.focus || 'Strength').trim() || 'Strength';
    const key = cleanFocus.toLowerCase();
    const prev = focusBuckets.get(key) ?? {
      focus: cleanFocus,
      dayCount: 0,
      exerciseCount: 0,
      weight: 0,
    };
    prev.dayCount += 1;
    prev.exerciseCount += d.exerciseCount;
    prev.weight += totalWeeklyExercises > 0 ? Math.max(1, d.exerciseCount) : 1;
    focusBuckets.set(key, prev);
  }

  const totalWeight = Array.from(focusBuckets.values()).reduce((s, b) => s + b.weight, 0);
  const focusSplit: GymFocusShare[] = Array.from(focusBuckets.values())
    .sort((a, b) => b.weight - a.weight || a.focus.localeCompare(b.focus))
    .map((b) => ({
      focus: b.focus,
      dayCount: b.dayCount,
      exerciseCount: b.exerciseCount,
      sharePct: totalWeight > 0 ? Math.round((b.weight / totalWeight) * 100) : 0,
    }));

  return {
    days: normalizedDays,
    focusSplit,
    trainingDaysCount,
    restDaysCount,
    totalWeeklyExercises,
    maxDailyExercises,
    logged28dSessions,
    totalSessions: sessions.length,
  };
}

// ============================================================================
// 11. PERSONAL CRM — RELATIONSHIP CADENCE & TOUCHPOINT PULSE STRIP MODEL
// ============================================================================

export type RelationshipCadenceStatus = 'overdue' | 'due_soon' | 'healthy' | 'unscheduled';

export interface RelationshipPulseNode {
  id: string;
  name: string;
  roleOrOrg: string;
  status: RelationshipCadenceStatus;
  followUpDate: string;
  lastContactedDate: string;
  daysSinceLastContact: number | null;
  daysUntilFollowUp: number | null;
  xPct: number;
  yPct: number;
  statusDetail: string;
}

export interface RelationshipPulseModel {
  nodes: RelationshipPulseNode[];
  totalContacts: number;
  overdueCount: number;
  dueSoonCount: number;
  healthyCount: number;
  unscheduledCount: number;
  healthPct: number | null;
}

export function buildRelationshipPulseModel(options: {
  contacts: VaultEntry[];
  todayIso: string;
}): RelationshipPulseModel {
  const { contacts, todayIso } = options;
  const todayMs = new Date(`${todayIso}T12:00:00`).getTime();
  const dueSoonCutoff = addDaysIso(todayIso, 14);
  const healthyRecencyCutoff = addDaysIso(todayIso, -45);

  const diffDays = (iso: string): number =>
    Math.round((new Date(`${iso}T12:00:00`).getTime() - todayMs) / 86_400_000);

  let overdueCount = 0;
  let dueSoonCount = 0;
  let healthyCount = 0;
  let unscheduledCount = 0;

  const laneCounters: Record<RelationshipCadenceStatus, number> = {
    overdue: 0,
    due_soon: 0,
    healthy: 0,
    unscheduled: 0,
  };

  const nodes: RelationshipPulseNode[] = contacts.map((contact) => {
    const followUp = contact.contactFollowUpDate || '';
    const lastContacted = contact.contactLastContacted || '';
    const daysUntilFollowUp = followUp ? diffDays(followUp) : null;
    const daysSinceLastContact = lastContacted ? Math.max(0, -diffDays(lastContacted)) : null;

    let status: RelationshipCadenceStatus;
    let statusDetail: string;

    if (followUp && followUp < todayIso) {
      status = 'overdue';
      overdueCount += 1;
      const lateDays = Math.abs(daysUntilFollowUp ?? 0);
      statusDetail = `Overdue by ${lateDays}d (due ${followUp})`;
    } else if (followUp && followUp <= dueSoonCutoff) {
      status = 'due_soon';
      dueSoonCount += 1;
      statusDetail =
        daysUntilFollowUp === 0 ? 'Follow-up due today' : `Follow-up in ${daysUntilFollowUp}d (${followUp})`;
    } else if (
      (followUp && followUp > dueSoonCutoff) ||
      (lastContacted && lastContacted >= healthyRecencyCutoff)
    ) {
      status = 'healthy';
      healthyCount += 1;
      statusDetail = followUp
        ? `Scheduled ${followUp}`
        : `Connected ${daysSinceLastContact}d ago`;
    } else {
      status = 'unscheduled';
      unscheduledCount += 1;
      statusDetail = lastContacted
        ? `Last touch ${daysSinceLastContact}d ago · no follow-up`
        : 'No follow-up or touchpoint logged';
    }

    // Map into 4 distinct horizontal cadence zones:
    // overdue: 5..25%, due_soon: 29..49%, healthy: 53..74%, unscheduled: 78..95%
    const laneIdx = laneCounters[status];
    laneCounters[status] += 1;
    let xPct = 50;
    if (status === 'overdue') {
      const clampLate = clampNumber(Math.abs(daysUntilFollowUp ?? 1), 1, 30);
      xPct = 24 - (clampLate / 30) * 18;
    } else if (status === 'due_soon') {
      const clampSoon = clampNumber(daysUntilFollowUp ?? 0, 0, 14);
      xPct = 30 + (clampSoon / 14) * 18;
    } else if (status === 'healthy') {
      const recencyFactor =
        daysSinceLastContact !== null ? clampNumber(daysSinceLastContact / 45, 0, 1) : 0.4;
      xPct = 54 + recencyFactor * 18;
    } else {
      const jitter = (deterministicHashPct(contact.id) % 15);
      xPct = 78 + jitter;
    }

    const rowPattern = [28, 50, 72, 39, 61];
    const yPct = rowPattern[(laneIdx + (deterministicHashPct(contact.id) % 3)) % rowPattern.length];

    return {
      id: contact.id,
      name: contact.title,
      roleOrOrg:
        [contact.contactRole, contact.contactOrganization].filter(Boolean).join(' · ') ||
        'Personal network',
      status,
      followUpDate: followUp,
      lastContactedDate: lastContacted,
      daysSinceLastContact,
      daysUntilFollowUp,
      xPct: Number(xPct.toFixed(1)),
      yPct,
      statusDetail,
    };
  });

  const activeTracked = overdueCount + dueSoonCount + healthyCount;
  const healthPct =
    contacts.length > 0 && activeTracked > 0
      ? Math.round(((dueSoonCount + healthyCount) / Math.max(1, activeTracked)) * 100)
      : null;

  return {
    nodes,
    totalContacts: contacts.length,
    overdueCount,
    dueSoonCount,
    healthyCount,
    unscheduledCount,
    healthPct,
  };
}

function deterministicHashPct(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h) % 100;
}

// ============================================================================
// 12. LIVE ORBITAL FOCUS CORE MODEL (COMMAND CENTER)
// ============================================================================

export interface OrbitalSatelliteNode {
  id: string;
  taskId: string;
  title: string;
  domain: DomainType;
  priority: TaskItem['priority'];
  done: boolean;
  ring: 'inner' | 'outer';
  orbitRadius: number;
  angleDeg: number;
  x: number;
  y: number;
  task: TaskItem;
}

export interface OrbitalFocusCoreModel {
  cx: number;
  cy: number;
  overallPercent: number;
  tasksDoneToday: number;
  tasksTotalToday: number;
  habitsDoneToday: number;
  habitsTotal: number;
  satellites: OrbitalSatelliteNode[];
}

export function buildOrbitalFocusCoreModel(options: {
  tasks: TaskItem[];
  habits: HabitItem[];
  todayIso: string;
}): OrbitalFocusCoreModel {
  const { tasks, habits, todayIso } = options;
  const cx = 132;
  const cy = 108;

  const todayTasks = tasks.filter((t) => t.dueDate === todayIso);
  const tasksTotalToday = todayTasks.length;
  const tasksDoneToday = todayTasks.filter((t) => t.status === 'done').length;

  const goodHabits = habits.filter((h) => h.polarity === 'good');
  const habitsTotal = goodHabits.length;
  const habitsDoneToday = goodHabits.filter((h) => h.completedDates.includes(todayIso)).length;

  const totalSignals = tasksTotalToday + habitsTotal;
  const completedSignals = tasksDoneToday + habitsDoneToday;
  const overallPercent =
    totalSignals > 0 ? Math.round((completedSignals / totalSignals) * 100) : 0;

  const prioWeight: Record<TaskItem['priority'], number> = {
    now: 0,
    high: 1,
    normal: 2,
    quick: 3,
  };

  // Prioritize today's tasks, plus urgent open 'now' tasks if today has fewer than 7 items
  const seen = new Set<string>();
  const pool: TaskItem[] = [];
  for (const t of [...todayTasks].sort((a, b) => {
    if ((a.status === 'done') !== (b.status === 'done')) return a.status === 'done' ? 1 : -1;
    return prioWeight[a.priority] - prioWeight[b.priority];
  })) {
    if (pool.length >= 7) break;
    seen.add(t.id);
    pool.push(t);
  }
  if (pool.length < 6) {
    for (const t of tasks
      .filter((item) => item.status !== 'done' && (item.priority === 'now' || item.priority === 'high'))
      .sort((a, b) => prioWeight[a.priority] - prioWeight[b.priority])) {
      if (pool.length >= 7) break;
      if (seen.has(t.id)) continue;
      seen.add(t.id);
      pool.push(t);
    }
  }

  const innerItems = pool.filter(
    (t) => t.status !== 'done' && (t.priority === 'now' || t.priority === 'high'),
  );
  const outerItems = pool.filter((t) => !innerItems.includes(t));

  const placeRing = (
    items: TaskItem[],
    ring: 'inner' | 'outer',
    radius: number,
    phaseOffsetDeg: number,
  ): OrbitalSatelliteNode[] => {
    const count = items.length;
    if (count === 0) return [];
    return items.map((task, idx) => {
      const angleDeg = phaseOffsetDeg + (idx / count) * 360;
      const rad = (angleDeg * Math.PI) / 180;
      return {
        id: `sat:${task.id}`,
        taskId: task.id,
        title: task.title,
        domain: task.domain,
        priority: task.priority,
        done: task.status === 'done',
        ring,
        orbitRadius: radius,
        angleDeg,
        x: Number((cx + radius * Math.cos(rad)).toFixed(1)),
        y: Number((cy + radius * Math.sin(rad)).toFixed(1)),
        task,
      };
    });
  };

  const satellites = [
    ...placeRing(innerItems.slice(0, 4), 'inner', 64, -55),
    ...placeRing([...innerItems.slice(4), ...outerItems].slice(0, 5), 'outer', 92, 18),
  ];

  return {
    cx,
    cy,
    overallPercent,
    tasksDoneToday,
    tasksTotalToday,
    habitsDoneToday,
    habitsTotal,
    satellites,
  };
}

// ============================================================================
// 13. SPATIAL GOAL CONSTELLATION MODEL (PROJECTS & GOALS)
// ============================================================================

export interface GoalConstellationOrbNode extends DependencyGraphNode {
  orbX: number;
  orbY: number;
  orbRadius: number;
}

export interface GoalConstellationFilament {
  id: string;
  sourceId: string;
  targetId: string;
  domain: DomainType;
  completed: boolean;
  pathD: string;
}

export interface GoalConstellationModel {
  width: number;
  height: number;
  cx: number;
  cy: number;
  nodes: GoalConstellationOrbNode[];
  edges: GoalConstellationFilament[];
  connectedByNodeId: Record<string, string[]>;
  goalCount: number;
  milestoneCount: number;
  taskCount: number;
}

export function buildGoalConstellationLayout(options: {
  projects: ProjectOrGoal[];
  tasks: TaskItem[];
  todayIso: string;
  domainFilter?: DomainType | 'all';
}): GoalConstellationModel {
  const base = buildGoalDependencyGraph(options);
  const width = 860;
  const height = 340;
  const cx = width / 2;
  const cy = height / 2;

  const goals = base.nodes.filter((n) => n.kind === 'goal');
  const milestones = base.nodes.filter((n) => n.kind === 'milestone');
  const taskNodes = base.nodes.filter((n) => n.kind === 'task');

  const coords = new Map<string, { x: number; y: number; r: number }>();

  // Place primary Goals in the inner luminous core ring
  const goalRadius = goals.length <= 1 ? 0 : goals.length === 2 ? 78 : 82;
  goals.forEach((g, idx) => {
    const angle =
      goals.length === 1
        ? -Math.PI / 2
        : -Math.PI / 2 + (idx / goals.length) * Math.PI * 2;
    const gx = cx + goalRadius * Math.cos(angle);
    const gy = cy + goalRadius * Math.sin(angle);
    coords.set(g.id, { x: gx, y: gy, r: 17 });
  });

  // Reverse parent lookup from base edges
  const parentsOf = new Map<string, string[]>();
  for (const edge of base.edges) {
    parentsOf.set(edge.targetId, [...(parentsOf.get(edge.targetId) ?? []), edge.sourceId]);
  }

  // Place Milestones orbiting smoothly around their parent Goal (or evenly around mid-ring)
  const siblingCounters = new Map<string, number>();
  milestones.forEach((ms, idx) => {
    const parentId = parentsOf.get(ms.id)?.[0];
    const parentPos = parentId ? coords.get(parentId) : undefined;
    if (parentPos && goals.length > 0) {
      const sibIndex = siblingCounters.get(parentId!) ?? 0;
      siblingCounters.set(parentId!, sibIndex + 1);
      const baseAngle =
        goals.length === 1
          ? -Math.PI * 0.85 + sibIndex * 0.65
          : Math.atan2(parentPos.y - cy, parentPos.x - cx) + (sibIndex - 0.5) * 0.55;
      const dist = goals.length === 1 ? 112 + (sibIndex % 2) * 20 : 84 + (sibIndex % 2) * 18;
      const mx = clampNumber(parentPos.x + dist * Math.cos(baseAngle), 70, width - 70);
      const my = clampNumber(parentPos.y + dist * Math.sin(baseAngle), 44, height - 44);
      coords.set(ms.id, { x: mx, y: my, r: 10.5 });
    } else {
      const angle = -Math.PI / 2 + (idx / Math.max(1, milestones.length)) * Math.PI * 2;
      const mx = clampNumber(cx + 128 * Math.cos(angle), 70, width - 70);
      const my = clampNumber(cy + 98 * Math.sin(angle), 44, height - 44);
      coords.set(ms.id, { x: mx, y: my, r: 10.5 });
    }
  });

  // Place Tasks as outer star-nodes radiating from their parent Milestone or Goal
  taskNodes.forEach((t, idx) => {
    const parentId = parentsOf.get(t.id)?.[0];
    const parentPos = parentId ? coords.get(parentId) : undefined;
    if (parentPos) {
      const sibIndex = siblingCounters.get(parentId!) ?? 0;
      siblingCounters.set(parentId!, sibIndex + 1);
      const outAngle =
        Math.atan2(parentPos.y - cy, parentPos.x - cx) + ((sibIndex % 3) - 1) * 0.42;
      const dist = 54 + (sibIndex % 2) * 14;
      const tx = clampNumber(parentPos.x + dist * Math.cos(outAngle), 56, width - 56);
      const ty = clampNumber(parentPos.y + dist * Math.sin(outAngle), 34, height - 34);
      coords.set(t.id, { x: tx, y: ty, r: 5.5 });
    } else {
      const angle = -Math.PI / 2 + (idx / Math.max(1, taskNodes.length)) * Math.PI * 2;
      const tx = clampNumber(cx + 230 * Math.cos(angle), 56, width - 56);
      const ty = clampNumber(cy + 132 * Math.sin(angle), 34, height - 34);
      coords.set(t.id, { x: tx, y: ty, r: 5.5 });
    }
  });

  const nodes: GoalConstellationOrbNode[] = base.nodes.map((node) => {
    const pos = coords.get(node.id) ?? { x: cx, y: cy, r: 8 };
    return {
      ...node,
      orbX: Number(pos.x.toFixed(1)),
      orbY: Number(pos.y.toFixed(1)),
      orbRadius: pos.r,
    };
  });

  const edges: GoalConstellationFilament[] = base.edges
    .map((edge) => {
      const s = coords.get(edge.sourceId);
      const t = coords.get(edge.targetId);
      if (!s || !t) return null;
      const mx = (s.x + t.x) / 2;
      const my = (s.y + t.y) / 2;
      // Subtle perpendicular curve offset for organic constellation filament look
      const dx = t.x - s.x;
      const dy = t.y - s.y;
      const len = Math.max(1, Math.hypot(dx, dy));
      const curve = Math.min(18, len * 0.14);
      const cpx = mx - (dy / len) * curve;
      const cpy = my + (dx / len) * curve;
      const pathD = `M ${s.x.toFixed(1)} ${s.y.toFixed(1)} Q ${cpx.toFixed(1)} ${cpy.toFixed(1)} ${t.x.toFixed(1)} ${t.y.toFixed(1)}`;
      return {
        ...edge,
        pathD,
      };
    })
    .filter((e): e is GoalConstellationFilament => Boolean(e));

  return {
    width,
    height,
    cx,
    cy,
    nodes,
    edges,
    connectedByNodeId: base.connectedByNodeId,
    goalCount: base.goalCount,
    milestoneCount: base.milestoneCount,
    taskCount: base.taskCount,
  };
}


