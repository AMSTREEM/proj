export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

export interface SheetHistoryAdapter {
  getState: () => unknown;
  pushState: (state: unknown, title: string) => void;
  back: () => void;
  subscribePopState: (listener: () => void) => () => void;
  scheduleMicrotask?: (fn: () => void) => void;
}

interface SheetEntry {
  id: string;
  onDismiss: () => void;
}

const SHEET_SENTINEL_KEY = '__orynSheetStack';

function getBrowserStorage(): StorageLike | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * Shared history coordinator for stacked sheets/drawers.
 * Pushes at most one sentinel entry while 1+ sheets are open and defers
 * history.back() to a microtask so closing sheet A and immediately opening
 * sheet B reuses the sentinel and never dismisses sheet B.
 */
export function createSheetHistoryStack(adapter: SheetHistoryAdapter) {
  const stack: SheetEntry[] = [];
  let hasSentinel = false;
  let pendingBack = false;
  let unsubscribe: (() => void) | null = null;
  const defer =
    adapter.scheduleMicrotask ??
    ((fn: () => void) => {
      queueMicrotask(fn);
    });

  const pushSentinel = () => {
    const raw = adapter.getState();
    const base = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
    try {
      adapter.pushState({ ...base, [SHEET_SENTINEL_KEY]: true }, '');
      hasSentinel = true;
    } catch {
      hasSentinel = false;
    }
  };

  const handlePopState = () => {
    if (stack.length === 0) {
      hasSentinel = false;
      if (unsubscribe) {
        unsubscribe();
        unsubscribe = null;
      }
      return;
    }
    const top = stack.pop();
    if (stack.length > 0) {
      pushSentinel();
    } else {
      hasSentinel = false;
      if (unsubscribe) {
        unsubscribe();
        unsubscribe = null;
      }
    }
    top?.onDismiss();
  };

  const register = (id: string, onDismiss: () => void): (() => void) => {
    const existingIdx = stack.findIndex((entry) => entry.id === id);
    if (existingIdx >= 0) {
      stack.splice(existingIdx, 1);
    }
    stack.push({ id, onDismiss });
    pendingBack = false;

    if (!unsubscribe) {
      unsubscribe = adapter.subscribePopState(handlePopState);
    }
    if (!hasSentinel) {
      pushSentinel();
    }

    return () => {
      const idx = stack.findIndex((entry) => entry.id === id);
      if (idx < 0) return;
      stack.splice(idx, 1);
      if (stack.length === 0 && hasSentinel && !pendingBack) {
        pendingBack = true;
        defer(() => {
          pendingBack = false;
          if (stack.length > 0) return;
          const current = adapter.getState() as Record<string, unknown> | null;
          hasSentinel = false;
          if (unsubscribe) {
            unsubscribe();
            unsubscribe = null;
          }
          if (current?.[SHEET_SENTINEL_KEY] === true) {
            try {
              adapter.back();
            } catch {
              // Ignore restricted history contexts
            }
          }
        });
      }
    };
  };

  const size = () => stack.length;

  return { register, size };
}

let browserSheetStack: ReturnType<typeof createSheetHistoryStack> | null = null;

export function getSharedSheetStack(): ReturnType<typeof createSheetHistoryStack> | null {
  if (typeof window === 'undefined') return null;
  if (!browserSheetStack) {
    browserSheetStack = createSheetHistoryStack({
      getState: () => window.history.state,
      pushState: (state, title) => window.history.pushState(state, title),
      back: () => window.history.back(),
      subscribePopState: (listener) => {
        window.addEventListener('popstate', listener);
        return () => window.removeEventListener('popstate', listener);
      },
    });
  }
  return browserSheetStack;
}

export const SCRATCHPAD_SCOPED_PREFIX = 'oryn_scratchpad_v1:';
export const LEGACY_SCRATCHPAD_KEY = 'kairos_scratchpad_v1';
export const OLDER_SCRATCHPAD_KEY = 'arcos_2027_scratchpad_v1';

export function getScratchpadStorageKey(scopeUid: string | null | undefined): string {
  const clean = typeof scopeUid === 'string' && scopeUid.trim() ? scopeUid.trim() : 'local';
  return `${SCRATCHPAD_SCOPED_PREFIX}${clean}`;
}

export function readScopedScratchpad(
  scopeUid: string | null | undefined,
  storage: StorageLike | null = getBrowserStorage(),
): string {
  if (!storage) return '';
  try {
    const scoped = storage.getItem(getScratchpadStorageKey(scopeUid));
    if (scoped !== null) return scoped;
    const legacy = storage.getItem(LEGACY_SCRATCHPAD_KEY);
    if (legacy !== null) return legacy;
    return storage.getItem(OLDER_SCRATCHPAD_KEY) ?? '';
  } catch {
    return '';
  }
}

export function writeScopedScratchpad(
  scopeUid: string | null | undefined,
  value: string,
  storage: StorageLike | null = getBrowserStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(getScratchpadStorageKey(scopeUid), value);
  } catch {
    // Ignore storage quota errors
  }
}

export const CAPTURE_DEFAULTS_PREFIX = 'oryn_capture_defaults_v1:';

export interface LastUsedCaptureDefaults {
  financeCategory: string;
  clientServiceType: string;
  clientMonthlyValue: string;
  taskAreaId: string;
}

export const EMPTY_CAPTURE_DEFAULTS: LastUsedCaptureDefaults = {
  financeCategory: '',
  clientServiceType: '',
  clientMonthlyValue: '',
  taskAreaId: '',
};

export function getCaptureDefaultsStorageKey(scopeUid: string | null | undefined): string {
  const clean = typeof scopeUid === 'string' && scopeUid.trim() ? scopeUid.trim() : 'local';
  return `${CAPTURE_DEFAULTS_PREFIX}${clean}`;
}

export function readLastUsedCaptureDefaults(
  scopeUid: string | null | undefined,
  storage: StorageLike | null = getBrowserStorage(),
): LastUsedCaptureDefaults {
  if (!storage) return { ...EMPTY_CAPTURE_DEFAULTS };
  try {
    const raw = storage.getItem(getCaptureDefaultsStorageKey(scopeUid));
    if (!raw) return { ...EMPTY_CAPTURE_DEFAULTS };
    const parsed = JSON.parse(raw) as Partial<LastUsedCaptureDefaults> | null;
    if (!parsed || typeof parsed !== 'object') return { ...EMPTY_CAPTURE_DEFAULTS };
    return {
      financeCategory: typeof parsed.financeCategory === 'string' ? parsed.financeCategory : '',
      clientServiceType: typeof parsed.clientServiceType === 'string' ? parsed.clientServiceType : '',
      clientMonthlyValue: typeof parsed.clientMonthlyValue === 'string' ? parsed.clientMonthlyValue : '',
      taskAreaId: typeof parsed.taskAreaId === 'string' ? parsed.taskAreaId : '',
    };
  } catch {
    return { ...EMPTY_CAPTURE_DEFAULTS };
  }
}

export function writeLastUsedCaptureDefaults(
  scopeUid: string | null | undefined,
  patch: Partial<LastUsedCaptureDefaults>,
  storage: StorageLike | null = getBrowserStorage(),
): LastUsedCaptureDefaults {
  const current = readLastUsedCaptureDefaults(scopeUid, storage);
  const next: LastUsedCaptureDefaults = {
    financeCategory: patch.financeCategory ?? current.financeCategory,
    clientServiceType: patch.clientServiceType ?? current.clientServiceType,
    clientMonthlyValue: patch.clientMonthlyValue ?? current.clientMonthlyValue,
    taskAreaId: patch.taskAreaId ?? current.taskAreaId,
  };
  if (storage) {
    try {
      storage.setItem(getCaptureDefaultsStorageKey(scopeUid), JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }
  return next;
}

let cachedIsApple: boolean | null = null;

export function isApplePlatform(): boolean {
  if (cachedIsApple !== null) return cachedIsApple;
  if (typeof navigator === 'undefined') return true;
  const platform =
    (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ??
    navigator.platform ??
    navigator.userAgent ??
    '';
  cachedIsApple = /mac|iphone|ipad|ipod/i.test(platform);
  return cachedIsApple;
}

export function formatPlatformShortcut(shortcut: string): string {
  if (isApplePlatform()) return shortcut;
  return shortcut.replace(/⌘/g, 'Ctrl+').replace(/\+\+/g, '+');
}

export type EntityTone = 'life' | 'student' | 'agency' | 'finance' | 'health' | 'vault' | 'accent';

const AVATAR_TONES: EntityTone[] = ['life', 'student', 'agency', 'finance', 'health', 'vault'];

export function getAvatarTone(name: string): EntityTone {
  const normalized = name.trim().toLowerCase();
  if (!normalized) return 'vault';
  let hash = 0;
  for (let i = 0; i < normalized.length; i += 1) {
    hash = (hash * 31 + normalized.charCodeAt(i)) >>> 0;
  }
  return AVATAR_TONES[hash % AVATAR_TONES.length];
}

export function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/[\s@._-]+/)
    .filter(Boolean);
  if (parts.length === 0) return 'O';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const VIEW_ENTITY_TONE: Record<
  import('../types/os').WorkspaceView,
  EntityTone
> = {
  command: 'accent',
  inbox: 'vault',
  projects: 'life',
  habits: 'life',
  health: 'health',
  calendar: 'student',
  contacts: 'life',
  vault: 'vault',
  student: 'student',
  agency: 'agency',
  finance: 'finance',
  reset: 'accent',
  settings: 'vault',
};

export const DOMAIN_ENTITY_TONE: Record<import('../types/os').DomainType, EntityTone> = {
  life: 'life',
  student: 'student',
  agency: 'agency',
};

/**
 * Exact top-to-bottom visual order shown in the desktop Sidebar (Favorites -> Workspace -> Views, deduped),
 * excluding Settings which has its own ⌘, shortcut. Used to keep CommandPalette 1–9 hints synced with Sidebar.
 */
export function getSidebarViewOrder(
  enabledModules: import('../types/os').OptionalModuleId[],
  favoriteViews: import('../types/os').WorkspaceView[] = [],
): import('../types/os').WorkspaceView[] {
  const hasAcademics = enabledModules.includes('academics');
  const hasAgency = enabledModules.includes('agency');
  const hasFinance = enabledModules.includes('finance');

  const isEnabled = (view: import('../types/os').WorkspaceView): boolean => {
    if (view === 'student') return hasAcademics;
    if (view === 'agency') return hasAgency;
    if (view === 'finance') return hasFinance;
    return true;
  };

  const ordered: import('../types/os').WorkspaceView[] = [];
  const pushUnique = (view: import('../types/os').WorkspaceView) => {
    if (view === 'settings' || !isEnabled(view) || ordered.includes(view)) return;
    ordered.push(view);
  };

  // Favorites section
  pushUnique('command');
  pushUnique('inbox');
  for (const fav of favoriteViews) pushUnique(fav);

  // Workspace section
  for (const view of ['projects', 'habits', 'health', 'calendar', 'contacts', 'vault'] as const) {
    pushUnique(view);
  }

  // Views section
  if (hasAcademics) pushUnique('student');
  if (hasAgency) pushUnique('agency');
  if (hasFinance) pushUnique('finance');
  pushUnique('reset');

  return ordered;
}

