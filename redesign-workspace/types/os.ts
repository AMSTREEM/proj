export type ThemeMode = 'dark' | 'light';
export type GpaScale = '4.0' | '5.0_ph';
export type CurrencyCode =
  | 'USD'
  | 'NGN'
  | 'GBP'
  | 'EUR'
  | 'CAD'
  | 'GHS'
  | 'KES'
  | 'ZAR'
  | 'INR'
  | 'JPY';

export type WorkspaceView =
  | 'command'
  | 'inbox'
  | 'projects'
  | 'habits'
  | 'health'
  | 'calendar'
  | 'contacts'
  | 'student'
  | 'agency'
  | 'finance'
  | 'vault'
  | 'reset'
  | 'settings';

export type DomainType = 'life' | 'student' | 'agency';
export type TaskStatus = 'todo' | 'doing' | 'done';
export type TaskPriority = 'now' | 'high' | 'normal' | 'quick';

export type ScheduleItemType = 'task' | 'event' | 'appointment' | 'focus';

export interface TaskItem {
  id: string;
  title: string;
  domain: DomainType;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string; // YYYY-MM-DD
  areaId: string;
  projectId?: string;
  courseId?: string;
  clientId?: string;
  isExam: boolean;
  /** Distinguishes tasks, calendar events, appointments, and focus blocks. */
  itemType?: ScheduleItemType;
  /** Optional 24h start time in HH:MM format for timed schedule slots. */
  startTime?: string;
  /** Optional planned duration in minutes (5..720). */
  durationMinutes?: number;
  /** Optional location, agenda, or context notes for scheduled items. */
  notes?: string;
}

export type HabitPolarity = 'good' | 'bad';

export interface HabitItem {
  id: string;
  title: string;
  category: string;
  polarity: HabitPolarity;
  targetDaysPerMonth: number;
  completedDates: string[]; // YYYY-MM-DD[]
  /** Optional weekly schedule (0=Sun..6=Sat); absent means legacy/unconfigured. */
  scheduleDays?: number[];
  /** First day schedule-based tracking is active; prevents backfilling unknown history. */
  trackingStartDate?: string;
  /** Explicitly classified missed sessions; empty dates remain unknown. */
  missedDates?: string[];
}

export type ProjectKind = 'project' | 'goal' | 'milestone';
export type ProjectQuarter = 'Q1' | 'Q2' | 'Q3' | 'Q4' | '2027';
export type ProjectStatus = 'not_started' | 'in_progress' | 'on_hold' | 'completed';

export interface ProjectOrGoal {
  id: string;
  kind: ProjectKind;
  title: string;
  /** Why this goal matters; optional for existing records. */
  purpose?: string;
  /** Observable outcome that defines success; optional for existing records. */
  successCriteria?: string;
  domain: DomainType;
  areaId: string;
  quarter: ProjectQuarter;
  status: ProjectStatus;
  actionSteps: string[];
  /** Stable IDs aligned with actionSteps; optional for legacy records. */
  actionStepIds?: string[];
  /** IDs of action steps explicitly marked complete. */
  completedActionStepIds?: string[];
  dueDate: string;
}

export interface StudentCourse {
  id: string;
  code: string;
  name: string;
  instructor: string;
  schedule: string;
  credits: number;
  gradePoints: number;
  letterGrade: string;
  semester: string;
}

export type ClientStage = 'lead' | 'discovery' | 'proposal' | 'active' | 'completed';

export interface AgencyClient {
  id: string;
  name: string;
  company: string;
  serviceType: string;
  stage: ClientStage;
  monthlyValue: number;
  originalMonthlyValue?: number;
  originalCurrencyCode?: CurrencyCode;
  nextAction: string;
  nextActionDate: string;
}

export type FinanceEntryType = 'account' | 'transaction' | 'subscription';
export type FinanceTxType = 'income' | 'expense' | 'balance';

export interface FinanceEntry {
  id: string;
  entryType: FinanceEntryType;
  title: string;
  amount: number;
  originalAmount?: number;
  originalCurrencyCode?: CurrencyCode;
  txType: FinanceTxType;
  category: string;
  accountName: string;
  date: string;
  cadence?: string;
}

export type VaultKind = 'inbox' | 'note' | 'resource' | 'idea' | 'book' | 'journal' | 'health' | 'contact';
export type VaultStatus = 'to_review' | 'active' | 'archived';

export interface VaultEntry {
  id: string;
  kind: VaultKind;
  title: string;
  body: string;
  topic: string;
  url?: string;
  areaId: string;
  favorite: boolean;
  status: VaultStatus;
  createdDate: string;
  /** Structured relationship details; populated only for contact records. */
  contactEmail?: string;
  contactPhone?: string;
  contactOrganization?: string;
  contactRole?: string;
  contactLastContacted?: string;
  contactFollowUpDate?: string;
  contactTags?: string[];
}

export interface LifeArea {
  id: string;
  name: string;
  domain: DomainType;
  description: string;
  subfolders: string[];
}

export type ReviewHorizon = 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'annual';
export type ReviewStatus = 'in_progress' | 'completed';

export interface ReviewLifeAreaScores {
  personal_dev?: number;
  studies?: number;
  agency?: number;
  finance?: number;
  health?: number;
  relationships?: number;
}

export interface ReviewRecord {
  id: string;
  horizon: ReviewHorizon;
  periodKey: string;
  periodLabel: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  status: ReviewStatus;
  stepDoneIds: string[];
  energyRating?: number; // 1..5
  focusRating?: number; // 1..5
  alignmentRating?: number; // 1..5
  areaScores?: ReviewLifeAreaScores;
  wins: string[];
  lessons: string[];
  obstacles: string[];
  decisions: string[];
  nextPriorities: string[];
  reflectionSummary: string;
  habitNotes?: string;
  projectNotes?: string;
  aiObservation?: string;
  updatedDate: string; // YYYY-MM-DD
}

export type OptionalModuleId = 'academics' | 'agency' | 'finance';

export interface WorkspaceData {
  displayName: string;
  theme: ThemeMode;
  themeVariant?: 'blackout' | 'knightfall' | 'porcelain' | 'graphite' | 'nocturne' | 'rose';
  currencyCode?: CurrencyCode;
  gpaScale: GpaScale;
  studyStreak: number;
  weeklyResetDoneIds: string[];
  enabledModules?: OptionalModuleId[];
  tasks: TaskItem[];
  habits: HabitItem[];
  projects: ProjectOrGoal[];
  courses: StudentCourse[];
  clients: AgencyClient[];
  finance: FinanceEntry[];
  vault: VaultEntry[];
  reviews?: ReviewRecord[];
}

export type SyncStatus = 'idle' | 'hydrating' | 'revalidating' | 'saving' | 'error';

export interface CachedWorkspaceEnvelope {
  version: 1;
  cachedAt: number;
  data: WorkspaceData;
}

export interface SmartCaptureDefaults {
  tab: 'task' | 'inbox' | 'finance' | 'habit' | 'client';
  domain: DomainType;
  areaId: string;
  priority: TaskPriority;
  dueDate: string;
  vaultKind: VaultKind;
  habitCategory: string;
  summaryLabel: string;
}

