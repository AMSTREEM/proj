import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Briefcase, CalendarCheck2, Command, GraduationCap, LayoutDashboard, Menu, Moon, Plus, Sun } from 'lucide-react';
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
  ProjectOrGoal,
  ProjectStatus,
  StudentCourse,
  TaskItem,
  TaskPriority,
  ThemeMode,
  VaultEntry,
  VaultKind,
  WorkspaceData,
  WorkspaceView,
} from './types/os';
import {
  calculateFinanceSummary,
  convertCurrencyAmount,
  createBlankWorkspaceData,
  getCurrencyMeta,
  makeSafeId,
  rescheduleTaskInList,
  toLocalIsoDate,
} from './utils/osLogic';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Sidebar } from './components/Sidebar';
import { QuickCaptureModal, QuickCaptureTab } from './components/QuickCaptureModal';
import { CommandPalette } from './components/CommandPalette';
import { ToastBanner, ToastMessage } from './components/ToastBanner';
import { WorkspaceDataModal } from './components/WorkspaceDataModal';
import { CommandCenterView } from './components/CommandCenterView';
import {
  createPromotedProjectFromInbox,
  createPromotedTaskFromInbox,
  InboxView,
  VaultView,
} from './components/InboxAndVaultViews';
import { ProjectsAndGoalsView } from './components/ProjectsAndGoalsView';
import { HabitMatrixView } from './components/HabitMatrixView';
import { StudentOsView } from './components/StudentOsView';
import { AgencyOsView } from './components/AgencyOsView';
import { FinanceView } from './components/FinanceView';
import { WeeklyResetView } from './components/WeeklyResetView';

const STORAGE_KEY = 'arcos_2027_workspace_v1';
const SIDEBAR_COLLAPSED_KEY = 'arcos_2027_sidebar_collapsed_v1';

const VIEW_TITLES: Record<WorkspaceView, { title: string; subtitle: string }> = {
  command: { title: 'Overview', subtitle: 'Daily execution, momentum charts, and domain balance' },
  inbox: { title: 'Inbox', subtitle: 'Capture and route incoming notes, ideas, and tasks' },
  projects: { title: 'Projects & Goals', subtitle: '2027 quarterly roadmap and actionable deliverables' },
  habits: { title: 'Habit Matrix', subtitle: 'Monthly consistency and daily discipline log' },
  student: { title: 'Academics', subtitle: 'Semester courses, exams, and GPA projection' },
  agency: { title: 'Agency CRM', subtitle: 'Client pipeline, retainers, and deliverables' },
  finance: { title: 'Finance', subtitle: 'Account balances, cashflow, and multi-currency ledger' },
  vault: { title: 'Knowledge Vault', subtitle: 'Notes, reading log, journals, and health records' },
  reset: { title: 'Review Studio', subtitle: 'System diagrams, consistency heatmaps, and weekly audit' },
};

const PRIORITY_ORDER: TaskPriority[] = ['normal', 'high', 'now', 'quick'];

function loadInitialLocalWorkspace(): WorkspaceData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as WorkspaceData;
      if (parsed && Array.isArray(parsed.tasks) && Array.isArray(parsed.habits)) {
        return {
          ...parsed,
          currencyCode: parsed.currencyCode ?? 'USD',
        };
      }
    }
  } catch {
    // Fall back to deterministic seed
  }
  return createSeedWorkspaceData();
}

function WorkspaceShell() {
  const [data, setData] = useState<WorkspaceData>(() => loadInitialLocalWorkspace());
  const [activeView, setActiveView] = useState<WorkspaceView>('command');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [quickCaptureOpen, setQuickCaptureOpen] = useState(false);
  const [quickCaptureTab, setQuickCaptureTab] = useState<QuickCaptureTab>('task');
  const [commandOpen, setCommandOpen] = useState(false);
  const [dataModalOpen, setDataModalOpen] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  const todayIso = toLocalIsoDate();
  const monthPrefix = todayIso.slice(0, 7);
  const currencyCode: CurrencyCode = data.currencyCode ?? 'USD';
  const currencyMeta = getCurrencyMeta(currencyCode);

  const showToast = (text: string, onUndo?: () => void) => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ id: makeSafeId('toast'), text, onUndo });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 5000);
  };

  // Sync HTML .dark class with workspace theme
  useEffect(() => {
    const root = document.documentElement;
    if (data.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [data.theme]);

  // Persist sidebar rail state
  useEffect(() => {
    try {
      window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(sidebarCollapsed));
    } catch {
      // Ignore storage quota errors
    }
  }, [sidebarCollapsed]);

  // Global keyboard shortcuts: Cmd/Ctrl+K for Command Palette, Cmd/Ctrl+\ for rail toggle
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key === '\\') {
        e.preventDefault();
        setSidebarCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Persist locally when unauthenticated (or as instant local cache)
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Ignore storage quota errors
    }
  }, [data]);

  // Verify Firestore connection and listen for auth state
  useEffect(() => {
    testFirestoreConnection();
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        setIsSyncing(true);
        try {
          const remoteData = await loadOrInitializeUserWorkspace(nextUser, loadInitialLocalWorkspace());
          setData(remoteData);
          setSyncNotice(null);
        } catch (err) {
          setSyncNotice(err instanceof Error ? err.message : 'Cloud sync unavailable');
        } finally {
          setIsSyncing(false);
        }
      }
    });
    return unsub;
  }, []);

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

  const handleToggleTheme = () => {
    const nextTheme: ThemeMode = data.theme === 'dark' ? 'light' : 'dark';
    setData((prev) => ({ ...prev, theme: nextTheme }));
    if (uid) syncProfilePatch(uid, { theme: nextTheme });
  };

  const handleUpdateDisplayName = (name: string) => {
    const clean = name.trim().slice(0, 80);
    if (!clean) return;
    setData((prev) => ({ ...prev, displayName: clean }));
    if (uid) syncProfilePatch(uid, { displayName: clean });
    showToast(`Workspace owner updated to ${clean}`);
  };

  const handleChangeCurrency = (nextCode: CurrencyCode) => {
    const prevCode: CurrencyCode = data.currencyCode ?? 'USD';
    if (prevCode === nextCode) return;
    const nextFinance = data.finance.map((entry) => ({
      ...entry,
      amount: convertCurrencyAmount(entry.amount, prevCode, nextCode),
    }));
    const nextClients = data.clients.map((client) => ({
      ...client,
      monthlyValue: convertCurrencyAmount(client.monthlyValue, prevCode, nextCode),
    }));
    setData((prev) => ({
      ...prev,
      currencyCode: nextCode,
      finance: nextFinance,
      clients: nextClients,
    }));
    if (uid) syncCurrencyChangeRemote(uid, nextCode, nextFinance, nextClients);
    showToast(`Display currency switched to ${nextCode}`);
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
    let nextStatus: TaskItem['status'] = 'done';
    setData((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => {
        if (t.id !== taskId) return t;
        nextStatus = t.status === 'done' ? 'todo' : 'done';
        return { ...t, status: nextStatus };
      }),
    }));
    if (uid) updateTaskStatusRemote(uid, taskId, nextStatus);
  };

  const handleCycleTaskPriority = (taskId: string) => {
    let updated: TaskItem | undefined;
    setData((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => {
        if (t.id !== taskId) return t;
        const nextIdx = (PRIORITY_ORDER.indexOf(t.priority) + 1) % PRIORITY_ORDER.length;
        updated = { ...t, priority: PRIORITY_ORDER[nextIdx] };
        return updated;
      }),
    }));
    if (uid && updated) upsertTaskRemote(uid, updated, false);
  };

  const handleUpdateTask = (taskId: string, patch: Partial<TaskItem>) => {
    let updated: TaskItem | undefined;
    setData((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => {
        if (t.id !== taskId) return t;
        updated = { ...t, ...patch };
        return updated;
      }),
    }));
    if (uid && updated) upsertTaskRemote(uid, updated, false);
    if (updated) showToast(`Updated "${updated.title}"`);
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
    let updatedHabit: HabitItem | undefined;
    setData((prev) => ({
      ...prev,
      habits: prev.habits.map((h) => {
        if (h.id !== habitId) return h;
        updatedHabit = { ...h, ...patch };
        return updatedHabit;
      }),
    }));
    if (uid && updatedHabit) upsertHabitRemote(uid, updatedHabit, false);
    if (updatedHabit) showToast(`Updated habit "${updatedHabit.title}"`);
  };

  const handleToggleHabitDate = (habitId: string, dateIso: string) => {
    let updatedHabit: HabitItem | undefined;
    setData((prev) => ({
      ...prev,
      habits: prev.habits.map((h) => {
        if (h.id !== habitId) return h;
        const exists = h.completedDates.includes(dateIso);
        const completedDates = exists
          ? h.completedDates.filter((d) => d !== dateIso)
          : [...h.completedDates, dateIso];
        updatedHabit = { ...h, completedDates };
        return updatedHabit;
      }),
    }));
    if (uid && updatedHabit) upsertHabitRemote(uid, updatedHabit, false);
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
    let updated: ProjectOrGoal | undefined;
    setData((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => {
        if (p.id !== projectId) return p;
        updated = { ...p, status };
        return updated;
      }),
    }));
    if (uid && updated) upsertProjectRemote(uid, updated, false);
  };

  const handleUpdateProject = (projectId: string, patch: Partial<ProjectOrGoal>) => {
    let updated: ProjectOrGoal | undefined;
    setData((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => {
        if (p.id !== projectId) return p;
        updated = { ...p, ...patch };
        return updated;
      }),
    }));
    if (uid && updated) upsertProjectRemote(uid, updated, false);
    if (updated) showToast(`Updated "${updated.title}"`);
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
    let updated: StudentCourse | undefined;
    setData((prev) => ({
      ...prev,
      courses: prev.courses.map((c) => {
        if (c.id !== courseId) return c;
        updated = { ...c, gradePoints, letterGrade };
        return updated;
      }),
    }));
    if (uid && updated) upsertCourseRemote(uid, updated, false);
  };

  const handleUpdateCourse = (courseId: string, patch: Partial<StudentCourse>) => {
    let updated: StudentCourse | undefined;
    setData((prev) => ({
      ...prev,
      courses: prev.courses.map((c) => {
        if (c.id !== courseId) return c;
        updated = { ...c, ...patch };
        return updated;
      }),
    }));
    if (uid && updated) upsertCourseRemote(uid, updated, false);
    if (updated) showToast(`Updated course ${updated.code}`);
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
    setData((prev) => ({ ...prev, clients: [client, ...prev.clients] }));
    if (uid) upsertClientRemote(uid, client, true);
    showToast(`Added prospect "${client.company}"`);
  };

  const handleUpdateClientStage = (clientId: string, stage: ClientStage) => {
    let updated: AgencyClient | undefined;
    setData((prev) => ({
      ...prev,
      clients: prev.clients.map((c) => {
        if (c.id !== clientId) return c;
        updated = { ...c, stage };
        return updated;
      }),
    }));
    if (uid && updated) upsertClientRemote(uid, updated, false);
  };

  const handleUpdateClient = (clientId: string, patch: Partial<AgencyClient>) => {
    let updated: AgencyClient | undefined;
    setData((prev) => ({
      ...prev,
      clients: prev.clients.map((c) => {
        if (c.id !== clientId) return c;
        updated = { ...c, ...patch };
        return updated;
      }),
    }));
    if (uid && updated) upsertClientRemote(uid, updated, false);
    if (updated) showToast(`Updated "${updated.company}"`);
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
    setData((prev) => ({ ...prev, finance: [entry, ...prev.finance] }));
    if (uid) upsertFinanceRemote(uid, entry, true);
    showToast(`Logged "${entry.title}"`);
  };

  const handleUpdateFinance = (entryId: string, patch: Partial<FinanceEntry>) => {
    let updated: FinanceEntry | undefined;
    setData((prev) => ({
      ...prev,
      finance: prev.finance.map((e) => {
        if (e.id !== entryId) return e;
        updated = { ...e, ...patch };
        return updated;
      }),
    }));
    if (uid && updated) upsertFinanceRemote(uid, updated, false);
    if (updated) showToast(`Updated "${updated.title}"`);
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
    let updated: VaultEntry | undefined;
    setData((prev) => ({
      ...prev,
      vault: prev.vault.map((e) => {
        if (e.id !== entryId) return e;
        updated = { ...e, ...patch };
        return updated;
      }),
    }));
    if (uid && updated) upsertVaultRemote(uid, updated, false);
    if (updated) showToast(`Updated "${updated.title}"`);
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
    let updated: VaultEntry | undefined;
    setData((prev) => ({
      ...prev,
      vault: prev.vault.map((e) => {
        if (e.id !== entryId) return e;
        updated = { ...e, favorite: !e.favorite };
        return updated;
      }),
    }));
    if (uid && updated) upsertVaultRemote(uid, updated, false);
  };

  const handleMoveInboxToVault = (entryId: string, nextKind: VaultKind) => {
    let updated: VaultEntry | undefined;
    setData((prev) => ({
      ...prev,
      vault: prev.vault.map((e) => {
        if (e.id !== entryId) return e;
        updated = { ...e, kind: nextKind, status: 'active' };
        return updated;
      }),
    }));
    if (uid && updated) upsertVaultRemote(uid, updated, false);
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
      a.download = `arcos-2027-backup-${todayIso}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast('Exported workspace JSON backup');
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

  const currentMeta = VIEW_TITLES[activeView];

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen flex bg-white dark:bg-[#000000] text-zinc-950 dark:text-[#FAFAFA]">
        <Sidebar
          activeView={activeView}
          onSelectView={setActiveView}
          displayName={data.displayName}
          onUpdateDisplayName={handleUpdateDisplayName}
          currencyCode={currencyCode}
          onChangeCurrency={handleChangeCurrency}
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
          {/* Sleek Pitch-Black Architectural Header */}
          <header className="sticky top-0 z-30 h-12 flex items-center justify-between gap-2 sm:gap-3 px-4 sm:px-6 border-b border-zinc-200 dark:border-[#141416] bg-white/95 dark:bg-[#000000]/95 backdrop-blur-md">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 shrink-0">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Open navigation menu"
                className="p-1.5 -ml-1.5 rounded-[2px] text-zinc-500 hover:text-zinc-900 dark:text-[#71717A] dark:hover:text-[#FAFAFA] lg:hidden shrink-0"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div className="flex items-baseline gap-2.5 min-w-0">
                <h1 className="text-[13px] font-semibold tracking-[-0.025em] text-zinc-950 dark:text-[#FAFAFA] truncate">
                  {currentMeta.title}
                </h1>
                <span className="hidden xl:inline font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-400 dark:text-[#52525B] truncate">
                  {currentMeta.subtitle}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1 justify-end max-w-xl">
              <button
                type="button"
                onClick={() => setCommandOpen(true)}
                aria-label="Open command palette"
                title="Command & Quick Capture (Cmd+K)"
                className="sm:flex-1 sm:max-w-[280px] inline-flex items-center justify-between gap-1.5 sm:gap-2 px-2 sm:px-2.5 py-1.5 rounded-[3px] border border-zinc-200 dark:border-[#1F1F23] bg-zinc-50 dark:bg-[#09090B] text-xs text-zinc-500 dark:text-[#71717A] hover:border-zinc-300 dark:hover:border-[#27272A] hover:text-zinc-900 dark:hover:text-[#FAFAFA] transition-colors whitespace-nowrap shrink-0 sm:shrink"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Command className="h-3.5 w-3.5 shrink-0 text-zinc-400 dark:text-[#52525B]" />
                  <span className="hidden sm:inline truncate text-[11px]">Command or capture...</span>
                </span>
                <kbd className="font-mono text-[10px] px-1 py-0.2 rounded-[2px] border border-zinc-200 dark:border-[#27272A] text-zinc-400 dark:text-[#71717A] shrink-0">
                  ⌘K
                </kbd>
              </button>

              <button
                type="button"
                onClick={() => setActiveView('finance')}
                title="Active workspace currency"
                className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[3px] border border-zinc-200 dark:border-[#1F1F23] bg-zinc-50 dark:bg-[#09090B] text-[11px] font-mono font-medium text-zinc-700 dark:text-[#A1A1AA] hover:text-zinc-950 dark:hover:text-[#FAFAFA] hover:border-zinc-300 dark:hover:border-[#27272A] transition-colors whitespace-nowrap"
              >
                <span>{currencyMeta.code}</span>
                <span className="text-zinc-400 dark:text-[#52525B]">{currencyMeta.symbol.trim()}</span>
              </button>

              <button
                type="button"
                onClick={handleToggleTheme}
                aria-label={data.theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
                className="p-1.5 rounded-[3px] border border-zinc-200 dark:border-[#1F1F23] bg-zinc-50 dark:bg-[#09090B] text-zinc-600 dark:text-[#A1A1AA] hover:text-zinc-950 dark:hover:text-[#FAFAFA] transition-colors shrink-0"
              >
                {data.theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              </button>

              <button
                type="button"
                onClick={() => handleOpenQuickCapture('task')}
                className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-[3px] text-[11px] font-mono uppercase tracking-[0.06em] border border-zinc-300 dark:border-[#27272A] bg-zinc-900 text-white dark:bg-[#09090B] dark:text-[#FAFAFA] hover:border-[#EF4444] dark:hover:border-[#EF4444] transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="h-3 w-3 text-[#EF4444]" />
                <span className="sm:hidden">New</span>
                <span className="hidden sm:inline">New Entry</span>
              </button>
            </div>
          </header>

          {syncNotice && (
            <div className="mx-4 sm:mx-6 mt-3 px-3.5 py-2 rounded-[2px] border border-[#EF4444]/40 bg-[#EF4444]/10 text-xs text-zinc-900 dark:text-[#FAFAFA] flex items-center justify-between gap-3">
              <span>{syncNotice}</span>
              <button
                type="button"
                onClick={() => setSyncNotice(null)}
                className="font-mono text-[10px] uppercase tracking-[0.06em] underline"
              >
                Dismiss
              </button>
            </div>
          )}

          <main className="flex-1 px-4 sm:px-6 pt-4 pb-20 lg:py-5 max-w-[1440px] w-full mx-auto">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeView}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -3 }}
                transition={{ duration: 0.12, ease: 'easeOut' }}
              >
                {activeView === 'command' && (
                  <CommandCenterView
                    data={data}
                    currencyCode={currencyCode}
                    onToggleTask={handleToggleTask}
                    onCycleTaskPriority={handleCycleTaskPriority}
                    onUpdateTask={handleUpdateTask}
                    onRescheduleTask={handleRescheduleTask}
                    onAddTask={handleAddTask}
                    onDeleteTask={handleDeleteTask}
                    onToggleHabitToday={(habitId) => handleToggleHabitDate(habitId, todayIso)}
                    onNavigate={setActiveView}
                    onOpenQuickCapture={handleOpenQuickCapture}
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

                {activeView === 'student' && (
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
                )}

                {activeView === 'agency' && (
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
                )}

                {activeView === 'finance' && (
                  <FinanceView
                    entries={data.finance}
                    currencyCode={currencyCode}
                    onChangeCurrency={handleChangeCurrency}
                    onAddFinance={handleAddFinance}
                    onUpdateFinance={handleUpdateFinance}
                    onDeleteFinance={handleDeleteFinance}
                  />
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

                {activeView === 'reset' && (
                  <WeeklyResetView
                    data={data}
                    currencyCode={currencyCode}
                    onToggleResetStep={handleToggleResetStep}
                    onClearResetSteps={handleClearResetSteps}
                    onNavigate={setActiveView}
                  />
                )}
              </motion.div>
            </AnimatePresence>
          </main>
        </div>

        {/* Mobile Bottom Navigation Bar */}
        <nav
          aria-label="Mobile Bottom Navigation"
          className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-14 border-t border-zinc-200 dark:border-[#141416] bg-white/95 dark:bg-[#050505]/95 backdrop-blur-md grid grid-cols-5"
        >
          {(
            [
              { id: 'command', label: 'Overview', icon: LayoutDashboard },
              { id: 'habits', label: 'Habits', icon: CalendarCheck2 },
              { id: 'student', label: 'Academics', icon: GraduationCap },
              { id: 'agency', label: 'Agency', icon: Briefcase },
            ] as { id: WorkspaceView; label: string; icon: React.ComponentType<{ className?: string }> }[]
          ).map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveView(item.id)}
                className={`relative flex flex-col items-center justify-center gap-0.5 font-mono text-[10px] uppercase tracking-[0.04em] whitespace-nowrap ${
                  active
                    ? 'text-zinc-950 dark:text-[#FAFAFA]'
                    : 'text-zinc-500 dark:text-[#71717A]'
                }`}
              >
                {active && <span className="absolute top-0 inset-x-4 h-[2px] bg-[#EF4444]" />}
                <Icon className={`h-4 w-4 ${active ? 'text-[#EF4444]' : ''}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            aria-label="More workspace modules"
            className="flex flex-col items-center justify-center gap-0.5 font-mono text-[10px] uppercase tracking-[0.04em] text-zinc-500 dark:text-[#71717A] whitespace-nowrap"
          >
            <Menu className="h-4 w-4" />
            <span>More</span>
          </button>
        </nav>

        <QuickCaptureModal
          open={quickCaptureOpen}
          initialTab={quickCaptureTab}
          currencyCode={currencyCode}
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
          theme={data.theme}
          currencyCode={currencyCode}
          onClose={() => setCommandOpen(false)}
          onNavigate={setActiveView}
          onOpenQuickCapture={handleOpenQuickCapture}
          onChangeCurrency={handleChangeCurrency}
          onToggleTheme={handleToggleTheme}
          onToggleSidebarCollapse={() => setSidebarCollapsed((c) => !c)}
          onOpenDataModal={() => setDataModalOpen(true)}
          onExportBackup={handleExportBackup}
        />

        <WorkspaceDataModal
          open={dataModalOpen}
          data={data}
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
