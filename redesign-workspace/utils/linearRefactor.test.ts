import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { THEME_PRESETS, THEME_SWATCH_CSS_VARS } from './themeTokens';
import {
  createSheetHistoryStack,
  EMPTY_CAPTURE_DEFAULTS,
  EntityTone,
  getAvatarTone,
  getCaptureDefaultsStorageKey,
  getInitials,
  getScratchpadStorageKey,
  getSidebarViewOrder,
  LEGACY_SCRATCHPAD_KEY,
  OLDER_SCRATCHPAD_KEY,
  readLastUsedCaptureDefaults,
  readScopedScratchpad,
  StorageLike,
  writeLastUsedCaptureDefaults,
  writeScopedScratchpad,
} from './workspaceUiHelpers';

function makeMemoryStorage(initial: Record<string, string> = {}): StorageLike & { data: Record<string, string> } {
  const data: Record<string, string> = { ...initial };
  return {
    data,
    getItem: (key) => (Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null),
    setItem: (key, value) => {
      data[key] = value;
    },
  };
}

function extractCssThemeBlock(css: string, themeId: string): string {
  const marker = `[data-theme="${themeId}"]`;
  const idx = css.indexOf(marker);
  assert.ok(idx >= 0, `Missing CSS block for ${marker}`);
  const openBrace = css.indexOf('{', idx);
  const closeBrace = css.indexOf('}', openBrace);
  assert.ok(openBrace >= 0 && closeBrace > openBrace, `Malformed CSS block for ${marker}`);
  return css.slice(openBrace + 1, closeBrace);
}

function readCssVar(block: string, varName: string): string | null {
  const escaped = varName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = block.match(new RegExp(`${escaped}\\s*:\\s*([^;]+);`));
  return match ? match[1].trim() : null;
}

test('THEME_PRESETS swatches match the declared CSS variables in app/globals.css', () => {
  const cssPath = path.resolve(process.cwd(), 'app/globals.css');
  const css = fs.readFileSync(cssPath, 'utf8');

  for (const preset of THEME_PRESETS) {
    const block = extractCssThemeBlock(css, preset.id);
    const canvasVar = readCssVar(block, THEME_SWATCH_CSS_VARS.canvas);
    const surfaceVar = readCssVar(block, THEME_SWATCH_CSS_VARS.surface);
    const accentVar = readCssVar(block, THEME_SWATCH_CSS_VARS.accent);

    assert.equal(canvasVar?.toLowerCase(), preset.swatches.canvas.toLowerCase(), `${preset.id} canvas mismatch`);
    assert.equal(surfaceVar?.toLowerCase(), preset.swatches.surface.toLowerCase(), `${preset.id} surface mismatch`);
    assert.equal(accentVar?.toLowerCase(), preset.swatches.accent.toLowerCase(), `${preset.id} accent mismatch`);
  }
});

test('createSheetHistoryStack uses a single sentinel and closing A then opening B never dismisses B', () => {
  const historyStack: unknown[] = [{ page: 'home' }];
  const listeners = new Set<() => void>();
  const microtasks: Array<() => void> = [];
  let pushCount = 0;
  let backCount = 0;

  const stack = createSheetHistoryStack({
    getState: () => historyStack[historyStack.length - 1],
    pushState: (state) => {
      pushCount += 1;
      historyStack.push(state);
    },
    back: () => {
      backCount += 1;
      if (historyStack.length > 1) historyStack.pop();
      listeners.forEach((fn) => fn());
    },
    subscribePopState: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    scheduleMicrotask: (fn) => microtasks.push(fn),
  });

  const dismissed: string[] = [];
  const unregisterA = stack.register('sheet-a', () => dismissed.push('a'));
  assert.equal(pushCount, 1);
  assert.equal(stack.size(), 1);

  // Opening sheet B on top of A reuses the single sentinel entry
  const unregisterB = stack.register('sheet-b', () => dismissed.push('b'));
  assert.equal(pushCount, 1);
  assert.equal(stack.size(), 2);

  // Browser back dismisses only the top sheet (B) and re-pushes sentinel for A
  historyStack.pop();
  listeners.forEach((fn) => fn());
  assert.deepEqual(dismissed, ['b']);
  assert.equal(stack.size(), 1);
  assert.equal(pushCount, 2);

  // Closing A programmatically and synchronously opening C cancels deferred history.back()
  unregisterA();
  const unregisterC = stack.register('sheet-c', () => dismissed.push('c'));
  while (microtasks.length > 0) {
    microtasks.shift()?.();
  }
  assert.equal(backCount, 0);
  assert.deepEqual(dismissed, ['b']);
  assert.equal(stack.size(), 1);

  // Clean up remaining handles
  unregisterB();
  unregisterC();
  while (microtasks.length > 0) {
    microtasks.shift()?.();
  }
  assert.equal(backCount, 1);
  assert.equal(stack.size(), 0);
});

test('last-used capture defaults are scoped per user and default to empty strings', () => {
  const storage = makeMemoryStorage();

  assert.deepEqual(readLastUsedCaptureDefaults(null, storage), EMPTY_CAPTURE_DEFAULTS);
  assert.deepEqual(readLastUsedCaptureDefaults('user-a', storage), EMPTY_CAPTURE_DEFAULTS);

  writeLastUsedCaptureDefaults(
    'user-a',
    { financeCategory: 'Software', clientServiceType: 'Advisory', clientMonthlyValue: '2400' },
    storage,
  );

  assert.equal(readLastUsedCaptureDefaults('user-a', storage).financeCategory, 'Software');
  assert.equal(readLastUsedCaptureDefaults('user-a', storage).clientServiceType, 'Advisory');
  assert.equal(readLastUsedCaptureDefaults('user-a', storage).clientMonthlyValue, '2400');
  assert.equal(readLastUsedCaptureDefaults('user-a', storage).taskAreaId, '');

  // Other users stay completely isolated and fall back to empty strings
  assert.deepEqual(readLastUsedCaptureDefaults('user-b', storage), EMPTY_CAPTURE_DEFAULTS);
  assert.ok(storage.data[getCaptureDefaultsStorageKey('user-a')]);
  assert.equal(storage.data[getCaptureDefaultsStorageKey('user-b')], undefined);
});

test('scratchpad storageScope falls back to legacy unscoped keys on read and writes only scoped key', () => {
  const legacyStorage = makeMemoryStorage({
    [LEGACY_SCRATCHPAD_KEY]: 'legacy note text',
  });

  // Falls back to kairos_scratchpad_v1 when scoped key does not exist yet
  assert.equal(readScopedScratchpad('uid-42', legacyStorage), 'legacy note text');

  // Writing persists only under the scoped key without altering legacy keys
  writeScopedScratchpad('uid-42', 'scoped note text', legacyStorage);
  assert.equal(legacyStorage.data[getScratchpadStorageKey('uid-42')], 'scoped note text');
  assert.equal(legacyStorage.data[LEGACY_SCRATCHPAD_KEY], 'legacy note text');
  assert.equal(readScopedScratchpad('uid-42', legacyStorage), 'scoped note text');

  // Falls back to older arcos_2027_scratchpad_v1 when neither scoped nor kairos key exists
  const olderStorage = makeMemoryStorage({
    [OLDER_SCRATCHPAD_KEY]: 'older note text',
  });
  assert.equal(readScopedScratchpad(null, olderStorage), 'older note text');
});

test('getSidebarViewOrder keeps favorites first, filters disabled modules, excludes settings, and dedupes', () => {
  const defaultOrder = getSidebarViewOrder(['academics', 'agency', 'finance'], []);
  assert.deepEqual(defaultOrder, [
    'command',
    'inbox',
    'projects',
    'habits',
    'health',
    'calendar',
    'contacts',
    'vault',
    'student',
    'agency',
    'finance',
    'reset',
  ]);
  assert.equal(defaultOrder.includes('settings'), false);

  const customOrder = getSidebarViewOrder(['finance'], ['finance', 'agency', 'inbox', 'settings', 'projects']);
  assert.deepEqual(customOrder.slice(0, 4), ['command', 'inbox', 'finance', 'projects']);
  assert.equal(customOrder.includes('agency'), false);
  assert.equal(customOrder.includes('student'), false);
  assert.equal(customOrder.includes('settings'), false);
  assert.equal(new Set(customOrder).size, customOrder.length);
});

test('getAvatarTone is deterministic and returns a valid EntityTone', () => {
  const validTones = new Set<EntityTone>(['life', 'student', 'agency', 'finance', 'health', 'vault', 'accent']);
  for (const sample of ['', 'Ada Lovelace', 'Northwind Studio', 'maya@oryn.app', '  ADA LOVELACE  ']) {
    const tone = getAvatarTone(sample);
    assert.ok(validTones.has(tone), `Unexpected tone: ${tone}`);
  }
  assert.equal(getAvatarTone('Ada Lovelace'), getAvatarTone('  ada lovelace '));
  assert.equal(getAvatarTone(''), 'vault');
});

test('getInitials handles empty strings, single words, emails, and multi-word names', () => {
  assert.equal(getInitials(''), 'O');
  assert.equal(getInitials('   '), 'O');
  assert.equal(getInitials('Orynx'), 'OR');
  assert.equal(getInitials('Ada Lovelace'), 'AL');
  assert.equal(getInitials('Grace Brewster Murray Hopper'), 'GH');
  assert.equal(getInitials('maya.chen@studio.co'), 'MC');
});

