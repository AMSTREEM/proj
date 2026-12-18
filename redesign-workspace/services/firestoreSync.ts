import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  enableNetwork,
  limit,
  query,
  startAfter,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { QueryDocumentSnapshot, WriteBatch } from 'firebase/firestore';
import { User } from 'firebase/auth';
import { db } from '../firebase';
import {
  AgencyClient,
  CachedWorkspaceEnvelope,
  FinanceEntry,
  CurrencyCode,
  HabitItem,
  ProjectOrGoal,
  ReviewHorizon,
  ReviewLifeAreaScores,
  ReviewRecord,
  ReviewStatus,
  StudentCourse,
  TaskItem,
  VaultEntry,
  WorkspaceData,
} from '../types/os';
import {
  buildIdempotencyKey,
  clampNumber,
  convertCurrencyAmount,
  createIdempotencyRegistry,
  ensureValidFirestoreId,
  normalizeEnabledModules,
  sanitizeMultilineText,
  sanitizeText,
  SCHEMA_LIMITS,
  validateImportedWorkspace,
} from '../utils/osLogic';

export { buildIdempotencyKey, makeIdempotentDocId } from '../utils/osLogic';

const WORKSPACE_CACHE_PREFIX = 'oryn_workspace_swr_v1';
const LEGACY_STORAGE_KEY = 'kairos_workspace_v1';
const OLD_LEGACY_STORAGE_KEY = 'arcos_2027_workspace_v1';

const writeIdempotency = createIdempotencyRegistry(15_000);

export function clearSyncIdempotencyCache(): void {
  writeIdempotency.clear();
}

function getCacheStorageKeys(uid: string | null): string[] {
  if (uid) {
    return [`${WORKSPACE_CACHE_PREFIX}:user:${uid}`, `${LEGACY_STORAGE_KEY}:user:${uid}`];
  }
  return [`${WORKSPACE_CACHE_PREFIX}:local`, LEGACY_STORAGE_KEY, OLD_LEGACY_STORAGE_KEY];
}

/**
 * Reads the last cached workspace snapshot scoped strictly to the given user UID
 * (or local anonymous workspace when uid is null). Never leaks local anonymous data
 * into a signed-in user session.
 */
export function readCachedWorkspace(uid: string | null): CachedWorkspaceEnvelope | null {
  if (typeof window === 'undefined') return null;
  for (const key of getCacheStorageKeys(uid)) {
    try {
      const raw = window.localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as unknown;
      if (
        parsed &&
        typeof parsed === 'object' &&
        (parsed as CachedWorkspaceEnvelope).version === 1 &&
        'data' in parsed
      ) {
        const envelope = parsed as CachedWorkspaceEnvelope;
        const validated = validateImportedWorkspace(envelope.data);
        if (validated) {
          return {
            version: 1,
            cachedAt: Number.isFinite(envelope.cachedAt) ? envelope.cachedAt : Date.now(),
            data: validated,
          };
        }
      } else {
        const validated = validateImportedWorkspace(parsed);
        if (validated) {
          return { version: 1, cachedAt: Date.now(), data: validated };
        }
      }
    } catch {
      // Ignore malformed cache entries and inspect fallback key
    }
  }
  return null;
}

export function writeCachedWorkspace(uid: string | null, data: WorkspaceData): void {
  if (typeof window === 'undefined') return;
  const primaryKey = getCacheStorageKeys(uid)[0];
  const envelope: CachedWorkspaceEnvelope = {
    version: 1,
    cachedAt: Date.now(),
    data,
  };
  try {
    window.localStorage.setItem(primaryKey, JSON.stringify(envelope));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function formatSyncErrorMessage(
  error: unknown,
  fallback = 'Could not save changes. Restored previous state.',
): string {
  const raw = error instanceof Error ? error.message : String(error ?? '');
  let inner = raw;
  try {
    const parsed = JSON.parse(raw) as Partial<FirestoreErrorInfo>;
    if (typeof parsed.error === 'string') inner = parsed.error;
  } catch {
    // Message is not JSON-wrapped
  }
  const lower = inner.toLowerCase();
  if (lower.includes('permission') || lower.includes('insufficient')) {
    return 'Sync permission denied. Reverted change locally.';
  }
  if (lower.includes('offline') || lower.includes('unavailable') || lower.includes('network')) {
    return 'Connection unavailable. Reverted change locally.';
  }
  if (lower.includes('not-found') || lower.includes('no document to update')) {
    return 'Record changed elsewhere. Reverted change locally.';
  }
  return fallback;
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : 'Unknown Firestore error',
    operationType,
    path,
  };
  // Do not write account identifiers, emails or provider metadata to browser logs.
  const message = JSON.stringify(errInfo);
  const lowerMessage = errInfo.error.toLowerCase();
  if (lowerMessage.includes('client is offline') || lowerMessage.includes('unavailable') || lowerMessage.includes('network')) {
    // Connectivity failures are handled by the cached-workspace fallback in App.tsx.
    // Keep them out of Next.js's red development issue counter; real failures remain visible in-app.
    console.warn('Firestore connection unavailable; using local workspace fallback.');
  } else {
    console.error('Firestore Error:', message);
  }
  throw new Error(message);
}

function buildTaskPayload(uid: string, item: TaskItem, isCreate: boolean) {
  const base: Record<string, unknown> = {
    ownerId: uid,
    title: sanitizeText(item.title, SCHEMA_LIMITS.taskTitleMax) || 'Untitled Task',
    domain: item.domain,
    status: item.status,
    priority: item.priority,
    dueDate: sanitizeText(item.dueDate, 32),
    areaId: sanitizeText(item.areaId, SCHEMA_LIMITS.shortMax) || 'personal_dev',
    isExam: Boolean(item.isExam),
    updatedAt: serverTimestamp(),
  };
  if (item.projectId !== undefined) {
    base.projectId = item.projectId ? sanitizeText(item.projectId, SCHEMA_LIMITS.mediumMax) : '';
  }
  if (item.courseId) base.courseId = sanitizeText(item.courseId, SCHEMA_LIMITS.mediumMax);
  if (item.clientId) base.clientId = sanitizeText(item.clientId, SCHEMA_LIMITS.mediumMax);
  if (isCreate) base.createdAt = serverTimestamp();
  return base;
}

function buildHabitPayload(uid: string, item: HabitItem, isCreate: boolean) {
  const base: Record<string, unknown> = {
    ownerId: uid,
    title: sanitizeText(item.title, SCHEMA_LIMITS.habitTitleMax) || 'Daily Habit',
    category: sanitizeText(item.category, 48) || 'Productivity',
    polarity: item.polarity,
    targetDaysPerMonth: clampNumber(item.targetDaysPerMonth, 1, 31),
    completedDates: item.completedDates.slice(-SCHEMA_LIMITS.completedDatesMax),
    updatedAt: serverTimestamp(),
  };
  if (Array.isArray(item.scheduleDays)) {
    base.scheduleDays = Array.from(
      new Set(
        item.scheduleDays
          .map((d) => Math.trunc(d))
          .filter((d) => Number.isFinite(d) && d >= 0 && d <= 6),
      ),
    ).slice(0, 7);
  }
  if (item.trackingStartDate) {
    base.trackingStartDate = sanitizeText(item.trackingStartDate, 32);
  }
  if (Array.isArray(item.missedDates)) {
    base.missedDates = item.missedDates.slice(-SCHEMA_LIMITS.completedDatesMax);
  }
  if (isCreate) base.createdAt = serverTimestamp();
  return base;
}

function buildProjectPayload(uid: string, item: ProjectOrGoal, isCreate: boolean) {
  const actionSteps = item.actionSteps
    .slice(0, SCHEMA_LIMITS.actionStepsMax)
    .map((s) => sanitizeText(s, 150))
    .filter(Boolean);
  const base: Record<string, unknown> = {
    ownerId: uid,
    kind: item.kind,
    title: sanitizeText(item.title, SCHEMA_LIMITS.titleMax) || 'Untitled Project',
    domain: item.domain,
    areaId: sanitizeText(item.areaId, SCHEMA_LIMITS.shortMax) || 'personal_dev',
    quarter: item.quarter,
    status: item.status,
    actionSteps,
    dueDate: sanitizeText(item.dueDate, 32),
    updatedAt: serverTimestamp(),
  };
  if (item.purpose) base.purpose = sanitizeMultilineText(item.purpose, 500);
  if (item.successCriteria) base.successCriteria = sanitizeMultilineText(item.successCriteria, 500);
  if (Array.isArray(item.actionStepIds)) {
    base.actionStepIds = item.actionStepIds
      .slice(0, SCHEMA_LIMITS.actionStepsMax)
      .map((s) => sanitizeText(s, 128))
      .filter(Boolean);
  }
  if (Array.isArray(item.completedActionStepIds)) {
    base.completedActionStepIds = item.completedActionStepIds
      .slice(0, SCHEMA_LIMITS.actionStepsMax)
      .map((s) => sanitizeText(s, 128))
      .filter(Boolean);
  }
  if (isCreate) base.createdAt = serverTimestamp();
  return base;
}

function buildCoursePayload(uid: string, item: StudentCourse, isCreate: boolean) {
  const base: Record<string, unknown> = {
    ownerId: uid,
    code: sanitizeText(item.code, 32) || 'CRS 101',
    name: sanitizeText(item.name, 160) || 'Untitled Course',
    instructor: sanitizeText(item.instructor, 120),
    schedule: sanitizeText(item.schedule, 120),
    credits: clampNumber(item.credits, 0.5, 15),
    gradePoints: clampNumber(item.gradePoints, 0, 5),
    letterGrade: sanitizeText(item.letterGrade, 12) || 'A',
    semester: sanitizeText(item.semester, 48) || `Spring ${new Date().getFullYear()}`,
    updatedAt: serverTimestamp(),
  };
  if (isCreate) base.createdAt = serverTimestamp();
  return base;
}

function buildClientPayload(uid: string, item: AgencyClient, isCreate: boolean) {
  const base: Record<string, unknown> = {
    ownerId: uid,
    name: sanitizeText(item.name, 140) || 'Client Contact',
    company: sanitizeText(item.company, 140) || 'Company',
    serviceType: sanitizeText(item.serviceType, 100) || 'Retainer',
    stage: item.stage,
    monthlyValue: clampNumber(item.monthlyValue, 0, 1000000000),
    ...(item.originalMonthlyValue !== undefined ? { originalMonthlyValue: clampNumber(item.originalMonthlyValue, 0, 1000000000) } : {}),
    ...(item.originalCurrencyCode ? { originalCurrencyCode: item.originalCurrencyCode } : {}),
    nextAction: sanitizeText(item.nextAction, 200),
    nextActionDate: sanitizeText(item.nextActionDate, 32),
    updatedAt: serverTimestamp(),
  };
  if (isCreate) base.createdAt = serverTimestamp();
  return base;
}

function buildFinancePayload(uid: string, item: FinanceEntry, isCreate: boolean) {
  const base: Record<string, unknown> = {
    ownerId: uid,
    entryType: item.entryType,
    title: sanitizeText(item.title, 160) || 'Entry',
    amount: clampNumber(item.amount, -1000000000, 1000000000),
    ...(item.originalAmount !== undefined ? { originalAmount: clampNumber(item.originalAmount, -1000000000, 1000000000) } : {}),
    ...(item.originalCurrencyCode ? { originalCurrencyCode: item.originalCurrencyCode } : {}),
    txType: item.txType,
    category: sanitizeText(item.category, 64) || 'General',
    accountName: sanitizeText(item.accountName, 64) || 'Main',
    date: sanitizeText(item.date, 32),
    updatedAt: serverTimestamp(),
  };
  if (item.cadence) base.cadence = sanitizeText(item.cadence, 32);
  if (isCreate) base.createdAt = serverTimestamp();
  return base;
}

function buildVaultPayload(uid: string, item: VaultEntry, isCreate: boolean) {
  const base: Record<string, unknown> = {
    ownerId: uid,
    kind: item.kind,
    title: sanitizeText(item.title, SCHEMA_LIMITS.titleMax) || 'Untitled Note',
    body: sanitizeMultilineText(item.body, SCHEMA_LIMITS.bodyMax),
    topic: sanitizeText(item.topic, 64),
    areaId: sanitizeText(item.areaId, 64) || 'knowledge',
    favorite: Boolean(item.favorite),
    status: item.status,
    updatedAt: serverTimestamp(),
  };
  if (item.url) base.url = sanitizeText(item.url, SCHEMA_LIMITS.urlMax);
  if (item.contactEmail) base.contactEmail = sanitizeText(item.contactEmail, 200);
  if (item.contactPhone) base.contactPhone = sanitizeText(item.contactPhone, 64);
  if (item.contactOrganization) base.contactOrganization = sanitizeText(item.contactOrganization, 140);
  if (item.contactRole) base.contactRole = sanitizeText(item.contactRole, 120);
  if (item.contactLastContacted) base.contactLastContacted = sanitizeText(item.contactLastContacted, 32);
  if (item.contactFollowUpDate) base.contactFollowUpDate = sanitizeText(item.contactFollowUpDate, 32);
  if (Array.isArray(item.contactTags) && item.contactTags.length > 0) {
    base.contactTags = item.contactTags
      .slice(0, 15)
      .map((t) => sanitizeText(t, 48))
      .filter(Boolean);
  }
  if (isCreate) base.createdAt = serverTimestamp();
  return base;
}

const VALID_REVIEW_HORIZONS: ReviewHorizon[] = ['daily', 'weekly', 'monthly', 'quarterly', 'annual'];
const VALID_AREA_SCORE_KEYS: Array<keyof ReviewLifeAreaScores> = [
  'personal_dev',
  'studies',
  'agency',
  'finance',
  'health',
  'relationships',
];

function sanitizeReviewStringList(items: string[] | undefined, maxItems: number, maxLen: number): string[] {
  if (!Array.isArray(items)) return [];
  return items
    .slice(0, maxItems)
    .map((entry) => sanitizeText(String(entry ?? ''), maxLen))
    .filter(Boolean);
}

function sanitizeReviewAreaScores(scores?: ReviewLifeAreaScores): ReviewLifeAreaScores | undefined {
  if (!scores || typeof scores !== 'object') return undefined;
  const cleaned: ReviewLifeAreaScores = {};
  let hasAny = false;
  for (const key of VALID_AREA_SCORE_KEYS) {
    const val = scores[key];
    if (typeof val === 'number' && Number.isFinite(val)) {
      cleaned[key] = clampNumber(Math.round(val), 1, 10);
      hasAny = true;
    }
  }
  return hasAny ? cleaned : undefined;
}

function buildReviewPayload(uid: string, item: ReviewRecord, isCreate: boolean) {
  const horizon: ReviewHorizon = VALID_REVIEW_HORIZONS.includes(item.horizon)
    ? item.horizon
    : 'weekly';
  const status: ReviewStatus = item.status === 'completed' ? 'completed' : 'in_progress';
  const base: Record<string, unknown> = {
    ownerId: uid,
    horizon,
    periodKey: sanitizeText(item.periodKey, 32) || 'W_unknown',
    periodLabel: sanitizeText(item.periodLabel, 120) || 'Review',
    startDate: sanitizeText(item.startDate, 32),
    endDate: sanitizeText(item.endDate, 32),
    status,
    stepDoneIds: sanitizeReviewStringList(item.stepDoneIds, 20, 64),
    wins: sanitizeReviewStringList(item.wins, 15, 240),
    lessons: sanitizeReviewStringList(item.lessons, 15, 240),
    obstacles: sanitizeReviewStringList(item.obstacles, 15, 240),
    decisions: sanitizeReviewStringList(item.decisions, 15, 240),
    nextPriorities: sanitizeReviewStringList(item.nextPriorities, 15, 240),
    reflectionSummary: sanitizeMultilineText(item.reflectionSummary ?? '', 2000),
    updatedDate: sanitizeText(item.updatedDate ?? '', 32),
    updatedAt: serverTimestamp(),
  };

  if (typeof item.energyRating === 'number' && Number.isFinite(item.energyRating)) {
    base.energyRating = clampNumber(Math.round(item.energyRating), 1, 5);
  }
  if (typeof item.focusRating === 'number' && Number.isFinite(item.focusRating)) {
    base.focusRating = clampNumber(Math.round(item.focusRating), 1, 5);
  }
  if (typeof item.alignmentRating === 'number' && Number.isFinite(item.alignmentRating)) {
    base.alignmentRating = clampNumber(Math.round(item.alignmentRating), 1, 5);
  }
  const cleanAreaScores = sanitizeReviewAreaScores(item.areaScores);
  if (cleanAreaScores) {
    base.areaScores = cleanAreaScores;
  }
  if (item.habitNotes !== undefined) {
    base.habitNotes = sanitizeMultilineText(item.habitNotes, 800);
  }
  if (item.projectNotes !== undefined) {
    base.projectNotes = sanitizeMultilineText(item.projectNotes, 800);
  }
  if (item.aiObservation !== undefined) {
    base.aiObservation = sanitizeMultilineText(item.aiObservation, 2000);
  }
  if (isCreate) base.createdAt = serverTimestamp();
  return base;
}

export async function loadOrInitializeUserWorkspace(
  user: User,
  localFallback: WorkspaceData,
): Promise<WorkspaceData> {
  const uid = user.uid;
  const userDocPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  let profileExists = false;
  let profileData: Record<string, unknown> | undefined;

  try {
    // Re-enable Firestore networking in preview environments where the SDK
    // may have been left in an offline state before the workspace is loaded.
    await enableNetwork(db);
    const snap = await getDoc(userRef);
    profileExists = snap.exists();
    profileData = snap.data();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userDocPath);
  }

  const profileCurrency = (profileData?.currencyCode as CurrencyCode) ?? localFallback.currencyCode ?? 'USD';

  if (!profileExists) {
    try {
      await setDoc(userRef, {
        ownerId: uid,
        email: sanitizeText(user.email || '', 200),
        displayName: sanitizeText(user.displayName || localFallback.displayName, 120) || 'Founder',
        theme: localFallback.theme,
        ...(localFallback.themeVariant ? { themeVariant: localFallback.themeVariant } : {}),
        currencyCode: localFallback.currencyCode || 'USD',
        gpaScale: localFallback.gpaScale,
        studyStreak: clampNumber(localFallback.studyStreak, 0, 5000),
        weeklyResetDoneIds: localFallback.weeklyResetDoneIds.slice(0, SCHEMA_LIMITS.weeklyResetMax),
        enabledModules: normalizeEnabledModules(localFallback.enabledModules),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, userDocPath);
    }

    // Seed initial workspace records once for brand-new account
    try {
      const batch = writeBatch(db);
      for (const item of localFallback.tasks.slice(0, 20)) {
        batch.set(doc(db, 'users', uid, 'tasks', item.id), buildTaskPayload(uid, item, true));
      }
      for (const item of localFallback.habits.slice(0, 15)) {
        batch.set(doc(db, 'users', uid, 'habits', item.id), buildHabitPayload(uid, item, true));
      }
      for (const item of localFallback.projects.slice(0, 15)) {
        batch.set(doc(db, 'users', uid, 'projects', item.id), buildProjectPayload(uid, item, true));
      }
      for (const item of localFallback.courses.slice(0, 10)) {
        batch.set(doc(db, 'users', uid, 'courses', item.id), buildCoursePayload(uid, item, true));
      }
      for (const item of localFallback.clients.slice(0, 10)) {
        batch.set(doc(db, 'users', uid, 'clients', item.id), buildClientPayload(uid, item, true));
      }
      for (const item of localFallback.finance.slice(0, 20)) {
        batch.set(doc(db, 'users', uid, 'finance', item.id), buildFinancePayload(uid, item, true));
      }
      for (const item of localFallback.vault.slice(0, 20)) {
        batch.set(doc(db, 'users', uid, 'vault', item.id), buildVaultPayload(uid, item, true));
      }
      for (const item of (localFallback.reviews ?? []).slice(0, 20)) {
        const safeId = ensureValidFirestoreId('rev', item.id, `${item.horizon}|${item.periodKey}`);
        batch.set(doc(db, 'users', uid, 'reviews', safeId), buildReviewPayload(uid, item, true));
      }
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${uid}/seed`);
    }

    return {
      ...localFallback,
      displayName: sanitizeText(user.displayName || localFallback.displayName, 120) || localFallback.displayName,
    };
  }

  async function readSub<T>(subName: string, mapper: (id: string, d: Record<string, unknown>) => T): Promise<T[]> {
    const path = `users/${uid}/${subName}`;
    try {
      const records: T[] = [];
      let cursor: QueryDocumentSnapshot | undefined;
      while (true) {
        const baseQuery = query(collection(db, 'users', uid, subName), where('ownerId', '==', uid), limit(100));
        const pageQuery = cursor ? query(baseQuery, startAfter(cursor)) : baseQuery;
        const snap = await getDocs(pageQuery);
        records.push(...snap.docs.map((d) => mapper(d.id, d.data() as Record<string, unknown>)));
        if (snap.docs.length < 100) break;
        cursor = snap.docs[snap.docs.length - 1];
      }
      return records;
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  }

  const [tasks, habits, projects, courses, clients, finance, vault, reviews] = await Promise.all([
    readSub<TaskItem>('tasks', (id, d) => ({
      id,
      title: String(d.title ?? ''),
      domain: (d.domain as TaskItem['domain']) ?? 'life',
      status: (d.status as TaskItem['status']) ?? 'todo',
      priority: (d.priority as TaskItem['priority']) ?? 'normal',
      dueDate: String(d.dueDate ?? ''),
      areaId: String(d.areaId ?? 'personal_dev'),
      projectId: d.projectId ? String(d.projectId) : undefined,
      courseId: d.courseId ? String(d.courseId) : undefined,
      clientId: d.clientId ? String(d.clientId) : undefined,
      isExam: Boolean(d.isExam),
    })),
    readSub<HabitItem>('habits', (id, d) => ({
      id,
      title: String(d.title ?? ''),
      category: String(d.category ?? 'Productivity'),
      polarity: (d.polarity as HabitItem['polarity']) ?? 'good',
      targetDaysPerMonth: Number(d.targetDaysPerMonth ?? 25),
      completedDates: Array.isArray(d.completedDates) ? (d.completedDates as string[]) : [],
      ...(Array.isArray(d.scheduleDays) ? { scheduleDays: d.scheduleDays.map(Number) } : {}),
      ...(d.trackingStartDate ? { trackingStartDate: String(d.trackingStartDate) } : {}),
      ...(Array.isArray(d.missedDates) ? { missedDates: d.missedDates as string[] } : {}),
    })),
    readSub<ProjectOrGoal>('projects', (id, d) => ({
      id,
      kind: (d.kind as ProjectOrGoal['kind']) ?? 'project',
      title: String(d.title ?? ''),
      ...(d.purpose ? { purpose: String(d.purpose) } : {}),
      ...(d.successCriteria ? { successCriteria: String(d.successCriteria) } : {}),
      domain: (d.domain as ProjectOrGoal['domain']) ?? 'life',
      areaId: String(d.areaId ?? 'personal_dev'),
      quarter: (d.quarter as ProjectOrGoal['quarter']) ?? '2027',
      status: (d.status as ProjectOrGoal['status']) ?? 'in_progress',
      actionSteps: Array.isArray(d.actionSteps) ? (d.actionSteps as string[]) : [],
      ...(Array.isArray(d.actionStepIds) ? { actionStepIds: d.actionStepIds as string[] } : {}),
      ...(Array.isArray(d.completedActionStepIds) ? { completedActionStepIds: d.completedActionStepIds as string[] } : {}),
      dueDate: String(d.dueDate ?? ''),
    })),
    readSub<StudentCourse>('courses', (id, d) => ({
      id,
      code: String(d.code ?? ''),
      name: String(d.name ?? ''),
      instructor: String(d.instructor ?? ''),
      schedule: String(d.schedule ?? ''),
      credits: Number(d.credits ?? 3),
      gradePoints: Number(d.gradePoints ?? 4.0),
      letterGrade: String(d.letterGrade ?? 'A'),
      semester: String(d.semester ?? `Spring ${new Date().getFullYear()}`),
    })),
    readSub<AgencyClient>('clients', (id, d) => ({
      id,
      name: String(d.name ?? ''),
      company: String(d.company ?? ''),
      serviceType: String(d.serviceType ?? ''),
      stage: (d.stage as AgencyClient['stage']) ?? 'lead',
      monthlyValue: Number(d.monthlyValue ?? 0),
      originalMonthlyValue: typeof d.originalMonthlyValue === 'number' ? d.originalMonthlyValue : undefined,
      originalCurrencyCode: d.originalCurrencyCode as CurrencyCode | undefined,
      ...(typeof d.originalMonthlyValue === 'number' && d.originalCurrencyCode
        ? { monthlyValue: convertCurrencyAmount(d.originalMonthlyValue, d.originalCurrencyCode as CurrencyCode, profileCurrency) }
        : {}),
      nextAction: String(d.nextAction ?? ''),
      nextActionDate: String(d.nextActionDate ?? ''),
    })),
    readSub<FinanceEntry>('finance', (id, d) => ({
      id,
      entryType: (d.entryType as FinanceEntry['entryType']) ?? 'transaction',
      title: String(d.title ?? ''),
      amount: Number(d.amount ?? 0),
      originalAmount: typeof d.originalAmount === 'number' ? d.originalAmount : undefined,
      originalCurrencyCode: d.originalCurrencyCode as CurrencyCode | undefined,
      ...(typeof d.originalAmount === 'number' && d.originalCurrencyCode
        ? { amount: convertCurrencyAmount(d.originalAmount, d.originalCurrencyCode as CurrencyCode, profileCurrency) }
        : {}),
      txType: (d.txType as FinanceEntry['txType']) ?? 'expense',
      category: String(d.category ?? 'General'),
      accountName: String(d.accountName ?? 'Main'),
      date: String(d.date ?? ''),
      cadence: d.cadence ? String(d.cadence) : undefined,
    })),
    readSub<VaultEntry>('vault', (id, d) => ({
      id,
      kind: (d.kind as VaultEntry['kind']) ?? 'note',
      title: String(d.title ?? ''),
      body: String(d.body ?? ''),
      topic: String(d.topic ?? ''),
      url: d.url ? String(d.url) : undefined,
      areaId: String(d.areaId ?? 'knowledge'),
      favorite: Boolean(d.favorite),
      status: (d.status as VaultEntry['status']) ?? 'active',
      createdDate: '',
      ...(d.contactEmail ? { contactEmail: String(d.contactEmail) } : {}),
      ...(d.contactPhone ? { contactPhone: String(d.contactPhone) } : {}),
      ...(d.contactOrganization ? { contactOrganization: String(d.contactOrganization) } : {}),
      ...(d.contactRole ? { contactRole: String(d.contactRole) } : {}),
      ...(d.contactLastContacted ? { contactLastContacted: String(d.contactLastContacted) } : {}),
      ...(d.contactFollowUpDate ? { contactFollowUpDate: String(d.contactFollowUpDate) } : {}),
      ...(Array.isArray(d.contactTags) ? { contactTags: d.contactTags as string[] } : {}),
    })),
    readSub<ReviewRecord>('reviews', (id, d) => ({
      id,
      horizon: VALID_REVIEW_HORIZONS.includes(d.horizon as ReviewHorizon)
        ? (d.horizon as ReviewHorizon)
        : 'weekly',
      periodKey: String(d.periodKey ?? ''),
      periodLabel: String(d.periodLabel ?? ''),
      startDate: String(d.startDate ?? ''),
      endDate: String(d.endDate ?? ''),
      status: d.status === 'completed' ? 'completed' : 'in_progress',
      stepDoneIds: Array.isArray(d.stepDoneIds) ? (d.stepDoneIds as string[]) : [],
      ...(typeof d.energyRating === 'number' ? { energyRating: d.energyRating } : {}),
      ...(typeof d.focusRating === 'number' ? { focusRating: d.focusRating } : {}),
      ...(typeof d.alignmentRating === 'number' ? { alignmentRating: d.alignmentRating } : {}),
      ...(d.areaScores && typeof d.areaScores === 'object'
        ? { areaScores: d.areaScores as ReviewLifeAreaScores }
        : {}),
      wins: Array.isArray(d.wins) ? (d.wins as string[]) : [],
      lessons: Array.isArray(d.lessons) ? (d.lessons as string[]) : [],
      obstacles: Array.isArray(d.obstacles) ? (d.obstacles as string[]) : [],
      decisions: Array.isArray(d.decisions) ? (d.decisions as string[]) : [],
      nextPriorities: Array.isArray(d.nextPriorities) ? (d.nextPriorities as string[]) : [],
      reflectionSummary: String(d.reflectionSummary ?? ''),
      ...(typeof d.habitNotes === 'string' ? { habitNotes: d.habitNotes } : {}),
      ...(typeof d.projectNotes === 'string' ? { projectNotes: d.projectNotes } : {}),
      ...(typeof d.aiObservation === 'string' ? { aiObservation: d.aiObservation } : {}),
      updatedDate: String(d.updatedDate ?? ''),
    })),
  ]);

  return {
    displayName: String(profileData?.displayName ?? user.displayName ?? localFallback.displayName),
    theme: (profileData?.theme as WorkspaceData['theme']) ?? localFallback.theme,
    ...(profileData?.themeVariant ? { themeVariant: profileData.themeVariant as WorkspaceData['themeVariant'] } : {}),
    currencyCode: (profileData?.currencyCode as WorkspaceData['currencyCode']) ?? localFallback.currencyCode ?? 'USD',
    gpaScale: (profileData?.gpaScale as WorkspaceData['gpaScale']) ?? localFallback.gpaScale,
    studyStreak: Number(profileData?.studyStreak ?? localFallback.studyStreak),
    weeklyResetDoneIds: Array.isArray(profileData?.weeklyResetDoneIds)
      ? (profileData?.weeklyResetDoneIds as string[])
      : [],
    enabledModules: normalizeEnabledModules(profileData?.enabledModules ?? localFallback.enabledModules),
    tasks,
    habits,
    projects,
    courses,
    clients,
    finance,
    vault,
    reviews,
  };
}

export async function syncProfilePatch(
  uid: string,
  patch: Partial<
    Pick<
      WorkspaceData,
      'displayName' | 'theme' | 'themeVariant' | 'currencyCode' | 'gpaScale' | 'studyStreak' | 'weeklyResetDoneIds' | 'enabledModules'
    >
  >,
  idempotencyKey?: string,
): Promise<void> {
  const path = `users/${uid}`;
  const key = idempotencyKey ?? buildIdempotencyKey([uid, 'profilePatch', patch]);
  return writeIdempotency.run(
    key,
    async () => {
      try {
        const cleanPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
        if (patch.displayName !== undefined) cleanPatch.displayName = sanitizeText(patch.displayName, 120);
        if (patch.theme !== undefined) cleanPatch.theme = patch.theme;
        if (patch.themeVariant !== undefined) cleanPatch.themeVariant = patch.themeVariant;
        if (patch.currencyCode !== undefined) cleanPatch.currencyCode = sanitizeText(patch.currencyCode, 8);
        if (patch.gpaScale !== undefined) cleanPatch.gpaScale = patch.gpaScale;
        if (patch.studyStreak !== undefined) cleanPatch.studyStreak = clampNumber(patch.studyStreak, 0, 5000);
        if (patch.weeklyResetDoneIds !== undefined) {
          cleanPatch.weeklyResetDoneIds = patch.weeklyResetDoneIds.slice(0, SCHEMA_LIMITS.weeklyResetMax);
        }
        if (patch.enabledModules !== undefined) {
          cleanPatch.enabledModules = normalizeEnabledModules(patch.enabledModules);
        }
        await updateDoc(doc(db, 'users', uid), cleanPatch);
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    { resourceKey: `${path}:profile:${Object.keys(patch).sort().join(',')}` },
  );
}

export async function syncCurrencyChangeRemote(
  uid: string,
  currencyCode: string,
  finance: FinanceEntry[],
  clients: AgencyClient[],
  idempotencyKey?: string,
): Promise<void> {
  const path = `users/${uid}`;
  const key =
    idempotencyKey ??
    buildIdempotencyKey([
      uid,
      'currencyChange',
      currencyCode,
      finance.length,
      clients.length,
    ]);
  return writeIdempotency.run(
    key,
    async () => {
      try {
        // Keep every write batch below Firestore's 500-operation limit.
        const operations: Array<(batch: WriteBatch) => void> = [];
        for (const entry of finance) {
          const safeId = ensureValidFirestoreId('fin', entry.id, `${entry.title}|${entry.date}`);
          operations.push((batch) =>
            batch.update(doc(db, 'users', uid, 'finance', safeId), {
              amount: clampNumber(entry.amount, -1000000000, 1000000000),
              originalAmount: clampNumber(entry.originalAmount ?? entry.amount, -1000000000, 1000000000),
              originalCurrencyCode: entry.originalCurrencyCode ?? (currencyCode as CurrencyCode),
              updatedAt: serverTimestamp(),
            }),
          );
        }
        for (const client of clients) {
          const safeId = ensureValidFirestoreId('client', client.id, `${client.company}|${client.name}`);
          operations.push((batch) =>
            batch.update(doc(db, 'users', uid, 'clients', safeId), {
              monthlyValue: clampNumber(client.monthlyValue, 0, 1000000000),
              originalMonthlyValue: clampNumber(
                client.originalMonthlyValue ?? client.monthlyValue,
                0,
                1000000000,
              ),
              originalCurrencyCode: client.originalCurrencyCode ?? (currencyCode as CurrencyCode),
              updatedAt: serverTimestamp(),
            }),
          );
        }
        for (let index = 0; index < operations.length; index += 400) {
          const batch = writeBatch(db);
          operations.slice(index, index + 400).forEach((operation) => operation(batch));
          await batch.commit();
        }

        // Publish the new workspace currency only after all record conversions succeed.
        const profileBatch = writeBatch(db);
        profileBatch.update(doc(db, 'users', uid), {
          currencyCode: sanitizeText(currencyCode, 8),
          updatedAt: serverTimestamp(),
        });
        await profileBatch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, path);
      }
    },
    { resourceKey: `${path}:currency` },
  );
}

export async function upsertTaskRemote(
  uid: string,
  item: TaskItem,
  isCreate: boolean,
  idempotencyKey?: string,
): Promise<void> {
  const safeId = ensureValidFirestoreId('task', item.id, `${item.title}|${item.dueDate}`);
  const path = `users/${uid}/tasks/${safeId}`;
  const key = idempotencyKey ?? buildIdempotencyKey([uid, isCreate ? 'create' : 'update', path, item]);
  return writeIdempotency.run(
    key,
    async () => {
      try {
        if (isCreate) {
          await setDoc(doc(db, 'users', uid, 'tasks', safeId), buildTaskPayload(uid, item, true));
        } else {
          const payload = buildTaskPayload(uid, item, false);
          delete payload.ownerId;
          await updateDoc(doc(db, 'users', uid, 'tasks', safeId), payload);
        }
      } catch (error) {
        handleFirestoreError(error, isCreate ? OperationType.CREATE : OperationType.UPDATE, path);
      }
    },
    { resourceKey: path },
  );
}

export async function updateTaskStatusRemote(
  uid: string,
  taskId: string,
  status: TaskItem['status'],
  idempotencyKey?: string,
): Promise<void> {
  const safeId = ensureValidFirestoreId('task', taskId, status);
  const path = `users/${uid}/tasks/${safeId}`;
  const key = idempotencyKey ?? buildIdempotencyKey([uid, 'taskStatus', path, status]);
  return writeIdempotency.run(
    key,
    async () => {
      try {
        await updateDoc(doc(db, 'users', uid, 'tasks', safeId), {
          status,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    { resourceKey: path },
  );
}

export async function deleteSubDocRemote(
  uid: string,
  subCollection: string,
  docId: string,
  idempotencyKey?: string,
): Promise<void> {
  const safeId = ensureValidFirestoreId(subCollection, docId, subCollection);
  const path = `users/${uid}/${subCollection}/${safeId}`;
  const key = idempotencyKey ?? buildIdempotencyKey([uid, 'delete', path]);
  return writeIdempotency.run(
    key,
    async () => {
      try {
        await deleteDoc(doc(db, 'users', uid, subCollection, safeId));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    { resourceKey: path },
  );
}

export async function upsertHabitRemote(
  uid: string,
  item: HabitItem,
  isCreate: boolean,
  idempotencyKey?: string,
): Promise<void> {
  const safeId = ensureValidFirestoreId('habit', item.id, item.title);
  const path = `users/${uid}/habits/${safeId}`;
  const key = idempotencyKey ?? buildIdempotencyKey([uid, isCreate ? 'create' : 'update', path, item]);
  return writeIdempotency.run(
    key,
    async () => {
      try {
        if (isCreate) {
          await setDoc(doc(db, 'users', uid, 'habits', safeId), buildHabitPayload(uid, item, true));
        } else {
          const payload = buildHabitPayload(uid, item, false);
          delete payload.ownerId;
          await updateDoc(doc(db, 'users', uid, 'habits', safeId), payload);
        }
      } catch (error) {
        handleFirestoreError(error, isCreate ? OperationType.CREATE : OperationType.UPDATE, path);
      }
    },
    { resourceKey: path },
  );
}

export async function upsertProjectRemote(
  uid: string,
  item: ProjectOrGoal,
  isCreate: boolean,
  idempotencyKey?: string,
): Promise<void> {
  const safeId = ensureValidFirestoreId('proj', item.id, `${item.title}|${item.quarter}`);
  const path = `users/${uid}/projects/${safeId}`;
  const key = idempotencyKey ?? buildIdempotencyKey([uid, isCreate ? 'create' : 'update', path, item]);
  return writeIdempotency.run(
    key,
    async () => {
      try {
        if (isCreate) {
          await setDoc(doc(db, 'users', uid, 'projects', safeId), buildProjectPayload(uid, item, true));
        } else {
          const payload = buildProjectPayload(uid, item, false);
          delete payload.ownerId;
          await updateDoc(doc(db, 'users', uid, 'projects', safeId), payload);
        }
      } catch (error) {
        handleFirestoreError(error, isCreate ? OperationType.CREATE : OperationType.UPDATE, path);
      }
    },
    { resourceKey: path },
  );
}

export async function upsertCourseRemote(
  uid: string,
  item: StudentCourse,
  isCreate: boolean,
  idempotencyKey?: string,
): Promise<void> {
  const safeId = ensureValidFirestoreId('course', item.id, `${item.code}|${item.semester}`);
  const path = `users/${uid}/courses/${safeId}`;
  const key = idempotencyKey ?? buildIdempotencyKey([uid, isCreate ? 'create' : 'update', path, item]);
  return writeIdempotency.run(
    key,
    async () => {
      try {
        if (isCreate) {
          await setDoc(doc(db, 'users', uid, 'courses', safeId), buildCoursePayload(uid, item, true));
        } else {
          const payload = buildCoursePayload(uid, item, false);
          delete payload.ownerId;
          await updateDoc(doc(db, 'users', uid, 'courses', safeId), payload);
        }
      } catch (error) {
        handleFirestoreError(error, isCreate ? OperationType.CREATE : OperationType.UPDATE, path);
      }
    },
    { resourceKey: path },
  );
}

export async function upsertClientRemote(
  uid: string,
  item: AgencyClient,
  isCreate: boolean,
  idempotencyKey?: string,
): Promise<void> {
  const safeId = ensureValidFirestoreId('client', item.id, `${item.company}|${item.name}`);
  const path = `users/${uid}/clients/${safeId}`;
  const key = idempotencyKey ?? buildIdempotencyKey([uid, isCreate ? 'create' : 'update', path, item]);
  return writeIdempotency.run(
    key,
    async () => {
      try {
        if (isCreate) {
          await setDoc(doc(db, 'users', uid, 'clients', safeId), buildClientPayload(uid, item, true));
        } else {
          const payload = buildClientPayload(uid, item, false);
          delete payload.ownerId;
          await updateDoc(doc(db, 'users', uid, 'clients', safeId), payload);
        }
      } catch (error) {
        handleFirestoreError(error, isCreate ? OperationType.CREATE : OperationType.UPDATE, path);
      }
    },
    { resourceKey: path },
  );
}

export async function upsertFinanceRemote(
  uid: string,
  item: FinanceEntry,
  isCreate: boolean,
  idempotencyKey?: string,
): Promise<void> {
  const safeId = ensureValidFirestoreId('fin', item.id, `${item.title}|${item.date}`);
  const path = `users/${uid}/finance/${safeId}`;
  const key = idempotencyKey ?? buildIdempotencyKey([uid, isCreate ? 'create' : 'update', path, item]);
  return writeIdempotency.run(
    key,
    async () => {
      try {
        if (isCreate) {
          await setDoc(doc(db, 'users', uid, 'finance', safeId), buildFinancePayload(uid, item, true));
        } else {
          const payload = buildFinancePayload(uid, item, false);
          delete payload.ownerId;
          await updateDoc(doc(db, 'users', uid, 'finance', safeId), payload);
        }
      } catch (error) {
        handleFirestoreError(error, isCreate ? OperationType.CREATE : OperationType.UPDATE, path);
      }
    },
    { resourceKey: path },
  );
}

export async function upsertVaultRemote(
  uid: string,
  item: VaultEntry,
  isCreate: boolean,
  idempotencyKey?: string,
): Promise<void> {
  const safeId = ensureValidFirestoreId('vault', item.id, `${item.title}|${item.kind}`);
  const path = `users/${uid}/vault/${safeId}`;
  const key = idempotencyKey ?? buildIdempotencyKey([uid, isCreate ? 'create' : 'update', path, item]);
  return writeIdempotency.run(
    key,
    async () => {
      try {
        if (isCreate) {
          await setDoc(doc(db, 'users', uid, 'vault', safeId), buildVaultPayload(uid, item, true));
        } else {
          const payload = buildVaultPayload(uid, item, false);
          delete payload.ownerId;
          await updateDoc(doc(db, 'users', uid, 'vault', safeId), payload);
        }
      } catch (error) {
        handleFirestoreError(error, isCreate ? OperationType.CREATE : OperationType.UPDATE, path);
      }
    },
    { resourceKey: path },
  );
}

export async function upsertReviewRemote(
  uid: string,
  item: ReviewRecord,
  isCreate: boolean,
  idempotencyKey?: string,
): Promise<void> {
  const safeId = ensureValidFirestoreId('rev', item.id, `${item.horizon}|${item.periodKey}`);
  const path = `users/${uid}/reviews/${safeId}`;
  const key = idempotencyKey ?? buildIdempotencyKey([uid, isCreate ? 'create' : 'update', path, item]);
  return writeIdempotency.run(
    key,
    async () => {
      try {
        if (isCreate) {
          await setDoc(doc(db, 'users', uid, 'reviews', safeId), buildReviewPayload(uid, item, true));
        } else {
          const payload = buildReviewPayload(uid, item, false);
          delete payload.ownerId;
          try {
            await updateDoc(doc(db, 'users', uid, 'reviews', safeId), payload);
          } catch (updateErr) {
            const msg = updateErr instanceof Error ? updateErr.message.toLowerCase() : '';
            if (msg.includes('not-found') || msg.includes('no document to update')) {
              await setDoc(doc(db, 'users', uid, 'reviews', safeId), buildReviewPayload(uid, item, true));
            } else {
              throw updateErr;
            }
          }
        }
      } catch (error) {
        handleFirestoreError(error, isCreate ? OperationType.CREATE : OperationType.UPDATE, path);
      }
    },
    { resourceKey: path },
  );
}

export async function replaceWorkspaceRemote(
  uid: string,
  nextData: WorkspaceData,
  idempotencyKey?: string,
): Promise<void> {
  const path = `users/${uid}`;
  const key = idempotencyKey ?? buildIdempotencyKey([uid, 'replaceWorkspace', nextData]);
  return writeIdempotency.run(
    key,
    async () => {
      try {
        const subNames = ['tasks', 'habits', 'projects', 'courses', 'clients', 'finance', 'vault', 'reviews'] as const;
        const desiredIds = new Map<string, Set<string>>();
        const upsertOperations: Array<(batch: WriteBatch) => void> = [];

        const registerCollection = <T extends { id: string }>(
          subName: (typeof subNames)[number],
          items: T[],
          build: (item: T) => Record<string, unknown>,
        ) => {
          const safeEntries = items.map((item) => ({
            safeId: ensureValidFirestoreId(subName, item.id, subName),
            item,
          }));
          desiredIds.set(subName, new Set(safeEntries.map((entry) => entry.safeId)));
          for (const { safeId, item } of safeEntries) {
            upsertOperations.push((batch) => {
              batch.set(doc(db, 'users', uid, subName, safeId), build(item));
            });
          }
        };

        registerCollection('tasks', nextData.tasks.slice(0, 80), (item) => buildTaskPayload(uid, item, true));
        registerCollection('habits', nextData.habits.slice(0, 40), (item) => buildHabitPayload(uid, item, true));
        registerCollection('projects', nextData.projects.slice(0, 40), (item) => buildProjectPayload(uid, item, true));
        registerCollection('courses', nextData.courses.slice(0, 30), (item) => buildCoursePayload(uid, item, true));
        registerCollection('clients', nextData.clients.slice(0, 40), (item) => buildClientPayload(uid, item, true));
        registerCollection('finance', nextData.finance.slice(0, 80), (item) => buildFinancePayload(uid, item, true));
        registerCollection('vault', nextData.vault.slice(0, 80), (item) => buildVaultPayload(uid, item, true));
        registerCollection('reviews', (nextData.reviews ?? []).slice(0, 60), (item) => buildReviewPayload(uid, item, true));

        // Upsert the replacement data first. Existing records are not deleted until all new writes succeed.
        for (let index = 0; index < upsertOperations.length; index += 400) {
          const batch = writeBatch(db);
          upsertOperations.slice(index, index + 400).forEach((operation) => operation(batch));
          await batch.commit();
        }

        // Remove only stale documents, paginating reads and keeping each delete batch bounded.
        for (const subName of subNames) {
          let cursor: QueryDocumentSnapshot | undefined;
          while (true) {
            const baseQuery = query(collection(db, 'users', uid, subName), where('ownerId', '==', uid), limit(400));
            const pageQuery = cursor ? query(baseQuery, startAfter(cursor)) : baseQuery;
            const snap = await getDocs(pageQuery);
            if (snap.empty) break;
            const staleDocs = snap.docs.filter((item) => !desiredIds.get(subName)?.has(item.id));
            for (let index = 0; index < staleDocs.length; index += 400) {
              const batch = writeBatch(db);
              staleDocs.slice(index, index + 400).forEach((item) => batch.delete(item.ref));
              await batch.commit();
            }
            if (snap.docs.length < 400) break;
            cursor = snap.docs[snap.docs.length - 1];
          }
        }

        await updateDoc(doc(db, 'users', uid), {
          displayName: sanitizeText(nextData.displayName, 120) || 'Workspace Owner',
          theme: nextData.theme,
          ...(nextData.themeVariant ? { themeVariant: nextData.themeVariant } : {}),
          currencyCode: sanitizeText(nextData.currencyCode || 'USD', 8),
          gpaScale: nextData.gpaScale,
          studyStreak: clampNumber(nextData.studyStreak, 0, 5000),
          weeklyResetDoneIds: nextData.weeklyResetDoneIds.slice(0, SCHEMA_LIMITS.weeklyResetMax),
          enabledModules: normalizeEnabledModules(nextData.enabledModules),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, path);
      }
    },
    { resourceKey: `${path}:workspace` },
  );
}
