import assert from 'node:assert/strict';
import test from 'node:test';
import { AgencyClient, FinanceEntry, ProjectOrGoal, TaskItem, VaultEntry } from '../types/os';
import {
  buildWeeklyEntriesByDate,
  calculateDayCapacity,
  formatDurationLabel,
  formatScheduleTime,
  resolveTaskEntryKind,
} from './weeklyScheduleLogic';

test('formatScheduleTime formats 12h and 24h strings and rejects invalid inputs', () => {
  assert.equal(formatScheduleTime('09:30', '24h'), '09:30');
  assert.equal(formatScheduleTime('09:30', '12h'), '9:30 AM');
  assert.equal(formatScheduleTime('00:05', '12h'), '12:05 AM');
  assert.equal(formatScheduleTime('13:45', '12h'), '1:45 PM');
  assert.equal(formatScheduleTime('25:00', '24h'), null);
  assert.equal(formatScheduleTime(undefined, '24h'), null);
});

test('formatDurationLabel formats minutes and hours cleanly', () => {
  assert.equal(formatDurationLabel(45), '45m');
  assert.equal(formatDurationLabel(60), '1h');
  assert.equal(formatDurationLabel(90), '1h 30m');
  assert.equal(formatDurationLabel(0), null);
  assert.equal(formatDurationLabel(undefined), null);
});

test('resolveTaskEntryKind prioritizes exams then explicit itemType', () => {
  const baseTask: TaskItem = {
    id: 't1',
    title: 'Sample',
    domain: 'life',
    status: 'todo',
    priority: 'normal',
    dueDate: '2026-05-04',
    areaId: 'personal_dev',
    isExam: false,
  };
  assert.equal(resolveTaskEntryKind(baseTask), 'task');
  assert.equal(resolveTaskEntryKind({ ...baseTask, itemType: 'focus' }), 'focus');
  assert.equal(resolveTaskEntryKind({ ...baseTask, itemType: 'appointment' }), 'appointment');
  assert.equal(resolveTaskEntryKind({ ...baseTask, itemType: 'event', isExam: true }), 'exam');
});

test('buildWeeklyEntriesByDate groups cross-OS entries, sorts timed slots before flexible, and filters cleanly', () => {
  const weekDates = [
    '2026-05-04',
    '2026-05-05',
    '2026-05-06',
    '2026-05-07',
    '2026-05-08',
    '2026-05-09',
    '2026-05-10',
  ];

  const tasks: TaskItem[] = [
    {
      id: 't-flex',
      title: 'Flexible Draft',
      domain: 'life',
      status: 'todo',
      priority: 'normal',
      dueDate: '2026-05-04',
      areaId: 'personal_dev',
      isExam: false,
      itemType: 'task',
    },
    {
      id: 't-late',
      title: 'Client Sync',
      domain: 'agency',
      status: 'todo',
      priority: 'high',
      dueDate: '2026-05-04',
      areaId: 'business_agency',
      isExam: false,
      itemType: 'appointment',
      startTime: '14:30',
      durationMinutes: 45,
    },
    {
      id: 't-early',
      title: 'Deep Focus Block',
      domain: 'life',
      status: 'todo',
      priority: 'now',
      dueDate: '2026-05-04',
      areaId: 'personal_dev',
      isExam: false,
      itemType: 'focus',
      startTime: '08:00',
      durationMinutes: 90,
    },
    {
      id: 't-outside',
      title: 'Next Week Task',
      domain: 'life',
      status: 'todo',
      priority: 'normal',
      dueDate: '2026-05-12',
      areaId: 'personal_dev',
      isExam: false,
    },
  ];

  const projects: ProjectOrGoal[] = [
    {
      id: 'p1',
      kind: 'milestone',
      title: 'Q2 Launch',
      domain: 'agency',
      areaId: 'business_agency',
      quarter: 'Q2',
      status: 'in_progress',
      actionSteps: ['Ship'],
      dueDate: '2026-05-05',
    },
  ];

  const clients: AgencyClient[] = [
    {
      id: 'c1',
      name: 'Maya',
      company: 'Northwind',
      serviceType: 'Design',
      stage: 'active',
      monthlyValue: 3000,
      nextAction: 'Send deck',
      nextActionDate: '2026-05-06',
    },
  ];

  const finance: FinanceEntry[] = [
    {
      id: 'f1',
      entryType: 'transaction',
      title: 'Invoice #12',
      amount: 1500,
      txType: 'income',
      category: 'Retainer',
      accountName: 'Mercury',
      date: '2026-05-07',
    },
  ];

  const vault: VaultEntry[] = [
    {
      id: 'v1',
      kind: 'contact',
      title: 'Alex Rivera',
      body: '',
      topic: 'Partner',
      areaId: 'relationships',
      favorite: false,
      status: 'active',
      createdDate: '2026-05-01',
      contactFollowUpDate: '2026-05-08',
    },
  ];

  const allMap = buildWeeklyEntriesByDate({
    weekDates,
    tasks,
    projects,
    clients,
    finance,
    vault,
    filterGroup: 'all',
  });

  const monEntries = allMap.get('2026-05-04') ?? [];
  assert.deepEqual(
    monEntries.map((e) => e.id),
    ['task-t-early', 'task-t-late', 'task-t-flex'],
  );
  assert.equal((allMap.get('2026-05-05') ?? [])[0]?.kind, 'project');
  assert.equal((allMap.get('2026-05-06') ?? [])[0]?.kind, 'client');
  assert.equal((allMap.get('2026-05-07') ?? [])[0]?.kind, 'finance');
  assert.equal((allMap.get('2026-05-08') ?? [])[0]?.kind, 'followup');

  const eventsOnly = buildWeeklyEntriesByDate({
    weekDates,
    tasks,
    projects,
    filterGroup: 'events',
  });
  assert.deepEqual(
    (eventsOnly.get('2026-05-04') ?? []).map((e) => e.id),
    ['task-t-late'],
  );
  assert.equal((eventsOnly.get('2026-05-05') ?? []).length, 0);
});

test('calculateDayCapacity computes load levels accurately', () => {
  const empty = calculateDayCapacity([]);
  assert.equal(empty.loadLevel, 'free');
  assert.equal(empty.loadPercent, 0);

  const cleared = calculateDayCapacity([
    {
      id: 'done-1',
      date: '2026-05-04',
      title: 'Done item',
      subtitle: 'Task',
      kind: 'task',
      completed: true,
    },
  ]);
  assert.equal(cleared.loadLevel, 'free');
  assert.equal(cleared.label, 'Cleared');

  const heavy = calculateDayCapacity([
    {
      id: 'h1',
      date: '2026-05-04',
      title: 'Workshop',
      subtitle: 'Event',
      kind: 'event',
      durationMinutes: 250,
      completed: false,
    },
  ]);
  assert.equal(heavy.loadLevel, 'heavy');
  assert.equal(heavy.scheduledMinutes, 250);
});
