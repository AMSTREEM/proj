import assert from 'node:assert/strict';
import test from 'node:test';
import { createBlankWorkspaceData } from './osLogic';
import {
  computeHorizonMetrics,
  formatReviewForVault,
  getHorizonBounds,
  listArchivedReviews,
  shiftHorizonAnchor,
  upsertReviewEntry,
} from './reviewStudio';

test('reviewStudio: computes horizon bounds and shifts cleanly for all 5 horizons', () => {
  const daily = getHorizonBounds('2026-04-15', 'daily', '2026-04-15');
  assert.equal(daily.startIso, '2026-04-15');
  assert.equal(daily.prevStartIso, '2026-04-14');
  assert.equal(daily.totalDays, 1);

  const weekly = getHorizonBounds('2026-04-15', 'weekly', '2026-04-15');
  assert.equal(weekly.startIso, '2026-04-13');
  assert.equal(weekly.endIso, '2026-04-19');
  assert.equal(weekly.prevStartIso, '2026-04-06');
  assert.equal(weekly.prevEndIso, '2026-04-12');
  assert.equal(weekly.elapsedDays, 3);

  const monthly = getHorizonBounds('2026-04-15', 'monthly', '2026-04-15');
  assert.equal(monthly.startIso, '2026-04-01');
  assert.equal(monthly.endIso, '2026-04-30');
  assert.equal(monthly.prevStartIso, '2026-03-01');
  assert.equal(monthly.prevEndIso, '2026-03-31');

  const quarterly = getHorizonBounds('2026-04-15', 'quarterly', '2026-04-15');
  assert.equal(quarterly.periodKey, 'quarterly:2026-Q2');
  assert.equal(quarterly.startIso, '2026-04-01');
  assert.equal(quarterly.endIso, '2026-06-30');
  assert.equal(quarterly.prevStartIso, '2026-01-01');
  assert.equal(quarterly.prevEndIso, '2026-03-31');

  const annual = getHorizonBounds('2026-04-15', 'annual', '2026-04-15');
  assert.equal(annual.periodKey, 'annual:2026');
  assert.equal(annual.startIso, '2026-01-01');
  assert.equal(annual.endIso, '2026-12-31');
  assert.equal(annual.prevStartIso, '2025-01-01');
  assert.equal(annual.prevEndIso, '2025-12-31');

  assert.equal(shiftHorizonAnchor('2026-04-15', 'quarterly', -1), '2026-01-15');
  assert.equal(shiftHorizonAnchor('2026-04-15', 'annual', 1), '2027-04-15');
});

test('reviewStudio: computes real comparisons, carry-over diagnostics, and recorded-only radar scores', () => {
  const data = createBlankWorkspaceData();
  data.tasks = [
    {
      id: 'cur1',
      title: 'Ship Review Studio',
      domain: 'agency',
      status: 'done',
      priority: 'now',
      dueDate: '2026-04-14',
      areaId: 'business_agency',
      isExam: false,
    },
    {
      id: 'cur2',
      title: 'Overdue client spec',
      domain: 'agency',
      status: 'todo',
      priority: 'high',
      dueDate: '2026-04-10',
      areaId: 'business_agency',
      isExam: false,
    },
    {
      id: 'prev1',
      title: 'Last week deliverable',
      domain: 'agency',
      status: 'todo',
      priority: 'normal',
      dueDate: '2026-04-08',
      areaId: 'business_agency',
      isExam: false,
    },
  ];
  data.habits = [
    {
      id: 'h1',
      title: 'Deep work sprint',
      category: 'Focus',
      polarity: 'good',
      targetDaysPerMonth: 20,
      completedDates: ['2026-04-13', '2026-04-14'],
      missedDates: ['2026-04-15'],
      scheduleDays: [1, 2, 3, 4, 5],
      trackingStartDate: '2026-04-01',
    },
  ];
  data.finance = [
    {
      id: 'f1',
      entryType: 'transaction',
      title: 'Retainer payment',
      amount: 3200,
      txType: 'income',
      category: 'Retainer',
      accountName: 'Checking',
      date: '2026-04-14',
    },
    {
      id: 'f2',
      entryType: 'transaction',
      title: 'Software stack',
      amount: 200,
      txType: 'expense',
      category: 'Tools',
      accountName: 'Checking',
      date: '2026-04-15',
    },
  ];
  data.vault = [
    {
      id: 'g1',
      kind: 'health',
      title: 'Upper body strength',
      body: '45m PR on incline press',
      topic: 'Gym Session',
      areaId: 'health_fitness',
      favorite: false,
      status: 'active',
      createdDate: '2026-04-14',
    },
  ];

  const metrics = computeHorizonMetrics({
    data,
    horizon: 'weekly',
    anchorIso: '2026-04-15',
    todayIso: '2026-04-15',
    enabledModules: ['academics', 'agency', 'finance'],
  });

  assert.equal(metrics.tasks.dueCount, 1);
  assert.equal(metrics.tasks.completedCount, 1);
  assert.equal(metrics.tasks.completionRate, 100);
  assert.equal(metrics.tasks.prevCompletionRate, 0);
  assert.equal(metrics.tasks.rateDelta, 100);
  assert.equal(metrics.diagnostics.overdueCount, 2); // cur2 and prev1 are open before todayIso
  assert.equal(metrics.habits.loggedSessions, 2);
  assert.equal(metrics.habits.explicitMissed, 1);
  assert.equal(metrics.habits.adherenceRate, 67);
  assert.equal(metrics.gym.sessionsCount, 1);
  assert.equal(metrics.finance.net, 3000);
  // Only Agency has recorded tasks/projects; untracked areas are omitted rather than zero-padded
  assert.equal(metrics.areaRadar.length, 1);
  assert.equal(metrics.areaRadar[0].label, 'Agency');
  assert.equal(metrics.areaRadar[0].score, 33);
});

test('reviewStudio: archives reflections and formats honest Vault journal snapshots', () => {
  let store = { entriesByKey: {} };
  store = upsertReviewEntry(store, {
    horizon: 'weekly',
    periodKey: 'weekly:2026-04-13',
    periodTitle: 'Apr 13 – 19, 2026',
    wins: 'Shipped Review Studio architecture',
    lessons: 'Morning sprints doubled output',
    bottleneck: 'Context switching after 3pm',
    nextFocus: 'Finish mobile layout QA',
  });
  const list = listArchivedReviews(store);
  assert.equal(list.length, 1);
  assert.equal(list[0].wins, 'Shipped Review Studio architecture');

  const data = createBlankWorkspaceData();
  const metrics = computeHorizonMetrics({
    data,
    horizon: 'weekly',
    anchorIso: '2026-04-15',
    todayIso: '2026-04-15',
    enabledModules: ['finance'],
  });
  const journalBody = formatReviewForVault(list[0], metrics, 'USD');
  assert.match(journalBody, /Weekly Review — Apr 13 – 19, 2026/);
  assert.match(journalBody, /Shipped Review Studio architecture/);
});
