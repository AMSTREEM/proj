import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildIdempotencyKey,
  createIdempotencyRegistry,
  ensureValidFirestoreId,
  getSmartQuickCaptureDefaults,
  makeIdempotentDocId,
} from './osLogic.ts';
import type { TaskItem } from '../types/os.ts';

const FIRESTORE_ID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;

test('buildIdempotencyKey is deterministic and invariant to object key order', () => {
  const k1 = buildIdempotencyKey(['uid-1', 'task:t1', { b: 2, a: 'hello' }]);
  const k2 = buildIdempotencyKey(['uid-1', 'task:t1', { a: 'hello', b: 2 }]);
  const k3 = buildIdempotencyKey(['uid-1', 'task:t1', { a: 'world', b: 2 }]);

  assert.equal(k1, k2);
  assert.notEqual(k1, k3);
  assert.match(k1, /^idem_[a-z0-9]+$/);
});

test('makeIdempotentDocId and ensureValidFirestoreId match firestore.rules constraints', () => {
  const generatedA = makeIdempotentDocId('task/bad prefix!', 'draft-1|Ship spec|2027-03-01');
  const generatedB = makeIdempotentDocId('task/bad prefix!', 'draft-1|Ship spec|2027-03-01');
  assert.equal(generatedA, generatedB);
  assert.match(generatedA, FIRESTORE_ID_PATTERN);

  const preserved = ensureValidFirestoreId('task', 'task_valid-ID_123', 'seed');
  assert.equal(preserved, 'task_valid-ID_123');

  const oversized = ensureValidFirestoreId('task', 'x'.repeat(200), 'seed-oversize');
  assert.match(oversized, FIRESTORE_ID_PATTERN);
  assert.ok(oversized.length <= 128);

  const illegal = ensureValidFirestoreId('vault', '../bad/path with spaces', 'seed-illegal');
  assert.match(illegal, FIRESTORE_ID_PATTERN);
});

test('createIdempotencyRegistry deduplicates concurrent and rapid retries, allows reversals and failure retries', async () => {
  let clock = 1000;
  const registry = createIdempotencyRegistry(5000, () => clock);

  let runs = 0;
  let release!: () => void;
  const op = () =>
    new Promise<string>((resolve) => {
      runs += 1;
      release = () => resolve('ok');
    });

  const p1 = registry.run('key-done', op, { resourceKey: 'task:1' });
  const p2 = registry.run('key-done', op, { resourceKey: 'task:1' });
  assert.equal(runs, 1);
  assert.equal(registry.isPending('key-done'), true);
  release();
  assert.deepEqual(await Promise.all([p1, p2]), ['ok', 'ok']);
  assert.equal(registry.isPending('key-done'), false);

  // Rapid duplicate within TTL is skipped
  clock = 2500;
  await registry.run('key-done', async () => {
    runs += 1;
    return 'dup';
  }, { resourceKey: 'task:1' });
  assert.equal(runs, 1);

  // Opposite transition on the same resourceKey executes and clears prior completed key
  await registry.run('key-todo', async () => {
    runs += 1;
    return 'reverted';
  }, { resourceKey: 'task:1' });
  assert.equal(runs, 2);

  // Re-applying original state after reversal propagates cleanly
  await registry.run('key-done', async () => {
    runs += 1;
    return 'done-again';
  }, { resourceKey: 'task:1' });
  assert.equal(runs, 3);

  // Failed operation is evicted immediately so retry runs
  await assert.rejects(
    () =>
      registry.run('key-fail', async () => {
        runs += 1;
        throw new Error('network error');
      }),
    /network error/,
  );
  assert.equal(runs, 4);
  await registry.run('key-fail', async () => {
    runs += 1;
    return 'recovered';
  });
  assert.equal(runs, 5);
});

test('getSmartQuickCaptureDefaults infers view context, date, module gates, and next logical priority', () => {
  const today = '2027-04-12';
  const existingNowTask: TaskItem = {
    id: 'task_1',
    title: 'Primary focus block',
    domain: 'life',
    status: 'todo',
    priority: 'now',
    dueDate: today,
    areaId: 'personal_dev',
    isExam: false,
  };

  const studentDefaults = getSmartQuickCaptureDefaults({
    activeView: 'student',
    useViewTab: true,
    tasks: [],
    enabledModules: ['academics', 'agency', 'finance'],
    todayIso: today,
    hour: 10,
  });
  assert.equal(studentDefaults.tab, 'task');
  assert.equal(studentDefaults.domain, 'student');
  assert.equal(studentDefaults.areaId, 'studies');
  assert.equal(studentDefaults.dueDate, today);
  assert.equal(studentDefaults.priority, 'now');

  const financeDefaults = getSmartQuickCaptureDefaults({
    activeView: 'finance',
    useViewTab: true,
    tasks: [existingNowTask],
    enabledModules: ['academics', 'agency', 'finance'],
    todayIso: today,
    hour: 11,
  });
  assert.equal(financeDefaults.tab, 'finance');
  assert.equal(financeDefaults.priority, 'high');

  const financeDisabled = getSmartQuickCaptureDefaults({
    activeView: 'finance',
    useViewTab: true,
    tasks: [existingNowTask],
    enabledModules: [],
    todayIso: today,
    hour: 11,
  });
  assert.equal(financeDisabled.tab, 'task');
  assert.equal(financeDisabled.domain, 'life');

  const explicitTabOverride = getSmartQuickCaptureDefaults({
    activeView: 'student',
    requestedTab: 'habit',
    useViewTab: false,
    tasks: [existingNowTask],
    enabledModules: ['academics', 'agency', 'finance'],
    todayIso: today,
    hour: 11,
  });
  assert.equal(explicitTabOverride.tab, 'habit');
  assert.equal(explicitTabOverride.domain, 'student');

  const vaultDefaults = getSmartQuickCaptureDefaults({
    activeView: 'vault',
    useViewTab: true,
    todayIso: today,
    hour: 14,
  });
  assert.equal(vaultDefaults.tab, 'inbox');
  assert.equal(vaultDefaults.vaultKind, 'note');
  assert.equal(vaultDefaults.areaId, 'knowledge');
});
