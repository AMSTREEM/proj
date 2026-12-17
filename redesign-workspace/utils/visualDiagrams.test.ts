import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAcademicTrajectoryModel,
  buildAgencyFunnelModel,
  buildDailyCapacityRibbonModel,
  buildExecutionRadarModel,
  buildFinanceSparkFlowModel,
  buildGoalConstellationLayout,
  buildGoalDependencyGraph,
  buildGymVolumeBalanceModel,
  buildHabitWaveformModel,
  buildKnowledgeConstellationModel,
  buildOrbitalFocusCoreModel,
  buildRelationshipPulseModel,
  buildTaskFlowSankeyModel,
} from './visualDiagrams';
import {
  aggregatePeriodAnalytics,
  computePeriodFocusTelemetry,
  getReviewPeriodBounds,
} from './reviewStudioLogic';
import type { PlannerItem } from './weeklyPlanner';
import type {
  AgencyClient,
  FinanceEntry,
  HabitItem,
  ProjectOrGoal,
  StudentCourse,
  TaskItem,
  VaultEntry,
  WorkspaceData,
} from '../types/os';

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

test('visualDiagrams: buildHabitWaveformModel computes 30-day momentum, streak, and strongest/weakest days', () => {
  const habits: HabitItem[] = [
    {
      id: 'h1',
      title: 'Deep Work Block',
      category: 'Focus',
      polarity: 'good',
      targetDaysPerMonth: 25,
      completedDates: ['2026-05-12', '2026-05-13', '2026-05-14'],
    },
    {
      id: 'h2',
      title: 'Late Doomscroll',
      category: 'Sleep',
      polarity: 'bad',
      targetDaysPerMonth: 0,
      completedDates: ['2026-05-11'],
    },
  ];

  const model = buildHabitWaveformModel({ habits, todayIso: '2026-05-14', daysCount: 30 });
  assert.equal(model.days.length, 30);
  assert.equal(model.totalCheckoffs, 3);
  assert.equal(model.totalSlips, 1);
  assert.equal(model.currentStreakDays, 3);
  assert.ok(model.hasAnyLogs);
  assert.ok(model.strongestDay !== null);
  assert.ok(model.weakestDay !== null);
  const todayNode = model.days[model.days.length - 1];
  assert.equal(todayNode.iso, '2026-05-14');
  assert.equal(todayNode.completionRatePct, 100);
});

test('visualDiagrams: buildFinanceSparkFlowModel computes cashflow pulses, runway months, and category shares', () => {
  const entries: FinanceEntry[] = [
    {
      id: 'acc1',
      entryType: 'account',
      title: 'Checking',
      amount: 10000,
      txType: 'balance',
      category: 'Reserve',
      accountName: 'Main',
      date: '2026-05-01',
    },
    {
      id: 'tx1',
      entryType: 'transaction',
      title: 'Client invoice',
      amount: 1500,
      txType: 'income',
      category: 'Retainer',
      accountName: 'Main',
      date: '2026-05-05',
    },
    {
      id: 'tx2',
      entryType: 'transaction',
      title: 'Studio rent',
      amount: 3500,
      txType: 'expense',
      category: 'Operations',
      accountName: 'Main',
      date: '2026-05-10',
    },
  ];

  const model = buildFinanceSparkFlowModel({
    entries,
    currencyCode: 'USD',
    todayIso: '2026-05-14',
  });
  assert.equal(model.points.length, 30);
  assert.equal(model.totalBalance, 8000);
  assert.equal(model.monthlyIncome, 1500);
  assert.equal(model.monthlyExpense, 3500);
  assert.equal(model.monthlyNet, -2000);
  assert.equal(model.runwayStatus, 'burn_runway');
  assert.equal(model.runwayMonths, 4.0);
  assert.equal(model.topExpenseCategories[0]?.category, 'Operations');
});

test('visualDiagrams: buildAgencyFunnelModel computes 4-stage weighted value and bounded conversion percentages', () => {
  const clients: AgencyClient[] = [
    {
      id: 'c1',
      name: 'Alice',
      company: 'Acme Co',
      serviceType: 'Funnel',
      stage: 'lead',
      monthlyValue: 2000,
      nextAction: 'Audit',
      nextActionDate: '2026-05-15',
    },
    {
      id: 'c2',
      name: 'Bob',
      company: 'Beta Labs',
      serviceType: 'Growth',
      stage: 'proposal',
      monthlyValue: 4000,
      nextAction: 'Send deck',
      nextActionDate: '2026-05-16',
    },
    {
      id: 'c3',
      name: 'Cara',
      company: 'Core AI',
      serviceType: 'Retainer',
      stage: 'active',
      monthlyValue: 5000,
      nextAction: 'Weekly sync',
      nextActionDate: '2026-05-18',
    },
  ];

  const funnel = buildAgencyFunnelModel({ clients, currencyCode: 'USD' });
  assert.equal(funnel.stages.length, 4);
  assert.equal(funnel.activeMrr, 5000);
  assert.equal(funnel.rawOpenPipeline, 6000);
  // weighted: lead 2000*0.15=300 + proposal 4000*0.55=2200 -> 2500
  assert.equal(funnel.weightedOpenPipeline, 2500);
  assert.equal(funnel.leadToActiveConversionPct, 33);
});

test('visualDiagrams: buildAcademicTrajectoryModel normalizes both 4.0 and 5.0_ph GPA scales upward', () => {
  const courses: StudentCourse[] = [
    {
      id: 'cs1',
      code: 'CS 101',
      name: 'Systems',
      instructor: 'Prof A',
      schedule: 'MWF',
      credits: 3,
      gradePoints: 1.5,
      letterGrade: '1.50',
      semester: 'Spring',
    },
    {
      id: 'cs2',
      code: 'CS 201',
      name: 'Algorithms',
      instructor: 'Prof B',
      schedule: 'TTh',
      credits: 3,
      gradePoints: 1.0,
      letterGrade: '1.00',
      semester: 'Spring',
    },
  ];
  const tasks: TaskItem[] = [
    {
      id: 'st1',
      title: 'Final Exam',
      domain: 'student',
      status: 'todo',
      priority: 'high',
      dueDate: '2026-05-20',
      areaId: 'studies',
      courseId: 'cs2',
      isExam: true,
    },
  ];

  const model = buildAcademicTrajectoryModel({
    courses,
    tasks,
    gpaScale: '5.0_ph',
    todayIso: '2026-05-14',
  });
  assert.equal(model.overallGpa, 1.25);
  assert.equal(model.points.length, 2);
  assert.ok(model.points[1].cumulativeStrengthPct > model.points[0].cumulativeStrengthPct);
  assert.equal(model.upcomingExamCount, 1);
  assert.equal(model.deadlines[0]?.courseCode, 'CS 201');
});

test('visualDiagrams: buildGymVolumeBalanceModel summarizes 7-day exercise load and 28d logged sessions', () => {
  const planDays = [
    { day: 0, title: 'Push A', focus: 'Push', exercises: ['Bench', 'OHP', 'Dips'], rest: false },
    { day: 1, title: 'Pull A', focus: 'Pull', exercises: ['Row', 'Pullup'], rest: false },
    { day: 2, title: 'Rest', focus: 'Recovery', exercises: [], rest: true },
    { day: 3, title: 'Legs A', focus: 'Legs', exercises: ['Squat', 'RDL', 'Calf'], rest: false },
    { day: 4, title: 'Upper', focus: 'Push', exercises: ['Incline', 'Fly'], rest: false },
    { day: 5, title: 'Conditioning', focus: 'Cardio', exercises: ['Sled'], rest: false },
    { day: 6, title: 'Rest', focus: 'Recovery', exercises: [], rest: true },
  ];
  const sessions: VaultEntry[] = [
    {
      id: 'gs1',
      kind: 'health',
      title: 'Push A session',
      body: '',
      topic: 'Gym Session',
      areaId: 'health_fitness',
      favorite: false,
      status: 'active',
      createdDate: '2026-05-11', // Monday
    },
  ];

  const model = buildGymVolumeBalanceModel({
    planDays,
    sessions,
    todayIso: '2026-05-14',
  });
  assert.equal(model.trainingDaysCount, 5);
  assert.equal(model.restDaysCount, 2);
  assert.equal(model.totalWeeklyExercises, 11);
  assert.equal(model.logged28dSessions, 1);
  assert.equal(model.days[0].logged28dCount, 1);
  assert.equal(model.focusSplit[0]?.focus, 'Push');
});

test('visualDiagrams: buildRelationshipPulseModel classifies overdue, due soon, healthy, and unscheduled contacts', () => {
  const contacts: VaultEntry[] = [
    {
      id: 'p1',
      kind: 'contact',
      title: 'Overdue Contact',
      body: '',
      topic: 'Personal CRM',
      areaId: 'relationships',
      favorite: false,
      status: 'active',
      createdDate: '2026-01-01',
      contactFollowUpDate: '2026-05-10',
    },
    {
      id: 'p2',
      kind: 'contact',
      title: 'Due Soon Contact',
      body: '',
      topic: 'Personal CRM',
      areaId: 'relationships',
      favorite: false,
      status: 'active',
      createdDate: '2026-01-01',
      contactFollowUpDate: '2026-05-20',
    },
    {
      id: 'p3',
      kind: 'contact',
      title: 'Healthy Contact',
      body: '',
      topic: 'Personal CRM',
      areaId: 'relationships',
      favorite: false,
      status: 'active',
      createdDate: '2026-01-01',
      contactLastContacted: '2026-05-01',
    },
    {
      id: 'p4',
      kind: 'contact',
      title: 'Unscheduled Contact',
      body: '',
      topic: 'Personal CRM',
      areaId: 'relationships',
      favorite: false,
      status: 'active',
      createdDate: '2026-01-01',
    },
  ];

  const pulse = buildRelationshipPulseModel({ contacts, todayIso: '2026-05-14' });
  assert.equal(pulse.totalContacts, 4);
  assert.equal(pulse.overdueCount, 1);
  assert.equal(pulse.dueSoonCount, 1);
  assert.equal(pulse.healthyCount, 1);
  assert.equal(pulse.unscheduledCount, 1);
  assert.equal(pulse.healthPct, 67);
});

test('visualDiagrams: buildOrbitalFocusCoreModel computes completion percentage and orbital priority satellites', () => {
  const todayIso = '2026-05-14';
  const tasks: TaskItem[] = [
    {
      id: 't1',
      title: 'Ship release build',
      domain: 'agency',
      priority: 'now',
      status: 'done',
      dueDate: todayIso,
      areaId: 'business_agency',
      isExam: false,
    },
    {
      id: 't2',
      title: 'Review client proposal',
      domain: 'agency',
      priority: 'high',
      status: 'todo',
      dueDate: todayIso,
      areaId: 'business_agency',
      isExam: false,
    },
  ];
  const habits: HabitItem[] = [
    {
      id: 'h1',
      title: 'Morning workout',
      category: 'Fitness',
      polarity: 'good',
      targetDaysPerMonth: 24,
      completedDates: [todayIso],
    },
  ];

  const core = buildOrbitalFocusCoreModel({ tasks, habits, todayIso });
  assert.equal(core.tasksDoneToday, 1);
  assert.equal(core.tasksTotalToday, 2);
  assert.equal(core.habitsDoneToday, 1);
  assert.equal(core.habitsTotal, 1);
  assert.equal(core.overallPercent, 67);
  assert.equal(core.satellites.length, 2);
  assert.equal(core.satellites.find((s) => s.taskId === 't2')?.ring, 'inner');
  assert.equal(core.satellites.find((s) => s.taskId === 't1')?.done, true);
});

test('visualDiagrams: buildGoalConstellationLayout places goals, milestones, and curved filaments', () => {
  const projects: ProjectOrGoal[] = [
    {
      id: 'g1',
      kind: 'goal',
      title: 'Launch Studio OS',
      domain: 'agency',
      areaId: 'business_agency',
      quarter: 'Q2',
      status: 'in_progress',
      actionSteps: ['Ship MVP'],
      dueDate: '2026-06-30',
    },
    {
      id: 'm1',
      kind: 'milestone',
      title: 'Design System Polish',
      domain: 'agency',
      areaId: 'business_agency',
      quarter: 'Q2',
      status: 'in_progress',
      actionSteps: ['Complete constellations'],
      dueDate: '2026-06-15',
    },
  ];
  const tasks: TaskItem[] = [
    {
      id: 't1',
      title: 'Wire orbital core',
      domain: 'agency',
      areaId: 'business_agency',
      projectId: 'm1',
      priority: 'now',
      status: 'doing',
      dueDate: '2026-05-15',
      isExam: false,
    },
  ];

  const layout = buildGoalConstellationLayout({
    projects,
    tasks,
    todayIso: '2026-05-14',
    domainFilter: 'all',
  });
  assert.equal(layout.goalCount, 1);
  assert.equal(layout.milestoneCount, 1);
  assert.equal(layout.taskCount, 1);
  assert.equal(layout.edges.length, 2);
  assert.ok(layout.edges.every((e) => e.pathD.startsWith('M ') && e.pathD.includes(' Q ')));
  assert.ok(layout.nodes.every((n) => n.orbX > 0 && n.orbY > 0 && n.orbRadius > 0));
});



