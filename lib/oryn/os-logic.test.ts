import test from 'node:test'
import assert from 'node:assert/strict'
import {
  calculateAgencyMetrics,
  calculateDailyProgress,
  calculateFinanceSummary,
  calculateProjectProgress,
  computeHabitStreak,
  createBlankWorkspaceData,
  validateImportedWorkspace,
} from './os-logic'
import { addDays, formatShort, lastNDays, relativeDue } from './dates'
import { createSeedWorkspaceData } from './seed-data'

test('calculateDailyProgress summarizes today tasks and good habits accurately', () => {
  const today = '2027-02-10'
  const seed = createSeedWorkspaceData(today)
  const summary = calculateDailyProgress(seed.tasks, seed.habits, today)

  assert.equal(summary.tasksTotalToday > 0, true)
  assert.equal(summary.habitsTotal, 7)
  assert.equal(summary.habitsCompletedToday, 5)
  assert.equal(summary.overallPercent > 0 && summary.overallPercent <= 100, true)
})

test('computeHabitStreak counts consecutive days ending today or yesterday', () => {
  const today = '2027-02-10'
  assert.equal(computeHabitStreak(['2027-02-08', '2027-02-09', '2027-02-10'], today), 3)
  assert.equal(computeHabitStreak(['2027-02-08', '2027-02-09'], today), 2)
  assert.equal(computeHabitStreak(['2027-02-06', '2027-02-07'], today), 0)
})

test('calculateFinanceSummary computes balances, monthly net, and subscriptions', () => {
  const today = '2027-02-10'
  const seed = createSeedWorkspaceData(today)
  const summary = calculateFinanceSummary(seed.finance, '2027-02')

  assert.equal(summary.monthlyIncome, 2800)
  assert.equal(summary.monthlyExpense, 523)
  assert.equal(summary.monthlyNet, 2277)
  assert.equal(summary.monthlySubscriptions, 39)
  assert.equal(summary.totalBalance, 9800 + 2277)
})

test('calculateAgencyMetrics separates active retainers from open pipeline', () => {
  const seed = createSeedWorkspaceData('2027-02-10')
  const metrics = calculateAgencyMetrics(seed.clients)

  assert.equal(metrics.activeRetainers, 1)
  assert.equal(metrics.monthlyRecurringRevenue, 1850)
  assert.equal(metrics.leadsCount, 3)
  assert.equal(metrics.pipelineValue, 4900)
})

test('calculateProjectProgress uses linked tasks and action steps without inventing progress', () => {
  const blank = createBlankWorkspaceData()
  assert.equal(blank.tasks.length, 0)

  const progress = calculateProjectProgress(
    {
      id: 'proj_1',
      kind: 'goal',
      title: 'Launch',
      domain: 'life',
      areaId: 'personal_dev',
      quarter: 'Q1',
      status: 'in_progress',
      actionSteps: ['Step 1', 'Step 2'],
      actionStepIds: ['s1', 's2'],
      completedActionStepIds: ['s1'],
      dueDate: '2027-03-01',
    },
    [
      {
        id: 't1',
        title: 'Task 1',
        domain: 'life',
        status: 'done',
        priority: 'high',
        dueDate: '2027-02-10',
        areaId: 'personal_dev',
        projectId: 'proj_1',
        isExam: false,
      },
      {
        id: 't2',
        title: 'Task 2',
        domain: 'life',
        status: 'todo',
        priority: 'normal',
        dueDate: '2027-02-11',
        areaId: 'personal_dev',
        projectId: 'proj_1',
        isExam: false,
      },
    ],
  )
  assert.equal(progress, 50)

  const unscored = calculateProjectProgress(
    {
      id: 'proj_empty',
      kind: 'project',
      title: 'Empty',
      domain: 'life',
      areaId: 'personal_dev',
      quarter: 'Q1',
      status: 'in_progress',
      actionSteps: [],
      dueDate: '2027-03-01',
    },
    [],
  )
  assert.equal(unscored, null)
})

test('validateImportedWorkspace and dates helpers handle valid and invalid payloads cleanly', () => {
  assert.equal(validateImportedWorkspace(null), null)
  assert.equal(validateImportedWorkspace({ tasks: [] }), null)

  const seed = createSeedWorkspaceData('2027-02-10')
  const validated = validateImportedWorkspace(seed)
  assert.ok(validated)
  assert.equal(validated.displayName, 'Alex Mercer')

  assert.equal(addDays('2027-02-10', 2), '2027-02-12')
  assert.equal(lastNDays('2027-02-10', 3).length, 3)
  assert.equal(relativeDue('2027-02-10', '2027-02-10'), 'Today')
  assert.equal(relativeDue('2027-02-11', '2027-02-10'), 'Tomorrow')
  assert.equal(relativeDue('2027-02-08', '2027-02-10'), '2d overdue')
  assert.equal(formatShort(''), '')
  assert.equal(relativeDue('', '2027-02-10'), '')
})
