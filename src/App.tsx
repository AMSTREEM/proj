import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  Briefcase,
  Users,
  CalendarCheck2,
  Command,
  GraduationCap,
  HeartPulse,
  LayoutDashboard,
  Menu,
  Plus,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { auth, googleProvider, testFirestoreConnection } from './firebase';
import { createSeedWorkspaceData } from './data/seedData';
import {
  deleteSubDocRemote,
  loadOrInitializeUserWorkspace,
  replaceWorkspaceRemote,
  syncCurrencyChangeRemote,
  syncProfilePatch,
  updateTaskStatusRemote,
  upsertClientRemote,
  upsertCourseRemote,
  upsertFinanceRemote,
  upsertHabitRemote,
  upsertProjectRemote,
  upsertTaskRemote,
  upsertVaultRemote,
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
  StudentCourse,
  TaskItem,
  TaskPriority,
  VaultEntry,
  VaultKind,
  WorkspaceData,
  WorkspaceView,
} from './types/os';
import {
  calculateFinanceSummary,
  convertCurrencyAmount,
  createBlankWorkspaceData,
  DEFAULT_ENABLED_MODULES,
  getCurrencyMeta,
  getShortcutNavigationOrder,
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
import { PAGE_TRANSITION, SPRING_SNAPPY } from './utils/motionConfig';
import { QuickCaptureModal, QuickCaptureTab } from './components/QuickCaptureModal';
import { CommandPalette } from './components/CommandPalette';
import { ToastBanner, ToastMessage } from './components/ToastBanner';
import { WorkspaceDataModal } from './components/WorkspaceDataModal';
import { ActionButton, Keycap, ModuleWorkspaceSkeleton } from './components/DesignSystem';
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

const StudentOsView = lazy(() =>
  import('./components/StudentOsView').then((m) => ({ default: m.StudentOsView })),
);
const AgencyOsView = lazy(() =>
  import('./components/AgencyOsView').then((m) => ({ default: m.AgencyOsView })),
);
const FinanceView = lazy(() =>
  import('./components/FinanceView').then((m) => ({ default: m.FinanceView })),
);

const STORAGE_KEY = 'kairos_workspace_v1';
const LEGACY_STORAGE_KEY = 'arcos_2027_workspace_v1';

function workspaceStorageKey(uid: string | null): string {
  return uid ? `${STORAGE_KEY}:user:${uid}` : STORAGE_KEY;
}
const SIDEBAR_COLLAPSED_KEY = 'kairos_sidebar_collapsed_v2';
const LEGACY_SIDEBAR_COLLAPSED_KEY = 'arcos_2027_sidebar_collapsed_v1';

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
  reset: { title: 'Review Studio', subtitle: 'Weekly operational audit and execution telemetry' },
  settings: { title: 'Settings', subtitle: 'Palette, typography, active modules, and backup controls' },
};

const PRIORITY_ORDER: TaskPriority[] = ['normal', 'high', 'now', 'quick'];

function loadInitialLocalWorkspace(): WorkspaceData {
  try {
    const raw =
      window.localStorage.getItem(STORAGE_KEY) ??
      window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as WorkspaceData;
      if (parsed && Array.isArray(parsed.tasks) && Array.isArray(parsed.habits)) {
        return {
          ...parsed,
          currencyCode: parsed.currencyCode ?? 'USD',
          enabledModules: normalizeEnabledModules(parsed.enabledModules),
        };
      }
    }
  } catch {
    // Fall back to a clean workspace without invented activity
  }
  // A first-time workspace starts empty. Never present sample activity as if it
  // belonged to the user; the welcome experience helps them add one real step.
  return createBlankWorkspaceData({
    displayName: 'Workspace Owner',
    theme: 'light',
    currencyCode: 'USD',
    enabledModules: DEFAULT_ENABLED_MODULES,
  });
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

function WorkspaceShell() {
  const [data, setData] = useState<WorkspaceData>(() => loadInitialLocalWorkspace());
  const [themeVariant, setThemeVariant] = useState<ThemeVariant>(() =>
    loadInitialThemeVariant(loadInitialLocalWorkspace().theme),
  );
  const [activeView, setActiveView] = useState<WorkspaceView>('command');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      const stored = window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY);
      // Start in the compact rail so hover-to-expand is the default desktop behaviour.
      // The v2 key intentionally avoids carrying forward the old expanded-by-default preference.
      return stored === null ? true : stored === 'true';
    } catch {
      return false;
    }
  });
  const [quickCaptureOpen, setQuickCaptureOpen] = useState(false);
  const [quickCaptureTab, setQuickCaptureTab] = useState<QuickCaptureTab>('task');
  const [commandOpen, setCommandOpen] = useState(false);
  const [dataModalOpen, setDataModalOpen] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const authLoadGeneration = useRef(0);
  const [user, setUser] = useState<User | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const dataRef = useRef<WorkspaceData>(data);
  dataRef.current = data;

  const todayIso = toLocalIsoDate();
  const monthPrefix = todayIso.slice(0, 7);
  const currencyCode: CurrencyCode = data.currencyCode ?? 'USD';
  const currencyMeta = getCurrencyMeta(currencyCode);
  const enabledModules = useMemo(
    () => normalizeEnabledModules(data.enabledModules),
    [data.enabledModules],
  );
  const academicsEnabled = isModuleEnabled(enabledModules, 'academics');
  const agencyEnabled = isModuleEnabled(enabledModules, 'agency');
  const financeEnabled = isModuleEnabled(enabledModules, 'finance');

  useEffect(() => {
    const syncDocPrefs = () => applyPreferencesToDocument(readPreferences(user?.uid ?? null));
    syncDocPrefs();
    window.addEventListener(PREFERENCES_UPDATED_EVENT, syncDocPrefs);
    return () => window.removeEventListener(PREFERENCES_UPDATED_EVENT, syncDocPrefs);
  }, [user?.uid]);

  const showToast = (text: string, onUndo?: () => void) => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ id: makeSafeId('toast'), text, onUndo });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 5000);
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
    setThemeVariant((prev) => normalizeThemeVariant(prev, data.theme));
  }, [data.theme]);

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
            handleOpenQuickCapture('task');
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
        handleOpenQuickCapture('task');
        return;
      }
      if (lower === 'a') {
        e.preventDefault();
        setAssistantOpen(true);
        return;
      }
      if (/^[1-9]$/.test(e.key)) {
        const order = getShortcutNavigationOrder(enabledModules);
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
  }, [commandOpen, quickCaptureOpen, dataModalOpen, assistantOpen, enabledModules]);

  useEffect(() => {
    try {
      window.localStorage.setItem(workspaceStorageKey(user?.uid ?? null), JSON.stringify(data));
    } catch {
      // Ignore storage quota errors
    }
  }, [data, user?.uid]);

  useEffect(() => {
    testFirestoreConnection();
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      const generation = ++authLoadGeneration.current;
      setUser(nextUser);
      if (nextUser) {
        // Never seed a newly authenticated account from another account's anonymous/local workspace.
        const isolatedFallback = createBlankWorkspaceData({
          displayName: nextUser.displayName || 'Workspace Owner',
          theme: 'light',
          currencyCode: 'USD',
        });
        setData(isolatedFallback);
        setIsSyncing(true);
        try {
          const remoteData = await loadOrInitializeUserWorkspace(nextUser, isolatedFallback);
          if (generation !== authLoadGeneration.current) return;
          setData(remoteData);
          setSyncNotice(null);
        } catch (err) {
          if (generation === authLoadGeneration.current) {
            setSyncNotice(err instanceof Error ? err.message : 'Cloud sync unavailable');
          }
        } finally {
          if (generation === authLoadGeneration.current) setIsSyncing(false);
        }
      } else {
        setIsSyncing(false);
        setData(loadInitialLocalWorkspace());
        setSyncNotice(null);
      }
    });
    return unsub;
  }, []);

  // Ensure activeView stays valid if an optional module is turned off
  useEffect(() => {
    if (activeView === 'student' && !academicsEnabled) setActiveView('command');
    else if (activeView === 'agency' && !agencyEnabled) setActiveView('command');
    else if (activeView === 'finance' && !financeEnabled) setActiveView('command');
  }, [activeView, academicsEnabled, agencyEnabled, financeEnabled]);

  const uid = user?.uid ?? null;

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
    const nextPolarity = resolveThemePolarity(variant);
    setThemeVariant(variant);
    if (data.theme !== nextPolarity) {
      setData((prev) => ({ ...prev, theme: nextPolarity }));
      if (uid) syncProfilePatch(uid, { theme: nextPolarity });
    }
  };

  const handleUpdateDisplayName = (name: string) => {
    const clean = name.trim().slice(0, 80);
    if (!clean) return;
    setData((prev) => ({ ...prev, displayName: clean }));
    if (uid) syncProfilePatch(uid, { displayName: clean });
    showToast(`Workspace owner updated to ${clean}`);
  };

  const handleToggleModule = (moduleId: OptionalModuleId) => {
    const currentlyEnabled = enabledModules.includes(moduleId);
    const nextModules = currentlyEnabled
      ? enabledModules.filter((m) => m !== moduleId)
      : normalizeEnabledModules([...enabledModules, moduleId]);

    setData((prev) => ({ ...prev, enabledModules: nextModules }));
    if (uid) syncProfilePatch(uid, { enabledModules: nextModules });

    const label =
      moduleId === 'academics' ? 'Academics' : moduleId === 'agency' ? 'Agency CRM' : 'Finance';
    showToast(`${label} module ${currentlyEnabled ? 'hidden (records kept)' : 'enabled'}`);
  };

  const handleChangeCurrency = (nextCode: CurrencyCode) => {
    const prevCode: CurrencyCode = data.currencyCode ?? 'USD';
    if (prevCode === nextCode) return;
    // Always convert from the immutable original amount to prevent rounding drift across repeated switches.
    const nextFinance = data.finance.map((entry) => {
      const originalAmount = entry.originalAmount ?? entry.amount;
      const originalCurrencyCode = entry.originalCurrencyCode ?? prevCode;
      return {
        ...entry,
        originalAmount,
        originalCurrencyCode,
        amount: convertCurrencyAmount(originalAmount, originalCurrencyCode, nextCode),
      };
    });
    const nextClients = data.clients.map((client) => {
      const originalMonthlyValue = client.originalMonthlyValue ?? client.monthlyValue;
      const originalCurrencyCode = client.originalCurrencyCode ?? prevCode;
      return {
        ...client,
        originalMonthlyValue,
        originalCurrencyCode,
        monthlyValue: convertCurrencyAmount(originalMonthlyValue, originalCurrencyCode, nextCode),
      };
    });
    setData((prev) => ({
      ...prev,
      currencyCode: nextCode,
      finance: nextFinance,
      clients: nextClients,
    }));
    if (uid) syncCurrencyChangeRemote(uid, nextCode, nextFinance, nextClients);
    showToast(`Display currency switched to ${nextCode}; original values are retained`);
  };

  const handleOpenQuickCapture = (tab: QuickCaptureTab) => {
    setQuickCaptureTab(tab);
    setQuickCaptureOpen(true);
  };

  // Tasks handlers
  const handleAddTask = (task: TaskItem) => {
    setData((prev) => ({ ...prev, tasks: [task, ...prev.tasks] }));
    if (uid) upsertTaskRemote(uid, task, true);
    showToast(`Added task "${task.title}"`);
  };

  const handleToggleTask = (taskId: string) => {
    const currentTask = data.tasks.find((task) => task.id === taskId);
    if (!currentTask) return;
    const nextStatus: TaskItem['status'] = currentTask.status === 'done' ? 'todo' : 'done';
    setData((prev) => ({
      ...prev,
      tasks: prev.tasks.map((task) => task.id === taskId ? { ...task, status: nextStatus } : task),
    }));
    if (uid) updateTaskStatusRemote(uid, taskId, nextStatus);
  };

  const handleCycleTaskPriority = (taskId: string) => {
    const current = data.tasks.find((task) => task.id === taskId);
    if (!current) return;
    const nextIdx = (PRIORITY_ORDER.indexOf(current.priority) + 1) % PRIORITY_ORDER.length;
    const updated = { ...current, priority: PRIORITY_ORDER[nextIdx] };
    setData((prev) => ({ ...prev, tasks: prev.tasks.map((task) => task.id === taskId ? updated : task) }));
    if (uid) upsertTaskRemote(uid, updated, false);
  };

  const handleUpdateTask = (taskId: string, patch: Partial<TaskItem>) => {
    const current = data.tasks.find((task) => task.id === taskId);
    if (!current) return;
    const updated = { ...current, ...patch };
    setData((prev) => ({ ...prev, tasks: prev.tasks.map((task) => task.id === taskId ? updated : task) }));
    if (uid) upsertTaskRemote(uid, updated, false);
    showToast(`Updated "${updated.title}"`);
  };

  const handleRescheduleTask = (taskId: string, nextDueDate: string) => {
    const result = rescheduleTaskInList(data.tasks, taskId, nextDueDate);
    if (!result.updatedTask || !result.previousDueDate) return;
    const movedTask = result.updatedTask;
    const previousDate = result.previousDueDate;
    setData((prev) => ({
      ...prev,
      tasks: rescheduleTaskInList(prev.tasks, taskId, nextDueDate).nextTasks,
    }));
    if (uid) upsertTaskRemote(uid, movedTask, false);
    showToast(`Moved "${movedTask.title}" to ${nextDueDate}`, () => {
      const reverted: TaskItem = { ...movedTask, dueDate: previousDate };
      setData((prev) => ({
        ...prev,
        tasks: rescheduleTaskInList(prev.tasks, taskId, previousDate).nextTasks,
      }));
      if (uid) upsertTaskRemote(uid, reverted, false);
    });
  };

  const handleDeleteTask = (taskId: string) => {
    const removed = data.tasks.find((t) => t.id === taskId);
    setData((prev) => ({ ...prev, tasks: prev.tasks.filter((t) => t.id !== taskId) }));
    if (uid) deleteSubDocRemote(uid, 'tasks', taskId);
    if (removed) {
      showToast(`Removed task "${removed.title}"`, () => {
        setData((prev) => ({ ...prev, tasks: [removed, ...prev.tasks] }));
        if (uid) upsertTaskRemote(uid, removed, true);
      });
    }
  };

  // Habits handlers
  const handleAddHabit = (habit: HabitItem) => {
    setData((prev) => ({ ...prev, habits: [...prev.habits, habit] }));
    if (uid) upsertHabitRemote(uid, habit, true);
    showToast(`Added habit "${habit.title}"`);
  };

  const handleUpdateHabit = (habitId: string, patch: Partial<HabitItem>) => {
    const current = data.habits.find((habit) => habit.id === habitId);
    if (!current) return;
    const updatedHabit = { ...current, ...patch };
    setData((prev) => ({ ...prev, habits: prev.habits.map((habit) => habit.id === habitId ? updatedHabit : habit) }));
    if (uid) upsertHabitRemote(uid, updatedHabit, false);
    showToast(`Updated habit "${updatedHabit.title}"`);
  };

  const handleToggleHabitDate = (habitId: string, dateIso: string) => {
    const current = data.habits.find((habit) => habit.id === habitId);
    if (!current) return;
    const exists = current.completedDates.includes(dateIso);
    const completedDates = exists
      ? current.completedDates.filter((date) => date !== dateIso)
      : [...current.completedDates, dateIso];
    const updatedHabit = { ...current, completedDates };
    setData((prev) => ({ ...prev, habits: prev.habits.map((habit) => habit.id === habitId ? updatedHabit : habit) }));
    if (uid) upsertHabitRemote(uid, updatedHabit, false);
  };

  const handleDeleteHabit = (habitId: string) => {
    const removed = data.habits.find((h) => h.id === habitId);
    setData((prev) => ({ ...prev, habits: prev.habits.filter((h) => h.id !== habitId) }));
    if (uid) deleteSubDocRemote(uid, 'habits', habitId);
    if (removed) {
      showToast(`Removed habit "${removed.title}"`, () => {
        setData((prev) => ({ ...prev, habits: [...prev.habits, removed] }));
        if (uid) upsertHabitRemote(uid, removed, true);
      });
    }
  };

  // Projects handlers
  const handleAddProject = (project: ProjectOrGoal) => {
    setData((prev) => ({ ...prev, projects: [project, ...prev.projects] }));
    if (uid) upsertProjectRemote(uid, project, true);
    showToast(`Added goal "${project.title}"`);
  };

  const handleUpdateProjectStatus = (projectId: string, status: ProjectStatus) => {
    const current = data.projects.find((project) => project.id === projectId);
    if (!current) return;
    const updated = { ...current, status };
    setData((prev) => ({ ...prev, projects: prev.projects.map((project) => project.id === projectId ? updated : project) }));
    if (uid) upsertProjectRemote(uid, updated, false);
  };

  const handleUpdateProject = (projectId: string, patch: Partial<ProjectOrGoal>) => {
    const current = data.projects.find((project) => project.id === projectId);
    if (!current) return;
    const updated = { ...current, ...patch };
    setData((prev) => ({ ...prev, projects: prev.projects.map((project) => project.id === projectId ? updated : project) }));
    if (uid) upsertProjectRemote(uid, updated, false);
    showToast(`Updated "${updated.title}"`);
  };

  const handleDeleteProject = (projectId: string) => {
    const removed = data.projects.find((p) => p.id === projectId);
    setData((prev) => ({ ...prev, projects: prev.projects.filter((p) => p.id !== projectId) }));
    if (uid) deleteSubDocRemote(uid, 'projects', projectId);
    if (removed) {
      showToast(`Removed goal "${removed.title}"`, () => {
        setData((prev) => ({ ...prev, projects: [removed, ...prev.projects] }));
        if (uid) upsertProjectRemote(uid, removed, true);
      });
    }
  };

  // Student OS handlers
  const handleChangeGpaScale = (gpaScale: GpaScale) => {
    setData((prev) => ({ ...prev, gpaScale }));
    if (uid) syncProfilePatch(uid, { gpaScale });
  };

  const handleIncrementStudyStreak = () => {
    const next = data.studyStreak + 1;
    setData((prev) => ({ ...prev, studyStreak: next }));
    if (uid) syncProfilePatch(uid, { studyStreak: next });
  };

  const handleAddCourse = (course: StudentCourse) => {
    setData((prev) => ({ ...prev, courses: [...prev.courses, course] }));
    if (uid) upsertCourseRemote(uid, course, true);
    showToast(`Added course ${course.code}`);
  };

  const handleUpdateCourseGrade = (courseId: string, gradePoints: number, letterGrade: string) => {
    const current = data.courses.find((course) => course.id === courseId);
    if (!current) return;
    const updated = { ...current, gradePoints, letterGrade };
    setData((prev) => ({ ...prev, courses: prev.courses.map((course) => course.id === courseId ? updated : course) }));
    if (uid) upsertCourseRemote(uid, updated, false);
  };

  const handleUpdateCourse = (courseId: string, patch: Partial<StudentCourse>) => {
    const current = data.courses.find((course) => course.id === courseId);
    if (!current) return;
    const updated = { ...current, ...patch };
    setData((prev) => ({ ...prev, courses: prev.courses.map((course) => course.id === courseId ? updated : course) }));
    if (uid) upsertCourseRemote(uid, updated, false);
    showToast(`Updated course ${updated.code}`);
  };

  const handleDeleteCourse = (courseId: string) => {
    const removed = data.courses.find((c) => c.id === courseId);
    setData((prev) => ({ ...prev, courses: prev.courses.filter((c) => c.id !== courseId) }));
    if (uid) deleteSubDocRemote(uid, 'courses', courseId);
    if (removed) {
      showToast(`Removed course ${removed.code}`, () => {
        setData((prev) => ({ ...prev, courses: [...prev.courses, removed] }));
        if (uid) upsertCourseRemote(uid, removed, true);
      });
    }
  };

  // Agency OS handlers
  const handleAddClient = (client: AgencyClient) => {
    const currency = data.currencyCode ?? 'USD';
    const normalizedClient = {
      ...client,
      originalMonthlyValue: client.originalMonthlyValue ?? client.monthlyValue,
      originalCurrencyCode: client.originalCurrencyCode ?? currency,
    };
    setData((prev) => ({ ...prev, clients: [normalizedClient, ...prev.clients] }));
    if (uid) upsertClientRemote(uid, normalizedClient, true);
    showToast(`Added prospect "${client.company}"`);
  };

  const handleUpdateClientStage = (clientId: string, stage: ClientStage) => {
    const current = data.clients.find((client) => client.id === clientId);
    if (!current) return;
    const updated = { ...current, stage };
    setData((prev) => ({ ...prev, clients: prev.clients.map((client) => client.id === clientId ? updated : client) }));
    if (uid) upsertClientRemote(uid, updated, false);
  };

  const handleUpdateClient = (clientId: string, patch: Partial<AgencyClient>) => {
    const current = data.clients.find((client) => client.id === clientId);
    if (!current) return;
    const updated: AgencyClient = { ...current, ...patch };
    if (patch.monthlyValue !== undefined && patch.monthlyValue !== current.monthlyValue) {
      updated.originalMonthlyValue = patch.monthlyValue;
      updated.originalCurrencyCode = data.currencyCode ?? 'USD';
    }
    setData((prev) => ({ ...prev, clients: prev.clients.map((client) => client.id === clientId ? updated : client) }));
    if (uid) upsertClientRemote(uid, updated, false);
    showToast(`Updated "${updated.company}"`);
  };

  const handleDeleteClient = (clientId: string) => {
    const removed = data.clients.find((c) => c.id === clientId);
    setData((prev) => ({ ...prev, clients: prev.clients.filter((c) => c.id !== clientId) }));
    if (uid) deleteSubDocRemote(uid, 'clients', clientId);
    if (removed) {
      showToast(`Removed client "${removed.company}"`, () => {
        setData((prev) => ({ ...prev, clients: [removed, ...prev.clients] }));
        if (uid) upsertClientRemote(uid, removed, true);
      });
    }
  };

  // Finance handlers
  const handleAddFinance = (entry: FinanceEntry) => {
    const normalizedEntry = {
      ...entry,
      originalAmount: entry.originalAmount ?? entry.amount,
      originalCurrencyCode: entry.originalCurrencyCode ?? (data.currencyCode ?? 'USD'),
    };
    setData((prev) => ({ ...prev, finance: [normalizedEntry, ...prev.finance] }));
    if (uid) upsertFinanceRemote(uid, normalizedEntry, true);
    showToast(`Logged "${entry.title}"`);
  };

  const handleUpdateFinance = (entryId: string, patch: Partial<FinanceEntry>) => {
    const current = data.finance.find((entry) => entry.id === entryId);
    if (!current) return;
    const updated: FinanceEntry = { ...current, ...patch };
    if (patch.amount !== undefined && patch.amount !== current.amount) {
      updated.originalAmount = patch.amount;
      updated.originalCurrencyCode = data.currencyCode ?? 'USD';
    }
    setData((prev) => ({ ...prev, finance: prev.finance.map((entry) => entry.id === entryId ? updated : entry) }));
    if (uid) upsertFinanceRemote(uid, updated, false);
    showToast(`Updated "${updated.title}"`);
  };

  const handleDeleteFinance = (entryId: string) => {
    const removed = data.finance.find((e) => e.id === entryId);
    setData((prev) => ({ ...prev, finance: prev.finance.filter((e) => e.id !== entryId) }));
    if (uid) deleteSubDocRemote(uid, 'finance', entryId);
    if (removed) {
      showToast(`Deleted "${removed.title}"`, () => {
        setData((prev) => ({ ...prev, finance: [removed, ...prev.finance] }));
        if (uid) upsertFinanceRemote(uid, removed, true);
      });
    }
  };

  // Vault & Inbox handlers
  const handleAddVault = (entry: VaultEntry) => {
    setData((prev) => ({ ...prev, vault: [entry, ...prev.vault] }));
    if (uid) upsertVaultRemote(uid, entry, true);
    showToast(`Saved "${entry.title}"`);
  };

  const handleUpdateVault = (entryId: string, patch: Partial<VaultEntry>) => {
    const current = data.vault.find((entry) => entry.id === entryId);
    if (!current) return;
    const updated = { ...current, ...patch };
    setData((prev) => ({ ...prev, vault: prev.vault.map((entry) => entry.id === entryId ? updated : entry) }));
    if (uid) upsertVaultRemote(uid, updated, false);
    showToast(`Updated "${updated.title}"`);
  };

  const handleDeleteVault = (entryId: string) => {
    const removed = data.vault.find((e) => e.id === entryId);
    setData((prev) => ({ ...prev, vault: prev.vault.filter((e) => e.id !== entryId) }));
    if (uid) deleteSubDocRemote(uid, 'vault', entryId);
    if (removed) {
      showToast(`Deleted "${removed.title}"`, () => {
        setData((prev) => ({ ...prev, vault: [removed, ...prev.vault] }));
        if (uid) upsertVaultRemote(uid, removed, true);
      });
    }
  };

  const handleToggleFavoriteVault = (entryId: string) => {
    const current = data.vault.find((entry) => entry.id === entryId);
    if (!current) return;
    const updated = { ...current, favorite: !current.favorite };
    setData((prev) => ({ ...prev, vault: prev.vault.map((entry) => entry.id === entryId ? updated : entry) }));
    if (uid) upsertVaultRemote(uid, updated, false);
  };

  const handleMoveInboxToVault = (entryId: string, nextKind: VaultKind) => {
    const current = data.vault.find((entry) => entry.id === entryId);
    if (!current) return;
    const updated = { ...current, kind: nextKind, status: 'active' as const };
    setData((prev) => ({ ...prev, vault: prev.vault.map((entry) => entry.id === entryId ? updated : entry) }));
    if (uid) upsertVaultRemote(uid, updated, false);
    showToast('Filed entry into Knowledge Vault');
  };

  const handlePromoteToTask = (entry: VaultEntry) => {
    const newTask = createPromotedTaskFromInbox(entry);
    setData((prev) => ({
      ...prev,
      tasks: [newTask, ...prev.tasks],
      vault: prev.vault.filter((e) => e.id !== entry.id),
    }));
    if (uid) {
      upsertTaskRemote(uid, newTask, true);
      deleteSubDocRemote(uid, 'vault', entry.id);
    }
    showToast(`Promoted "${entry.title}" to Today's Tasks`);
  };

  const handlePromoteToProject = (entry: VaultEntry) => {
    const newProj = createPromotedProjectFromInbox(entry);
    setData((prev) => ({
      ...prev,
      projects: [newProj, ...prev.projects],
      vault: prev.vault.filter((e) => e.id !== entry.id),
    }));
    if (uid) {
      upsertProjectRemote(uid, newProj, true);
      deleteSubDocRemote(uid, 'vault', entry.id);
    }
    showToast(`Promoted "${entry.title}" to Projects`);
  };

  // Weekly Reset handlers
  const handleToggleResetStep = (stepId: string) => {
    const exists = data.weeklyResetDoneIds.includes(stepId);
    const next = exists
      ? data.weeklyResetDoneIds.filter((id) => id !== stepId)
      : [...data.weeklyResetDoneIds, stepId];
    setData((prev) => ({ ...prev, weeklyResetDoneIds: next }));
    if (uid) syncProfilePatch(uid, { weeklyResetDoneIds: next });
  };

  const handleClearResetSteps = () => {
    setData((prev) => ({ ...prev, weeklyResetDoneIds: [] }));
    if (uid) syncProfilePatch(uid, { weeklyResetDoneIds: [] });
    showToast('Weekly audit reset for new week');
  };

  // Workspace Backup, Import, and Clean-Slate Reset handlers
  const handleExportBackup = () => {
    try {
      const payload = JSON.stringify(data, null, 2);
      const blob = new Blob([payload], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `kairos-backup-${todayIso}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast('Exported ORYN JSON backup');
    } catch {
      showToast('Could not export backup in this browser');
    }
  };

  const applyFullWorkspace = (nextData: WorkspaceData, toastMessage: string) => {
    const snapshot = data;
    setData(nextData);
    if (uid) replaceWorkspaceRemote(uid, nextData);
    showToast(toastMessage, () => {
      setData(snapshot);
      if (uid) replaceWorkspaceRemote(uid, snapshot);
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

  const currentMeta = VIEW_TITLES[activeView];

  const syncDiffToFirestore = (prev: WorkspaceData, next: WorkspaceData) => {
    if (!uid) return;
    const syncCollection = <T extends { id: string }>(
      subName: string,
      prevItems: T[],
      nextItems: T[],
      upsert: (userId: string, item: T, isCreate: boolean) => Promise<void>,
    ) => {
      const prevMap = new Map(prevItems.map((i) => [i.id, i]));
      const nextMap = new Map(nextItems.map((i) => [i.id, i]));
      for (const item of nextItems) {
        const before = prevMap.get(item.id);
        if (!before) {
          void upsert(uid, item, true);
        } else if (JSON.stringify(before) !== JSON.stringify(item)) {
          void upsert(uid, item, false);
        }
      }
      for (const item of prevItems) {
        if (!nextMap.has(item.id)) {
          void deleteSubDocRemote(uid, subName, item.id);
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

    if (
      prev.displayName !== next.displayName ||
      prev.theme !== next.theme ||
      prev.currencyCode !== next.currencyCode ||
      prev.gpaScale !== next.gpaScale ||
      prev.studyStreak !== next.studyStreak ||
      JSON.stringify(prev.weeklyResetDoneIds) !== JSON.stringify(next.weeklyResetDoneIds) ||
      JSON.stringify(prev.enabledModules) !== JSON.stringify(next.enabledModules)
    ) {
      void syncProfilePatch(uid, {
        displayName: next.displayName,
        theme: next.theme,
        currencyCode: next.currencyCode,
        gpaScale: next.gpaScale,
        studyStreak: next.studyStreak,
        weeklyResetDoneIds: next.weeklyResetDoneIds,
        enabledModules: next.enabledModules,
      });
    }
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
      dataRef.current = outcome.nextData;
      setData(outcome.nextData);
      syncDiffToFirestore(prevSnapshot, outcome.nextData);
      const okCount = outcome.results.filter((r) => r.ok).length;
      showToast(
        okCount > 1
          ? `Assistant applied ${okCount} workspace changes`
          : outcome.results.find((r) => r.ok)?.message || 'Assistant updated workspace',
        () => {
          const rollbackFrom = dataRef.current;
          dataRef.current = prevSnapshot;
          setData(prevSnapshot);
          syncDiffToFirestore(rollbackFrom, prevSnapshot);
        },
      );
    }

    return {
      ok: outcome.results.some((r) => r.ok) || outcome.results.length === 0,
      message: outcome.summaryText,
    };
  };



  return (
    <MotionConfig reducedMotion="user">
      <div className="oryn-shell min-h-screen flex bg-[var(--bg-canvas)] text-[var(--text-primary)]">
        <Sidebar
          activeView={activeView}
          onSelectView={setActiveView}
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
        />

        <div className="flex-1 flex flex-col min-w-0">
          <header className="oryn-topbar sticky top-0 z-30 h-13 flex items-center justify-between gap-2 sm:gap-4 px-3 sm:px-6 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 shrink-0">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Open navigation menu"
                className="p-1.5 -ml-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] lg:hidden shrink-0"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div className="flex items-baseline gap-2.5 min-w-0">
                <h1 className="font-display text-lg font-normal tracking-tight text-[var(--text-primary)] truncate">
                  {currentMeta.title}
                </h1>
                <span className="hidden xl:inline text-[11px] text-[var(--text-muted)] truncate">
                  {currentMeta.subtitle}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1 justify-end max-w-xl">
              <motion.button
                type="button"
                whileTap={{ scale: 0.99 }}
                onClick={() => setCommandOpen(true)}
                aria-label="Open command palette"
                title="Command & Quick Capture (⌘K)"
                className="sm:flex-1 sm:max-w-[260px] inline-flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[10px] squircle-control border border-[var(--border-default)] bg-[var(--bg-surface)] shadow-[var(--shadow-surface)] font-mono text-[11px] text-[var(--text-muted)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0 sm:shrink"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Command className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                  <span className="hidden sm:inline truncate">Search or command</span>
                </span>
                <Keycap>⌘K</Keycap>
              </motion.button>

              {(financeEnabled || agencyEnabled) && (
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.98 }}
                  onClick={() => setActiveView(financeEnabled ? 'finance' : 'agency')}
                  title="Active workspace currency"
                  className="hidden sm:inline-flex items-center gap-1 px-2 py-1.5 rounded-[10px] squircle-control border border-[var(--border-default)] bg-[var(--bg-surface)] shadow-[var(--shadow-surface)] text-[11px] font-mono font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors whitespace-nowrap"
                >
                  <span>{currencyMeta.code}</span>
                  <span className="text-[var(--text-muted)]">{currencyMeta.symbol.trim()}</span>
                </motion.button>
              )}

              <button
                type="button"
                onClick={() => setAssistantOpen(true)}
                title="Open ORYN Assistant (A)"
                aria-label="Open ORYN Assistant"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[10px] squircle-control border border-[var(--border-default)] bg-[var(--bg-surface)] shadow-[var(--shadow-surface)] font-mono text-[11px] text-[var(--text-primary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] transition-colors"
              >
                <Sparkles className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                <span className="hidden sm:inline">Assistant</span>
                <Keycap className="hidden md:inline-flex">A</Keycap>
              </button>

              <ActionButton
                variant="primary"
                size="sm"
                onClick={() => handleOpenQuickCapture('task')}
                title="New Workspace Entry (C)"
              >
                <Plus className="h-3.5 w-3.5" />
                <span className="sm:hidden">New</span>
                <span className="hidden sm:inline">New Entry</span>
                <Keycap tone="accent" className="hidden sm:inline-flex">C</Keycap>
              </ActionButton>
            </div>
          </header>

          {syncNotice && (
            <div className="mx-3 sm:mx-5 mt-3 px-3.5 py-2 border border-[var(--border-subtle)] border-l-2 border-l-[var(--border-strong)] bg-[var(--bg-surface)] text-xs text-[var(--text-primary)] flex items-center justify-between gap-3">
              <span>{syncNotice}</span>
              <button
                type="button"
                onClick={() => setSyncNotice(null)}
                className="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--text-primary)] underline underline-offset-4"
              >
                Dismiss
              </button>
            </div>
          )}

          <main className="oryn-main flex-1 px-3 sm:px-6 pt-3.5 pb-16 lg:py-5 w-full mx-auto">
            <AnimatePresence mode="wait">
              <motion.div
                className="oryn-page-frame"
                key={activeView}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -3 }}
                transition={PAGE_TRANSITION}
              >
                {activeView === 'command' && (
                  <CommandCenterView
                    data={data}
                    currencyCode={currencyCode}
                    enabledModules={enabledModules}
                    isLoading={isSyncing && data.tasks.length === 0 && data.habits.length === 0}
                    onToggleTask={handleToggleTask}
                    onCycleTaskPriority={handleCycleTaskPriority}
                    onUpdateTask={handleUpdateTask}
                    onRescheduleTask={handleRescheduleTask}
                    onAddTask={handleAddTask}
                    onAddVault={handleAddVault}
                    onDeleteTask={handleDeleteTask}
                    onToggleHabitToday={(habitId) => handleToggleHabitDate(habitId, todayIso)}
                    onNavigate={setActiveView}
                    onOpenQuickCapture={handleOpenQuickCapture}
                    onOpenDataModal={() => setDataModalOpen(true)}
                  />
                )}

                {activeView === 'inbox' && (
                  <InboxView
                    entries={data.vault}
                    onAddVault={handleAddVault}
                    onPromoteToTask={handlePromoteToTask}
                    onPromoteToProject={handlePromoteToProject}
                    onMoveToVault={handleMoveInboxToVault}
                    onDeleteVault={handleDeleteVault}
                  />
                )}

                {activeView === 'projects' && (
                  <ProjectsAndGoalsView
                    projects={data.projects}
                    tasks={data.tasks}
                    onAddProject={handleAddProject}
                    onUpdateProjectStatus={handleUpdateProjectStatus}
                    onUpdateProject={handleUpdateProject}
                    onDeleteProject={handleDeleteProject}
                  />
                )}

                {activeView === 'habits' && (
                  <HabitMatrixView
                    habits={data.habits}
                    onToggleHabitDate={handleToggleHabitDate}
                    onAddHabit={handleAddHabit}
                    onUpdateHabit={handleUpdateHabit}
                    onDeleteHabit={handleDeleteHabit}
                  />
                )}

                {activeView === 'contacts' && (
                  <PersonalCRMView
                    contacts={data.vault.filter((entry) => entry.kind === 'contact')}
                    onAddContact={handleAddVault}
                    onUpdateContact={handleUpdateVault}
                    onDeleteContact={handleDeleteVault}
                    onAddTask={handleAddTask}
                  />
                )}

                {activeView === 'calendar' && (
                  <Suspense fallback={<ModuleLoadingFallback />}>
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

                {activeView === 'health' && (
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

                {activeView === 'student' && academicsEnabled && (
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

                {activeView === 'agency' && agencyEnabled && (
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

                {activeView === 'finance' && financeEnabled && (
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

                {activeView === 'vault' && (
                  <VaultView
                    entries={data.vault}
                    onAddVault={handleAddVault}
                    onUpdateVault={handleUpdateVault}
                    onToggleFavorite={handleToggleFavoriteVault}
                    onDeleteVault={handleDeleteVault}
                  />
                )}

                {activeView === 'settings' && (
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

                {activeView === 'reset' && (
                  <WeeklyResetView
                    data={data}
                    currencyCode={currencyCode}
                    enabledModules={enabledModules}
                    onToggleResetStep={handleToggleResetStep}
                    onClearResetSteps={handleClearResetSteps}
                    onNavigate={setActiveView}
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
          className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-13 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] grid overflow-hidden"
        >
          {mobileNavTabs.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <motion.button
                key={item.id}
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={() => {
                  setActiveView(item.id);
                  setMobileNavOpen(false);
                }}
                aria-current={active ? 'page' : undefined}
                className={`relative flex flex-col items-center justify-center gap-0.5 font-mono text-[10px] font-medium whitespace-nowrap ${
                  active ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="mobile-nav-indicator"
                    transition={SPRING_SNAPPY}
                    aria-hidden="true"
                    className="absolute top-0 inset-x-3 h-[2px] bg-[var(--text-primary)]"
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
            className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium text-[var(--text-muted)] whitespace-nowrap"
          >
            <Menu className="h-4 w-4" />
            <span>More</span>
          </motion.button>
        </nav>

        <AssistantPanel
          open={assistantOpen}
          onClose={() => setAssistantOpen(false)}
          workspaceData={data}
          activeView={activeView}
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
        />

        <QuickCaptureModal
          open={quickCaptureOpen}
          initialTab={quickCaptureTab}
          currencyCode={currencyCode}
          enabledModules={enabledModules}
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
          onClose={() => setCommandOpen(false)}
          onNavigate={setActiveView}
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

export default function App() {


  return (
    <ErrorBoundary>
      <WorkspaceShell />
    </ErrorBoundary>
  );
}
