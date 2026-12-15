import test from 'node:test';
import assert from 'node:assert/strict';
import { WorkspaceData } from '../types/os';
import {
  buildDailyWorkloadBrief,
  formatCommittedDuration,
  getTimeOfDayGreeting,
  groupDayTimeline,
  selectActiveMomentum,
} from './commandCenterOverview';
import { buildWeeklyPlannerItems } from './weeklyPlanner';

function makeFixtureData(): WorkspaceData {
  return {
    displayName: 'Alex Rivera',
    theme: 'obsidian',
    currencyCode: 'USD',
    gpaScale: '4.0',
    studyStreak: 4,
    weeklyResetDoneIds: [],
    enabledModules: ['academics', 'agency', 'finance'],
    tasks: [
      {
        id: 't1',
        title: 'Ship onboarding polish',
        domain: 'agency',
        status: 'todo',
        priority: 'now',
        dueDate: '2026-06-15',
        areaId: 'business_agency',
        projectId: 'p1',
      },
      {
        id: 't2',
        title: 'Finalize sprint spec',
        domain: 'life',
        status: 'done',
        priority: 'high',
        dueDate: '2026-06-15',
        areaId: 'personal_dev',
        projectId: 'p1',
      },
      {
        id: 't3',
        title: 'Overdue invoice follow-up',
        domain: 'agency',
        status: 'todo',
        priority: 'high',
        dueDate: '2026-06-12',
        areaId: 'business_agency',
      },
    ],
    habits: [
      {
        id: 'h1',
        title: 'Morning mobility',
        category: 'Health',
        polarity: 'good',
        targetDaysPerMonth: 25,
        completedDates: ['2026-06-15'],
      },
      {
        id: 'h2',
        title: 'Deep reading 30m',
        category: 'Personal',
        polarity: 'good',
        targetDaysPerMonth: 22,
        completedDates: ['2026-06-14'],
      },
      {
        id: 'h3',
        title: 'Late scrolling',
        category: 'Focus',
        polarity: 'bad',
        targetDaysPerMonth: 0,
        completedDates: [],
      },
    ],
    projects: [
      {
        id: 'p1',
        title: 'Client Launch Q2',
        kind: 'project',
        domain: 'agency',
        areaId: 'business_agency',
        quarter: 'Q2',
        status: 'in_progress',
        dueDate: '2026-06-20',
        actionSteps: ['Audit QA', 'Deploy release'],
        actionStepIds: ['s1', 's2'],
        completedActionStepIds: ['s1'],
      },
      {
        id: 'p2',
        title: 'Marathon Base',
        kind: 'goal',
        domain: 'life',
        areaId: 'health_fitness',
        quarter: 'Q3',
        status: 'not_started',
        dueDate: '2026-08-01',
        actionSteps: [],
      },
      {
        id: 'p3',
        title: 'Completed Archive',
        kind: 'project',
        domain: 'life',
        areaId: 'personal_dev',
        quarter: 'Q1',
        status: 'completed',
        dueDate: '2026-03-31',
        actionSteps: [],
      },
      {
        id: 'p4',
        title: 'Paused Experiment',
        kind: 'project',
        domain: 'life',
        areaId: 'personal_dev',
        quarter: 'Q2',
        status: 'on_hold',
        dueDate: '2026-07-15',
        actionSteps: [],
      },
    ],
    courses: [],
    clients: [],
    finance: [],
    vault: [],
  };
}

test('getTimeOfDayGreeting respects time windows and skips generic workspace names', () => {
  assert.equal(getTimeOfDayGreeting(8, 'Alex Rivera'), 'Good morning, Alex');
  assert.equal(getTimeOfDayGreeting(14, 'Workspace'), 'Good afternoon');
  assert.equal(getTimeOfDayGreeting(19, 'ORYN'), 'Good evening');
  assert.equal(getTimeOfDayGreeting(9, ''), 'Good morning');
});

test('formatCommittedDuration renders concise hours and minutes', () => {
  assert.equal(formatCommittedDuration(0), '0m');
  assert.equal(formatCommittedDuration(45), '45m');
  assert.equal(formatCommittedDuration(60), '1h');
  assert.equal(formatCommittedDuration(135), '2h 15m');
});

test('buildDailyWorkloadBrief summarizes only real open items and overdue counts', () => {
  const data = makeFixtureData();
  const weekDays = [{ iso: '2026-06-15', label: 'Mon', dayNum: '15' }];
  const plannerItems = buildWeeklyPlannerItems({
    data,
    weekDays,
    enabledModules: data.enabledModules,
  });

  const brief = buildDailyWorkloadBrief({
    data,
    todayIso: '2026-06-15',
    targetDateIso: '2026-06-15',
    dayPlannerItems: plannerItems,
  });

  assert.equal(brief.openPrioritiesToday, 1);
  assert.equal(brief.completedToday, 1);
  assert.equal(brief.overdueCount, 1);
  assert.equal(brief.scheduledBlocksToday, 1);
  assert.equal(brief.committedMinutesToday, 60);
  assert.equal(brief.openHabitsToday, 1);
  assert.equal(brief.habitsTotal, 2);
  assert.deepEqual(brief.summarySegments, [
    '1 open priority',
    '1 scheduled block (1h)',
    '1 habit left',
  ]);
});

test('groupDayTimeline orders morning, afternoon, evening, all-day and omits empty bands', () => {
  const data = makeFixtureData();
  const weekDays = [{ iso: '2026-06-15', label: 'Mon', dayNum: '15' }];
  const items = buildWeeklyPlannerItems({
    data,
    weekDays,
    enabledModules: data.enabledModules,
    overrides: {
      slots: {},
      focusBlocks: [
        {
          id: 'fb1',
          date: '2026-06-15',
          period: 'evening',
          title: 'Wind-down review',
          durationMin: 30,
          domain: 'life',
          done: false,
        },
      ],
    },
  });

  const bands = groupDayTimeline(items, '2026-06-15');
  assert.deepEqual(
    bands.map((b) => b.meta.id),
    ['morning', 'evening'],
  );
  assert.equal(bands[0].items.length, 2);
  assert.equal(bands[0].items[0].completed, false);
  assert.equal(bands[1].items[0].title, 'Wind-down review');
});

test('selectActiveMomentum excludes completed and paused projects, preserves real progress, and sorts open habits first', () => {
  const data = makeFixtureData();
  const { activeProjects, orderedHabits } = selectActiveMomentum({
    projects: data.projects,
    tasks: data.tasks,
    habits: data.habits,
    todayIso: '2026-06-15',
    enabledModules: data.enabledModules,
  });

  assert.equal(activeProjects.length, 2);
  assert.equal(activeProjects[0].project.id, 'p1');
  assert.equal(activeProjects[0].progressPercent, 50);
  assert.equal(activeProjects[0].openTaskCount, 1);
  assert.equal(activeProjects[1].project.id, 'p2');
  assert.equal(activeProjects[1].progressPercent, null);

  assert.deepEqual(
    orderedHabits.map((h) => h.id),
    ['h2', 'h1'],
  );
});
