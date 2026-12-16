import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDailyCapacityRibbonModel,
  buildExecutionRadarModel,
  buildGoalDependencyGraph,
  buildKnowledgeConstellationModel,
  buildTaskFlowSankeyModel,
} from './visualDiagrams';
import {
  aggregatePeriodAnalytics,
  computePeriodFocusTelemetry,
  getReviewPeriodBounds,
} from './reviewStudioLogic';
import type { PlannerItem } from './weeklyPlanner';
import type { ProjectOrGoal, TaskItem, VaultEntry, WorkspaceData } from '../types/os';

test('visualDiagrams: buildDailyCapacityRibbonModel allocates blocks, free windows, and live now marker', () => {
  const todayIso = '2026-05-14';
  const plannerItems: PlannerItem[] = [
    {
      id: 'b1',
      sourceId: 'b1',
      kind: 'focus',
      scheduleCategory: 'focus',
      title: 'Deep build sprint',
      subtitle: 'Focus',
      domain: 'agency',
      date: todayIso,
      period: 'morning',
      startMinutes: 9 * 60,
      durationMin: 120,
      completed: false,
    },
    {
      id: 'b2',
      sourceId: 'b2',
      kind: 'task',
      scheduleCategory: 'event',
      title: 'Client sync',
      subtitle: 'Agency',
      domain: 'agency',
      date: todayIso,
      period: 'afternoon',
      startMinutes: 14 * 60,
      durationMin: 60,
      completed: false,
    },
    {
      id: 'b3',
      sourceId: 'b3',
      kind: 'task',
      scheduleCategory: 'task',
      title: 'All-day reminder',
      subtitle: 'Life',
      domain: 'life',
      date: todayIso,
      period: 'all-day',
      durationMin: 0,
      completed: false,
    },
  ];

  const model = buildDailyCapacityRibbonModel({
    plannerItems,
    selectedDateIso: todayIso,
    todayIso,
    nowMinutes: 12 * 60,
    startHour: 6,
    endHour: 23,
  });

  assert.equal(model.blocks.length, 2);
  assert.equal(model.allDayCount, 1);
  assert.equal(model.focusMinutes, 120);
  assert.equal(model.eventMinutes, 60);
  assert.equal(model.scheduledMinutes, 180);
  assert.ok(model.openWindows.length >= 3);
  assert.equal(model.largestOpenWindowMinutes, 8 * 60); // 15:00..23:00 = 480m
  assert.ok(model.nowMarkerPct !== null && model.nowMarkerPct > 30 && model.nowMarkerPct < 45);
});

test('visualDiagrams: buildGoalDependencyGraph connects goals -> milestones -> tasks with transitive adjacency', () => {
  const projects: ProjectOrGoal[] = [
    {
      id: 'g1',
      kind: 'goal',
      title: 'Scale Agency Revenue',
      domain: 'agency',
      areaId: 'business_agency',
      quarter: 'Q2',
      status: 'in_progress',
      actionSteps: ['Finalize retainer offer'],
      dueDate: '2026-06-30',
    },
    {
      id: 'm1',
      kind: 'milestone',
      title: 'Close 3 retainers',
      domain: 'agency',
      areaId: 'business_agency',
      quarter: 'Q2',
      status: 'in_progress',
      actionSteps: ['Send 5 proposals', 'Follow up with leads'],
      actionStepIds: ['s1', 's2'],
      completedActionStepIds: ['s1'],
      dueDate: '2026-06-15',
    },
  ];

  const tasks: TaskItem[] = [
    {
      id: 't1',
      title: 'Draft proposal deck',
      domain: 'agency',
      areaId: 'business_agency',
      projectId: 'm1',
      priority: 'now',
      status: 'doing',
      dueDate: '2026-05-16',
      durationMinutes: 45,
      isExam: false,
    },
  ];

  const graph = buildGoalDependencyGraph({
    projects,
    tasks,
    todayIso: '2026-05-14',
    domainFilter: 'all',
  });

  assert.equal(graph.goalCount, 1);
  assert.equal(graph.milestoneCount, 1);
  assert.equal(graph.taskCount, 1);
  assert.equal(graph.edges.length, 2);
  assert.deepEqual(new Set(graph.connectedByNodeId['goal:g1']), new Set(['goal:g1', 'ms:m1', 'task:t1']));
});

test('visualDiagrams: buildKnowledgeConstellationModel clusters by area and creates topic + project links', () => {
  const entries: VaultEntry[] = [
    {
      id: 'v1',
      kind: 'note',
      title: 'Retainer Pricing Notes',
      body: 'Value-based retainer structure for Scale Agency Revenue.',
      topic: 'Pricing',
      areaId: 'business_agency',
      favorite: true,
      status: 'active',
      createdDate: '2026-05-10',
    },
    {
      id: 'v2',
      kind: 'resource',
      title: 'Scope Benchmark Sheet',
      body: 'Reference rates',
      topic: 'Pricing',
      areaId: 'personal_dev',
      favorite: false,
      status: 'active',
      createdDate: '2026-05-11',
    },
    {
      id: 'v3',
      kind: 'inbox',
      title: 'Should be excluded from vault graph',
      body: '',
      topic: 'General',
      areaId: 'knowledge',
      favorite: false,
      status: 'active',
      createdDate: '2026-05-12',
    },
  ];

  const projects: ProjectOrGoal[] = [
    {
      id: 'p1',
      kind: 'project',
      title: 'Scale Agency Revenue',
      domain: 'agency',
      areaId: 'business_agency',
      quarter: 'Q2',
      status: 'in_progress',
      actionSteps: [],
      dueDate: '2026-06-30',
    },
  ];

  const model = buildKnowledgeConstellationModel({ entries, projects });
  assert.equal(model.nodes.length, 2);
  assert.equal(model.clusters.length, 2);
  assert.equal(model.projectAnchors.length, 1);
  assert.ok(model.edges.some((e) => e.edgeType === 'topic'));
  assert.ok(model.edges.some((e) => e.edgeType === 'project'));
  assert.ok(model.connectedByNodeId['note:v1'].includes('note:v2'));
});

test('visualDiagrams: buildExecutionRadarModel compares current vs prior period across 5 domains with real metrics', () => {
  const bounds = getReviewPeriodBounds('weekly', '2026-05-14', 'mon', '2026-05-14');
  const prevBounds = getReviewPeriodBounds('weekly', bounds.previousAnchorIso, 'mon', '2026-05-14');

  const data: WorkspaceData = {
    displayName: 'Tester',
    theme: 'dark',
    gpaScale: '4.0',
    studyStreak: 5,
    weeklyResetDoneIds: [],
    enabledModules: ['academics', 'agency', 'finance'],
    tasks: [
      // Current week: 2/2 done (100%), with focus minutes
      {
        id: 't1',
        title: 'Ship sprint PR',
        domain: 'agency',
        status: 'done',
        priority: 'high',
        dueDate: '2026-05-12',
        areaId: 'business_agency',
        projectId: 'p1',
        durationMinutes: 120,
        isExam: false,
      },
      {
        id: 't2',
        title: 'Study algorithms',
        domain: 'student',
        status: 'done',
        priority: 'normal',
        dueDate: '2026-05-13',
        areaId: 'studies',
        durationMinutes: 60,
        isExam: false,
      },
      // Prior week: 1/2 done (50%)
      {
        id: 't3',
        title: 'Draft proposal',
        domain: 'agency',
        status: 'done',
        priority: 'high',
        dueDate: '2026-05-06',
        areaId: 'business_agency',
        projectId: 'p1',
        durationMinutes: 60,
        isExam: false,
      },
      {
        id: 't4',
        title: 'Old unclosed task',
        domain: 'life',
        status: 'todo',
        priority: 'normal',
        dueDate: '2026-05-07',
        areaId: 'personal_dev',
        durationMinutes: 60,
        isExam: false,
      },
    ],
    habits: [
      {
        id: 'h1',
        title: 'Deep Focus',
        category: 'Focus',
        polarity: 'good',
        targetDaysPerMonth: 25,
        completedDates: ['2026-05-11', '2026-05-12', '2026-05-13', '2026-05-05'],
      },
    ],
    projects: [
      {
        id: 'p1',
        kind: 'goal',
        title: 'Agency Launch',
        domain: 'agency',
        areaId: 'business_agency',
        quarter: 'Q2',
        status: 'in_progress',
        actionSteps: [],
        dueDate: '2026-06-30',
      },
    ],
    courses: [],
    clients: [],
    finance: [
      {
        id: 'f1',
        entryType: 'transaction',
        title: 'Retainer fee',
        amount: 2000,
        txType: 'income',
        category: 'Client',
        accountName: 'Main',
        date: '2026-05-12',
      },
      {
        id: 'f2',
        entryType: 'transaction',
        title: 'Cloud infra',
        amount: 500,
        txType: 'expense',
        category: 'Software',
        accountName: 'Main',
        date: '2026-05-13',
      },
    ],
    vault: [],
  };

  const analytics = aggregatePeriodAnalytics(data, bounds, prevBounds, ['academics', 'agency', 'finance'], '2026-05-14');
  const focusTelemetry = computePeriodFocusTelemetry(data, bounds.startDate, bounds.endDate, []);
  const prevFocusTelemetry = computePeriodFocusTelemetry(data, prevBounds.startDate, prevBounds.endDate, []);

  const radar = buildExecutionRadarModel({
    data,
    bounds,
    prevBounds,
    analytics,
    focusTelemetry,
    prevFocusTelemetry,
    enabledModules: ['academics', 'agency', 'finance'],
    currencyCode: 'USD',
  });

  assert.equal(radar.axes.length, 5);
  const tasksAxis = radar.axes.find((a) => a.id === 'tasks');
  assert.equal(tasksAxis?.currentScore, 100);
  assert.equal(tasksAxis?.previousScore, 50);
  assert.equal(tasksAxis?.deltaScore, 50);

  const focusAxis = radar.axes.find((a) => a.id === 'focus');
  assert.equal(focusAxis?.currentScore, 100); // 180m / 180m
  assert.equal(focusAxis?.previousScore, 50); // 60m / 120m
  assert.equal(focusAxis?.deltaDisplay, '+2.0h');

  const goalsAxis = radar.axes.find((a) => a.id === 'goals');
  assert.equal(goalsAxis?.currentScore, 100); // 2/2 linked tasks done
  assert.equal(goalsAxis?.previousScore, 100); // as of 2026-05-10, 1/1 eligible task done

  const fifthAxis = radar.axes.find((a) => a.id === 'finance_study');
  assert.equal(fifthAxis?.label, 'Finance / Study');
  // Finance retention: (2000-500)/2000 = 75, Study task rate: 1/1 = 100 -> avg 88
  assert.equal(fifthAxis?.currentScore, 88);
});

test('visualDiagrams: buildTaskFlowSankeyModel conserves commitments across completed, carried over, and dropped streams', () => {
  const bounds = getReviewPeriodBounds('weekly', '2026-05-14', 'mon', '2026-05-14');
  const tasks: TaskItem[] = [
    {
      id: 't1',
      title: 'Done in week',
      domain: 'life',
      status: 'done',
      priority: 'normal',
      dueDate: '2026-05-12',
      areaId: 'personal_dev',
      isExam: false,
    },
    {
      id: 't2',
      title: 'Open in week',
      domain: 'agency',
      status: 'todo',
      priority: 'high',
      dueDate: '2026-05-14',
      areaId: 'business_agency',
      isExam: false,
    },
    {
      id: 't3',
      title: 'Carried overdue',
      domain: 'life',
      status: 'doing',
      priority: 'now',
      dueDate: '2026-05-08',
      areaId: 'personal_dev',
      isExam: false,
    },
  ];
  const vault: VaultEntry[] = [
    {
      id: 'v1',
      kind: 'inbox',
      title: 'Moved to inbox during reset',
      body: '',
      topic: 'Carry-over Triage',
      areaId: 'personal_dev',
      favorite: false,
      status: 'to_review',
      createdDate: '2026-05-13',
    },
    {
      id: 'v2',
      kind: 'inbox',
      title: 'Dropped low leverage item',
      body: '',
      topic: 'Carry-over Triage',
      areaId: 'agency',
      favorite: false,
      status: 'archived',
      createdDate: '2026-05-14',
    },
  ];

  const sankey = buildTaskFlowSankeyModel({ tasks, vault, bounds });
  assert.equal(sankey.completedOnTimeCount, 1);
  assert.equal(sankey.rescheduledCarriedCount, 3); // 1 open in period + 1 overdue carried + 1 inbox triage
  assert.equal(sankey.droppedCount, 1);
  assert.equal(
    sankey.totalCommitted,
    sankey.completedOnTimeCount + sankey.rescheduledCarriedCount + sankey.droppedCount,
  );
  assert.equal(sankey.totalCommitted, 5);
  assert.equal(sankey.onTimeRatePct, 20);
  assert.equal(sankey.carryOverRatePct, 60);
});

