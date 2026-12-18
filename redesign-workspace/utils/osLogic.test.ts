import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildConstellationGraph,
  calculateAgencyMetrics,
  calculateAreaExecutionSummary,
  calculateDailyMomentum,
  calculateDailyProgress,
  calculateFinanceSummary,
  calculateGPA,
  calculateHabitBehaviorInsights,
  calculateHabitStats,
  calculateHabitWeeklyInsight,
  calculateProjectProgress,
  computeCourseRingSegments,
  computeHabitStreak,
  computeStreakSegments,
  convertCurrencyAmount,
  createBlankWorkspaceData,
  formatCurrency,
  formatDecimalTime,
  getProjectActionStepIds,
  getShortcutNavigationOrder,
  getSmartTaskDefaults,
  getSolarWindowInfo,
  getWeekDaysIso,
  isModuleEnabled,
  normalizeEnabledModules,
  rescheduleTaskInList,
  sanitizeText,
  solarAngleToTime,
  solarTimeToAngle,
  validateImportedWorkspace,
} from './osLogic';
import {
  THEME_PRESETS,
  getThemePreset,
  normalizeThemeVariant,
  resolveThemePolarity,
} from './themeTokens';
import { DEFAULT_PREFERENCES, normalizePreferences } from './preferences';
import {
  AgencyClient,
  FinanceEntry,
  HabitItem,
  ProjectOrGoal,
  StudentCourse,
  TaskItem,
} from '../types/os';

test('calculateAreaExecutionSummary scores recorded work and leaves empty areas unscored', () => {
  const projects: ProjectOrGoal[] = [
    {
      id: 'p1',
      kind: 'project',
      title: 'Build portfolio',
      domain: 'life',
      areaId: 'personal_dev',
      quarter: 'Q1',
      status: 'in_progress',
      actionSteps: ['Draft outline', 'Publish'],
      actionStepIds: ['s1', 's2'],
      completedActionStepIds: ['s1'],
      dueDate: '2027-03-31',
    },
    {
      id: 'p2',
      kind: 'project',
      title: 'Finished project',
      domain: 'life',
      areaId: 'personal_dev',
      quarter: 'Q1',
      status: 'completed',
      actionSteps: [],
      dueDate: '2027-03-31',
    },
  ];
  const tasks: TaskItem[] = [
    {
      id: 't1', title: 'Research', domain: 'life', status: 'done', priority: 'normal',
      dueDate: '2026-12-08', areaId: 'personal_dev', projectId: 'p1', isExam: false,
    },
    {
      id: 't2', title: 'Write notes', domain: 'life', status: 'todo', priority: 'normal',
      dueDate: '2026-12-08', areaId: 'personal_dev', isExam: false,
    },
  ];

  const summary = calculateAreaExecutionSummary('personal_dev', projects, tasks);
  assert.equal(summary.goals, 0);
  assert.equal(summary.projects, 2);
  assert.equal(summary.openTasks, 1);
  assert.equal(summary.totalTasks, 2);
  assert.equal(summary.trackedUnits, 5);
  assert.equal(summary.completedUnits, 3);
  assert.equal(summary.completionRate, 60);

  const empty = calculateAreaExecutionSummary('relationships', [], []);
  assert.equal(empty.completionRate, null);
  assert.equal(empty.trackedUnits, 0);
});

test('calculateDailyProgress aggregates tasks and good habits accurately', () => {
  const today = '2026-12-08';
  const tasks: TaskItem[] = [
    {
      id: 't1',
      title: 'Done task',
      domain: 'life',
      status: 'done',
      priority: 'normal',
      dueDate: today,
      areaId: 'personal_dev',
      isExam: false,
    },
    {
      id: 't2',
      title: 'Open task',
      domain: 'agency',
      status: 'todo',
      priority: 'now',
      dueDate: today,
      areaId: 'business_agency',
      isExam: false,
    },
  ];
  const habits: HabitItem[] = [
    {
      id: 'h1',
      title: 'Deep Work',
      category: 'Productivity',
      polarity: 'good',
      targetDaysPerMonth: 25,
      completedDates: [today],
    },
    {
      id: 'h2',
      title: 'Reading',
      category: 'Study',
      polarity: 'good',
      targetDaysPerMonth: 25,
      completedDates: [],
    },
    {
      id: 'h_bad',
      title: 'Doomscrolling',
      category: 'Sleep',
      polarity: 'bad',
      targetDaysPerMonth: 5,
      completedDates: [today],
    },
  ];

  const summary = calculateDailyProgress(tasks, habits, today);
  assert.equal(summary.tasksTotalToday, 2);
  assert.equal(summary.tasksCompletedToday, 1);
  assert.equal(summary.habitsTotal, 2);
  assert.equal(summary.habitsCompletedToday, 1);
  assert.equal(summary.overallPercent, 50);
});

test('computeHabitStreak and calculateHabitStats calculate streak and category rates', () => {
  const streak = computeHabitStreak(['2026-12-06', '2026-12-07', '2026-12-08'], '2026-12-08');
  assert.equal(streak, 3);

  const monthDays = ['2026-12-06', '2026-12-07', '2026-12-08'];
  const habits: HabitItem[] = [
    {
      id: 'h1',
      title: 'Run',
      category: 'Fitness',
      polarity: 'good',
      targetDaysPerMonth: 20,
      completedDates: ['2026-12-06', '2026-12-07', '2026-12-08'],
    },
  ];
  const stats = calculateHabitStats(habits, monthDays, '2026-12-08');
  assert.equal(stats.totalCheckoffs, 3);
  assert.equal(stats.overallPercent, 100);
  assert.equal(stats.bestStreak, 3);
  assert.equal(stats.byCategory[0]?.percent, 100);
});

test('calculateHabitWeeklyInsight measures only explicitly classified scheduled sessions', () => {
  const habits: HabitItem[] = [
    {
      id: 'scheduled',
      title: 'Train',
      category: 'Fitness',
      polarity: 'good',
      targetDaysPerMonth: 20,
      completedDates: ['2026-12-07'],
      missedDates: ['2026-12-09'],
      scheduleDays: [1, 3, 4],
      trackingStartDate: '2026-12-07',
    },
    {
      id: 'legacy',
      title: 'Legacy habit',
      category: 'Study',
      polarity: 'good',
      targetDaysPerMonth: 20,
      completedDates: ['2026-12-07'],
    },
  ];
  const insight = calculateHabitWeeklyInsight(
    habits,
    ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13'],
    '2026-12-10',
  );
  assert.equal(insight.scheduled, 3);
  assert.equal(insight.classified, 2);
  assert.equal(insight.completed, 1);
  assert.equal(insight.missed, 1);
  assert.equal(insight.completionRate, 50);
  assert.equal(insight.byDay[1].unknown, 0);
  assert.equal(insight.byDay[3].unknown, 0);
  assert.equal(insight.byDay[4].unknown, 1);
});

test('calculateHabitWeeklyInsight excludes unknown history and future sessions from rate', () => {
  const habits: HabitItem[] = [{
    id: 'h1',
    title: 'Read',
    category: 'Study',
    polarity: 'good',
    targetDaysPerMonth: 20,
    completedDates: [],
    scheduleDays: [1, 2, 3, 4, 5],
    trackingStartDate: '2026-12-08',
  }];
  const insight = calculateHabitWeeklyInsight(habits, ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11'], '2026-12-10');
  assert.equal(insight.scheduled, 3);
  assert.equal(insight.classified, 0);
  assert.equal(insight.completionRate, null);
});

test('calculateHabitBehaviorInsights ranks habits and compares classified recent periods', () => {
  const habits: HabitItem[] = [
    {
      id: 'steady',
      title: 'Steady',
      category: 'Fitness',
      polarity: 'good',
      targetDaysPerMonth: 20,
      scheduleDays: [1, 2, 3, 4, 5, 6, 0],
      trackingStartDate: '2026-11-13',
      completedDates: ['2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20', '2026-11-21', '2026-11-22', '2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10'],
      missedDates: ['2026-11-13', '2026-11-14', '2026-11-15'],
    },
    {
      id: 'slipping',
      title: 'Slipping',
      category: 'Study',
      polarity: 'good',
      targetDaysPerMonth: 20,
      scheduleDays: [1, 2, 3, 4, 5, 6, 0],
      trackingStartDate: '2026-11-13',
      completedDates: ['2026-11-13', '2026-11-14', '2026-11-15', '2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20', '2026-11-21', '2026-11-22', '2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02'],
      missedDates: ['2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10'],
    },
  ];
  const insights = calculateHabitBehaviorInsights(habits, '2026-12-10', 28);
  assert.equal(insights.records.length, 2);
  assert.equal(insights.mostConsistent?.habitId, 'steady');
  assert.equal(insights.needsAttention?.habitId, 'slipping');
  assert.equal(insights.mostConsistent?.completionRate, 89);
  assert.equal(insights.needsAttention?.completionRate, 71);
  assert.equal(insights.improving?.habitId, 'steady');
  assert.equal(insights.declining?.habitId, 'slipping');
  assert.equal(insights.improving?.trendDelta, 21);
  assert.equal(insights.declining?.trendDelta, -57);
});

test('calculateHabitBehaviorInsights excludes unknown dates and unconfigured habits', () => {
  const habits: HabitItem[] = [
    {
      id: 'unknown',
      title: 'Unknown',
      category: 'Study',
      polarity: 'good',
      targetDaysPerMonth: 20,
      scheduleDays: [1, 2, 3, 4, 5, 6, 0],
      trackingStartDate: '2026-12-01',
      completedDates: [],
    },
    {
      id: 'legacy',
      title: 'Legacy',
      category: 'Study',
      polarity: 'good',
      targetDaysPerMonth: 20,
      completedDates: ['2026-12-10'],
    },
  ];
  const insights = calculateHabitBehaviorInsights(habits, '2026-12-10', 28);
  assert.equal(insights.records.length, 1);
  assert.equal(insights.records[0].classified, 0);
  assert.equal(insights.records[0].completionRate, null);
  assert.equal(insights.mostConsistent, null);
  assert.equal(insights.needsAttention, null);
});

test('calculateGPA computes weighted credit average and honors standing', () => {
  const courses: StudentCourse[] = [
    {
      id: 'c1',
      code: 'CS 301',
      name: 'Algorithms',
      instructor: 'Dr. Vance',
      schedule: 'MW',
      credits: 4,
      gradePoints: 4.0,
      letterGrade: 'A',
      semester: 'Spring 2027',
    },
    {
      id: 'c2',
      code: 'ECON 204',
      name: 'Econometrics',
      instructor: 'Dr. Nair',
      schedule: 'TTh',
      credits: 2,
      gradePoints: 3.1,
      letterGrade: 'B',
      semester: 'Spring 2027',
    },
  ];
  const gpa = calculateGPA(courses, '4.0');
  assert.equal(gpa.totalCredits, 6);
  assert.equal(gpa.gpa, 3.7);
  assert.equal(gpa.standingLabel, "Dean's List Honors");
});

test('calculateFinanceSummary computes net balance, monthly cashflow, and category splits', () => {
  const entries: FinanceEntry[] = [
    {
      id: 'acc1',
      entryType: 'account',
      title: 'Checking',
      amount: 1000,
      txType: 'balance',
      category: 'Bank',
      accountName: 'Mercury',
      date: '2026-12-01',
    },
    {
      id: 'tx1',
      entryType: 'transaction',
      title: 'Retainer',
      amount: 2000,
      txType: 'income',
      category: 'Agency',
      accountName: 'Mercury',
      date: '2026-12-05',
    },
    {
      id: 'tx2',
      entryType: 'transaction',
      title: 'Software',
      amount: 500,
      txType: 'expense',
      category: 'Tools',
      accountName: 'Mercury',
      date: '2026-12-06',
    },
    {
      id: 'sub1',
      entryType: 'subscription',
      title: 'Hosting',
      amount: 24,
      txType: 'expense',
      category: 'Infra',
      accountName: 'Mercury',
      date: '2026-12-01',
      cadence: 'monthly',
    },
  ];
  const fin = calculateFinanceSummary(entries, '2026-12');
  assert.equal(fin.totalBalance, 2500);
  assert.equal(fin.monthlyIncome, 2000);
  assert.equal(fin.monthlyExpense, 500);
  assert.equal(fin.monthlyNet, 1500);
  assert.equal(fin.monthlySubscriptions, 24);
  assert.equal(fin.expenseByCategory[0]?.percent, 100);
});

test('calculateProjectProgress uses completed tasks and action steps without invented percentages', () => {
  const base: ProjectOrGoal = {
    id: 'project-1',
    kind: 'project',
    title: 'Build a portfolio',
    domain: 'agency',
    areaId: 'business_agency',
    quarter: 'Q4',
    status: 'in_progress',
    actionSteps: ['Draft case study', 'Publish portfolio'],
    actionStepIds: ['step-a', 'step-b'],
    completedActionStepIds: ['step-a'],
    dueDate: '2026-12-31',
  };
  assert.equal(calculateProjectProgress(base, []), 50);
  assert.deepEqual(getProjectActionStepIds(base), ['step-a', 'step-b']);

  const withTasks: TaskItem[] = [{
    id: 'task-1',
    title: 'Review portfolio',
    domain: 'agency',
    status: 'done',
    priority: 'normal',
    dueDate: '2026-12-15',
    areaId: 'business_agency',
    projectId: 'project-1',
    isExam: false,
  }];
  assert.equal(calculateProjectProgress(base, withTasks), 67);
  assert.equal(calculateProjectProgress({ ...base, actionSteps: [], actionStepIds: [] }, []), null);
  assert.equal(calculateProjectProgress({ ...base, status: 'completed', actionSteps: [], actionStepIds: [] }, []), 100);
});

test('calculateProjectProgress and calculateAgencyMetrics summarize execution', () => {
  const proj: ProjectOrGoal = {
    id: 'p1',
    kind: 'project',
    title: 'Agency Launch',
    domain: 'agency',
    areaId: 'business_agency',
    quarter: 'Q1',
    status: 'in_progress',
    actionSteps: [],
    dueDate: '2027-03-31',
  };
  const tasks: TaskItem[] = [
    {
      id: 't1',
      title: 'Step 1',
      domain: 'agency',
      status: 'done',
      priority: 'now',
      dueDate: '2026-12-08',
      areaId: 'business_agency',
      projectId: 'p1',
      isExam: false,
    },
    {
      id: 't2',
      title: 'Step 2',
      domain: 'agency',
      status: 'todo',
      priority: 'normal',
      dueDate: '2026-12-09',
      areaId: 'business_agency',
      projectId: 'p1',
      isExam: false,
    },
  ];
  assert.equal(calculateProjectProgress(proj, tasks), 50);

  const clients: AgencyClient[] = [
    {
      id: 'cl1',
      name: 'Alex',
      company: 'Acme',
      serviceType: 'Web',
      stage: 'active',
      monthlyValue: 2000,
      nextAction: 'Ship',
      nextActionDate: '2026-12-09',
    },
    {
      id: 'cl2',
      name: 'Sam',
      company: 'Beta',
      serviceType: 'Ops',
      stage: 'proposal',
      monthlyValue: 1500,
      nextAction: 'Follow up',
      nextActionDate: '2026-12-10',
    },
  ];
  const agency = calculateAgencyMetrics(clients);
  assert.equal(agency.activeRetainers, 1);
  assert.equal(agency.monthlyRecurringRevenue, 2000);
  assert.equal(agency.pipelineValue, 1500);
  assert.equal(agency.leadsCount, 1);
});

test('sanitizeText trims whitespace and enforces schema maxLength', () => {
  assert.equal(sanitizeText('   hello   world  ', 8), 'hello wo');
});

test('formatCurrency and convertCurrencyAmount format Naira and other currencies accurately', () => {
  assert.equal(formatCurrency(12077, 'USD'), '$12,077');
  assert.equal(formatCurrency(2867500, 'NGN'), '₦2,867,500');
  assert.equal(formatCurrency(2867500, 'NGN', { compact: true }), '₦2.9M');
  assert.equal(formatCurrency(-523, 'NGN', { signed: true }), '-₦523');
  assert.equal(formatCurrency(2277, 'GBP', { signed: true }), '+£2,277');
  assert.equal(convertCurrencyAmount(100, 'USD', 'NGN'), 155000);
  assert.equal(convertCurrencyAmount(155000, 'NGN', 'USD'), 100);
});

test('createBlankWorkspaceData, validateImportedWorkspace, and rescheduleTaskInList behave deterministically', () => {
  const blank = createBlankWorkspaceData({ displayName: 'Tolu', theme: 'light', currencyCode: 'NGN' });
  assert.equal(blank.displayName, 'Tolu');
  assert.equal(blank.theme, 'light');
  assert.equal(blank.currencyCode, 'NGN');
  assert.equal(blank.tasks.length, 0);
  assert.equal(blank.finance.length, 0);

  assert.equal(validateImportedWorkspace({ foo: 'bar' }), null);
  const parsed = validateImportedWorkspace({ ...blank, displayName: '  Tolu   Ade  ', currencyCode: 'INVALID' });
  assert.ok(parsed);
  assert.equal(parsed?.displayName, 'Tolu Ade');
  assert.equal(parsed?.currencyCode, 'USD');

  const initialTasks: TaskItem[] = [
    {
      id: 't1',
      title: 'Proposal',
      domain: 'agency',
      status: 'todo',
      priority: 'now',
      dueDate: '2026-12-08',
      areaId: 'business_agency',
      isExam: false,
    },
  ];
  const moved = rescheduleTaskInList(initialTasks, 't1', '2026-12-10');
  assert.equal(moved.previousDueDate, '2026-12-08');
  assert.equal(moved.updatedTask?.dueDate, '2026-12-10');
  assert.equal(moved.nextTasks[0].dueDate, '2026-12-10');
});

test('buildConstellationGraph maps goals, projects, and tasks to domain anchors', () => {
  const projects: ProjectOrGoal[] = [
    {
      id: 'g1',
      kind: 'goal',
      title: 'Retainer Scale',
      domain: 'agency',
      areaId: 'business_agency',
      quarter: 'Q1',
      status: 'in_progress',
      actionSteps: [],
      dueDate: '2027-03-31',
    },
    {
      id: 'p1',
      kind: 'project',
      title: 'Algorithms Study',
      domain: 'student',
      areaId: 'studies',
      quarter: 'Q1',
      status: 'in_progress',
      actionSteps: [],
      dueDate: '2027-02-28',
    },
  ];
  const tasks: TaskItem[] = [
    {
      id: 't1',
      title: 'Send audit',
      domain: 'agency',
      status: 'todo',
      priority: 'now',
      dueDate: '2026-12-08',
      areaId: 'business_agency',
      projectId: 'g1',
      isExam: false,
    },
  ];
  const graph = buildConstellationGraph(projects, tasks);
  assert.equal(graph.anchors.length, 3);
  assert.equal(graph.nodes.find((n) => n.id === 'g1')?.radius, 4);
  assert.equal(graph.nodes.find((n) => n.id === 'p1')?.radius, 2.5);
  assert.equal(graph.nodes.find((n) => n.id === 't1')?.radius, 1.5);
  assert.ok(graph.edges.length >= 6);
});

test('solarTimeToAngle, solarAngleToTime, and getSolarWindowInfo map 06:00-24:00 accurately', () => {
  assert.equal(solarTimeToAngle(6), 180);
  assert.equal(solarTimeToAngle(15), 90);
  assert.equal(solarTimeToAngle(24), 0);
  assert.equal(solarAngleToTime(180), 6);
  assert.equal(solarAngleToTime(90), 15);
  assert.equal(solarAngleToTime(0), 24);
  assert.equal(formatDecimalTime(10.5), '10:30');
  assert.equal(getSolarWindowInfo(10.5).windowLabel, 'MORNING DEEP WORK');
});

test('computeStreakSegments links consecutive completed days and computeCourseRingSegments allocates credits', () => {
  const segs = computeStreakSegments(['2026-12-06', '2026-12-07'], ['2026-12-05', '2026-12-06', '2026-12-07']);
  assert.deepEqual(segs[0], { iso: '2026-12-05', done: false, linkLeft: false, linkRight: false });
  assert.deepEqual(segs[1], { iso: '2026-12-06', done: true, linkLeft: false, linkRight: true });
  assert.deepEqual(segs[2], { iso: '2026-12-07', done: true, linkLeft: true, linkRight: false });

  const courses: StudentCourse[] = [
    {
      id: 'c1',
      code: 'CS 301',
      name: 'Algorithms',
      instructor: 'Dr. Vance',
      schedule: 'MW',
      credits: 4,
      gradePoints: 4.0,
      letterGrade: 'A',
      semester: 'Spring 2027',
    },
    {
      id: 'c2',
      code: 'MATH 210',
      name: 'Linear Algebra',
      instructor: 'Dr. Chen',
      schedule: 'TTh',
      credits: 2,
      gradePoints: 3.4,
      letterGrade: 'B+',
      semester: 'Spring 2027',
    },
  ];
  const ring = computeCourseRingSegments(courses, '4.0');
  assert.equal(ring.length, 2);
  assert.equal(ring[0].creditSharePct, 67);
  assert.equal(ring[1].creditSharePct, 33);
  assert.equal(Math.round(ring[1].endAngleDeg), 360);
});

test('themeTokens exposes three curated palettes with light and dark polarity normalization', () => {
  assert.equal(THEME_PRESETS.length, 3);
  assert.equal(resolveThemePolarity('obsidian-brass'), 'dark');
  assert.equal(resolveThemePolarity('nordic-slate'), 'dark');
  assert.equal(resolveThemePolarity('warm-alabaster'), 'light');
  assert.equal(normalizeThemeVariant('nocturne', 'dark'), 'obsidian-brass');
  assert.equal(normalizeThemeVariant('rose', 'light'), 'warm-alabaster');
  assert.equal(normalizeThemeVariant('graphite', 'dark'), 'nordic-slate');
  assert.equal(normalizeThemeVariant('steel-dark', 'dark'), 'nordic-slate');
  assert.equal(normalizeThemeVariant('porcelain', 'light'), 'warm-alabaster');
  assert.equal(normalizeThemeVariant('blackout', 'dark'), 'obsidian-brass');
  assert.equal(normalizeThemeVariant('studio', 'light'), 'warm-alabaster');
  assert.equal(normalizeThemeVariant('invalid', 'dark'), 'obsidian-brass');
  assert.equal(getThemePreset('obsidian-brass').swatches.accent, '#C59B6D');
});

test('normalizeEnabledModules, isModuleEnabled, and buildConstellationGraph respect optional module toggles without mutating data', () => {
  assert.deepEqual(normalizeEnabledModules(undefined), ['academics', 'agency', 'finance']);
  assert.deepEqual(normalizeEnabledModules([]), []);
  assert.deepEqual(normalizeEnabledModules(['finance', 'invalid', 'academics', 'finance']), [
    'academics',
    'finance',
  ]);
  assert.equal(isModuleEnabled(undefined, 'academics'), true);
  assert.equal(isModuleEnabled(['finance'], 'academics'), false);
  assert.equal(isModuleEnabled(['finance'], 'finance'), true);

  const projects: ProjectOrGoal[] = [
    {
      id: 'g1',
      kind: 'goal',
      title: 'Personal Milestone',
      domain: 'life',
      areaId: 'personal_dev',
      quarter: 'Q1',
      status: 'in_progress',
      actionSteps: [],
      dueDate: '2027-03-31',
    },
    {
      id: 'p1',
      kind: 'project',
      title: 'Algorithms Study',
      domain: 'student',
      areaId: 'studies',
      quarter: 'Q1',
      status: 'in_progress',
      actionSteps: [],
      dueDate: '2027-02-28',
    },
    {
      id: 'p2',
      kind: 'project',
      title: 'Retainer Ops',
      domain: 'agency',
      areaId: 'business_agency',
      quarter: 'Q1',
      status: 'in_progress',
      actionSteps: [],
      dueDate: '2027-04-01',
    },
  ];
  const tasks: TaskItem[] = [
    {
      id: 't1',
      title: 'Exam prep',
      domain: 'student',
      status: 'todo',
      priority: 'now',
      dueDate: '2026-12-08',
      areaId: 'studies',
      projectId: 'p1',
      isExam: true,
    },
    {
      id: 't2',
      title: 'Send invoice',
      domain: 'agency',
      status: 'todo',
      priority: 'high',
      dueDate: '2026-12-08',
      areaId: 'business_agency',
      projectId: 'p2',
      isExam: false,
    },
  ];

  const filtered = buildConstellationGraph(projects, tasks, ['academics']);
  assert.deepEqual(
    filtered.anchors.map((a) => a.domain),
    ['life', 'student'],
  );
  assert.equal(filtered.nodes.some((n) => n.domain === 'agency'), false);
  assert.equal(filtered.nodes.some((n) => n.id === 'p1'), true);
  assert.equal(projects.length, 3);
  assert.equal(tasks.length, 2);
});

test('normalizePreferences clamps durations, migrates legacy flags, and resolves system polarity themes', () => {
  const defaults = normalizePreferences(null);
  assert.deepEqual(defaults, DEFAULT_PREFERENCES);

  const migrated = normalizePreferences({
    compactDensity: true,
    largerText: true,
    focusMinutes: 120,
    shortBreakMinutes: 1,
    longBreakMinutes: 99,
    weekStartsOn: 'sun',
    timeFormat: '12h',
    preferredDarkTheme: 'graphite' as unknown as WorkspacePreferences['preferredDarkTheme'],
    preferredLightTheme: 'rose' as unknown as WorkspacePreferences['preferredLightTheme'],
    fontPreset: 'editorial',
    cornerStyle: 'sharp',
    highContrast: true,
    showShortcutHints: false,
    aiResponseStyle: 'tactical',
    dictationLang: 'en-GB',
  });
  assert.equal(migrated.density, 'compact');
  assert.equal(migrated.textSize, 'large');
  assert.equal(migrated.focusMinutes, 90);
  assert.equal(migrated.shortBreakMinutes, 3);
  assert.equal(migrated.longBreakMinutes, 45);
  assert.equal(migrated.weekStartsOn, 'sun');
  assert.equal(migrated.timeFormat, '12h');
  assert.equal(migrated.preferredDarkTheme, 'nordic-slate');
  assert.equal(migrated.preferredLightTheme, 'warm-alabaster');
  assert.equal(migrated.fontPreset, 'editorial');
  assert.equal(migrated.cornerStyle, 'sharp');
  assert.equal(migrated.highContrast, true);
  assert.equal(migrated.showShortcutHints, false);
  assert.equal(migrated.aiResponseStyle, 'tactical');
  assert.equal(migrated.dictationLang, 'en-GB');

  assert.equal(resolveThemePolarity('obsidian-brass'), 'dark');
  assert.equal(resolveThemePolarity('warm-alabaster'), 'light');
  assert.equal(resolveThemePolarity('nordic-slate'), 'dark');

  assert.equal(formatDecimalTime(14.5, '12h'), '2:30 PM');
  assert.equal(formatDecimalTime(14.5, '24h'), '14:30');
  assert.equal(getSolarWindowInfo(14.5, '12h').timeLabel, '2:30 PM');

  const sunWeek = getWeekDaysIso('2026-12-10', 'sun');
  assert.equal(sunWeek[0].label, 'Sun');
  assert.equal(sunWeek[6].label, 'Sat');
  const monWeek = getWeekDaysIso('2026-12-10', 'mon');
  assert.equal(monWeek[0].label, 'Mon');
  assert.equal(monWeek[6].label, 'Sun');
});

test('getShortcutNavigationOrder, calculateDailyMomentum, and getSmartTaskDefaults behave deterministically', () => {
  const fullOrder = getShortcutNavigationOrder(['academics', 'agency', 'finance']);
  assert.equal(fullOrder[0], 'command');
  assert.equal(fullOrder[3], 'calendar');
  assert.equal(fullOrder.slice(0, 9).length, 9);

  const reducedOrder = getShortcutNavigationOrder([]);
  assert.equal(reducedOrder.includes('student'), false);
  assert.equal(reducedOrder.includes('agency'), false);
  assert.equal(reducedOrder.includes('finance'), false);

  const habits: HabitItem[] = [
    {
      id: 'h1',
      title: 'Deep work',
      category: 'Focus',
      polarity: 'good',
      targetDaysPerMonth: 25,
      completedDates: ['2026-12-09', '2026-12-10', '2026-12-11'],
    },
  ];
  const tasks: TaskItem[] = [
    {
      id: 't1',
      title: 'Proposal',
      domain: 'agency',
      status: 'done',
      priority: 'now',
      dueDate: '2026-12-11',
      areaId: 'business_agency',
      isExam: false,
    },
  ];
  const momentum = calculateDailyMomentum(tasks, habits, '2026-12-11');
  assert.equal(momentum.streakDays, 3);
  assert.equal(momentum.tasksCleared, true);
  assert.equal(momentum.habitsCleared, true);
  assert.equal(momentum.blocksDoneCount, 3);
  assert.equal(momentum.isFullClear, true);

  const defaults = getSmartTaskDefaults({
    tasks: [],
    activeTab: 'today',
    domainFilter: null,
    enabledModules: ['academics', 'finance'],
    solarPreferredDomain: 'agency',
    solarHour: 10,
    todayIso: '2026-12-11',
    tomorrowIso: '2026-12-12',
    selectedDate: '2026-12-11',
    fallbackPriority: 'normal',
  });
  assert.equal(defaults.domain, 'life');
  assert.equal(defaults.priority, 'now');
  assert.equal(defaults.dueDate, '2026-12-11');
  assert.equal(defaults.dueLabel, 'Today');
});




