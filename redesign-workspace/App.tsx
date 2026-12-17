'use client';

import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Briefcase,
  Users,
  CalendarCheck2,
  GraduationCap,
  HeartPulse,
  LayoutDashboard,
  Menu,
  Plus,
  Search,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { auth, googleProvider, testFirestoreConnection } from './firebase';
import { createSeedWorkspaceData } from './data/seedData';
import { LandingPage } from './components/LandingPage';
import { AuthScreen } from './components/AuthScreen';

const ENTRY_STORAGE_KEY = 'oryn:entered';
import {
  clearSyncIdempotencyCache,
  deleteSubDocRemote,
  formatSyncErrorMessage,
  loadOrInitializeUserWorkspace,
  readCachedWorkspace,
  replaceWorkspaceRemote,
  syncCurrencyChangeRemote,
  syncProfilePatch,
  updateTaskStatusRemote,
  upsertClientRemote,
  upsertCourseRemote,
  upsertFinanceRemote,
  upsertHabitRemote,
  upsertProjectRemote,
  upsertReviewRemote,
  upsertTaskRemote,
  upsertVaultRemote,
  writeCachedWorkspace,
} from './services/firestoreSync';
import {
  AgencyClient,
  ClientStage,
  CurrencyCode,
  FinanceEntry,
  GpaScale,
  HabitItem,
  OptionalModuleId,
  ProjectOrGoal,
  ProjectStatus,
  ReviewRecord,
  StudentCourse,
  TaskItem,
  TaskPriority,
  VaultEntry,
  VaultKind,
  WorkspaceData,
  WorkspaceView,
} from './types/os';
import {
  buildIdempotencyKey,
  calculateFinanceSummary,
  convertCurrencyAmount,
  createBlankWorkspaceData,
  DEFAULT_ENABLED_MODULES,
  isModuleEnabled,
  makeSafeId,
  normalizeEnabledModules,
  rescheduleTaskInList,
  toLocalIsoDate,
} from './utils/osLogic';
import {
  LEGACY_THEME_VARIANT_STORAGE_KEY,
  normalizeThemeVariant,
  resolveThemePolarity,
  THEME_VARIANT_STORAGE_KEY,
  ThemeVariant,
} from './utils/themeTokens';
import {
  AssistantActionInput,
  executeAssistantActionBatch,
} from './utils/assistantActions';
import {
  applyPreferencesToDocument,
  PREFERENCES_UPDATED_EVENT,
  readPreferences,
  updatePreferences,
} from './utils/preferences';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Sidebar } from './components/Sidebar';
import { isReducedMotionActive, SPRING_SNAPPY } from './utils/motionConfig';
import { getSidebarViewOrder } from './utils/workspaceUiHelpers';
import { QuickCaptureModal, QuickCaptureTab } from './components/QuickCaptureModal';
import { CommandPalette } from './components/CommandPalette';
import {
  DEFAULT_TOAST_DURATION_MS,
  ToastBanner,
  ToastMessage,
  ToastTone,
} from './components/ToastBanner';
import { WorkspaceDataModal } from './components/WorkspaceDataModal';
import {
  ActionButton,
  CalendarWorkspaceSkeleton,
  IconButton,
  Keycap,
  ModuleWorkspaceSkeleton,
  PageHeader,
} from './components/DesignSystem';
import { CommandCenterView } from './components/CommandCenterView';
import {
  createPromotedProjectFromInbox,
  createPromotedTaskFromInbox,
  InboxView,
  VaultView,
} from './components/InboxAndVaultViews';
import { ProjectsAndGoalsView } from './components/ProjectsAndGoalsView';
import { PersonalCRMView } from './components/PersonalCRMView';
import { HabitMatrixView } from './components/HabitMatrixView';
const HealthFitnessView = lazy(() => import('./components/HealthFitnessView').then((m) => ({ default: m.HealthFitnessView })));
const CalendarView = lazy(() => import('./components/CalendarView').then((m) => ({ default: m.CalendarView })));
import { WeeklyResetView } from './components/WeeklyResetView';
import { SettingsView } from './components/SettingsView';
import { AssistantPanel } from './components/AssistantPanel';
import { AmbientConstellationCanvas } from './components/AmbientConstellationCanvas';

const StudentOsView = lazy(() =>
  import('./components/StudentOsView').then((m) => ({ default: m.StudentOsView })),
);
const AgencyOsView = lazy(() =>
  import('./components/AgencyOsView').then((m) => ({ default: m.AgencyOsView })),
);
const FinanceView = lazy(() =>
  import('./components/FinanceView').then((m) => ({ default: m.FinanceView })),
);

const SIDEBAR_COLLAPSED_KEY = 'kairos_sidebar_collapsed_v2';

const VIEW_TITLES: Record<WorkspaceView, { title: string; subtitle: string }> = {
  command: { title: 'Overview', subtitle: 'Daily queue, recurring schedule, and recorded metrics' },
  inbox: { title: 'Inbox', subtitle: 'Unfiled notes, links, and raw captures awaiting routing' },
  projects: { title: 'Projects & Goals', subtitle: 'Quarterly milestones, concrete deliverables, and progress' },
  habits: { title: 'Habits', subtitle: 'Daily protocol adherence and historical check-off matrix' },
  health: { title: 'Gym', subtitle: 'Seven-day training split, session records, and progression' },
  calendar: { title: 'Calendar', subtitle: 'Master chronological ledger of tasks, bills, and milestones' },
  contacts: { title: 'Personal CRM', subtitle: 'Directory of contacts, notes, and scheduled follow-ups' },
  student: { title: 'Academics', subtitle: 'Semester coursework, examination dates, and GPA standing' },
  agency: { title: 'Agency CRM', subtitle: 'Client retainers, active pipeline, and scheduled deliverables' },
  finance: { title: 'Finance', subtitle: 'Operating balances, monthly cashflow, and ledger entries' },
  vault: { title: 'Knowledge Vault', subtitle: 'Indexed reference notes, reading logs, and daily records' },
  reset: { title: 'Review Studio', subtitle: 'Multi-horizon operational audit, diagnostics, and execution telemetry' },
  settings: { title: 'Settings', subtitle: 'Palette, typography, active modules, and backup controls' },
};

const PRIORITY_ORDER: TaskPriority[] = ['normal', 'high', 'now', 'quick'];

function loadInitialLocalWorkspace(): WorkspaceData {
  const cached = readCachedWorkspace(null);
  if (cached) {
    return {
      ...cached.data,
      currencyCode: cached.data.currencyCode ?? 'USD',
      enabledModules: normalizeEnabledModules(cached.data.enabledModules),
    };
  }
  // A first-time workspace starts empty. Never present sample activity as if it
  // belonged to the user; the welcome experience helps them add one real step.
  return createBlankWorkspaceData({
    displayName: 'Workspace Owner',
    theme: 'dark',
    currencyCode: 'USD',
    enabledModules: DEFAULT_ENABLED_MODULES,
  });
}

function insertAtIndex<T>(items: T[], item: T, index: number): T[] {
  const without = items.filter((entry) => entry !== item);
  const clamped = Math.max(0, Math.min(index, without.length));
  return [...without.slice(0, clamped), item, ...without.slice(clamped)];
}

function loadInitialThemeVariant(fallbackPolarity: 'dark' | 'light'): ThemeVariant {
  try {
    const stored =
      window.localStorage.getItem(THEME_VARIANT_STORAGE_KEY) ??
      window.localStorage.getItem(LEGACY_THEME_VARIANT_STORAGE_KEY) ??
      window.localStorage.getItem('arcos_2027_theme_variant_v1');
    return normalizeThemeVariant(stored, fallbackPolarity);
  } catch {
    return normalizeThemeVariant(null, fallbackPolarity);
  }
}

function ModuleLoadingFallback() {
  return <ModuleWorkspaceSkeleton />;
}

export interface RedesignWorkspaceProps {
  initialView?: WorkspaceView;
  initialAssistantOpen?: boolean;
}

function WorkspaceShell({
  initialView = 'command',
  initialAssistantOpen = false,
}: RedesignWorkspaceProps) {
  const [data, setData] = useState<WorkspaceData>(() => loadInitialLocalWorkspace());
  const [themeVariant, setThemeVariant] = useState<ThemeVariant>(() =>
    loadInitialThemeVariant(loadInitialLocalWorkspace().theme),
  );
  const [activeView, setActiveView] = useState<WorkspaceView>(initialView);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      const stored = window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY);
      // Start in the compact rail so hover-to-expand is the default desktop behaviour.
      // The v2 key intentionally avoids carrying forward the old expanded-by-default preference.
      return stored === null ? false : stored === 'true';
    } catch {
      return false;
    }
  });
  const [favoriteViews, setFavoriteViews] = useState<WorkspaceView[]>(() => {
    try {
      const raw = window.localStorage.getItem('oryn_favorite_views_v1');
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter((v): v is WorkspaceView => typeof v === 'string') : [];
    } catch {
      return [];
    }
  });
  const [quickCaptureOpen, setQuickCaptureOpen] = useState(false);
  const [quickCaptureTab, setQuickCaptureTab] = useState<QuickCaptureTab>('task');
  const [quickCaptureUseViewTab, setQuickCaptureUseViewTab] = useState(true);
  const [commandOpen, setCommandOpen] = useState(false);
  const [dataModalOpen, setDataModalOpen] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(initialAssistantOpen);
  const [assistantSeed, setAssistantSeed] = useState<{ prompt: string; nonce: number }>({ prompt: '', nonce: 0 });
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const authLoadGeneration = useRef(0);
  const resourceVersionRef = useRef<Map<string, number>>(new Map());
  const localMutationEpochRef = useRef(0);
  const [user, setUser] = useState<User | null>(null);
  const [entryStage, setEntryStage] = useState<'landing' | 'auth' | 'app'>('app');
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signup');
  const [isSyncing, setIsSyncing] = useState(false);
  const [hasHydratedRemoteCache, setHasHydratedRemoteCache] = useState(true);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const dataRef = useRef<WorkspaceData>(data);
  useEffect(() => {
    dataRef.current = data;
  }, [data]);

  const todayIso = toLocalIsoDate();
  const monthPrefix = todayIso.slice(0, 7);
  const currencyCode: CurrencyCode = data.currencyCode ?? 'USD';
  const enabledModules = useMemo(
    () => normalizeEnabledModules(data.enabledModules),
    [data.enabledModules],
  );
  const academicsEnabled = isModuleEnabled(enabledModules, 'academics');
  const agencyEnabled = isModuleEnabled(enabledModules, 'agency');
  const financeEnabled = isModuleEnabled(enabledModules, 'finance');

  const resolvedActiveView: WorkspaceView =
    (activeView === 'student' && !academicsEnabled) ||
    (activeView === 'agency' && !agencyEnabled) ||
    (activeView === 'finance' && !financeEnabled)
      ? 'command'
      : activeView;

  const handleOpenQuickCapture = useCallback((tab?: QuickCaptureTab) => {
    setQuickCaptureUseViewTab(tab === undefined);
    setQuickCaptureTab(tab ?? 'task');
    setQuickCaptureOpen(true);
  }, []);

  useEffect(() => {
    const syncDocPrefs = () => applyPreferencesToDocument(readPreferences(user?.uid ?? null));
    syncDocPrefs();
    window.addEventListener(PREFERENCES_UPDATED_EVENT, syncDocPrefs);
    return () => window.removeEventListener(PREFERENCES_UPDATED_EVENT, syncDocPrefs);
  }, [user?.uid]);

  const showToast = (
    text: string,
    onUndo?: () => void,
    options?: { durationMs?: number; tone?: ToastTone },
  ) => {
    const tone: ToastTone = options?.tone ?? (onUndo ? 'undo' : 'default');
    if (tone === 'default' && !onUndo && !readPreferences(user?.uid ?? null).toastFeedbackEnabled) {
      return;
    }
    setToast({
      id: makeSafeId('toast'),
      text,
      onUndo,
      durationMs: options?.durationMs ?? DEFAULT_TOAST_DURATION_MS,
      tone,
    });
  };

  useEffect(() => {
    const root = document.documentElement;
    const polarity = resolveThemePolarity(themeVariant);
    root.setAttribute('data-theme', themeVariant);
    if (polarity === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem(THEME_VARIANT_STORAGE_KEY, themeVariant);
    } catch {
      // Ignore storage quota errors
    }
  }, [themeVariant]);

  useEffect(() => {
    try {
      window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(sidebarCollapsed));
    } catch {
      // Ignore storage quota errors
    }
  }, [sidebarCollapsed]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.repeat) return;

      const target = e.target as HTMLElement | null;
      const isEditable = Boolean(
        target?.isContentEditable ||
        target?.closest('input, textarea, select, [contenteditable="true"], [role="textbox"]'),
      );
      const hasModifier = e.metaKey || e.ctrlKey;
      const anyModalOpen = quickCaptureOpen || commandOpen || dataModalOpen || assistantOpen;

      // Modifier shortcuts (⌘K, ⌘\, ⌘,, ⌘⇧N) work even when focus is inside an input.
      if (hasModifier && !e.altKey) {
        if (e.key.toLowerCase() === 'k') {
          e.preventDefault();
          if (commandOpen) {
            setCommandOpen(false);
          } else if (!quickCaptureOpen && !dataModalOpen && !assistantOpen) {
            setCommandOpen(true);
          }
          return;
        }
        if (e.key.toLowerCase() === 'n' && e.shiftKey) {
          e.preventDefault();
          if (!anyModalOpen) {
            handleOpenQuickCapture();
          }
          return;
        }
        if (e.key === ',' && !e.shiftKey) {
          if (anyModalOpen) return;
          e.preventDefault();
          setActiveView('settings');
          setMobileNavOpen(false);
          return;
        }
        if (e.key === '\\' && !e.shiftKey) {
          if (anyModalOpen) return;
          e.preventDefault();
          setSidebarCollapsed((prev) => !prev);
        }
        return;
      }

      // Keep single-key shortcuts out of text-entry workflows and open modals.
      if (isEditable || e.altKey || e.shiftKey || anyModalOpen) return;

      const lower = e.key.toLowerCase();
      if (lower === 'c') {
        e.preventDefault();
        handleOpenQuickCapture();
        return;
      }
      if (lower === 'a') {
        e.preventDefault();
        setAssistantOpen(true);
        return;
      }
      if (/^[1-9]$/.test(e.key)) {
        const order = getSidebarViewOrder(enabledModules, favoriteViews);
        const targetView = order[Number(e.key) - 1];
        if (targetView) {
          e.preventDefault();
          setActiveView(targetView);
          setMobileNavOpen(false);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [commandOpen, quickCaptureOpen, dataModalOpen, assistantOpen, enabledModules, favoriteViews, handleOpenQuickCapture]);

  useEffect(() => {
    writeCachedWorkspace(user?.uid ?? null, data);
  }, [data, user?.uid]);

  useEffect(() => {
    testFirestoreConnection();
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      const generation = ++authLoadGeneration.current;
      clearSyncIdempotencyCache();
      setUser(nextUser);
      if (nextUser) {
        // Stale-while-revalidate: hydrate this user's isolated cached snapshot immediately
        // if present, never carrying over another account's or anonymous workspace data.
        const cachedEnvelope = readCachedWorkspace(nextUser.uid);
        const isolatedFallback = createBlankWorkspaceData({
          displayName: nextUser.displayName || 'Workspace Owner',
          theme: 'light',
          currencyCode: 'USD',
        });
        const initialUserState = cachedEnvelope ? cachedEnvelope.data : isolatedFallback;
        dataRef.current = initialUserState;
        setData(initialUserState);
        setHasHydratedRemoteCache(Boolean(cachedEnvelope));
        setIsSyncing(true);
        const epochAtStart = localMutationEpochRef.current;
        try {
          const remoteData = await loadOrInitializeUserWorkspace(nextUser, isolatedFallback);
          if (generation !== authLoadGeneration.current) return;
          writeCachedWorkspace(nextUser.uid, remoteData);
          if (localMutationEpochRef.current === epochAtStart) {
            dataRef.current = remoteData;
            setData(remoteData);
            setThemeVariant((prev) => normalizeThemeVariant(prev, remoteData.theme));
          }
          setHasHydratedRemoteCache(true);
          setSyncNotice(null);
        } catch (err) {
          if (generation === authLoadGeneration.current) {
            setHasHydratedRemoteCache(true);
            setSyncNotice(formatSyncErrorMessage(err, 'Cloud sync unavailable. Showing cached workspace.'));
          }
        } finally {
          if (generation === authLoadGeneration.current) setIsSyncing(false);
        }
      } else {
        const localWorkspace = loadInitialLocalWorkspace();
        dataRef.current = localWorkspace;
        setData(localWorkspace);
        setThemeVariant((prev) => normalizeThemeVariant(prev, localWorkspace.theme));
        setHasHydratedRemoteCache(true);
        setIsSyncing(false);
        setSyncNotice(null);
      }
    });
    return unsub;
  }, []);

  const uid = user?.uid ?? null;

  const commitWorkspace = (nextData: WorkspaceData, targetUid: string | null = uid) => {
    dataRef.current = nextData;
    setData(nextData);
    writeCachedWorkspace(targetUid, nextData);
  };

  /**
   * Applies workspace updates synchronously (0ms) across ref, React state, and SWR cache,
   * attaches a deterministic client idempotency key to the Firestore write, and performs a
   * scoped rollback ONLY if the remote write rejects without being superseded by a newer edit.
   */
  const runOptimisticMutation = (options: {
    resourceKey: string;
    updater: (current: WorkspaceData) => WorkspaceData;
    rollback?: (current: WorkspaceData, previous: WorkspaceData) => WorkspaceData;
    remote?: (
      userId: string,
      idempotencyKey: string,
      nextData: WorkspaceData,
      previousData: WorkspaceData,
    ) => Promise<void>;
    keySeed: ReadonlyArray<unknown>;
    errorMessage?: string;
  }): { previous: WorkspaceData; next: WorkspaceData } | null => {
    const previous = dataRef.current;
    const next = options.updater(previous);
    if (next === previous) return null;

    const nextVersion = (resourceVersionRef.current.get(options.resourceKey) ?? 0) + 1;
    resourceVersionRef.current.set(options.resourceKey, nextVersion);
    localMutationEpochRef.current += 1;

    const activeUid = uid;
    commitWorkspace(next, activeUid);

    if (activeUid && options.remote) {
      const idempotencyKey = buildIdempotencyKey([activeUid, options.resourceKey, ...options.keySeed]);
      void options
        .remote(activeUid, idempotencyKey, next, previous)
        .catch((error) => {
          if (resourceVersionRef.current.get(options.resourceKey) === nextVersion) {
            const restored = options.rollback
              ? options.rollback(dataRef.current, previous)
              : previous;
            commitWorkspace(restored, activeUid);
          }
          showToast(formatSyncErrorMessage(error, options.errorMessage), undefined, {
            tone: 'error',
            durationMs: 5500,
          });
        });
    }

    return { previous, next };
  };

  const handleAuthAction = async () => {
    if (user) {
      await signOut(auth);
      setSyncNotice('Signed out. Using local workspace.');
      return;
    }
    setIsSyncing(true);
    try {
      await signInWithPopup(auth, googleProvider);
      setSyncNotice(null);
    } catch (err) {
      setSyncNotice(err instanceof Error ? err.message : 'Sign-in cancelled.');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleSelectThemeVariant = (variant: ThemeVariant) => {
    const prevVariant = themeVariant;
    const nextPolarity = resolveThemePolarity(variant);
    setThemeVariant(variant);
    if (dataRef.current.theme !== nextPolarity) {
      runOptimisticMutation({
        resourceKey: 'profile:theme',
        updater: (prev) => ({ ...prev, theme: nextPolarity }),
        rollback: (current, previous) => {
          setThemeVariant(prevVariant);
          return { ...current, theme: previous.theme };
        },
        remote: (userId, key) => syncProfilePatch(userId, { theme: nextPolarity }, key),
        keySeed: [nextPolarity],
        errorMessage: 'Could not save theme preference.',
      });
    }
  };

  const handleUpdateDisplayName = (name: string) => {
    const clean = name.trim().slice(0, 80);
    if (!clean) return;
    runOptimisticMutation({
      resourceKey: 'profile:displayName',
      updater: (prev) => ({ ...prev, displayName: clean }),
      rollback: (current, previous) => ({ ...current, displayName: previous.displayName }),
      remote: (userId, key) => syncProfilePatch(userId, { displayName: clean }, key),
      keySeed: [clean],
      errorMessage: 'Could not update workspace owner name.',
    });
    showToast(`Workspace owner updated to ${clean}`);
  };

  const handleToggleModule = (moduleId: OptionalModuleId) => {
    const currentlyEnabled = enabledModules.includes(moduleId);
    const nextModules = currentlyEnabled
      ? enabledModules.filter((m) => m !== moduleId)
      : normalizeEnabledModules([...enabledModules, moduleId]);

    runOptimisticMutation({
      resourceKey: 'profile:enabledModules',
      updater: (prev) => ({ ...prev, enabledModules: nextModules }),
      rollback: (current, previous) => ({ ...current, enabledModules: previous.enabledModules }),
      remote: (userId, key) => syncProfilePatch(userId, { enabledModules: nextModules }, key),
      keySeed: [nextModules],
      errorMessage: 'Could not save module settings.',
    });

    const label =
      moduleId === 'academics' ? 'Academics' : moduleId === 'agency' ? 'Agency CRM' : 'Finance';
    showToast(`${label} module ${currentlyEnabled ? 'hidden (records kept)' : 'enabled'}`);
  };

  const handleChangeCurrency = (nextCode: CurrencyCode) => {
    const snapshot = dataRef.current;
    const prevCode: CurrencyCode = snapshot.currencyCode ?? 'USD';
    if (prevCode === nextCode) return;
    // Always convert from the immutable original amount to prevent rounding drift across repeated switches.
    const nextFinance = snapshot.finance.map((entry) => {
      const originalAmount = entry.originalAmount ?? entry.amount;
      const originalCurrencyCode = entry.originalCurrencyCode ?? prevCode;
      return {
        ...entry,
        originalAmount,
        originalCurrencyCode,
        amount: convertCurrencyAmount(originalAmount, originalCurrencyCode, nextCode),
      };
    });
    const nextClients = snapshot.clients.map((client) => {
      const originalMonthlyValue = client.originalMonthlyValue ?? client.monthlyValue;
      const originalCurrencyCode = client.originalCurrencyCode ?? prevCode;
      return {
        ...client,
        originalMonthlyValue,
        originalCurrencyCode,
        monthlyValue: convertCurrencyAmount(originalMonthlyValue, originalCurrencyCode, nextCode),
      };
    });
    runOptimisticMutation({
      resourceKey: 'profile:currency',
      updater: (prev) => ({
        ...prev,
        currencyCode: nextCode,
        finance: nextFinance,
        clients: nextClients,
      }),
      rollback: (current, previous) => ({
        ...current,
        currencyCode: previous.currencyCode,
        finance: previous.finance,
        clients: previous.clients,
      }),
      remote: (userId, key) => syncCurrencyChangeRemote(userId, nextCode, nextFinance, nextClients, key),
      keySeed: [nextCode, nextFinance.length, nextClients.length],
      errorMessage: 'Could not update display currency.',
    });
    showToast(`Display currency switched to ${nextCode}; original values are retained`);
  };

  // Tasks handlers
  const handleAddTask = (task: TaskItem) => {
    if (dataRef.current.tasks.some((existing) => existing.id === task.id)) return;
    runOptimisticMutation({
      resourceKey: `task:${task.id}`,
      updater: (prev) => ({ ...prev, tasks: [task, ...prev.tasks] }),
      rollback: (current) => ({
        ...current,
        tasks: current.tasks.filter((item) => item.id !== task.id),
      }),
      remote: (userId, key) => upsertTaskRemote(userId, task, true, key),
      keySeed: ['create', task],
      errorMessage: `Could not add "${task.title}".`,
    });
    showToast(`Added task "${task.title}"`);
  };

  const handleToggleTask = (taskId: string) => {
    const currentTask = dataRef.current.tasks.find((task) => task.id === taskId);
    if (!currentTask) return;
    const nextStatus: TaskItem['status'] = currentTask.status === 'done' ? 'todo' : 'done';
    runOptimisticMutation({
      resourceKey: `task:${taskId}`,
      updater: (prev) => ({
        ...prev,
        tasks: prev.tasks.map((task) => (task.id === taskId ? { ...task, status: nextStatus } : task)),
      }),
      rollback: (current) => ({
        ...current,
        tasks: current.tasks.map((task) => (task.id === taskId ? currentTask : task)),
      }),
      remote: (userId, key) => updateTaskStatusRemote(userId, taskId, nextStatus, key),
      keySeed: ['status', nextStatus],
      errorMessage: `Could not update "${currentTask.title}".`,
    });
  };

  const handleCycleTaskPriority = (taskId: string) => {
    const currentTask = dataRef.current.tasks.find((task) => task.id === taskId);
    if (!currentTask) return;
    const nextIdx = (PRIORITY_ORDER.indexOf(currentTask.priority) + 1) % PRIORITY_ORDER.length;
    const updated = { ...currentTask, priority: PRIORITY_ORDER[nextIdx] };
    runOptimisticMutation({
      resourceKey: `task:${taskId}`,
      updater: (prev) => ({
        ...prev,
        tasks: prev.tasks.map((task) => (task.id === taskId ? updated : task)),
      }),
      rollback: (current) => ({
        ...current,
        tasks: current.tasks.map((task) => (task.id === taskId ? currentTask : task)),
      }),
      remote: (userId, key) => upsertTaskRemote(userId, updated, false, key),
      keySeed: ['priority', updated.priority],
      errorMessage: `Could not update priority for "${currentTask.title}".`,
    });
  };

  const handleUpdateTask = (taskId: string, patch: Partial<TaskItem>) => {
    const currentTask = dataRef.current.tasks.find((task) => task.id === taskId);
    if (!currentTask) return;
    const updated = { ...currentTask, ...patch };
    runOptimisticMutation({
      resourceKey: `task:${taskId}`,
      updater: (prev) => ({
        ...prev,
        tasks: prev.tasks.map((task) => (task.id === taskId ? updated : task)),
      }),
      rollback: (current) => ({
        ...current,
        tasks: current.tasks.map((task) => (task.id === taskId ? currentTask : task)),
      }),
      remote: (userId, key) => upsertTaskRemote(userId, updated, false, key),
      keySeed: ['update', updated],
      errorMessage: `Could not update "${currentTask.title}".`,
    });
    showToast(`Updated "${updated.title}"`);
  };

  const handleRescheduleTask = (taskId: string, nextDueDate: string) => {
    const result = rescheduleTaskInList(dataRef.current.tasks, taskId, nextDueDate);
    if (!result.updatedTask || !result.previousDueDate) return;
    const movedTask = result.updatedTask;
    const previousDate = result.previousDueDate;
    const originalTask: TaskItem = { ...movedTask, dueDate: previousDate };
    runOptimisticMutation({
      resourceKey: `task:${taskId}`,
      updater: (prev) => ({
        ...prev,
        tasks: rescheduleTaskInList(prev.tasks, taskId, nextDueDate).nextTasks,
      }),
      rollback: (current) => ({
        ...current,
        tasks: rescheduleTaskInList(current.tasks, taskId, previousDate).nextTasks,
      }),
      remote: (userId, key) => upsertTaskRemote(userId, movedTask, false, key),
      keySeed: ['reschedule', nextDueDate],
      errorMessage: `Could not reschedule "${movedTask.title}".`,
    });
    showToast(`Moved "${movedTask.title}" to ${nextDueDate}`, () => {
      runOptimisticMutation({
        resourceKey: `task:${taskId}`,
        updater: (prev) => ({
          ...prev,
          tasks: rescheduleTaskInList(prev.tasks, taskId, previousDate).nextTasks,
        }),
        rollback: (current) => ({
          ...current,
          tasks: rescheduleTaskInList(current.tasks, taskId, nextDueDate).nextTasks,
        }),
        remote: (userId, key) => upsertTaskRemote(userId, originalTask, false, key),
        keySeed: ['reschedule-undo', previousDate],
        errorMessage: `Could not restore "${movedTask.title}" date.`,
      });
    });
  };

  const handleDeleteTask = (taskId: string) => {
    const removedIndex = dataRef.current.tasks.findIndex((t) => t.id === taskId);
    if (removedIndex === -1) return;
    const removed = dataRef.current.tasks[removedIndex];
    runOptimisticMutation({
      resourceKey: `task:${taskId}`,
      updater: (prev) => ({ ...prev, tasks: prev.tasks.filter((t) => t.id !== taskId) }),
      rollback: (current) => ({ ...current, tasks: insertAtIndex(current.tasks, removed, removedIndex) }),
      remote: (userId, key) => deleteSubDocRemote(userId, 'tasks', taskId, key),
      keySeed: ['delete', taskId],
      errorMessage: `Could not delete "${removed.title}".`,
    });
    showToast(`Removed task "${removed.title}"`, () => {
      runOptimisticMutation({
        resourceKey: `task:${taskId}`,
        updater: (prev) => ({ ...prev, tasks: insertAtIndex(prev.tasks, removed, removedIndex) }),
        rollback: (current) => ({ ...current, tasks: current.tasks.filter((t) => t.id !== taskId) }),
        remote: (userId, key) => upsertTaskRemote(userId, removed, true, key),
        keySeed: ['restore', removed],
        errorMessage: `Could not restore "${removed.title}".`,
      });
    });
  };

  // Habits handlers
  const handleAddHabit = (habit: HabitItem) => {
    if (dataRef.current.habits.some((existing) => existing.id === habit.id)) return;
    runOptimisticMutation({
      resourceKey: `habit:${habit.id}`,
      updater: (prev) => ({ ...prev, habits: [...prev.habits, habit] }),
      rollback: (current) => ({
        ...current,
        habits: current.habits.filter((item) => item.id !== habit.id),
      }),
      remote: (userId, key) => upsertHabitRemote(userId, habit, true, key),
      keySeed: ['create', habit],
      errorMessage: `Could not add habit "${habit.title}".`,
    });
    showToast(`Added habit "${habit.title}"`);
  };

  const handleUpdateHabit = (habitId: string, patch: Partial<HabitItem>) => {
    const currentHabit = dataRef.current.habits.find((habit) => habit.id === habitId);
    if (!currentHabit) return;
    const updatedHabit = { ...currentHabit, ...patch };
    runOptimisticMutation({
      resourceKey: `habit:${habitId}`,
      updater: (prev) => ({
        ...prev,
        habits: prev.habits.map((habit) => (habit.id === habitId ? updatedHabit : habit)),
      }),
      rollback: (current) => ({
        ...current,
        habits: current.habits.map((habit) => (habit.id === habitId ? currentHabit : habit)),
      }),
      remote: (userId, key) => upsertHabitRemote(userId, updatedHabit, false, key),
      keySeed: ['update', updatedHabit],
      errorMessage: `Could not update habit "${currentHabit.title}".`,
    });
    showToast(`Updated habit "${updatedHabit.title}"`);
  };

  const handleToggleHabitDate = (habitId: string, dateIso: string) => {
    const currentHabit = dataRef.current.habits.find((habit) => habit.id === habitId);
    if (!currentHabit) return;
    const exists = currentHabit.completedDates.includes(dateIso);
    const completedDates = exists
      ? currentHabit.completedDates.filter((date) => date !== dateIso)
      : [...currentHabit.completedDates, dateIso];
    const updatedHabit = { ...currentHabit, completedDates };
    runOptimisticMutation({
      resourceKey: `habit:${habitId}`,
      updater: (prev) => ({
        ...prev,
        habits: prev.habits.map((habit) => (habit.id === habitId ? updatedHabit : habit)),
      }),
      rollback: (current) => ({
        ...current,
        habits: current.habits.map((habit) => (habit.id === habitId ? currentHabit : habit)),
      }),
      remote: (userId, key) => upsertHabitRemote(userId, updatedHabit, false, key),
      keySeed: ['toggleDate', dateIso, !exists],
      errorMessage: `Could not update check-off for "${currentHabit.title}".`,
    });
  };

  const handleDeleteHabit = (habitId: string) => {
    const removedIndex = dataRef.current.habits.findIndex((h) => h.id === habitId);
    if (removedIndex === -1) return;
    const removed = dataRef.current.habits[removedIndex];
    runOptimisticMutation({
      resourceKey: `habit:${habitId}`,
      updater: (prev) => ({ ...prev, habits: prev.habits.filter((h) => h.id !== habitId) }),
      rollback: (current) => ({ ...current, habits: insertAtIndex(current.habits, removed, removedIndex) }),
      remote: (userId, key) => deleteSubDocRemote(userId, 'habits', habitId, key),
      keySeed: ['delete', habitId],
      errorMessage: `Could not remove habit "${removed.title}".`,
    });
    showToast(`Removed habit "${removed.title}"`, () => {
      runOptimisticMutation({
        resourceKey: `habit:${habitId}`,
        updater: (prev) => ({ ...prev, habits: insertAtIndex(prev.habits, removed, removedIndex) }),
        rollback: (current) => ({ ...current, habits: current.habits.filter((h) => h.id !== habitId) }),
        remote: (userId, key) => upsertHabitRemote(userId, removed, true, key),
        keySeed: ['restore', removed],
        errorMessage: `Could not restore habit "${removed.title}".`,
      });
    });
  };

  // Projects handlers
  const handleAddProject = (project: ProjectOrGoal) => {
    if (dataRef.current.projects.some((existing) => existing.id === project.id)) return;
    runOptimisticMutation({
      resourceKey: `project:${project.id}`,
      updater: (prev) => ({ ...prev, projects: [project, ...prev.projects] }),
      rollback: (current) => ({
        ...current,
        projects: current.projects.filter((item) => item.id !== project.id),
      }),
      remote: (userId, key) => upsertProjectRemote(userId, project, true, key),
      keySeed: ['create', project],
      errorMessage: `Could not add goal "${project.title}".`,
    });
    showToast(`Added goal "${project.title}"`);
  };

  const handleUpdateProjectStatus = (projectId: string, status: ProjectStatus) => {
    const currentProject = dataRef.current.projects.find((project) => project.id === projectId);
    if (!currentProject || currentProject.status === status) return;
    const updated = { ...currentProject, status };
    runOptimisticMutation({
      resourceKey: `project:${projectId}`,
      updater: (prev) => ({
        ...prev,
        projects: prev.projects.map((project) => (project.id === projectId ? updated : project)),
      }),
      rollback: (current) => ({
        ...current,
        projects: current.projects.map((project) => (project.id === projectId ? currentProject : project)),
      }),
      remote: (userId, key) => upsertProjectRemote(userId, updated, false, key),
      keySeed: ['status', status],
      errorMessage: `Could not update status for "${currentProject.title}".`,
    });
    if (status === 'on_hold' || status === 'completed') {
      const verb = status === 'on_hold' ? 'Paused' : 'Completed';
      showToast(`${verb} "${currentProject.title}"`, () => {
        runOptimisticMutation({
          resourceKey: `project:${projectId}`,
          updater: (prev) => ({
            ...prev,
            projects: prev.projects.map((project) =>
              project.id === projectId ? currentProject : project,
            ),
          }),
          rollback: (current) => ({
            ...current,
            projects: current.projects.map((project) => (project.id === projectId ? updated : project)),
          }),
          remote: (userId, key) => upsertProjectRemote(userId, currentProject, false, key),
          keySeed: ['status-undo', currentProject.status],
          errorMessage: `Could not restore "${currentProject.title}".`,
        });
      });
    }
  };

  const handleUpdateProject = (projectId: string, patch: Partial<ProjectOrGoal>) => {
    const currentProject = dataRef.current.projects.find((project) => project.id === projectId);
    if (!currentProject) return;
    const updated = { ...currentProject, ...patch };
    runOptimisticMutation({
      resourceKey: `project:${projectId}`,
      updater: (prev) => ({
        ...prev,
        projects: prev.projects.map((project) => (project.id === projectId ? updated : project)),
      }),
      rollback: (current) => ({
        ...current,
        projects: current.projects.map((project) => (project.id === projectId ? currentProject : project)),
      }),
      remote: (userId, key) => upsertProjectRemote(userId, updated, false, key),
      keySeed: ['update', updated],
      errorMessage: `Could not update "${currentProject.title}".`,
    });
    showToast(`Updated "${updated.title}"`);
  };

  const handleDeleteProject = (projectId: string) => {
    const removedIndex = dataRef.current.projects.findIndex((p) => p.id === projectId);
    if (removedIndex === -1) return;
    const removed = dataRef.current.projects[removedIndex];
    runOptimisticMutation({
      resourceKey: `project:${projectId}`,
      updater: (prev) => ({ ...prev, projects: prev.projects.filter((p) => p.id !== projectId) }),
      rollback: (current) => ({
        ...current,
        projects: insertAtIndex(current.projects, removed, removedIndex),
      }),
      remote: (userId, key) => deleteSubDocRemote(userId, 'projects', projectId, key),
      keySeed: ['delete', projectId],
      errorMessage: `Could not remove goal "${removed.title}".`,
    });
    showToast(`Removed goal "${removed.title}"`, () => {
      runOptimisticMutation({
        resourceKey: `project:${projectId}`,
        updater: (prev) => ({
          ...prev,
          projects: insertAtIndex(prev.projects, removed, removedIndex),
        }),
        rollback: (current) => ({ ...current, projects: current.projects.filter((p) => p.id !== projectId) }),
        remote: (userId, key) => upsertProjectRemote(userId, removed, true, key),
        keySeed: ['restore', removed],
        errorMessage: `Could not restore goal "${removed.title}".`,
      });
    });
  };

  // Student OS handlers
  const handleChangeGpaScale = (gpaScale: GpaScale) => {
    runOptimisticMutation({
      resourceKey: 'profile:gpaScale',
      updater: (prev) => ({ ...prev, gpaScale }),
      rollback: (current, previous) => ({ ...current, gpaScale: previous.gpaScale }),
      remote: (userId, key) => syncProfilePatch(userId, { gpaScale }, key),
      keySeed: [gpaScale],
      errorMessage: 'Could not update GPA scale.',
    });
  };

  const handleIncrementStudyStreak = () => {
    const next = dataRef.current.studyStreak + 1;
    runOptimisticMutation({
      resourceKey: 'profile:studyStreak',
      updater: (prev) => ({ ...prev, studyStreak: next }),
      rollback: (current, previous) => ({ ...current, studyStreak: previous.studyStreak }),
      remote: (userId, key) => syncProfilePatch(userId, { studyStreak: next }, key),
      keySeed: [next],
      errorMessage: 'Could not update study streak.',
    });
  };

  const handleAddCourse = (course: StudentCourse) => {
    if (dataRef.current.courses.some((existing) => existing.id === course.id)) return;
    runOptimisticMutation({
      resourceKey: `course:${course.id}`,
      updater: (prev) => ({ ...prev, courses: [...prev.courses, course] }),
      rollback: (current) => ({
        ...current,
        courses: current.courses.filter((item) => item.id !== course.id),
      }),
      remote: (userId, key) => upsertCourseRemote(userId, course, true, key),
      keySeed: ['create', course],
      errorMessage: `Could not add course ${course.code}.`,
    });
    showToast(`Added course ${course.code}`);
  };

  const handleUpdateCourseGrade = (courseId: string, gradePoints: number, letterGrade: string) => {
    const currentCourse = dataRef.current.courses.find((course) => course.id === courseId);
    if (!currentCourse) return;
    const updated = { ...currentCourse, gradePoints, letterGrade };
    runOptimisticMutation({
      resourceKey: `course:${courseId}`,
      updater: (prev) => ({
        ...prev,
        courses: prev.courses.map((course) => (course.id === courseId ? updated : course)),
      }),
      rollback: (current) => ({
        ...current,
        courses: current.courses.map((course) => (course.id === courseId ? currentCourse : course)),
      }),
      remote: (userId, key) => upsertCourseRemote(userId, updated, false, key),
      keySeed: ['grade', gradePoints, letterGrade],
      errorMessage: `Could not update grade for ${currentCourse.code}.`,
    });
  };

  const handleUpdateCourse = (courseId: string, patch: Partial<StudentCourse>) => {
    const currentCourse = dataRef.current.courses.find((course) => course.id === courseId);
    if (!currentCourse) return;
    const updated = { ...currentCourse, ...patch };
    runOptimisticMutation({
      resourceKey: `course:${courseId}`,
      updater: (prev) => ({
        ...prev,
        courses: prev.courses.map((course) => (course.id === courseId ? updated : course)),
      }),
      rollback: (current) => ({
        ...current,
        courses: current.courses.map((course) => (course.id === courseId ? currentCourse : course)),
      }),
      remote: (userId, key) => upsertCourseRemote(userId, updated, false, key),
      keySeed: ['update', updated],
      errorMessage: `Could not update course ${currentCourse.code}.`,
    });
    showToast(`Updated course ${updated.code}`);
  };

  const handleDeleteCourse = (courseId: string) => {
    const removedIndex = dataRef.current.courses.findIndex((c) => c.id === courseId);
    if (removedIndex === -1) return;
    const removed = dataRef.current.courses[removedIndex];
    runOptimisticMutation({
      resourceKey: `course:${courseId}`,
      updater: (prev) => ({ ...prev, courses: prev.courses.filter((c) => c.id !== courseId) }),
      rollback: (current) => ({
        ...current,
        courses: insertAtIndex(current.courses, removed, removedIndex),
      }),
      remote: (userId, key) => deleteSubDocRemote(userId, 'courses', courseId, key),
      keySeed: ['delete', courseId],
      errorMessage: `Could not remove course ${removed.code}.`,
    });
    showToast(`Removed course ${removed.code}`, () => {
      runOptimisticMutation({
        resourceKey: `course:${courseId}`,
        updater: (prev) => ({
          ...prev,
          courses: insertAtIndex(prev.courses, removed, removedIndex),
        }),
        rollback: (current) => ({ ...current, courses: current.courses.filter((c) => c.id !== courseId) }),
        remote: (userId, key) => upsertCourseRemote(userId, removed, true, key),
        keySeed: ['restore', removed],
        errorMessage: `Could not restore course ${removed.code}.`,
      });
    });
  };

  // Agency OS handlers
  const handleAddClient = (client: AgencyClient) => {
    if (dataRef.current.clients.some((existing) => existing.id === client.id)) return;
    const currency = dataRef.current.currencyCode ?? 'USD';
    const normalizedClient: AgencyClient = {
      ...client,
      originalMonthlyValue: client.originalMonthlyValue ?? client.monthlyValue,
      originalCurrencyCode: client.originalCurrencyCode ?? currency,
    };
    runOptimisticMutation({
      resourceKey: `client:${client.id}`,
      updater: (prev) => ({ ...prev, clients: [normalizedClient, ...prev.clients] }),
      rollback: (current) => ({
        ...current,
        clients: current.clients.filter((item) => item.id !== client.id),
      }),
      remote: (userId, key) => upsertClientRemote(userId, normalizedClient, true, key),
      keySeed: ['create', normalizedClient],
      errorMessage: `Could not add prospect "${client.company}".`,
    });
    showToast(`Added prospect "${client.company}"`);
  };

  const handleUpdateClientStage = (clientId: string, stage: ClientStage) => {
    const currentClient = dataRef.current.clients.find((client) => client.id === clientId);
    if (!currentClient || currentClient.stage === stage) return;
    const updated = { ...currentClient, stage };
    runOptimisticMutation({
      resourceKey: `client:${clientId}`,
      updater: (prev) => ({
        ...prev,
        clients: prev.clients.map((client) => (client.id === clientId ? updated : client)),
      }),
      rollback: (current) => ({
        ...current,
        clients: current.clients.map((client) => (client.id === clientId ? currentClient : client)),
      }),
      remote: (userId, key) => upsertClientRemote(userId, updated, false, key),
      keySeed: ['stage', stage],
      errorMessage: `Could not move "${currentClient.company}".`,
    });
  };

  const handleUpdateClient = (clientId: string, patch: Partial<AgencyClient>) => {
    const currentClient = dataRef.current.clients.find((client) => client.id === clientId);
    if (!currentClient) return;
    const updated: AgencyClient = { ...currentClient, ...patch };
    if (patch.monthlyValue !== undefined && patch.monthlyValue !== currentClient.monthlyValue) {
      updated.originalMonthlyValue = patch.monthlyValue;
      updated.originalCurrencyCode = dataRef.current.currencyCode ?? 'USD';
    }
    runOptimisticMutation({
      resourceKey: `client:${clientId}`,
      updater: (prev) => ({
        ...prev,
        clients: prev.clients.map((client) => (client.id === clientId ? updated : client)),
      }),
      rollback: (current) => ({
        ...current,
        clients: current.clients.map((client) => (client.id === clientId ? currentClient : client)),
      }),
      remote: (userId, key) => upsertClientRemote(userId, updated, false, key),
      keySeed: ['update', updated],
      errorMessage: `Could not update "${currentClient.company}".`,
    });
    showToast(`Updated "${updated.company}"`);
  };

  const handleDeleteClient = (clientId: string) => {
    const removedIndex = dataRef.current.clients.findIndex((c) => c.id === clientId);
    if (removedIndex === -1) return;
    const removed = dataRef.current.clients[removedIndex];
    runOptimisticMutation({
      resourceKey: `client:${clientId}`,
      updater: (prev) => ({ ...prev, clients: prev.clients.filter((c) => c.id !== clientId) }),
      rollback: (current) => ({
        ...current,
        clients: insertAtIndex(current.clients, removed, removedIndex),
      }),
      remote: (userId, key) => deleteSubDocRemote(userId, 'clients', clientId, key),
      keySeed: ['delete', clientId],
      errorMessage: `Could not remove client "${removed.company}".`,
    });
    showToast(`Removed client "${removed.company}"`, () => {
      runOptimisticMutation({
        resourceKey: `client:${clientId}`,
        updater: (prev) => ({
          ...prev,
          clients: insertAtIndex(prev.clients, removed, removedIndex),
        }),
        rollback: (current) => ({ ...current, clients: current.clients.filter((c) => c.id !== clientId) }),
        remote: (userId, key) => upsertClientRemote(userId, removed, true, key),
        keySeed: ['restore', removed],
        errorMessage: `Could not restore client "${removed.company}".`,
      });
    });
  };

  // Finance handlers
  const handleAddFinance = (entry: FinanceEntry) => {
    if (dataRef.current.finance.some((existing) => existing.id === entry.id)) return;
    const normalizedEntry: FinanceEntry = {
      ...entry,
      originalAmount: entry.originalAmount ?? entry.amount,
      originalCurrencyCode: entry.originalCurrencyCode ?? (dataRef.current.currencyCode ?? 'USD'),
    };
    runOptimisticMutation({
      resourceKey: `finance:${entry.id}`,
      updater: (prev) => ({ ...prev, finance: [normalizedEntry, ...prev.finance] }),
      rollback: (current) => ({
        ...current,
        finance: current.finance.filter((item) => item.id !== entry.id),
      }),
      remote: (userId, key) => upsertFinanceRemote(userId, normalizedEntry, true, key),
      keySeed: ['create', normalizedEntry],
      errorMessage: `Could not log "${entry.title}".`,
    });
    showToast(`Logged "${entry.title}"`);
  };

  const handleUpdateFinance = (entryId: string, patch: Partial<FinanceEntry>) => {
    const currentEntry = dataRef.current.finance.find((entry) => entry.id === entryId);
    if (!currentEntry) return;
    const updated: FinanceEntry = { ...currentEntry, ...patch };
    if (patch.amount !== undefined && patch.amount !== currentEntry.amount) {
      updated.originalAmount = patch.amount;
      updated.originalCurrencyCode = dataRef.current.currencyCode ?? 'USD';
    }
    runOptimisticMutation({
      resourceKey: `finance:${entryId}`,
      updater: (prev) => ({
        ...prev,
        finance: prev.finance.map((entry) => (entry.id === entryId ? updated : entry)),
      }),
      rollback: (current) => ({
        ...current,
        finance: current.finance.map((entry) => (entry.id === entryId ? currentEntry : entry)),
      }),
      remote: (userId, key) => upsertFinanceRemote(userId, updated, false, key),
      keySeed: ['update', updated],
      errorMessage: `Could not update "${currentEntry.title}".`,
    });
    showToast(`Updated "${updated.title}"`);
  };

  const handleDeleteFinance = (entryId: string) => {
    const removedIndex = dataRef.current.finance.findIndex((e) => e.id === entryId);
    if (removedIndex === -1) return;
    const removed = dataRef.current.finance[removedIndex];
    runOptimisticMutation({
      resourceKey: `finance:${entryId}`,
      updater: (prev) => ({ ...prev, finance: prev.finance.filter((e) => e.id !== entryId) }),
      rollback: (current) => ({
        ...current,
        finance: insertAtIndex(current.finance, removed, removedIndex),
      }),
      remote: (userId, key) => deleteSubDocRemote(userId, 'finance', entryId, key),
      keySeed: ['delete', entryId],
      errorMessage: `Could not delete "${removed.title}".`,
    });
    showToast(`Deleted "${removed.title}"`, () => {
      runOptimisticMutation({
        resourceKey: `finance:${entryId}`,
        updater: (prev) => ({
          ...prev,
          finance: insertAtIndex(prev.finance, removed, removedIndex),
        }),
        rollback: (current) => ({ ...current, finance: current.finance.filter((e) => e.id !== entryId) }),
        remote: (userId, key) => upsertFinanceRemote(userId, removed, true, key),
        keySeed: ['restore', removed],
        errorMessage: `Could not restore "${removed.title}".`,
      });
    });
  };

  // Vault & Inbox handlers
  const handleAddVault = (entry: VaultEntry) => {
    if (dataRef.current.vault.some((existing) => existing.id === entry.id)) return;
    runOptimisticMutation({
      resourceKey: `vault:${entry.id}`,
      updater: (prev) => ({ ...prev, vault: [entry, ...prev.vault] }),
      rollback: (current) => ({
        ...current,
        vault: current.vault.filter((item) => item.id !== entry.id),
      }),
      remote: (userId, key) => upsertVaultRemote(userId, entry, true, key),
      keySeed: ['create', entry],
      errorMessage: `Could not save "${entry.title}".`,
    });
    showToast(`Saved "${entry.title}"`);
  };

  const handleUpdateVault = (entryId: string, patch: Partial<VaultEntry>) => {
    const currentEntry = dataRef.current.vault.find((entry) => entry.id === entryId);
    if (!currentEntry) return;
    const updated = { ...currentEntry, ...patch };
    runOptimisticMutation({
      resourceKey: `vault:${entryId}`,
      updater: (prev) => ({
        ...prev,
        vault: prev.vault.map((entry) => (entry.id === entryId ? updated : entry)),
      }),
      rollback: (current) => ({
        ...current,
        vault: current.vault.map((entry) => (entry.id === entryId ? currentEntry : entry)),
      }),
      remote: (userId, key) => upsertVaultRemote(userId, updated, false, key),
      keySeed: ['update', updated],
      errorMessage: `Could not update "${currentEntry.title}".`,
    });
    if (patch.status === 'archived' && currentEntry.status !== 'archived') {
      showToast(`Archived "${currentEntry.title}"`, () => {
        runOptimisticMutation({
          resourceKey: `vault:${entryId}`,
          updater: (prev) => ({
            ...prev,
            vault: prev.vault.map((entry) => (entry.id === entryId ? currentEntry : entry)),
          }),
          rollback: (current) => ({
            ...current,
            vault: current.vault.map((entry) => (entry.id === entryId ? updated : entry)),
          }),
          remote: (userId, key) => upsertVaultRemote(userId, currentEntry, false, key),
          keySeed: ['unarchive', currentEntry.status],
          errorMessage: `Could not restore "${currentEntry.title}".`,
        });
      });
      return;
    }
    showToast(`Updated "${updated.title}"`);
  };

  const handleDeleteVault = (entryId: string) => {
    const removedIndex = dataRef.current.vault.findIndex((e) => e.id === entryId);
    if (removedIndex === -1) return;
    const removed = dataRef.current.vault[removedIndex];
    runOptimisticMutation({
      resourceKey: `vault:${entryId}`,
      updater: (prev) => ({ ...prev, vault: prev.vault.filter((e) => e.id !== entryId) }),
      rollback: (current) => ({
        ...current,
        vault: insertAtIndex(current.vault, removed, removedIndex),
      }),
      remote: (userId, key) => deleteSubDocRemote(userId, 'vault', entryId, key),
      keySeed: ['delete', entryId],
      errorMessage: `Could not delete "${removed.title}".`,
    });
    showToast(`Deleted "${removed.title}"`, () => {
      runOptimisticMutation({
        resourceKey: `vault:${entryId}`,
        updater: (prev) => ({
          ...prev,
          vault: insertAtIndex(prev.vault, removed, removedIndex),
        }),
        rollback: (current) => ({ ...current, vault: current.vault.filter((e) => e.id !== entryId) }),
        remote: (userId, key) => upsertVaultRemote(userId, removed, true, key),
        keySeed: ['restore', removed],
        errorMessage: `Could not restore "${removed.title}".`,
      });
    });
  };

  const handleToggleFavoriteVault = (entryId: string) => {
    const currentEntry = dataRef.current.vault.find((entry) => entry.id === entryId);
    if (!currentEntry) return;
    const updated = { ...currentEntry, favorite: !currentEntry.favorite };
    runOptimisticMutation({
      resourceKey: `vault:${entryId}`,
      updater: (prev) => ({
        ...prev,
        vault: prev.vault.map((entry) => (entry.id === entryId ? updated : entry)),
      }),
      rollback: (current) => ({
        ...current,
        vault: current.vault.map((entry) => (entry.id === entryId ? currentEntry : entry)),
      }),
      remote: (userId, key) => upsertVaultRemote(userId, updated, false, key),
      keySeed: ['favorite', updated.favorite],
      errorMessage: `Could not update bookmark for "${currentEntry.title}".`,
    });
  };

  const handleMoveInboxToVault = (entryId: string, nextKind: VaultKind) => {
    const currentEntry = dataRef.current.vault.find((entry) => entry.id === entryId);
    if (!currentEntry) return;
    const updated = { ...currentEntry, kind: nextKind, status: 'active' as const };
    runOptimisticMutation({
      resourceKey: `vault:${entryId}`,
      updater: (prev) => ({
        ...prev,
        vault: prev.vault.map((entry) => (entry.id === entryId ? updated : entry)),
      }),
      rollback: (current) => ({
        ...current,
        vault: current.vault.map((entry) => (entry.id === entryId ? currentEntry : entry)),
      }),
      remote: (userId, key) => upsertVaultRemote(userId, updated, false, key),
      keySeed: ['move', nextKind],
      errorMessage: `Could not file "${currentEntry.title}".`,
    });
    showToast('Filed entry into Knowledge Vault', () => {
      runOptimisticMutation({
        resourceKey: `vault:${entryId}`,
        updater: (prev) => ({
          ...prev,
          vault: prev.vault.map((entry) => (entry.id === entryId ? currentEntry : entry)),
        }),
        rollback: (current) => ({
          ...current,
          vault: current.vault.map((entry) => (entry.id === entryId ? updated : entry)),
        }),
        remote: (userId, key) => upsertVaultRemote(userId, currentEntry, false, key),
        keySeed: ['move-undo', currentEntry.kind],
        errorMessage: `Could not return "${currentEntry.title}" to Inbox.`,
      });
    });
  };

  const handlePromoteToTask = (entry: VaultEntry) => {
    const removedIndex = dataRef.current.vault.findIndex((e) => e.id === entry.id);
    const newTask = createPromotedTaskFromInbox(entry);
    runOptimisticMutation({
      resourceKey: `promote:${entry.id}`,
      updater: (prev) => ({
        ...prev,
        tasks: [newTask, ...prev.tasks],
        vault: prev.vault.filter((e) => e.id !== entry.id),
      }),
      rollback: (current) => ({
        ...current,
        tasks: current.tasks.filter((t) => t.id !== newTask.id),
        vault: insertAtIndex(current.vault, entry, removedIndex === -1 ? 0 : removedIndex),
      }),
      remote: async (userId, key) => {
        await upsertTaskRemote(userId, newTask, true, `${key}_task`);
        await deleteSubDocRemote(userId, 'vault', entry.id, `${key}_vault`);
      },
      keySeed: ['promote-task', entry.id, newTask.id],
      errorMessage: `Could not promote "${entry.title}" to tasks.`,
    });
    showToast(`Promoted "${entry.title}" to Today's Tasks`, () => {
      runOptimisticMutation({
        resourceKey: `promote:${entry.id}`,
        updater: (prev) => ({
          ...prev,
          tasks: prev.tasks.filter((t) => t.id !== newTask.id),
          vault: insertAtIndex(prev.vault, entry, removedIndex === -1 ? 0 : removedIndex),
        }),
        rollback: (current) => ({
          ...current,
          tasks: [newTask, ...current.tasks],
          vault: current.vault.filter((e) => e.id !== entry.id),
        }),
        remote: async (userId, key) => {
          await upsertVaultRemote(userId, entry, true, `${key}_vault`);
          await deleteSubDocRemote(userId, 'tasks', newTask.id, `${key}_task`);
        },
        keySeed: ['promote-task-undo', entry.id, newTask.id],
        errorMessage: `Could not undo promotion of "${entry.title}".`,
      });
    });
  };

  const handlePromoteToProject = (entry: VaultEntry) => {
    const removedIndex = dataRef.current.vault.findIndex((e) => e.id === entry.id);
    const newProj = createPromotedProjectFromInbox(entry);
    runOptimisticMutation({
      resourceKey: `promote:${entry.id}`,
      updater: (prev) => ({
        ...prev,
        projects: [newProj, ...prev.projects],
        vault: prev.vault.filter((e) => e.id !== entry.id),
      }),
      rollback: (current) => ({
        ...current,
        projects: current.projects.filter((p) => p.id !== newProj.id),
        vault: insertAtIndex(current.vault, entry, removedIndex === -1 ? 0 : removedIndex),
      }),
      remote: async (userId, key) => {
        await upsertProjectRemote(userId, newProj, true, `${key}_project`);
        await deleteSubDocRemote(userId, 'vault', entry.id, `${key}_vault`);
      },
      keySeed: ['promote-project', entry.id, newProj.id],
      errorMessage: `Could not promote "${entry.title}" to projects.`,
    });
    showToast(`Promoted "${entry.title}" to Projects`, () => {
      runOptimisticMutation({
        resourceKey: `promote:${entry.id}`,
        updater: (prev) => ({
          ...prev,
          projects: prev.projects.filter((p) => p.id !== newProj.id),
          vault: insertAtIndex(prev.vault, entry, removedIndex === -1 ? 0 : removedIndex),
        }),
        rollback: (current) => ({
          ...current,
          projects: [newProj, ...current.projects],
          vault: current.vault.filter((e) => e.id !== entry.id),
        }),
        remote: async (userId, key) => {
          await upsertVaultRemote(userId, entry, true, `${key}_vault`);
          await deleteSubDocRemote(userId, 'projects', newProj.id, `${key}_project`);
        },
        keySeed: ['promote-project-undo', entry.id, newProj.id],
        errorMessage: `Could not undo promotion of "${entry.title}".`,
      });
    });
  };

  // Weekly Reset handlers
  const handleToggleResetStep = (stepId: string) => {
    const currentSteps = dataRef.current.weeklyResetDoneIds;
    const exists = currentSteps.includes(stepId);
    const next = exists ? currentSteps.filter((id) => id !== stepId) : [...currentSteps, stepId];
    runOptimisticMutation({
      resourceKey: 'profile:weeklyResetDoneIds',
      updater: (prev) => ({ ...prev, weeklyResetDoneIds: next }),
      rollback: (current, previous) => ({
        ...current,
        weeklyResetDoneIds: previous.weeklyResetDoneIds,
      }),
      remote: (userId, key) => syncProfilePatch(userId, { weeklyResetDoneIds: next }, key),
      keySeed: [next],
      errorMessage: 'Could not update weekly reset step.',
    });
  };

  const handleClearResetSteps = () => {
    const previousSteps = dataRef.current.weeklyResetDoneIds;
    if (previousSteps.length === 0) return;
    runOptimisticMutation({
      resourceKey: 'profile:weeklyResetDoneIds',
      updater: (prev) => ({ ...prev, weeklyResetDoneIds: [] }),
      rollback: (current) => ({ ...current, weeklyResetDoneIds: previousSteps }),
      remote: (userId, key) => syncProfilePatch(userId, { weeklyResetDoneIds: [] }, key),
      keySeed: ['clear', previousSteps.length],
      errorMessage: 'Could not clear weekly audit steps.',
    });
    showToast('Weekly audit reset for new week', () => {
      runOptimisticMutation({
        resourceKey: 'profile:weeklyResetDoneIds',
        updater: (prev) => ({ ...prev, weeklyResetDoneIds: previousSteps }),
        rollback: (current) => ({ ...current, weeklyResetDoneIds: [] }),
        remote: (userId, key) => syncProfilePatch(userId, { weeklyResetDoneIds: previousSteps }, key),
        keySeed: ['restore', previousSteps],
        errorMessage: 'Could not restore weekly audit steps.',
      });
    });
  };

  // Review Studio handlers (persisted to users/{uid}/reviews + SWR cache)
  const handleSaveReview = (review: ReviewRecord, toastMessage?: string) => {
    const existingList = dataRef.current.reviews ?? [];
    const existing = existingList.find((item) => item.id === review.id);
    const isCreate = !existing;
    runOptimisticMutation({
      resourceKey: `review:${review.id}`,
      updater: (prev) => {
        const list = prev.reviews ?? [];
        const exists = list.some((item) => item.id === review.id);
        return {
          ...prev,
          reviews: exists
            ? list.map((item) => (item.id === review.id ? review : item))
            : [review, ...list],
        };
      },
      rollback: (current) => {
        const list = current.reviews ?? [];
        return {
          ...current,
          reviews: existing
            ? list.map((item) => (item.id === review.id ? existing : item))
            : list.filter((item) => item.id !== review.id),
        };
      },
      remote: (userId, key) => upsertReviewRemote(userId, review, isCreate, key),
      keySeed: [isCreate ? 'create' : 'update', review],
      errorMessage: `Could not save ${review.horizon} review.`,
    });
    if (toastMessage) {
      showToast(toastMessage);
    }
  };

  // Workspace Backup, Import, and Clean-Slate Reset handlers
  const handleExportBackup = () => {
    try {
      const payload = JSON.stringify(dataRef.current, null, 2);
      const blob = new Blob([payload], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `oryn-backup-${todayIso}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast('Exported ORYN JSON backup');
    } catch {
      showToast('Could not export backup in this browser', undefined, { tone: 'error' });
    }
  };

  const applyFullWorkspace = (nextData: WorkspaceData, toastMessage: string) => {
    const snapshot = dataRef.current;
    runOptimisticMutation({
      resourceKey: 'workspace:replace',
      updater: () => nextData,
      rollback: () => snapshot,
      remote: (userId, key) => replaceWorkspaceRemote(userId, nextData, key),
      keySeed: ['replace', toastMessage, nextData.tasks.length, nextData.vault.length],
      errorMessage: 'Could not sync workspace replacement.',
    });
    showToast(toastMessage, () => {
      runOptimisticMutation({
        resourceKey: 'workspace:replace',
        updater: () => snapshot,
        rollback: () => nextData,
        remote: (userId, key) => replaceWorkspaceRemote(userId, snapshot, key),
        keySeed: ['replace-undo', toastMessage, snapshot.tasks.length, snapshot.vault.length],
        errorMessage: 'Could not restore previous workspace.',
      });
    });
  };

  const handleImportWorkspace = (imported: WorkspaceData) => {
    applyFullWorkspace(imported, 'Imported workspace backup');
  };

  const handleStartBlankWorkspace = () => {
    const blank = createBlankWorkspaceData({
      displayName: data.displayName,
      theme: data.theme,
      currencyCode,
      gpaScale: data.gpaScale,
      enabledModules,
    });
    applyFullWorkspace(blank, 'Started blank workspace');
  };

  const handleRestoreSampleWorkspace = () => {
    const sample = createSeedWorkspaceData(todayIso);
    applyFullWorkspace(
      {
        ...sample,
        theme: data.theme,
        currencyCode,
        enabledModules,
      },
      'Restored 2027 sample workspace',
    );
  };

  const inboxCount = data.vault.filter((v) => v.kind === 'inbox').length;
  const todayPendingCount = data.tasks.filter((t) => t.dueDate === todayIso && t.status !== 'done').length;
  const financeSummary = useMemo(
    () => calculateFinanceSummary(data.finance, monthPrefix),
    [data.finance, monthPrefix],
  );

  const mobileNavTabs: {
    id: WorkspaceView;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'command', label: 'Overview', icon: LayoutDashboard },
    { id: 'habits', label: 'Habits', icon: CalendarCheck2 },
    { id: 'health', label: 'Health', icon: HeartPulse },
    { id: 'contacts', label: 'People', icon: Users },
    ...(academicsEnabled ? [{ id: 'student' as const, label: 'Academics', icon: GraduationCap }] : []),
    ...(agencyEnabled
      ? [{ id: 'agency' as const, label: 'Agency', icon: Briefcase }]
      : financeEnabled
        ? [{ id: 'finance' as const, label: 'Finance', icon: Wallet }]
        : []),
  ];

  const currentMeta = VIEW_TITLES[resolvedActiveView];

  const syncDiffToFirestore = async (
    targetUid: string,
    prev: WorkspaceData,
    next: WorkspaceData,
    batchKey: string,
  ): Promise<void> => {
    const writes: Promise<void>[] = [];
    const syncCollection = <T extends { id: string }>(
      subName: string,
      prevItems: T[],
      nextItems: T[],
      upsert: (userId: string, item: T, isCreate: boolean, key?: string) => Promise<void>,
    ) => {
      const prevMap = new Map(prevItems.map((i) => [i.id, i]));
      const nextMap = new Map(nextItems.map((i) => [i.id, i]));
      for (const item of nextItems) {
        const before = prevMap.get(item.id);
        if (!before) {
          writes.push(upsert(targetUid, item, true, `${batchKey}_${subName}_c_${item.id}`));
        } else if (JSON.stringify(before) !== JSON.stringify(item)) {
          writes.push(upsert(targetUid, item, false, `${batchKey}_${subName}_u_${item.id}`));
        }
      }
      for (const item of prevItems) {
        if (!nextMap.has(item.id)) {
          writes.push(deleteSubDocRemote(targetUid, subName, item.id, `${batchKey}_${subName}_d_${item.id}`));
        }
      }
    };

    syncCollection('tasks', prev.tasks, next.tasks, upsertTaskRemote);
    syncCollection('habits', prev.habits, next.habits, upsertHabitRemote);
    syncCollection('projects', prev.projects, next.projects, upsertProjectRemote);
    syncCollection('courses', prev.courses, next.courses, upsertCourseRemote);
    syncCollection('clients', prev.clients, next.clients, upsertClientRemote);
    syncCollection('finance', prev.finance, next.finance, upsertFinanceRemote);
    syncCollection('vault', prev.vault, next.vault, upsertVaultRemote);
    syncCollection('reviews', prev.reviews ?? [], next.reviews ?? [], upsertReviewRemote);

    if (
      prev.displayName !== next.displayName ||
      prev.theme !== next.theme ||
      prev.currencyCode !== next.currencyCode ||
      prev.gpaScale !== next.gpaScale ||
      prev.studyStreak !== next.studyStreak ||
      JSON.stringify(prev.weeklyResetDoneIds) !== JSON.stringify(next.weeklyResetDoneIds) ||
      JSON.stringify(prev.enabledModules) !== JSON.stringify(next.enabledModules)
    ) {
      writes.push(
        syncProfilePatch(
          targetUid,
          {
            displayName: next.displayName,
            theme: next.theme,
            currencyCode: next.currencyCode,
            gpaScale: next.gpaScale,
            studyStreak: next.studyStreak,
            weeklyResetDoneIds: next.weeklyResetDoneIds,
            enabledModules: next.enabledModules,
          },
          `${batchKey}_profile`,
        ),
      );
    }

    await Promise.all(writes);
  };

  const executeAssistantActions = (actions: AssistantActionInput[]) => {
    const prevSnapshot = dataRef.current;
    const outcome = executeAssistantActionBatch(prevSnapshot, actions, {
      todayIso: toLocalIsoDate(),
      activeThemeVariant: themeVariant,
      onSelectThemeVariant: handleSelectThemeVariant,
      onNavigate: (view) => {
        setActiveView(view);
        setMobileNavOpen(false);
      },
      onUpdatePreferences: (patch) => {
        updatePreferences(uid, patch);
      },
    });

    if (outcome.changed) {
      runOptimisticMutation({
        resourceKey: 'workspace:assistantBatch',
        updater: () => outcome.nextData,
        rollback: () => prevSnapshot,
        remote: (userId, key) => syncDiffToFirestore(userId, prevSnapshot, outcome.nextData, key),
        keySeed: ['assistant', actions],
        errorMessage: 'Could not sync assistant changes. Reverted locally.',
      });
      const okCount = outcome.results.filter((r) => r.ok).length;
      showToast(
        okCount > 1
          ? `Assistant applied ${okCount} workspace changes`
          : outcome.results.find((r) => r.ok)?.message || 'Assistant updated workspace',
        () => {
          const rollbackFrom = dataRef.current;
          runOptimisticMutation({
            resourceKey: 'workspace:assistantBatch',
            updater: () => prevSnapshot,
            rollback: () => rollbackFrom,
            remote: (userId, key) => syncDiffToFirestore(userId, rollbackFrom, prevSnapshot, key),
            keySeed: ['assistant-undo', actions],
            errorMessage: 'Could not undo assistant changes.',
          });
        },
      );
    }

    return {
      ok: outcome.results.some((r) => r.ok) || outcome.results.length === 0,
      message: outcome.summaryText,
    };
  };



  const navigateWithTransition = (nextView: WorkspaceView) => {
    if (nextView === activeView) return;
    const doc = document as Document & { startViewTransition?: (cb: () => void) => void };
    if (typeof doc.startViewTransition === 'function' && !isReducedMotionActive()) {
      doc.startViewTransition(() => setActiveView(nextView));
    } else {
      setActiveView(nextView);
    }
  };

  const handleToggleFavoriteView = (view: WorkspaceView) => {
    if (view === 'command' || view === 'inbox' || view === 'settings') return;
    setFavoriteViews((prev) => {
      const next = prev.includes(view) ? prev.filter((v) => v !== view) : [...prev, view];
      try {
        window.localStorage.setItem('oryn_favorite_views_v1', JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  };

  const handleAskAssistantFromCapture = (prompt: string) => {
    setAssistantSeed((prev) => ({ prompt, nonce: prev.nonce + 1 }));
    setAssistantOpen(true);
  };

  const isCurrentFavorite =
    resolvedActiveView === 'command' || resolvedActiveView === 'inbox' || favoriteViews.includes(resolvedActiveView);

  const enterWorkspace = () => {
    try { window.localStorage.setItem(ENTRY_STORAGE_KEY, '1'); } catch { /* storage unavailable */ }
    setEntryStage('app');
  };

  if (entryStage !== 'app' && !user) {
    return (
      <MotionConfig reducedMotion="user">
        {entryStage === 'landing' ? (
          <LandingPage
            onGetStarted={() => { setAuthMode('signup'); setEntryStage('auth'); }}
            onSignIn={() => { setAuthMode('signin'); setEntryStage('auth'); }}
          />
        ) : (
          <AuthScreen
            key={authMode}
            initialMode={authMode}
            onBack={() => setEntryStage('landing')}
            onAuthenticated={enterWorkspace}
            onContinueLocal={enterWorkspace}
          />
        )}
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <style>{`
        @keyframes oryn-widget-enter {
          from { opacity: 0; transform: translate3d(0, 10px, 0); filter: blur(2px); }
          to { opacity: 1; transform: translate3d(0, 0, 0); filter: blur(0); }
        }
        .oryn-module > :nth-child(1) { animation: oryn-widget-enter 460ms cubic-bezier(.16,1,.3,1) 20ms backwards; }
        .oryn-module > :nth-child(2) { animation: oryn-widget-enter 460ms cubic-bezier(.16,1,.3,1) 75ms backwards; }
        .oryn-module > :nth-child(3) { animation: oryn-widget-enter 460ms cubic-bezier(.16,1,.3,1) 130ms backwards; }
        .oryn-module > :nth-child(4) { animation: oryn-widget-enter 460ms cubic-bezier(.16,1,.3,1) 185ms backwards; }
        .oryn-module > :nth-child(5) { animation: oryn-widget-enter 460ms cubic-bezier(.16,1,.3,1) 240ms backwards; }
        .oryn-module > :nth-child(6) { animation: oryn-widget-enter 460ms cubic-bezier(.16,1,.3,1) 295ms backwards; }
        .oryn-module > :nth-child(n+7) { animation: oryn-widget-enter 460ms cubic-bezier(.16,1,.3,1) 350ms backwards; }
        .oryn-module button:not(:disabled), .oryn-module [role="button"] { transition: transform 160ms cubic-bezier(.16,1,.3,1), border-color 160ms ease, background-color 160ms ease; }
        .oryn-module button:not(:disabled):active, .oryn-module [role="button"]:active { transform: scale(.985); }
        [data-motion="reduced"] .oryn-module > * { animation: none !important; }
        @media (prefers-reduced-motion: reduce) {
          .oryn-module > * { animation: none !important; }
          .oryn-module button:not(:disabled):active, .oryn-module [role="button"]:active { transform: none; }
        }
      `}</style>
      <div className="oryn-shell min-h-dvh w-full flex bg-[var(--bg-shell)] text-[var(--text-primary)] lg:py-2 lg:pr-2">
        <Sidebar
          activeView={resolvedActiveView}
          onSelectView={navigateWithTransition}
          displayName={data.displayName}
          onUpdateDisplayName={handleUpdateDisplayName}
          currencyCode={currencyCode}
          onChangeCurrency={handleChangeCurrency}
          enabledModules={enabledModules}
          inboxCount={inboxCount}
          todayPendingCount={todayPendingCount}
          monthlyBalance={financeSummary.monthlyNet}
          studyStreak={data.studyStreak}
          userEmail={user?.email ?? null}
          isSyncing={isSyncing}
          onAuthAction={handleAuthAction}
          mobileOpen={mobileNavOpen}
          onCloseMobile={() => setMobileNavOpen(false)}
          collapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
          onOpenDataModal={() => setDataModalOpen(true)}
          onOpenQuickCapture={() => handleOpenQuickCapture()}
          favoriteViews={favoriteViews}
        />

        <div className="oryn-inset relative flex-1 flex flex-col min-w-0">
          <AmbientConstellationCanvas className="z-0" />
          <PageHeader
            rootLabel="Workspace"
            onRootClick={() => navigateWithTransition('command')}
            title={currentMeta.title}
            leadingSlot={
              <IconButton
                size="sm"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Open navigation menu"
                className="-ml-1 lg:hidden"
              >
                <Menu className="h-4 w-4" strokeWidth={1.5} />
              </IconButton>
            }
            isFavorite={isCurrentFavorite}
            onToggleFavorite={
              resolvedActiveView === 'command' || resolvedActiveView === 'inbox' || resolvedActiveView === 'settings'
                ? undefined
                : () => handleToggleFavoriteView(resolvedActiveView)
            }
            onOverflowClick={() => setDataModalOpen(true)}
            rightSlot={
              <>
                <button
                  type="button"
                  onClick={() => setCommandOpen(true)}
                  aria-label="Open command palette"
                  title="Search or run a command"
                  className="inline-flex h-7 items-center gap-2 rounded-[var(--radius-control)] border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 text-[12px] text-[var(--text-muted)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Search className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
                  <span className="hidden md:inline">Search or run a command</span>
                  <Keycap className="hidden sm:inline-flex">⌘K</Keycap>
                </button>
                <IconButton
                  size="sm"
                  onClick={() => setAssistantOpen(true)}
                  aria-label="Open ORYN Assistant"
                  title="Assistant (A)"
                >
                  <Sparkles className="h-3.5 w-3.5" strokeWidth={1.5} />
                </IconButton>
                <ActionButton
                  variant="primary"
                  size="sm"
                  onClick={() => handleOpenQuickCapture()}
                  aria-label="New entry"
                  title="New entry (C)"
                  icon={<Plus className="h-3.5 w-3.5" strokeWidth={1.8} />}
                  shortcut="C"
                  className="h-9 w-9 p-0 sm:h-7 sm:w-auto sm:px-3 whitespace-nowrap shrink-0"
                >
                  <span className="hidden sm:inline">New</span>
                </ActionButton>
              </>
            }
          />

          {syncNotice && (
            <div className="mx-5 sm:mx-6 lg:mx-8 mt-3 px-3 py-2 rounded-md border border-[var(--border-default)] bg-[var(--bg-floating)] text-[12px] text-[var(--text-primary)] flex items-center justify-between gap-2">
              <span className="truncate">{syncNotice}</span>
              <button
                type="button"
                onClick={() => setSyncNotice(null)}
                className="text-[12px] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors shrink-0 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          <main className="oryn-main relative z-[1] flex-1 px-5 sm:px-7 lg:px-9 pt-6 pb-24 lg:py-8 w-full">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                className="oryn-page-frame oryn-view-frame w-full"
                key={resolvedActiveView}
                initial={isReducedMotionActive() ? false : { opacity: 0, y: 10, scale: 0.992, filter: "blur(2px)" }}
                animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
                exit={isReducedMotionActive() ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.996 }}
                transition={isReducedMotionActive() ? { duration: 0 } : { duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                style={{ willChange: isReducedMotionActive() ? "auto" : "transform, opacity" }}
              >
                {resolvedActiveView === 'command' && (
                  <CommandCenterView
                    data={data}
                    currencyCode={currencyCode}
                    enabledModules={enabledModules}
                    storageScope={uid}
                    isLoading={
                      isSyncing &&
                      !hasHydratedRemoteCache &&
                      data.tasks.length === 0 &&
                      data.habits.length === 0
                    }
                    onToggleTask={handleToggleTask}
                    onCycleTaskPriority={handleCycleTaskPriority}
                    onUpdateTask={handleUpdateTask}
                    onRescheduleTask={handleRescheduleTask}
                    onAddTask={handleAddTask}
                    onAddVault={handleAddVault}
                    onAddHabit={handleAddHabit}
                    displayName={data.displayName}
                    onUpdateDisplayName={handleUpdateDisplayName}
                    onDeleteTask={handleDeleteTask}
                    onToggleHabitToday={(habitId) => handleToggleHabitDate(habitId, todayIso)}
                    onNavigate={setActiveView}
                    onOpenQuickCapture={handleOpenQuickCapture}
                    onOpenDataModal={() => setDataModalOpen(true)}
                  />
                )}

                {resolvedActiveView === 'inbox' && (
                  <InboxView
                    entries={data.vault}
                    onAddVault={handleAddVault}
                    onPromoteToTask={handlePromoteToTask}
                    onPromoteToProject={handlePromoteToProject}
                    onMoveToVault={handleMoveInboxToVault}
                    onDeleteVault={handleDeleteVault}
                  />
                )}

                {resolvedActiveView === 'projects' && (
                  <ProjectsAndGoalsView
                    projects={data.projects}
                    tasks={data.tasks}
                    onAddProject={handleAddProject}
                    onUpdateProjectStatus={handleUpdateProjectStatus}
                    onUpdateProject={handleUpdateProject}
                    onDeleteProject={handleDeleteProject}
                  />
                )}

                {resolvedActiveView === 'habits' && (
                  <HabitMatrixView
                    habits={data.habits}
                    onToggleHabitDate={handleToggleHabitDate}
                    onAddHabit={handleAddHabit}
                    onUpdateHabit={handleUpdateHabit}
                    onDeleteHabit={handleDeleteHabit}
                  />
                )}

                {resolvedActiveView === 'contacts' && (
                  <PersonalCRMView
                    contacts={data.vault.filter((entry) => entry.kind === 'contact')}
                    onAddContact={handleAddVault}
                    onUpdateContact={handleUpdateVault}
                    onDeleteContact={handleDeleteVault}
                    onAddTask={handleAddTask}
                  />
                )}

                {resolvedActiveView === 'calendar' && (
                  <Suspense fallback={<CalendarWorkspaceSkeleton />}>
                    <CalendarView
                      tasks={data.tasks}
                      projects={data.projects}
                      clients={data.clients}
                      finance={data.finance}
                      habits={data.habits}
                      entries={data.vault}
                      onUpdateTask={handleUpdateTask}
                    />
                  </Suspense>
                )}

                {resolvedActiveView === 'health' && (
                  <Suspense fallback={<ModuleLoadingFallback />}>
                    <HealthFitnessView
                      tasks={data.tasks}
                      habits={data.habits}
                      projects={data.projects}
                      entries={data.vault}
                      onAddTask={handleAddTask}
                      onUpdateTask={handleUpdateTask}
                      onToggleHabitDate={handleToggleHabitDate}
                      onAddHealthEntry={handleAddVault}
                      onUpdateHealthEntry={handleUpdateVault}
                      onNavigate={setActiveView}
                    />
                  </Suspense>
                )}

                {resolvedActiveView === 'student' && academicsEnabled && (
                  <Suspense fallback={<ModuleLoadingFallback />}>
                    <StudentOsView
                      courses={data.courses}
                      tasks={data.tasks}
                      gpaScale={data.gpaScale}
                      studyStreak={data.studyStreak}
                      onChangeGpaScale={handleChangeGpaScale}
                      onAddCourse={handleAddCourse}
                      onUpdateCourseGrade={handleUpdateCourseGrade}
                      onUpdateCourse={handleUpdateCourse}
                      onDeleteCourse={handleDeleteCourse}
                      onAddTask={handleAddTask}
                      onUpdateTask={handleUpdateTask}
                      onToggleTask={handleToggleTask}
                      onIncrementStudyStreak={handleIncrementStudyStreak}
                    />
                  </Suspense>
                )}

                {resolvedActiveView === 'agency' && agencyEnabled && (
                  <Suspense fallback={<ModuleLoadingFallback />}>
                    <AgencyOsView
                      clients={data.clients}
                      tasks={data.tasks}
                      currencyCode={currencyCode}
                      onAddClient={handleAddClient}
                      onUpdateClientStage={handleUpdateClientStage}
                      onUpdateClient={handleUpdateClient}
                      onDeleteClient={handleDeleteClient}
                      onToggleTask={handleToggleTask}
                      onUpdateTask={handleUpdateTask}
                      onAddTask={handleAddTask}
                    />
                  </Suspense>
                )}

                {resolvedActiveView === 'finance' && financeEnabled && (
                  <Suspense fallback={<ModuleLoadingFallback />}>
                    <FinanceView
                      entries={data.finance}
                      currencyCode={currencyCode}
                      onChangeCurrency={handleChangeCurrency}
                      onAddFinance={handleAddFinance}
                      onUpdateFinance={handleUpdateFinance}
                      onDeleteFinance={handleDeleteFinance}
                    />
                  </Suspense>
                )}

                {resolvedActiveView === 'vault' && (
                  <VaultView
                    entries={data.vault}
                    projects={data.projects}
                    onAddVault={handleAddVault}
                    onUpdateVault={handleUpdateVault}
                    onToggleFavorite={handleToggleFavoriteVault}
                    onDeleteVault={handleDeleteVault}
                  />
                )}

                {resolvedActiveView === 'settings' && (
                  <SettingsView
                    data={data}
                    themeVariant={themeVariant}
                    onSelectTheme={handleSelectThemeVariant}
                    enabledModules={enabledModules}
                    onToggleModule={handleToggleModule}
                    currencyCode={currencyCode}
                    onChangeCurrency={handleChangeCurrency}
                    displayName={data.displayName}
                    onUpdateDisplayName={handleUpdateDisplayName}
                    onOpenData={() => setDataModalOpen(true)}
                    onExport={handleExportBackup}
                    isSignedIn={Boolean(user)}
                    userEmail={user?.email ?? null}
                    userId={user?.uid ?? null}
                  />
                )}

                {resolvedActiveView === 'reset' && (
                  <WeeklyResetView
                    data={data}
                    currencyCode={currencyCode}
                    enabledModules={enabledModules}
                    storageScope={uid}
                    isSignedIn={Boolean(user)}
                    onToggleResetStep={handleToggleResetStep}
                    onClearResetSteps={handleClearResetSteps}
                    onSaveReview={handleSaveReview}
                    onNavigate={setActiveView}
                    onToggleTask={handleToggleTask}
                    onRescheduleTask={handleRescheduleTask}
                    onUpdateTask={handleUpdateTask}
                    onAddTask={handleAddTask}
                    onDeleteTask={handleDeleteTask}
                    onUpdateProjectStatus={handleUpdateProjectStatus}
                    onUpdateProject={handleUpdateProject}
                    onAddProject={handleAddProject}
                    onAddVault={handleAddVault}
                    onOpenAssistant={() => setAssistantOpen(true)}
                  />
                )}
              </motion.div>
            </AnimatePresence>
          </main>
        </div>

        {/* Flush Mobile Bottom Navigation Bar */}
        <nav
          aria-label="Mobile Bottom Navigation"
          style={{
            gridTemplateColumns: `repeat(${mobileNavTabs.length + 1}, minmax(0, 1fr))`,
          }}
          className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-14 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-md grid overflow-hidden safe-area-bottom"
        >
          {mobileNavTabs.map((item) => {
            const Icon = item.icon;
            const active = resolvedActiveView === item.id;
            return (
              <motion.button
                key={item.id}
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={() => {
                  navigateWithTransition(item.id);
                  setMobileNavOpen(false);
                }}
                aria-current={active ? 'page' : undefined}
                className={`relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium whitespace-nowrap ${
                  active ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="mobile-nav-indicator"
                    transition={SPRING_SNAPPY}
                    aria-hidden="true"
                    className="absolute top-0 inset-x-3 h-0.5 bg-[var(--accent-primary)]"
                  />
                )}
                <Icon className={`h-4 w-4 ${active ? 'text-[var(--text-primary)]' : ''}`} />
                <span>{item.label}</span>
              </motion.button>
            );
          })}
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            onClick={() => setMobileNavOpen(true)}
            aria-label="More workspace modules"
            className="flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-[var(--text-muted)] whitespace-nowrap"
          >
            <Menu className="h-4 w-4" />
            <span>More</span>
          </motion.button>
        </nav>

        <AssistantPanel
          key={uid ?? 'local'}
          open={assistantOpen}
          onClose={() => setAssistantOpen(false)}
          workspaceData={data}
          activeView={resolvedActiveView}
          enabledModules={enabledModules}
          currencyCode={currencyCode}
          isSignedIn={Boolean(user)}
          userId={user?.uid ?? null}
          onSignIn={handleAuthAction}
          onAddTask={handleAddTask}
          onToggleTask={handleToggleTask}
          onExecuteActions={executeAssistantActions}
          onUpdateTask={handleUpdateTask}
          onDeleteTask={handleDeleteTask}
          initialPrompt={assistantSeed.prompt}
          initialPromptNonce={assistantSeed.nonce}
        />

        <QuickCaptureModal
          open={quickCaptureOpen}
          initialTab={quickCaptureTab}
          useViewTab={quickCaptureUseViewTab}
          activeView={resolvedActiveView}
          tasks={data.tasks}
          defaultPriority={readPreferences(uid).defaultTaskPriority}
          currencyCode={currencyCode}
          enabledModules={enabledModules}
          storageScope={uid}
          onAskAssistant={handleAskAssistantFromCapture}
          onClose={() => setQuickCaptureOpen(false)}
          onAddTask={handleAddTask}
          onAddVault={handleAddVault}
          onAddFinance={handleAddFinance}
          onAddHabit={handleAddHabit}
          onAddClient={handleAddClient}
        />

        <CommandPalette
          open={commandOpen}
          data={data}
          themeVariant={themeVariant}
          currencyCode={currencyCode}
          enabledModules={enabledModules}
          favoriteViews={favoriteViews}
          onClose={() => setCommandOpen(false)}
          onNavigate={navigateWithTransition}
          onOpenQuickCapture={handleOpenQuickCapture}
          onOpenAssistant={() => setAssistantOpen(true)}
          onChangeCurrency={handleChangeCurrency}
          onSelectThemeVariant={handleSelectThemeVariant}
          onToggleModule={handleToggleModule}
          onToggleSidebarCollapse={() => setSidebarCollapsed((c) => !c)}
          onOpenDataModal={() => setDataModalOpen(true)}
          onExportBackup={handleExportBackup}
        />

        <WorkspaceDataModal
          open={dataModalOpen}
          data={data}
          enabledModules={enabledModules}
          onToggleModule={handleToggleModule}
          onClose={() => setDataModalOpen(false)}
          onExportBackup={handleExportBackup}
          onImportWorkspace={handleImportWorkspace}
          onStartBlank={handleStartBlankWorkspace}
          onRestoreSample={handleRestoreSampleWorkspace}
        />

        <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
      </div>
    </MotionConfig>
  );
}

export default function App({
  initialView = 'command',
  initialAssistantOpen = false,
}: RedesignWorkspaceProps = {}) {
  return (
    <ErrorBoundary>
      <WorkspaceShell
        initialView={initialView}
        initialAssistantOpen={initialAssistantOpen}
      />
    </ErrorBoundary>
  );
}
