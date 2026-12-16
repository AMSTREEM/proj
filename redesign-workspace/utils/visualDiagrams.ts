import { LIFE_AREAS } from '../data/seedData';
import {
  CurrencyCode,
  DomainType,
  OptionalModuleId,
  ProjectOrGoal,
  TaskItem,
  VaultEntry,
  WorkspaceData,
} from '../types/os';
import {
  calculateFinanceSummary,
  calculateGPA,
  calculateProjectProgress,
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

  const width = 960;
  const colPositions: Record<0 | 1 | 2, { x: number; w: number }> = {
    0: { x: 24, w: 268 },
    1: { x: 346, w: 268 },
    2: { x: 668, w: 268 },
  };
  const nodeHeight = 58;
  const rowGap = 14;
  const topPad = 46;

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
    const parentGoals = goalSlice.filter((g) => g.areaId === proj.areaId);
    const fallbackGoals =
      parentGoals.length > 0
        ? parentGoals
        : goalSlice.filter((g) => g.domain === proj.domain).slice(0, 1);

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
      parentGoalIds: fallbackGoals.map((g) => `goal:${g.id}`),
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
  const height = Math.max(260, topPad + maxRows * (nodeHeight + rowGap) + 20);

  const computeCenteredY = (index: number, count: number) => {
    if (count <= 0) return topPad;
    const totalColHeight = count * nodeHeight + (count - 1) * rowGap;
    const available = height - topPad - 20;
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
  const width = 920;
  const height = 540;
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

  const hubRadius = areaIds.length <= 1 ? 0 : Math.min(185, 115 + areaIds.length * 11);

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
      const dist = 58 + (nIdx % 3) * 26;
      const nx = Math.max(48, Math.min(width - 48, hx + dist * Math.cos(localAngle)));
      const ny = Math.max(44, Math.min(height - 44, hy + dist * Math.sin(localAngle)));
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
        radius: entry.favorite ? 8 : 6,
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
    const anchorRadius = Math.max(60, hubRadius - 58);
    const px = Math.max(56, Math.min(width - 56, cx + anchorRadius * Math.cos(baseAngle + 0.22)));
    const py = Math.max(48, Math.min(height - 48, cy + anchorRadius * Math.sin(baseAngle + 0.22)));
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
