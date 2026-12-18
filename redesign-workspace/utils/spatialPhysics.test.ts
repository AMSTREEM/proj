import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGravityMapLayout,
  buildHabitConstellationChain,
  buildThoughtCosmosLayout,
  computeDockMagnification,
  computeElasticTether,
  computeThoughtConnectedIds,
  findNearestMilestoneRing,
  findTargetGravityNode,
  findTargetVaultCluster,
  NBodyNodeState,
  stepNBodySimulation,
  toggleCustomTether,
} from './spatialPhysics';
import { HabitItem, ProjectOrGoal, TaskItem, VaultEntry } from '../types/os';

test('buildGravityMapLayout connects goals, milestones, and tasks with filaments', () => {
  const projects: ProjectOrGoal[] = [
    {
      id: 'g1',
      kind: 'goal',
      title: 'Scale Studio',
      domain: 'agency',
      areaId: 'business_agency',
      quarter: 'Q2',
      status: 'in_progress',
      actionSteps: ['Step 1'],
      dueDate: '2026-06-30',
    },
    {
      id: 'm1',
      kind: 'milestone',
      title: 'Ship Spatial OS',
      domain: 'agency',
      areaId: 'business_agency',
      quarter: 'Q2',
      status: 'in_progress',
      actionSteps: ['Step A'],
      dueDate: '2026-05-15',
    },
  ];
  const tasks: TaskItem[] = [
    {
      id: 't1',
      title: 'Wire drag tether',
      domain: 'agency',
      status: 'todo',
      priority: 'high',
      dueDate: '2026-05-01',
      areaId: 'business_agency',
      projectId: 'm1',
      isExam: false,
    },
  ];

  const layout = buildGravityMapLayout({ projects, tasks, width: 1000, height: 600 });
  assert.equal(layout.suns.length, 1);
  assert.equal(layout.rings.length, 1);
  assert.equal(layout.satellites.length, 1);
  assert.equal(layout.filaments.length, 2);
});

test('findNearestMilestoneRing and findTargetGravityNode detect drop targets accurately', () => {
  const ringId = findNearestMilestoneRing(210, 195, [
    { id: 'm1', x: 200, y: 200, orbitRadius: 48 },
    { id: 'm2', x: 600, y: 200, orbitRadius: 48 },
  ]);
  assert.equal(ringId, 'm1');

  const farRing = findNearestMilestoneRing(420, 420, [
    { id: 'm1', x: 200, y: 200, orbitRadius: 48 },
  ]);
  assert.equal(farRing, null);

  const targetNode = findTargetGravityNode(
    305,
    302,
    [
      { id: 'n1', x: 100, y: 100, radius: 14 },
      { id: 'n2', x: 300, y: 300, radius: 22 },
    ],
    'n1',
  );
  assert.equal(targetNode, 'n2');
});

test('toggleCustomTether adds and removes symmetric tethers without self-links', () => {
  const initial = toggleCustomTether([], 'a', 'b');
  assert.equal(initial.length, 1);
  const removed = toggleCustomTether(initial, 'b', 'a');
  assert.equal(removed.length, 0);
  const selfIgnored = toggleCustomTether([], 'a', 'a');
  assert.equal(selfIgnored.length, 0);
});

test('buildHabitConstellationChain computes smooth points and streak', () => {
  const habit: HabitItem = {
    id: 'h1',
    title: 'Deep Focus',
    category: 'Productivity',
    polarity: 'good',
    targetDaysPerMonth: 24,
    completedDates: ['2026-05-01', '2026-05-02', '2026-05-03'],
  };
  const chain = buildHabitConstellationChain({
    habit,
    dates: ['2026-05-01', '2026-05-02', '2026-05-03'],
    todayIso: '2026-05-03',
  });
  assert.equal(chain.points.length, 3);
  assert.equal(chain.completedCount, 3);
  assert.equal(chain.streak, 3);
  assert.ok(chain.pathD.startsWith('M '));
});

test('buildThoughtCosmosLayout separates inbox orbs and topic clusters and computes hover graph', () => {
  const entries: VaultEntry[] = [
    {
      id: 'v1',
      kind: 'note',
      title: 'Spatial Architecture',
      body: 'Details',
      topic: 'Agency',
      areaId: 'business_agency',
      favorite: true,
      createdDate: '2026-05-01',
    },
    {
      id: 'v2',
      kind: 'inbox',
      title: 'Raw Capture',
      body: 'Idea',
      topic: 'Agency',
      areaId: 'business_agency',
      favorite: false,
      createdDate: '2026-05-02',
    },
  ];

  const cosmos = buildThoughtCosmosLayout({ entries, width: 1000, height: 600, mode: 'all' });
  assert.equal(cosmos.clusters.length, 2);
  const agencyCluster = cosmos.clusters.find((c) => c.topic === 'Agency');
  assert.ok(agencyCluster);
  assert.equal(cosmos.nodes.length, 2);
  assert.equal(cosmos.links.length, 1);

  const hitCluster = findTargetVaultCluster(agencyCluster.x + 12, agencyCluster.y - 8, cosmos.clusters);
  assert.equal(hitCluster?.topic, 'Agency');

  const connected = computeThoughtConnectedIds('v2', cosmos.links);
  assert.equal(connected.has('v1'), true);
  assert.equal(connected.has('v2'), true);
});

test('stepNBodySimulation applies collision repulsion, magnetic pull, and fling momentum', () => {
  const targets = [
    { id: 'a', homeX: 200, homeY: 200, radius: 20 },
    { id: 'b', homeX: 205, homeY: 200, radius: 20 },
  ];
  const initial: NBodyNodeState[] = [
    { id: 'a', x: 200, y: 200, vx: 0, vy: 0, radius: 20, mass: 1, charge: 1, phase: 0, trail: [] },
    { id: 'b', x: 205, y: 200, vx: 0, vy: 0, radius: 20, mass: 1, charge: 1, phase: 0, trail: [] },
  ];
  const stepped = stepNBodySimulation(initial, targets, {
    timeMs: 1000,
    width: 800,
    height: 600,
    cursor: { x: 260, y: 200, active: true },
  });
  assert.ok(stepped[1].x > stepped[0].x + 5, 'collision repulsion should separate overlapping orbs');

  const dragged = stepNBodySimulation(stepped, targets, {
    timeMs: 1016,
    width: 800,
    height: 600,
    dragged: { id: 'a', x: 320, y: 240, vx: 18, vy: -12 },
  });
  assert.equal(dragged[0].x, 320);
  assert.equal(dragged[0].vx, 18);
});

test('computeElasticTether and computeDockMagnification scale smoothly with distance', () => {
  const relaxed = computeElasticTether(100, 100, 130, 100, 260);
  const stretched = computeElasticTether(100, 100, 340, 100, 260);
  assert.ok(stretched.tension > relaxed.tension);
  assert.ok(stretched.strokeWidth > relaxed.strokeWidth);

  const centerScale = computeDockMagnification(200, 200, 120, 1.46);
  const edgeScale = computeDockMagnification(340, 200, 120, 1.46);
  assert.equal(centerScale, 1.46);
  assert.equal(edgeScale, 1);
});
