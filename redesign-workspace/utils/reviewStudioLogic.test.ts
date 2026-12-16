import assert from 'node:assert/strict';
import test from 'node:test';
import { WorkspaceData } from '../types/os';
import {
  aggregatePeriodAnalytics,
  buildDefaultReviewRecord,
  buildReviewId,
  computeHabitPeriodAdherence,
  computePeriodFocusTelemetry,
  convertLegacyArchiveEntryToRecord,
  getHorizonChecklist,
  getHorizonPromptSpec,
  getReviewPeriodBounds,
  mergeReviewsWithLegacyArchive,
} from './reviewStudioLogic';

function makeFixtureWorkspace(): WorkspaceData {
  return {
    displayName: 'Test Owner',
    theme: 'dark',
    currencyCode: 'USD',
    gpaScale: '4.0',
    studyStreak: 4,
    weeklyResetDoneIds: [],
    enabledModules: ['academics', 'agency', 'finance'],
    tasks: [
      {
        id: 't1',
        title: 'Ship landing page',
        domain: 'agency',
        status: 'done',
        priority: 'high',
        dueDate: '2026-05-05',
        areaId: 'business_agency',
        isExam: false,
      },
      {
        id: 't2',
        title: 'Prepare lab report',
        domain: 'student',
        status: 'todo',
        priority: 'now',
        dueDate: '2026-05-06',
        areaId: 'studies',
        isExam: false,
      },
      {
        id: 't3',
        title: 'Overdue invoice check',
        domain: 'life',
        status: 'todo',
        priority: 'normal',
        dueDate: '2026-04-28',
        areaId: 'finances',
        isExam: false,
      },
      {
        id: 't4',
        title: 'Prev week done',
        domain: 'life',
        status: 'done',
        priority: 'normal',
        dueDate: '2026-04-29',
        areaId: 'personal_dev',
        isExam: false,
      },
    ],
    habits: [
      {
        id: 'h1',
        title: 'Morning Walk',
        category: 'Health',
        polarity: 'good',
        targetDaysPerMonth: 25,
        completedDates: ['2026-05-04', '2026-05-05', '2026-05-06', '2026-04-28'],
      },
    ],
    projects: [
      {
        id: 'p1',
        kind: 'project',
        title: 'Q2 Retainer Push',
        domain: 'agency',
        areaId: 'business_agency',
        quarter: 'Q2',
        status: 'on_hold',
        actionSteps: ['Step 1', 'Step 2'],
        actionStepIds: ['s1', 's2'],
        completedActionStepIds: ['s1'],
        dueDate: '2026-05-20',
      },
    ],
    courses: [
      {
        id: 'c1',
        code: 'CS 201',
        name: 'Algorithms',
        instructor: 'Dr. Lin',
        schedule: 'MWF 10:00',
        credits: 3,
        gradePoints: 3.7,
        letterGrade: 'A-',
        semester: 'Spring 2026',
      },
    ],
    clients: [
      {
        id: 'cl1',
        name: 'Sam',
        company: 'Acme',
        serviceType: 'Product Design',
        stage: 'active',
        monthlyValue: 4200,
        nextAction: 'QBR Prep',
        nextActionDate: '2026-05-07',
      },
    ],
    finance: [
      {
        id: 'fin1',
        entryType: 'transaction',
        title: 'Retainer Payment',
        amount: 4200,
        txType: 'income',
        category: 'Revenue',
        accountName: 'Mercury',
        date: '2026-05-05',
      },
      {
        id: 'fin2',
        entryType: 'transaction',
        title: 'Cloud Hosting',
        amount: 200,
        txType: 'expense',
        category: 'Software',
        accountName: 'Mercury',
        date: '2026-05-06',
      },
    ],
    vault: [
      {
        id: 'v1',
        kind: 'note',
        title: 'Sprint Retrospective',
        body: 'Notes',
        topic: 'Ops',
        areaId: 'knowledge',
        favorite: false,
        status: 'active',
        createdDate: '2026-05-05',
      },
    ],
    reviews: [],
  };
}

test('getReviewPeriodBounds resolves daily, weekly, monthly, quarterly, and annual boundaries', () => {
  const daily = getReviewPeriodBounds('daily', '2026-05-06', 'mon', '2026-05-06');
  assert.equal(daily.periodKey, 'D_2026-05-06');
  assert.equal(daily.startDate, '2026-05-06');
  assert.equal(daily.endDate, '2026-05-06');
  assert.equal(daily.previousAnchorIso, '2026-05-05');
  assert.equal(daily.nextAnchorIso, '2026-05-07');
  assert.equal(daily.isCurrentPeriod, true);

  const weeklyMon = getReviewPeriodBounds('weekly', '2026-05-06', 'mon', '2026-05-06');
  assert.equal(weeklyMon.startDate, '2026-05-04');
  assert.equal(weeklyMon.endDate, '2026-05-10');
  assert.equal(weeklyMon.periodKey, 'W_2026-05-04');

  const weeklySun = getReviewPeriodBounds('weekly', '2026-05-06', 'sun', '2026-05-06');
  assert.equal(weeklySun.startDate, '2026-05-03');
  assert.equal(weeklySun.endDate, '2026-05-09');

  const monthly = getReviewPeriodBounds('monthly', '2026-05-15', 'mon', '2026-05-06');
  assert.equal(monthly.periodKey, 'M_2026-05');
  assert.equal(monthly.startDate, '2026-05-01');
  assert.equal(monthly.endDate, '2026-05-31');

  const quarterly = getReviewPeriodBounds('quarterly', '2026-05-15', 'mon', '2026-05-06');
  assert.equal(quarterly.periodKey, 'Q_2026-Q2');
  assert.equal(quarterly.startDate, '2026-04-01');
  assert.equal(quarterly.endDate, '2026-06-30');

  const annual = getReviewPeriodBounds('annual', '2026-05-15', 'mon', '2026-05-06');
  assert.equal(annual.periodKey, 'Y_2026');
  assert.equal(annual.startDate, '2026-01-01');
  assert.equal(annual.endDate, '2026-12-31');
});

test('buildReviewId and buildDefaultReviewRecord generate valid IDs and empty drafts', () => {
  const bounds = getReviewPeriodBounds('quarterly', '2026-05-06', 'mon', '2026-05-06');
  const id = buildReviewId(bounds.horizon, bounds.periodKey);
  assert.match(id, /^[a-zA-Z0-9_-]{1,128}$/);

  const draft = buildDefaultReviewRecord(bounds, '2026-05-06');
  assert.equal(draft.id, id);
  assert.equal(draft.status, 'in_progress');
  assert.deepEqual(draft.wins, []);
  assert.deepEqual(draft.nextPriorities, []);
});

test('getHorizonChecklist tailors steps to horizon and enabled modules', () => {
  const dailySteps = getHorizonChecklist('daily', ['academics', 'agency', 'finance']);
  assert.equal(dailySteps.length, 3);

  const weeklyFull = getHorizonChecklist('weekly', ['academics', 'agency', 'finance']);
  const weeklyMinimal = getHorizonChecklist('weekly', []);
  assert.ok(weeklyFull.some((s) => s.id === 'wk_academics'));
  assert.ok(weeklyFull.some((s) => s.id === 'wk_agency'));
  assert.ok(weeklyFull.some((s) => s.id === 'wk_finance'));
  assert.equal(weeklyMinimal.some((s) => s.id === 'wk_academics'), false);
  assert.equal(weeklyMinimal.some((s) => s.id === 'wk_agency'), false);
  assert.equal(weeklyMinimal.some((s) => s.id === 'wk_finance'), false);
});

test('aggregatePeriodAnalytics computes period vs previous snapshots, unfinished/overdue tasks, and cross-OS KPIs', () => {
  const ws = makeFixtureWorkspace();
  const todayIso = '2026-05-07';
  const bounds = getReviewPeriodBounds('weekly', todayIso, 'mon', todayIso);
  const prevBounds = getReviewPeriodBounds('weekly', bounds.previousAnchorIso, 'mon', todayIso);

  const result = aggregatePeriodAnalytics(
    ws,
    bounds,
    prevBounds,
    ['academics', 'agency', 'finance'],
    todayIso,
  );

  assert.equal(result.current.tasksDue, 2);
  assert.equal(result.current.tasksCompleted, 1);
  assert.equal(result.current.completionRate, 50);
  assert.equal(result.current.habitCheckIns, 3);
  assert.equal(result.current.financeIncome, 4200);
  assert.equal(result.current.financeExpense, 200);
  assert.equal(result.current.financeNet, 4000);
  assert.equal(result.current.vaultEntriesCreated, 1);

  assert.equal(result.previous.tasksCompleted, 1);
  assert.equal(result.previous.completionRate, 50);

  assert.deepEqual(result.overdueTasks.map((t) => t.id), ['t3', 't2']);
  assert.deepEqual(result.unfinishedTasks.map((t) => t.id), ['t2']);
  assert.deepEqual(result.stalledProjects.map((p) => p.id), ['p1']);
  assert.equal(result.activeGpa, 3.7);
  assert.equal(result.activeMrr, 4200);
  assert.equal(result.clientFollowUpsInPeriod, 1);
  assert.equal(result.activitySeries.length, 7);
});

test('computePeriodFocusTelemetry sums only recorded timed tasks and focus blocks without inventing hours', () => {
  const ws = makeFixtureWorkspace();
  const emptyFocus = computePeriodFocusTelemetry(ws, '2026-05-04', '2026-05-10', []);
  assert.equal(emptyFocus.formattedLoggedHours, null);
  assert.equal(emptyFocus.timedBlocksCount, 0);

  ws.tasks[0].durationMinutes = 90; // done task in range
  ws.tasks[1].durationMinutes = 60; // open task in range
  const focus = computePeriodFocusTelemetry(ws, '2026-05-04', '2026-05-10', [
    { id: 'fb1', date: '2026-05-05', durationMin: 60, done: true },
  ]);
  assert.equal(focus.loggedMinutes, 150);
  assert.equal(focus.plannedMinutes, 210);
  assert.equal(focus.timedBlocksCount, 3);
  assert.equal(focus.completedBlocksCount, 2);
  assert.equal(focus.formattedLoggedHours, '2.5h');
});

test('computeHabitPeriodAdherence respects scheduleDays and trackingStartDate', () => {
  const ws = makeFixtureWorkspace();
  ws.habits.push({
    id: 'h_sched',
    title: 'MWF Lift',
    category: 'Fitness',
    polarity: 'good',
    targetDaysPerMonth: 12,
    completedDates: ['2026-05-04', '2026-05-06'],
    scheduleDays: [1, 3, 5], // Mon, Wed, Fri
    trackingStartDate: '2026-05-04',
  });
  const rows = computeHabitPeriodAdherence(ws, '2026-05-04', '2026-05-10', '2026-05-08');
  const lift = rows.find((r) => r.id === 'h_sched');
  assert.ok(lift);
  assert.equal(lift.completedCount, 2);
  assert.equal(lift.expectedCount, 3); // Mon 4, Wed 6, Fri 8
  assert.equal(lift.adherencePct, 67);
});

test('legacy review archive entries migrate cleanly and Firestore reviews take precedence', () => {
  const legacyConverted = convertLegacyArchiveEntryToRecord(
    {
      horizon: 'weekly',
      periodKey: 'weekly:2026-05-04',
      periodTitle: 'May 4 – 10, 2026',
      wins: '- Shipped landing page\n- Closed sprint',
      lessons: 'Keep mornings blocked',
      bottleneck: 'Context switching',
      nextFocus: 'Finish QBR prep',
      updatedAt: '2026-05-07T10:00:00Z',
    },
    '2026-05-07',
  );
  assert.equal(legacyConverted.periodKey, 'W_2026-05-04');
  assert.deepEqual(legacyConverted.wins, ['Shipped landing page', 'Closed sprint']);
  assert.deepEqual(legacyConverted.nextPriorities, ['Finish QBR prep']);

  const firestoreAuthoritative = {
    ...legacyConverted,
    wins: ['Firestore authoritative win'],
  };
  const merged = mergeReviewsWithLegacyArchive([firestoreAuthoritative], [
    {
      horizon: 'weekly',
      periodKey: 'weekly:2026-05-04',
      periodTitle: 'May 4 – 10, 2026',
      wins: 'Stale local win',
      lessons: '',
      bottleneck: '',
      nextFocus: '',
    },
  ]);
  assert.equal(merged.length, 1);
  assert.deepEqual(merged[0].wins, ['Firestore authoritative win']);
});

test('getHorizonPromptSpec tailors review depth by cadence', () => {
  const daily = getHorizonPromptSpec('daily');
  const quarterly = getHorizonPromptSpec('quarterly');
  assert.equal(daily.showRatings, false);
  assert.equal(daily.showAreaScores, false);
  assert.equal(daily.triageActionLabel, 'Tomorrow');
  assert.equal(quarterly.showRatings, true);
  assert.equal(quarterly.showAreaScores, true);
});

