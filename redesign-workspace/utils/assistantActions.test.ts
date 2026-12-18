import test from 'node:test';
import assert from 'node:assert/strict';
import {
  executeAssistantActionBatch,
  normalizeAssistantActionsPayload,
} from './assistantActions';
import { createBlankWorkspaceData } from './osLogic';
import { DEFAULT_PREFERENCES, normalizePreferences } from './preferences';

test('normalizePreferences enables full workspace context by default and upgrades v1 records while honoring explicit v2 opt-out', () => {
  assert.equal(DEFAULT_PREFERENCES.shareWorkspaceContext, true);
  assert.equal(normalizePreferences(null).shareWorkspaceContext, true);

  // Legacy v1 preferences that previously defaulted to false upgrade to full access
  const legacyV1 = normalizePreferences({ shareWorkspaceContext: false });
  assert.equal(legacyV1.shareWorkspaceContext, true);
  assert.equal(legacyV1.workspaceContextPolicyVersion, 2);

  // Explicit v2 opt-out stays false
  const explicitOptOut = normalizePreferences({
    workspaceContextPolicyVersion: 2,
    shareWorkspaceContext: false,
  });
  assert.equal(explicitOptOut.shareWorkspaceContext, false);
});

test('executeAssistantActionBatch creates CSC2201 assignment immediately with smart defaults and course matching', () => {
  const base = createBlankWorkspaceData({ displayName: 'Alex', theme: 'light', currencyCode: 'USD' });
  base.courses = [
    {
      id: 'course_csc',
      code: 'CSC 2201',
      name: 'Systems Architecture',
      instructor: 'Dr. Cole',
      schedule: 'MWF 10:00',
      credits: 3,
      gradePoints: 4.0,
      letterGrade: 'A',
      semester: 'Spring 2027',
    },
  ];

  const outcome = executeAssistantActionBatch(
    base,
    [
      {
        type: 'create_task',
        payload: { title: 'CSC2201 assignment' },
      },
    ],
    {
      todayIso: '2026-12-11',
      activeThemeVariant: 'warm-alabaster',
      onSelectThemeVariant: () => {},
    },
  );

  assert.equal(outcome.changed, true);
  assert.equal(outcome.results[0].ok, true);
  assert.equal(outcome.nextData.tasks.length, 1);
  const task = outcome.nextData.tasks[0];
  assert.equal(task.title, 'CSC2201 assignment');
  assert.equal(task.domain, 'student');
  assert.equal(task.areaId, 'studies');
  assert.equal(task.courseId, 'course_csc');
  assert.equal(task.dueDate, '2026-12-11');
  assert.equal(task.priority, 'normal');
  assert.equal(task.status, 'todo');
  assert.equal(task.isExam, false);
});

test('executeAssistantActionBatch chains multiple actions sequentially and handles all modules, inbox, reset, navigation, and settings', () => {
  const base = createBlankWorkspaceData({ displayName: 'Alex', theme: 'light', currencyCode: 'USD' });
  base.vault.push({
    id: 'inbox_1',
    kind: 'inbox',
    title: 'Prepare architecture notes',
    body: 'Outline cache coherence',
    topic: 'Study',
    areaId: 'studies',
    favorite: false,
    status: 'to_review',
    createdDate: '2026-12-11',
  });

  let selectedTheme = 'warm-alabaster';
  let navigatedTo = 'command';
  const updatedPrefPatch: Record<string, unknown> = {};

  const actions = normalizeAssistantActionsPayload({
    actions: [
      { type: 'create_course', payload: { code: 'CSC2201', name: 'Computer Organization' } },
      { type: 'create_task', payload: { title: 'CSC2201 midterm', dueDate: 'tomorrow', priority: 'high' } },
      { type: 'create_habit', payload: { title: 'Deep study block' } },
      { type: 'log_habit', payload: { query: 'Deep study block', date: '2026-12-11', outcome: 'completed' } },
      { type: 'create_project', payload: { title: 'Semester Honor Roll', actionSteps: ['Step 1', 'Step 2'] } },
      { type: 'create_client', payload: { company: 'Northstar Studio', monthlyValue: 2500 } },
      { type: 'create_finance', payload: { title: 'Lab kit', amount: 120 } },
      { type: 'create_vault', payload: { kind: 'contact', title: 'Dr. Rivera', contactEmail: 'rivera@uni.edu' } },
      { type: 'promote_inbox_to_task', payload: { id: 'inbox_1' } },
      { type: 'set_gpa_scale', payload: { gpaScale: '5.0_ph' } },
      { type: 'increment_study_streak', payload: { amount: 2 } },
      { type: 'toggle_reset_step', payload: { stepId: 'reset_inbox', done: true } },
      { type: 'set_currency', payload: { currencyCode: 'EUR' } },
      { type: 'set_theme', payload: { themeVariant: 'nordic-slate' } },
      { type: 'toggle_module', payload: { moduleId: 'agency', enabled: false } },
      { type: 'navigate', payload: { view: 'student' } },
      { type: 'update_preferences', payload: { patch: { aiResponseStyle: 'tactical' } } },
    ],
  });

  const outcome = executeAssistantActionBatch(base, actions, {
    todayIso: '2026-12-11',
    activeThemeVariant: 'warm-alabaster',
    onSelectThemeVariant: (variant) => {
      selectedTheme = variant;
    },
    onNavigate: (view) => {
      navigatedTo = view;
    },
    onUpdatePreferences: (patch) => {
      Object.assign(updatedPrefPatch, patch);
    },
  });

  assert.equal(outcome.results.every((r) => r.ok), true);
  assert.equal(outcome.nextData.courses.length, 1);
  assert.equal(outcome.nextData.tasks.length, 2); // CSC2201 midterm + promoted inbox_1
  const midterm = outcome.nextData.tasks.find((t) => t.title === 'CSC2201 midterm');
  assert.ok(midterm);
  assert.equal(midterm.courseId, outcome.nextData.courses[0].id);
  assert.equal(midterm.dueDate, '2026-12-12');
  assert.equal(midterm.isExam, true);
  assert.equal(outcome.nextData.habits[0].completedDates.includes('2026-12-11'), true);
  assert.equal(outcome.nextData.projects[0].actionStepIds?.length, 2);
  assert.equal(outcome.nextData.clients.length, 1);
  assert.equal(outcome.nextData.finance.length, 1);
  assert.equal(outcome.nextData.currencyCode, 'EUR');
  assert.equal(outcome.nextData.vault.some((v) => v.contactEmail === 'rivera@uni.edu'), true);
  assert.equal(outcome.nextData.vault.some((v) => v.id === 'inbox_1'), false);
  assert.equal(outcome.nextData.gpaScale, '5.0_ph');
  assert.equal(outcome.nextData.studyStreak, 2);
  assert.deepEqual(outcome.nextData.weeklyResetDoneIds, ['reset_inbox']);
  assert.equal(selectedTheme, 'nordic-slate');
  assert.equal(navigatedTo, 'student');
  assert.equal(outcome.nextData.enabledModules?.includes('agency'), false);
  assert.equal(updatedPrefPatch.aiResponseStyle, 'tactical');
});
