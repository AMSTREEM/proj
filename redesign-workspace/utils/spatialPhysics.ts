import { DomainType, HabitItem, ProjectOrGoal, TaskItem, VaultEntry } from '../types/os';
import { computeHabitStreak } from './osLogic';

export interface GravityPoint {
  id: string;
  kind: 'goal' | 'milestone' | 'task';
  x: number;
  y: number;
  radius: number;
  title: string;
  domain: DomainType;
  accentHex: string;
  progressPct?: number;
  done?: boolean;
  projectId?: string;
}

export interface GravitySun extends GravityPoint {
  kind: 'goal';
  project: ProjectOrGoal;
}

export interface GravityRing extends GravityPoint {
  kind: 'milestone';
  project: ProjectOrGoal;
  parentGoalId?: string;
  orbitRadius: number;
}

export interface GravitySatellite extends GravityPoint {
  kind: 'task';
  task: TaskItem;
}

export interface GravityFilament {
  id: string;
  fromId: string;
  toId: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  tone: DomainType;
  custom?: boolean;
}

export interface CustomTetherEdge {
  id: string;
  fromId: string;
  toId: string;
}

export interface GravityMapLayout {
  suns: GravitySun[];
  rings: GravityRing[];
  satellites: GravitySatellite[];
  filaments: GravityFilament[];
  allNodes: GravityPoint[];
}

export function domainAccentHex(domain: DomainType): string {
  if (domain === 'agency') return '#6B9E7E';
  if (domain === 'student') return '#6E85A3';
  return '#C89B6E';
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h >>> 0);
}

export function buildGravityMapLayout(params: {
  projects: ProjectOrGoal[];
  tasks: TaskItem[];
  customTethers?: CustomTetherEdge[];
  width?: number;
  height?: number;
}): GravityMapLayout {
  const width = params.width ?? 1100;
  const height = params.height ?? 680;
  const cx = width / 2;
  const cy = height / 2;

  const goals = params.projects.filter((p) => p.kind === 'goal');
  const milestones = params.projects.filter((p) => p.kind !== 'goal');

  // Position Goals as luminous suns
  const suns: GravitySun[] = goals.map((project, idx) => {
    const count = goals.length;
    let x = cx;
    let y = cy;
    if (count > 1) {
      const angle = (idx / count) * Math.PI * 2 - Math.PI / 2;
      const spreadX = Math.min(width * 0.28, 250);
      const spreadY = Math.min(height * 0.24, 155);
      x = cx + Math.cos(angle) * spreadX;
      y = cy + Math.sin(angle) * spreadY;
    }
    const doneSteps = project.completedActionStepIds?.length ?? 0;
    const totalSteps = project.actionSteps.length || 1;
    const progressPct =
      project.status === 'completed' ? 100 : Math.round((doneSteps / totalSteps) * 100);
    return {
      id: project.id,
      kind: 'goal',
      x,
      y,
      radius: 36,
      title: project.title,
      domain: project.domain,
      accentHex: domainAccentHex(project.domain),
      progressPct,
      project,
    };
  });

  // Position Milestones / Projects as orbiting rings
  const rings: GravityRing[] = milestones.map((project, idx) => {
    const parentGoal =
      suns.find((s) => s.project.areaId === project.areaId) ??
      suns.find((s) => s.domain === project.domain) ??
      suns[idx % Math.max(1, suns.length)];

    const anchorX = parentGoal ? parentGoal.x : cx;
    const anchorY = parentGoal ? parentGoal.y : cy;

    const siblings = milestones.filter((m, mIdx) => {
      const mGoal =
        suns.find((s) => s.project.areaId === m.areaId) ??
        suns.find((s) => s.domain === m.domain) ??
        suns[mIdx % Math.max(1, suns.length)];
      return (mGoal?.id ?? 'center') === (parentGoal?.id ?? 'center');
    });
    const siblingIndex = Math.max(
      0,
      siblings.findIndex((s) => s.id === project.id),
    );
    const seedAngle = (hashSeed(project.id) % 360) * (Math.PI / 180);
    const angle =
      (siblingIndex / Math.max(1, siblings.length)) * Math.PI * 2 +
      (parentGoal ? 0.45 : seedAngle * 0.25) -
      Math.PI / 3;
    const dist = parentGoal ? 158 + (siblingIndex % 2) * 34 : 185 + (siblingIndex % 2) * 44;

    const linkedTasks = params.tasks.filter((t) => t.projectId === project.id);
    const doneTasks = linkedTasks.filter((t) => t.status === 'done').length;
    const progressPct =
      project.status === 'completed'
        ? 100
        : linkedTasks.length > 0
          ? Math.round((doneTasks / linkedTasks.length) * 100)
          : Math.round(
              ((project.completedActionStepIds?.length ?? 0) /
                Math.max(1, project.actionSteps.length)) *
                100,
            );

    return {
      id: project.id,
      kind: 'milestone',
      x: anchorX + Math.cos(angle) * dist,
      y: anchorY + Math.sin(angle) * dist,
      radius: 26,
      orbitRadius: 48,
      title: project.title,
      domain: project.domain,
      accentHex: domainAccentHex(project.domain),
      progressPct,
      parentGoalId: parentGoal?.id,
      project,
    };
  });

  // Position Tasks as satellite stars around their parent milestone/goal, or floating in outer ring
  const visibleTasks = params.tasks.slice(0, 28);
  const satellites: GravitySatellite[] = visibleTasks.map((task, idx) => {
    const parentRing = rings.find((r) => r.id === task.projectId);
    const parentSun = suns.find((s) => s.id === task.projectId);
    const parent = parentRing ?? parentSun;

    if (parent) {
      const sameParent = visibleTasks.filter((t) => t.projectId === parent.id);
      const localIdx = Math.max(
        0,
        sameParent.findIndex((t) => t.id === task.id),
      );
      const angle = (localIdx / Math.max(1, sameParent.length)) * Math.PI * 2 - Math.PI / 2;
      const orbitDist = parent.kind === 'milestone' ? 56 : 74;
      return {
        id: task.id,
        kind: 'task',
        x: parent.x + Math.cos(angle) * orbitDist,
        y: parent.y + Math.sin(angle) * orbitDist,
        radius: task.priority === 'now' || task.priority === 'high' ? 12 : 10,
        title: task.title,
        domain: task.domain,
        accentHex: domainAccentHex(task.domain),
        done: task.status === 'done',
        projectId: task.projectId,
        task,
      };
    }

    // Free-floating outer constellation stars
    const orphanTasks = visibleTasks.filter(
      (t) => !rings.some((r) => r.id === t.projectId) && !suns.some((s) => s.id === t.projectId),
    );
    const orphanIdx = Math.max(
      0,
      orphanTasks.findIndex((t) => t.id === task.id),
    );
    const angle = (orphanIdx / Math.max(1, orphanTasks.length)) * Math.PI * 2 + 0.35;
    const rx = Math.min(width * 0.41, 410);
    const ry = Math.min(height * 0.41, 265);
    return {
      id: task.id,
      kind: 'task',
      x: cx + Math.cos(angle) * rx + ((idx % 2 === 0 ? 1 : -1) * 14),
      y: cy + Math.sin(angle) * ry,
      radius: task.priority === 'now' || task.priority === 'high' ? 11 : 9,
      title: task.title,
      domain: task.domain,
      accentHex: domainAccentHex(task.domain),
      done: task.status === 'done',
      projectId: task.projectId,
      task,
    };
  });

  const allNodes: GravityPoint[] = [...suns, ...rings, ...satellites];
  const nodeMap = new Map(allNodes.map((n) => [n.id, n]));
  const filaments: GravityFilament[] = [];

  for (const ring of rings) {
    if (ring.parentGoalId) {
      const parent = nodeMap.get(ring.parentGoalId);
      if (parent) {
        filaments.push({
          id: `g-${parent.id}-${ring.id}`,
          fromId: parent.id,
          toId: ring.id,
          x1: parent.x,
          y1: parent.y,
          x2: ring.x,
          y2: ring.y,
          tone: ring.domain,
        });
      }
    }
  }

  for (const sat of satellites) {
    if (sat.projectId) {
      const parent = nodeMap.get(sat.projectId);
      if (parent) {
        filaments.push({
          id: `t-${parent.id}-${sat.id}`,
          fromId: parent.id,
          toId: sat.id,
          x1: parent.x,
          y1: parent.y,
          x2: sat.x,
          y2: sat.y,
          tone: sat.domain,
        });
      }
    }
  }

  for (const edge of params.customTethers ?? []) {
    const a = nodeMap.get(edge.fromId);
    const b = nodeMap.get(edge.toId);
    if (a && b) {
      filaments.push({
        id: `c-${edge.id}`,
        fromId: a.id,
        toId: b.id,
        x1: a.x,
        y1: a.y,
        x2: b.x,
        y2: b.y,
        tone: a.domain,
        custom: true,
      });
    }
  }

  return { suns, rings, satellites, filaments, allNodes };
}

export function findNearestMilestoneRing(
  x: number,
  y: number,
  rings: Pick<GravityRing, 'id' | 'x' | 'y' | 'orbitRadius'>[],
  maxDistance = 84,
): string | null {
  let bestId: string | null = null;
  let bestDist = Infinity;
  for (const ring of rings) {
    const d = Math.hypot(x - ring.x, y - ring.y);
    const threshold = Math.max(maxDistance, ring.orbitRadius + 24);
    if (d <= threshold && d < bestDist) {
      bestDist = d;
      bestId = ring.id;
    }
  }
  return bestId;
}

export function findTargetGravityNode(
  x: number,
  y: number,
  nodes: Pick<GravityPoint, 'id' | 'x' | 'y' | 'radius'>[],
  excludeId: string,
  maxDistance = 48,
): string | null {
  let bestId: string | null = null;
  let bestDist = Infinity;
  for (const node of nodes) {
    if (node.id === excludeId) continue;
    const d = Math.hypot(x - node.x, y - node.y);
    if (d <= Math.max(maxDistance, node.radius + 22) && d < bestDist) {
      bestDist = d;
      bestId = node.id;
    }
  }
  return bestId;
}

export function toggleCustomTether(
  edges: CustomTetherEdge[],
  fromId: string,
  toId: string,
): CustomTetherEdge[] {
  if (!fromId || !toId || fromId === toId) return edges;
  const exists = edges.some(
    (e) =>
      (e.fromId === fromId && e.toId === toId) || (e.fromId === toId && e.toId === fromId),
  );
  if (exists) {
    return edges.filter(
      (e) =>
        !((e.fromId === fromId && e.toId === toId) || (e.fromId === toId && e.toId === fromId)),
    );
  }
  return [...edges, { id: `${fromId}->${toId}`, fromId, toId }];
}

export interface HabitStarPoint {
  dateIso: string;
  x: number;
  y: number;
  done: boolean;
  isToday: boolean;
}

export interface HabitConstellationChain {
  habit: HabitItem;
  points: HabitStarPoint[];
  pathD: string;
  completedCount: number;
  streak: number;
}

export function buildHabitConstellationChain(params: {
  habit: HabitItem;
  dates: string[];
  todayIso: string;
  width?: number;
  baselineY?: number;
  rowIndex?: number;
}): HabitConstellationChain {
  const width = params.width ?? 820;
  const baselineY = params.baselineY ?? 48;
  const rowIndex = params.rowIndex ?? 0;
  const dates = params.dates;
  const padX = 28;
  const usableW = Math.max(120, width - padX * 2);
  const completedSet = new Set(params.habit.completedDates);

  const points: HabitStarPoint[] = dates.map((dateIso, idx) => {
    const t = dates.length > 1 ? idx / (dates.length - 1) : 0.5;
    const x = padX + t * usableW;
    const done = completedSet.has(dateIso);
    const wave = Math.sin(idx * 0.72 + rowIndex * 1.15) * 10;
    const lift = done ? -5 : 4;
    const y = baselineY + wave + lift;
    return {
      dateIso,
      x,
      y,
      done,
      isToday: dateIso === params.todayIso,
    };
  });

  let pathD = '';
  if (points.length > 0) {
    pathD = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
    for (let i = 1; i < points.length; i += 1) {
      const prev = points[i - 1];
      const curr = points[i];
      const mx = ((prev.x + curr.x) / 2).toFixed(1);
      pathD += ` C ${mx} ${prev.y.toFixed(1)}, ${mx} ${curr.y.toFixed(1)}, ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`;
    }
  }

  return {
    habit: params.habit,
    points,
    pathD,
    completedCount: points.filter((p) => p.done).length,
    streak: computeHabitStreak(params.habit.completedDates, params.todayIso),
  };
}

export interface CosmosCluster {
  id: string;
  topic: string;
  x: number;
  y: number;
  radius: number;
  count: number;
  accentHex: string;
}

export interface CosmosNode {
  id: string;
  entry: VaultEntry;
  x: number;
  y: number;
  radius: number;
  isInbox: boolean;
  topic: string;
  accentHex: string;
  driftPhase: number;
}

export interface CosmosLink {
  id: string;
  fromId: string;
  toId: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface ThoughtCosmosLayout {
  clusters: CosmosCluster[];
  nodes: CosmosNode[];
  links: CosmosLink[];
}

const CLUSTER_COLORS = ['#C89B6E', '#6B9E7E', '#6E85A3', '#8E7CA6', '#B86B5E'];

export function buildThoughtCosmosLayout(params: {
  entries: VaultEntry[];
  width?: number;
  height?: number;
  mode?: 'all' | 'inbox' | 'vault';
}): ThoughtCosmosLayout {
  const width = params.width ?? 1040;
  const height = params.height ?? 620;
  const cx = width / 2;
  const cy = height / 2;
  const mode = params.mode ?? 'all';

  const vaultEntries = params.entries.filter((e) => e.kind !== 'inbox');
  const inboxEntries = params.entries.filter((e) => e.kind === 'inbox');

  const rawTopics = Array.from(
    new Set(vaultEntries.map((e) => (e.topic || 'General').trim() || 'General')),
  );
  if (rawTopics.length === 0) {
    rawTopics.push('General', 'Ideas');
  } else if (rawTopics.length === 1 && inboxEntries.length > 0 && mode !== 'vault') {
    if (!rawTopics.includes('Ideas')) rawTopics.push('Ideas');
  }

  const clusterCenterX = mode === 'inbox' ? width * 0.63 : cx;
  const clusterSpreadX = mode === 'inbox' ? Math.min(width * 0.24, 240) : Math.min(width * 0.31, 310);
  const clusterSpreadY = Math.min(height * 0.28, 175);

  const clusters: CosmosCluster[] = rawTopics.slice(0, 6).map((topic, idx, arr) => {
    const angle = (idx / Math.max(1, arr.length)) * Math.PI * 2 - Math.PI / 2;
    const x =
      arr.length === 1 ? clusterCenterX : clusterCenterX + Math.cos(angle) * clusterSpreadX;
    const y = arr.length === 1 ? cy : cy + Math.sin(angle) * clusterSpreadY;
    const count = vaultEntries.filter(
      (e) => ((e.topic || 'General').trim() || 'General') === topic,
    ).length;
    return {
      id: `cluster-${topic.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      topic,
      x,
      y,
      radius: 66,
      count,
      accentHex: CLUSTER_COLORS[idx % CLUSTER_COLORS.length],
    };
  });

  const nodes: CosmosNode[] = [];

  if (mode !== 'inbox') {
    vaultEntries.slice(0, 36).forEach((entry, idx) => {
      const topic = (entry.topic || 'General').trim() || 'General';
      const cluster = clusters.find((c) => c.topic === topic) ?? clusters[0];
      const siblings = vaultEntries.filter(
        (e) => ((e.topic || 'General').trim() || 'General') === cluster.topic,
      );
      const localIdx = Math.max(
        0,
        siblings.findIndex((s) => s.id === entry.id),
      );
      const angle =
        (localIdx / Math.max(1, siblings.length)) * Math.PI * 2 +
        (hashSeed(entry.id) % 10) * 0.1;
      const dist = 42 + (localIdx % 3) * 26;
      nodes.push({
        id: entry.id,
        entry,
        x: cluster.x + Math.cos(angle) * dist,
        y: cluster.y + Math.sin(angle) * dist,
        radius: entry.favorite ? 16 : 13,
        isInbox: false,
        topic: cluster.topic,
        accentHex: cluster.accentHex,
        driftPhase: (idx * 0.8) % (Math.PI * 2),
      });
    });
  }

  if (mode !== 'vault') {
    inboxEntries.slice(0, 24).forEach((entry, idx) => {
      const total = Math.max(1, Math.min(24, inboxEntries.length));
      const xBase = mode === 'inbox' ? width * 0.2 : width * 0.16;
      const spreadY = Math.min(height * 0.68, 420);
      const t = total === 1 ? 0.5 : idx / (total - 1);
      const y = cy - spreadY / 2 + t * spreadY;
      const x = xBase + Math.sin(idx * 1.4) * 48;
      nodes.push({
        id: entry.id,
        entry,
        x,
        y,
        radius: 15,
        isInbox: true,
        topic: (entry.topic || 'Inbox').trim() || 'Inbox',
        accentHex: '#C89B6E',
        driftPhase: (idx * 1.1) % (Math.PI * 2),
      });
    });
  }

  const links: CosmosLink[] = [];
  for (let i = 0; i < nodes.length; i += 1) {
    for (let j = i + 1; j < nodes.length; j += 1) {
      const a = nodes[i];
      const b = nodes[j];
      if (a.topic === b.topic || (a.entry.areaId && a.entry.areaId === b.entry.areaId)) {
        links.push({
          id: `link-${a.id}-${b.id}`,
          fromId: a.id,
          toId: b.id,
          x1: a.x,
          y1: a.y,
          x2: b.x,
          y2: b.y,
        });
      }
    }
  }

  return { clusters, nodes, links };
}

export function findTargetVaultCluster(
  x: number,
  y: number,
  clusters: Pick<CosmosCluster, 'id' | 'topic' | 'x' | 'y' | 'radius'>[],
  maxDistance = 88,
): CosmosCluster | null {
  let best: CosmosCluster | null = null;
  let bestDist = Infinity;
  for (const cluster of clusters) {
    const d = Math.hypot(x - cluster.x, y - cluster.y);
    if (d <= Math.max(maxDistance, cluster.radius + 18) && d < bestDist) {
      bestDist = d;
      best = cluster as CosmosCluster;
    }
  }
  return best;
}

export function computeThoughtConnectedIds(
  hoveredId: string | null,
  links: Pick<CosmosLink, 'fromId' | 'toId'>[],
): Set<string> {
  const connected = new Set<string>();
  if (!hoveredId) return connected;
  connected.add(hoveredId);
  for (const link of links) {
    if (link.fromId === hoveredId) connected.add(link.toId);
    if (link.toId === hoveredId) connected.add(link.fromId);
  }
  return connected;
}
