import assert from 'node:assert/strict';
import test from 'node:test';
import { createBlankWorkspaceData } from './osLogic';
import {
  buildWeekGridForAnchor,
  buildWeeklyPlannerItems,
  createFocusBlock,
  formatWeekRangeLabel,
  PlannerOverrides,
  shiftWeekAnchor,
  summarizeWeekLoad,
} from './weeklyPlanner';

test('weeklyPlanner: builds Monday-Sunday week grid and formats label across month boundary', () => {
  const week = buildWeekGridForAnchor('2026-04-30');
  assert.equal(week.length, 7);
  assert.equal(week[0].iso, '2026-04-27');
  assert.equal(week[0].label, 'Mon');
  assert.equal(week[6].iso, '2026-05-03');
  assert.equal(week[6].label, 'Sun');
  assert.equal(formatWeekRangeLabel(week), 'Apr 27 – May 3, 2026');
  assert.equal(shiftWeekAnchor('2026-04-30', 1), '2026-05-07');
  assert.equal(shiftWeekAnchor('2026-04-30', -1), '2026-04-23');
});

test('weeklyPlanner: aggregates tasks, exams, projects, followups, finance, gym split, and focus blocks', () => {
  const data = createBlankWorkspaceData();
  data.tasks = [
    {
      id: 't1',
      title: 'Deep architecture spec',
      domain: 'agency',
      status: 'todo',
      priority: 'now',
      dueDate: '2026-04-13',
      areaId: 'business_agency',
      isExam: false,
    },
    {
      id: 't2',
      title: 'Algorithms Midterm',
      domain: 'student',
      status: 'todo',
      priority: 'high',
      dueDate: '2026-04-15',
      areaId: 'studies',
      isExam: true,
    },
    {
      id: 't3',
      title: 'Outside week task',
      domain: 'life',
      status: 'todo',
      priority: 'normal',
      dueDate: '2026-04-25',
      areaId: 'personal_dev',
      isExam: false,
    },
  ];
  data.projects = [
    {
      id: 'p1',
      kind: 'milestone',
      title: 'Q2 Product Release',
      domain: 'agency',
      areaId: 'business_agency',
      quarter: 'Q2',
      status: 'in_progress',
      actionSteps: ['Ship beta'],
      dueDate: '2026-04-17',
    },
  ];
  data.clients = [
    {
      id: 'c1',
      name: 'Maya',
      company: 'Lumen Labs',
      serviceType: 'Design',
      stage: 'active',
      monthlyValue: 4000,
      nextAction: 'Send April retainer deck',
      nextActionDate: '2026-04-14',
    },
  ];
  data.finance = [
    {
      id: 'f1',
      entryType: 'transaction',
      title: 'Cloud hosting invoice',
      amount: 120,
      txType: 'expense',
      category: 'Software',
      accountName: 'Checking',
      date: '2026-04-16',
    },
  ];
  data.vault = [
    {
      id: 'v1',
      kind: 'contact',
      title: 'Alex Rivera',
      body: 'Mentor check-in',
      topic: 'Network',
      areaId: 'relationships',
      favorite: false,
      status: 'active',
      createdDate: '2026-04-01',
      contactFollowUpDate: '2026-04-18',
    },
    {
      id: 'v2',
      kind: 'health',
      title: 'Weekly Split',
      body: JSON.stringify({
        days: [
          { title: 'Push Day', focus: 'Chest & Shoulders', rest: false },
          { title: 'Rest', focus: 'Mobility', rest: true },
          { title: 'Pull Day', focus: 'Back & Biceps', rest: false },
          { title: 'Rest', focus: 'Recovery', rest: true },
          { title: 'Legs Day', focus: 'Squat & RDL', rest: false },
          { title: 'Cardio', focus: 'Zone 2', rest: false },
          { title: 'Rest', focus: 'Sleep', rest: true },
        ],
      }),
      topic: 'Gym Programme',
      areaId: 'health_fitness',
      favorite: false,
      status: 'active',
      createdDate: '2026-04-01',
    },
  ];

  const focusBlock = createFocusBlock({
    date: '2026-04-13',
    period: 'afternoon',
    title: 'Design system polish',
    durationMin: 90,
    domain: 'agency',
  });
  const overrides: PlannerOverrides = {
    slots: {
      'task:t1': { period: 'morning', durationMin: 75 },
    },
    focusBlocks: [focusBlock],
  };

  const weekDays = buildWeekGridForAnchor('2026-04-15');
  const items = buildWeeklyPlannerItems({
    data,
    weekDays,
    enabledModules: ['academics', 'agency', 'finance'],
    overrides,
  });

  // t3 is outside week, so excluded
  assert.equal(items.some((i) => i.sourceId === 't3'), false);
  // t1 uses override morning + 75m
  const t1 = items.find((i) => i.sourceId === 't1');
  assert.ok(t1);
  assert.equal(t1.period, 'morning');
  assert.equal(t1.durationMin, 75);
  // exam t2 marked as exam kind
  const t2 = items.find((i) => i.sourceId === 't2');
  assert.equal(t2?.kind, 'exam');
  // gym programme adds 4 non-rest days (Mon, Wed, Fri, Sat)
  assert.equal(items.filter((i) => i.kind === 'gym').length, 4);
  // custom focus block present
  assert.equal(items.some((i) => i.kind === 'focus' && i.title === 'Design system polish'), true);

  const summary = summarizeWeekLoad(weekDays, items);
  const monday = summary[0];
  assert.equal(monday.iso, '2026-04-13');
  // Morning: t1 (75m) + Push Day (55m); Afternoon: focusBlock (90m)
  assert.equal(monday.committedMinutes, 220);
  assert.deepEqual(monday.openPeriods, ['evening']);

  // Respects disabled modules
  const reducedItems = buildWeeklyPlannerItems({
    data,
    weekDays,
    enabledModules: [],
    overrides,
  });
  assert.equal(reducedItems.some((i) => i.kind === 'exam' || i.kind === 'client' || i.kind === 'finance'), false);
});
