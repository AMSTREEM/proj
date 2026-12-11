import {
  AgencyClient,
  ClientStage,
  CurrencyCode,
  DomainType,
  FinanceEntry,
  GpaScale,
  HabitItem,
  OptionalModuleId,
  ProjectOrGoal,
  ProjectStatus,
  StudentCourse,
  TaskItem,
  TaskPriority,
  TaskStatus,
  VaultEntry,
  VaultKind,
  WorkspaceData,
  WorkspaceView,
} from '../types/os';
import {
  addDaysIso,
  convertCurrencyAmount,
  makeSafeId,
  normalizeEnabledModules,
  toLocalIsoDate,
} from './osLogic';
import { normalizeThemeVariant, resolveThemePolarity, ThemeVariant } from './themeTokens';
import { WorkspacePreferences } from './preferences';

export type AssistantActionInput = {
  type: string;
  payload: Record<string, unknown>;
};

export type AssistantExecutionResult = {
  ok: boolean;
  message: string;
};

export const ALLOWED_ASSISTANT_ACTIONS = new Set<string>([
  'create_task',
  'update_task',
  'complete_task',
  'delete_task',
  'create_habit',
  'update_habit',
  'log_habit',
  'delete_habit',
  'create_project',
  'update_project',
  'delete_project',
  'create_course',
  'update_course',
  'delete_course',
  'create_client',
  'update_client',
  'delete_client',
  'create_finance',
  'update_finance',
  'delete_finance',
  'create_vault',
  'update_vault',
  'delete_vault',
  'promote_inbox_to_task',
  'promote_inbox_to_project',
  'file_inbox_to_vault',
  'set_gpa_scale',
  'increment_study_streak',
  'toggle_reset_step',
  'clear_reset_steps',
  'navigate',
  'set_display_name',
  'set_currency',
  'set_theme',
  'toggle_module',
  'update_preferences',
]);

const VALID_VIEWS: ReadonlySet<WorkspaceView> = new Set([
  'command',
  'inbox',
  'projects',
  'habits',
  'health',
  'calendar',
  'contacts',
  'student',
  'agency',
  'finance',
  'vault',
  'reset',
  'settings',
]);

const VALID_CURRENCIES: ReadonlySet<CurrencyCode> = new Set([
  'USD',
  'NGN',
  'GBP',
  'EUR',
  'CAD',
  'GHS',
  'KES',
  'ZAR',
  'INR',
  'JPY',
]);

const VALID_VAULT_KINDS: ReadonlySet<VaultKind> = new Set([
  'inbox',
  'note',
  'resource',
  'idea',
  'book',
  'journal',
  'health',
  'contact',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function textValue(value: unknown, max = 180): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= max;
}

function optionalText(value: unknown, max = 500): boolean {
  return (
    value === undefined ||
    value === null ||
    (typeof value === 'string' && value.length <= max)
  );
}

function numeric(value: unknown, min = 0, max = 1000000000): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}

function coerceNumeric(value: unknown, min = 0, max = 1000000000): number | null {
  if (typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max) {
    return value;
  }
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value.replace(/,/g, '').trim());
    if (Number.isFinite(parsed) && parsed >= min && parsed <= max) return parsed;
  }
  return null;
}

export function resolveIsoDateInput(value: unknown, todayIso: string): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim().toLowerCase();
  if (trimmed === 'today') return todayIso;
  if (trimmed === 'tomorrow') return addDaysIso(todayIso, 1);
  if (trimmed === 'yesterday') return addDaysIso(todayIso, -1);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value.trim())) return null;
  const date = new Date(`${value.trim()}T12:00:00`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value.trim()) {
    return null;
  }
  return value.trim();
}

function normalizeCodeKey(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function findMatchingCourse(
  courses: StudentCourse[],
  hints: { courseId?: unknown; courseCode?: unknown; title?: unknown },
): StudentCourse | undefined {
  if (typeof hints.courseId === 'string' && hints.courseId.trim()) {
    const byId = courses.find((c) => c.id === hints.courseId);
    if (byId) return byId;
    const targetCode = normalizeCodeKey(hints.courseId);
    const byIdAsCode = courses.find((c) => normalizeCodeKey(c.code) === targetCode);
    if (byIdAsCode) return byIdAsCode;
  }
  if (typeof hints.courseCode === 'string' && hints.courseCode.trim()) {
    const target = normalizeCodeKey(hints.courseCode);
    const exact = courses.find(
      (c) =>
        normalizeCodeKey(c.code) === target ||
        c.name.toLowerCase().includes(hints.courseCode!.toString().trim().toLowerCase()),
    );
    if (exact) return exact;
  }
  if (typeof hints.title === 'string' && hints.title.trim()) {
    const normalizedTitle = normalizeCodeKey(hints.title);
    const lowerTitle = hints.title.toLowerCase();
    return courses.find((c) => {
      const codeKey = normalizeCodeKey(c.code);
      return (
        (codeKey.length >= 3 && normalizedTitle.includes(codeKey)) ||
        (c.name.trim().length >= 4 && lowerTitle.includes(c.name.trim().toLowerCase()))
      );
    });
  }
  return undefined;
}

export function inferTaskDomainAndArea(options: {
  title: string;
  explicitDomain?: unknown;
  explicitAreaId?: unknown;
  matchedCourse?: StudentCourse;
  clientId?: string;
}): { domain: DomainType; areaId: string } {
  const { title, explicitDomain, explicitAreaId, matchedCourse, clientId } = options;
  const lower = title.toLowerCase();

  let domain: DomainType =
    explicitDomain === 'student' || explicitDomain === 'agency' || explicitDomain === 'life'
      ? explicitDomain
      : 'life';

  if (explicitDomain !== 'student' && explicitDomain !== 'agency' && explicitDomain !== 'life') {
    if (
      matchedCourse ||
      /\b(assignment|homework|hw|exam|midterm|final|quiz|lecture|course|lab|study|syllabus|paper|essay|semester)\b/i.test(
        lower,
      )
    ) {
      domain = 'student';
    } else if (
      clientId ||
      /\b(client|retainer|proposal|deliverable|onboarding|agency|invoice|pitch|lead)\b/i.test(
        lower,
      )
    ) {
      domain = 'agency';
    }
  }

  let areaId =
    typeof explicitAreaId === 'string' && explicitAreaId.trim()
      ? explicitAreaId.trim().slice(0, 64)
      : '';

  if (!areaId) {
    if (domain === 'student') areaId = 'studies';
    else if (domain === 'agency') areaId = 'business_agency';
    else if (/\b(gym|workout|lift|run|cardio|protein|sleep|health|training|steps)\b/i.test(lower)) {
      areaId = 'health_fitness';
    } else if (/\b(budget|tax|bank|rent|bill|subscription|finance|expense|pay)\b/i.test(lower)) {
      areaId = 'finances';
    } else {
      areaId = 'personal_dev';
    }
  }

  return { domain, areaId };
}

function findRecordByIdOrQuery<T extends { id: string }>(
  items: T[],
  payload: Record<string, unknown>,
  getSearchKeys: (item: T) => string[],
): T | undefined {
  const id = typeof payload.id === 'string' ? payload.id.trim() : '';
  if (id) {
    const exact = items.find((item) => item.id === id);
    if (exact) return exact;
  }
  const queryRaw =
    typeof payload.query === 'string'
      ? payload.query
      : typeof payload.title === 'string'
        ? payload.title
        : typeof payload.name === 'string'
          ? payload.name
          : typeof payload.code === 'string'
            ? payload.code
            : id;
  const query = queryRaw.trim().toLowerCase();
  if (!query) return undefined;

  const exactMatch = items.filter((item) =>
    getSearchKeys(item).some((k) => k.trim().toLowerCase() === query),
  );
  if (exactMatch.length === 1) return exactMatch[0];

  const partialMatch = items.filter((item) =>
    getSearchKeys(item).some((k) => k.toLowerCase().includes(query)),
  );
  if (partialMatch.length === 1) return partialMatch[0];
  return undefined;
}

export function normalizeAssistantActionsPayload(raw: {
  actions?: unknown;
  action?: unknown;
}): AssistantActionInput[] {
  const out: AssistantActionInput[] = [];
  const pushIfValid = (candidate: unknown) => {
    if (!isRecord(candidate)) return;
    if (typeof candidate.type !== 'string' || !ALLOWED_ASSISTANT_ACTIONS.has(candidate.type)) {
      return;
    }
    const payload = isRecord(candidate.payload) ? candidate.payload : {};
    out.push({ type: candidate.type, payload });
  };

  if (Array.isArray(raw.actions)) {
    for (const item of raw.actions.slice(0, 20)) {
      pushIfValid(item);
    }
  }
  if (out.length === 0 && raw.action !== undefined && raw.action !== null) {
    pushIfValid(raw.action);
  }
  return out;
}

export interface AssistantBatchHandlers {
  todayIso?: string;
  activeThemeVariant: ThemeVariant;
  onSelectThemeVariant: (variant: ThemeVariant) => void;
  onNavigate?: (view: WorkspaceView) => void;
  onUpdatePreferences?: (patch: Partial<WorkspacePreferences>) => void;
}

export interface AssistantBatchOutcome {
  nextData: WorkspaceData;
  results: AssistantExecutionResult[];
  summaryText: string;
  changed: boolean;
}

export function executeAssistantActionBatch(
  initialData: WorkspaceData,
  actions: AssistantActionInput[],
  handlers: AssistantBatchHandlers,
): AssistantBatchOutcome {
  let working: WorkspaceData = {
    ...initialData,
    enabledModules: normalizeEnabledModules(initialData.enabledModules),
    weeklyResetDoneIds: [...initialData.weeklyResetDoneIds],
    tasks: [...initialData.tasks],
    habits: [...initialData.habits],
    projects: [...initialData.projects],
    courses: [...initialData.courses],
    clients: [...initialData.clients],
    finance: [...initialData.finance],
    vault: [...initialData.vault],
  };

  const today = handlers.todayIso || toLocalIsoDate();
  const results: AssistantExecutionResult[] = [];
  let changed = false;

  const validDate = (value: unknown) => resolveIsoDateInput(value, today) !== null;

  for (const { type, payload } of actions) {
    const patchFor = (
      allowed: string[],
      validate: (key: string, value: unknown) => boolean,
    ): Record<string, unknown> | null => {
      if (!isRecord(payload.patch)) return null;
      const entries = Object.entries(payload.patch);
      if (
        !entries.length ||
        entries.some(([key, value]) => !allowed.includes(key) || !validate(key, value))
      ) {
        return null;
      }
      return Object.fromEntries(entries);
    };

    const validPatchValue = (key: string, value: unknown): boolean => {
      if (key === 'favorite' || key === 'isExam') return typeof value === 'boolean';
      if (key === 'amount') return numeric(value, 0, 100000000000);
      if (key === 'monthlyValue') return numeric(value, 0, 1000000000);
      if (key === 'credits') return numeric(value, 0, 30);
      if (key === 'gradePoints') return numeric(value, 0, 5);
      if (key === 'targetDaysPerMonth') return numeric(value, 1, 31);
      if (['dueDate', 'nextActionDate', 'date', 'createdDate'].includes(key)) {
        return validDate(value);
      }
      if (['trackingStartDate', 'contactLastContacted', 'contactFollowUpDate'].includes(key)) {
        return value === '' || value === null || value === undefined || validDate(value);
      }
      if (key === 'domain') {
        return (
          (type === 'update_task' || type === 'update_project') &&
          ['life', 'student', 'agency'].includes(String(value))
        );
      }
      if (key === 'priority') {
        return (
          type === 'update_task' && ['now', 'high', 'normal', 'quick'].includes(String(value))
        );
      }
      if (key === 'status') {
        return type === 'update_task'
          ? ['todo', 'doing', 'done'].includes(String(value))
          : type === 'update_project'
            ? ['not_started', 'in_progress', 'on_hold', 'completed'].includes(String(value))
            : type === 'update_vault' &&
              ['to_review', 'active', 'archived'].includes(String(value));
      }
      if (key === 'kind') {
        return type === 'update_project'
          ? ['project', 'goal', 'milestone'].includes(String(value))
          : type === 'update_vault' && VALID_VAULT_KINDS.has(value as VaultKind);
      }
      if (key === 'polarity') {
        return type === 'update_habit' && (value === 'good' || value === 'bad');
      }
      if (key === 'quarter') {
        return (
          type === 'update_project' && ['Q1', 'Q2', 'Q3', 'Q4', '2027'].includes(String(value))
        );
      }
      if (key === 'stage') {
        return (
          type === 'update_client' &&
          ['lead', 'discovery', 'proposal', 'active', 'completed'].includes(String(value))
        );
      }
      if (key === 'entryType') {
        return (
          type === 'update_finance' &&
          ['account', 'transaction', 'subscription'].includes(String(value))
        );
      }
      if (key === 'txType') {
        return (
          type === 'update_finance' && ['income', 'expense', 'balance'].includes(String(value))
        );
      }
      if (key === 'scheduleDays') {
        return (
          type === 'update_habit' &&
          Array.isArray(value) &&
          value.length <= 7 &&
          value.every((v) => Number.isInteger(v) && Number(v) >= 0 && Number(v) <= 6)
        );
      }
      if (key === 'completedDates' || key === 'missedDates') {
        return (
          type === 'update_habit' &&
          Array.isArray(value) &&
          value.length <= 500 &&
          value.every(validDate)
        );
      }
      if (key === 'actionSteps' || key === 'completedActionStepIds' || key === 'actionStepIds') {
        return type === 'update_project' && Array.isArray(value);
      }
      if (key === 'contactTags') {
        return (
          type === 'update_vault' &&
          Array.isArray(value) &&
          value.length <= 100 &&
          value.every((v) => typeof v === 'string' && v.length <= 180)
        );
      }
      if (
        [
          'purpose',
          'successCriteria',
          'url',
          'contactEmail',
          'contactPhone',
          'contactOrganization',
          'contactRole',
          'projectId',
          'courseId',
          'clientId',
        ].includes(key)
      ) {
        return optionalText(value, 500);
      }
      const max = key === 'body' ? 4000 : key === 'title' ? 180 : 500;
      return textValue(value, max);
    };

    const fail = (message: string) => {
      results.push({ ok: false, message });
    };
    const succeed = (message: string, mutated = true) => {
      if (mutated) changed = true;
      results.push({ ok: true, message });
    };

    switch (type) {
      case 'create_task': {
        if (!textValue(payload.title, 200)) {
          fail('Task title was missing or too long.');
          break;
        }
        const matchedCourse = findMatchingCourse(working.courses, {
          courseId: payload.courseId,
          courseCode: payload.courseCode,
          title: payload.title,
        });
        const clientId =
          typeof payload.clientId === 'string' &&
          working.clients.some((c) => c.id === payload.clientId)
            ? payload.clientId
            : undefined;
        const projectId =
          typeof payload.projectId === 'string' &&
          working.projects.some((p) => p.id === payload.projectId)
            ? payload.projectId
            : undefined;
        const { domain, areaId } = inferTaskDomainAndArea({
          title: payload.title,
          explicitDomain: payload.domain,
          explicitAreaId: payload.areaId,
          matchedCourse,
          clientId,
        });
        const priority: TaskPriority = ['now', 'high', 'normal', 'quick'].includes(
          String(payload.priority),
        )
          ? (payload.priority as TaskPriority)
          : 'normal';
        const status: TaskStatus = ['todo', 'doing', 'done'].includes(String(payload.status))
          ? (payload.status as TaskStatus)
          : 'todo';
        const dueDate = resolveIsoDateInput(payload.dueDate, today) ?? today;
        const task: TaskItem = {
          id: makeSafeId('task'),
          title: payload.title.trim().slice(0, 180),
          domain,
          status,
          priority,
          dueDate,
          areaId,
          ...(matchedCourse ? { courseId: matchedCourse.id } : {}),
          ...(projectId ? { projectId } : {}),
          ...(clientId ? { clientId } : {}),
          isExam:
            payload.isExam === true ||
            (domain === 'student' && /\b(exam|midterm|final test|finals)\b/i.test(payload.title)),
        };
        working.tasks = [task, ...working.tasks];
        succeed(
          `Added task "${task.title}" (${task.domain}${matchedCourse ? ` · ${matchedCourse.code}` : ''} · due ${task.dueDate}).`,
        );
        break;
      }

      case 'update_task': {
        const current = findRecordByIdOrQuery(working.tasks, payload, (t) => [t.title]);
        const patch = patchFor(
          [
            'title',
            'domain',
            'status',
            'priority',
            'dueDate',
            'areaId',
            'projectId',
            'courseId',
            'clientId',
            'isExam',
          ],
          validPatchValue,
        );
        if (!current) {
          fail('Could not find that task in your workspace.');
          break;
        }
        if (!patch) {
          fail('Invalid task update fields.');
          break;
        }
        const normalizedPatch = {
          ...patch,
          ...(patch.dueDate
            ? { dueDate: resolveIsoDateInput(patch.dueDate, today) ?? current.dueDate }
            : {}),
        };
        const updated = { ...current, ...(normalizedPatch as Partial<TaskItem>) };
        working.tasks = working.tasks.map((t) => (t.id === current.id ? updated : t));
        succeed(`Updated task "${updated.title}".`);
        break;
      }

      case 'complete_task': {
        const current = findRecordByIdOrQuery(working.tasks, payload, (t) => [t.title]);
        if (!current) {
          fail('Could not find that task in your workspace.');
          break;
        }
        if (current.status === 'done') {
          succeed(`"${current.title}" is already marked complete.`, false);
          break;
        }
        working.tasks = working.tasks.map((t) =>
          t.id === current.id ? { ...t, status: 'done' } : t,
        );
        succeed(`Marked "${current.title}" complete.`);
        break;
      }

      case 'delete_task': {
        const current = findRecordByIdOrQuery(working.tasks, payload, (t) => [t.title]);
        if (!current) {
          fail('Could not find that task to delete.');
          break;
        }
        working.tasks = working.tasks.filter((t) => t.id !== current.id);
        succeed(`Deleted task "${current.title}".`);
        break;
      }

      case 'create_habit': {
        if (!textValue(payload.title, 140)) {
          fail('Habit title was missing.');
          break;
        }
        const scheduleDays =
          Array.isArray(payload.scheduleDays) &&
          payload.scheduleDays.length <= 7 &&
          payload.scheduleDays.every((v) => Number.isInteger(v) && Number(v) >= 0 && Number(v) <= 6)
            ? (payload.scheduleDays as number[])
            : undefined;
        const trackingStartDate = resolveIsoDateInput(payload.trackingStartDate, today) ?? undefined;
        const habit: HabitItem = {
          id: makeSafeId('habit'),
          title: payload.title.trim().slice(0, 140),
          category: textValue(payload.category, 64) ? payload.category.trim() : 'Productivity',
          polarity: payload.polarity === 'bad' ? 'bad' : 'good',
          targetDaysPerMonth: coerceNumeric(payload.targetDaysPerMonth, 1, 31) ?? 25,
          completedDates: [],
          ...(scheduleDays ? { scheduleDays } : {}),
          ...(trackingStartDate ? { trackingStartDate } : {}),
        };
        working.habits = [...working.habits, habit];
        succeed(`Created habit "${habit.title}".`);
        break;
      }

      case 'update_habit': {
        const current = findRecordByIdOrQuery(working.habits, payload, (h) => [h.title]);
        const patch = patchFor(
          [
            'title',
            'category',
            'polarity',
            'targetDaysPerMonth',
            'scheduleDays',
            'trackingStartDate',
            'missedDates',
            'completedDates',
          ],
          validPatchValue,
        );
        if (!current) {
          fail('Could not find that habit in your workspace.');
          break;
        }
        if (!patch) {
          fail('Invalid habit update fields.');
          break;
        }
        const updated = { ...current, ...(patch as Partial<HabitItem>) };
        working.habits = working.habits.map((h) => (h.id === current.id ? updated : h));
        succeed(`Updated habit "${updated.title}".`);
        break;
      }

      case 'log_habit': {
        const current = findRecordByIdOrQuery(working.habits, payload, (h) => [h.title]);
        if (!current) {
          fail('Could not find that habit in your workspace.');
          break;
        }
        const date = resolveIsoDateInput(payload.date, today) ?? today;
        const outcome =
          payload.outcome === 'completed' || payload.outcome === 'missed' || payload.outcome === 'unknown'
            ? payload.outcome
            : null;
        let completedDates = [...current.completedDates];
        let missedDates = [...(current.missedDates ?? [])];

        if (outcome === 'completed') {
          if (!completedDates.includes(date)) completedDates.push(date);
          missedDates = missedDates.filter((d) => d !== date);
        } else if (outcome === 'missed') {
          completedDates = completedDates.filter((d) => d !== date);
          if (!missedDates.includes(date)) missedDates.push(date);
        } else if (outcome === 'unknown') {
          completedDates = completedDates.filter((d) => d !== date);
          missedDates = missedDates.filter((d) => d !== date);
        } else {
          if (completedDates.includes(date)) {
            completedDates = completedDates.filter((d) => d !== date);
          } else {
            completedDates.push(date);
            missedDates = missedDates.filter((d) => d !== date);
          }
        }

        const updated: HabitItem = {
          ...current,
          completedDates,
          ...(missedDates.length > 0 || current.missedDates ? { missedDates } : {}),
        };
        working.habits = working.habits.map((h) => (h.id === current.id ? updated : h));
        succeed(`Logged "${current.title}" for ${date}.`);
        break;
      }

      case 'delete_habit': {
        const current = findRecordByIdOrQuery(working.habits, payload, (h) => [h.title]);
        if (!current) {
          fail('Could not find that habit to delete.');
          break;
        }
        working.habits = working.habits.filter((h) => h.id !== current.id);
        succeed(`Deleted habit "${current.title}".`);
        break;
      }

      case 'create_project': {
        if (!textValue(payload.title, 180)) {
          fail('Project or goal title was missing.');
          break;
        }
        const { domain, areaId } = inferTaskDomainAndArea({
          title: payload.title,
          explicitDomain: payload.domain,
          explicitAreaId: payload.areaId,
        });
        const actionSteps = Array.isArray(payload.actionSteps)
          ? payload.actionSteps
              .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
              .slice(0, 30)
          : [];
        const dueDate = resolveIsoDateInput(payload.dueDate, today) ?? addDaysIso(today, 90);
        const status: ProjectStatus = [
          'not_started',
          'in_progress',
          'on_hold',
          'completed',
        ].includes(String(payload.status))
          ? (payload.status as ProjectStatus)
          : 'in_progress';
        const project: ProjectOrGoal = {
          id: makeSafeId('project'),
          kind:
            payload.kind === 'goal' || payload.kind === 'milestone' ? payload.kind : 'project',
          title: payload.title.trim(),
          domain,
          areaId,
          quarter: ['Q1', 'Q2', 'Q3', 'Q4', '2027'].includes(String(payload.quarter))
            ? (payload.quarter as ProjectOrGoal['quarter'])
            : 'Q4',
          status,
          actionSteps,
          actionStepIds: actionSteps.map(() => makeSafeId('step')),
          completedActionStepIds: [],
          dueDate,
          purpose:
            optionalText(payload.purpose, 500) && typeof payload.purpose === 'string'
              ? payload.purpose.trim()
              : undefined,
          successCriteria:
            optionalText(payload.successCriteria, 500) && typeof payload.successCriteria === 'string'
              ? payload.successCriteria.trim()
              : undefined,
        };
        working.projects = [project, ...working.projects];
        succeed(`Created ${project.kind} "${project.title}" (due ${project.dueDate}).`);
        break;
      }

      case 'update_project': {
        const current = findRecordByIdOrQuery(working.projects, payload, (p) => [p.title]);
        const patch = patchFor(
          [
            'kind',
            'title',
            'purpose',
            'successCriteria',
            'domain',
            'areaId',
            'quarter',
            'status',
            'actionSteps',
            'actionStepIds',
            'completedActionStepIds',
            'dueDate',
          ],
          validPatchValue,
        );
        if (!current) {
          fail('Could not find that project or goal in your workspace.');
          break;
        }
        if (!patch) {
          fail('Invalid project update fields.');
          break;
        }
        const updated = { ...current, ...(patch as Partial<ProjectOrGoal>) };
        working.projects = working.projects.map((p) => (p.id === current.id ? updated : p));
        succeed(`Updated "${updated.title}".`);
        break;
      }

      case 'delete_project': {
        const current = findRecordByIdOrQuery(working.projects, payload, (p) => [p.title]);
        if (!current) {
          fail('Could not find that project or goal to delete.');
          break;
        }
        working.projects = working.projects.filter((p) => p.id !== current.id);
        succeed(`Deleted "${current.title}".`);
        break;
      }

      case 'create_course': {
        const rawCode = textValue(payload.code, 40)
          ? payload.code.trim()
          : textValue(payload.title, 40)
            ? payload.title.trim()
            : '';
        const rawName = textValue(payload.name, 160)
          ? payload.name.trim()
          : textValue(payload.title, 160)
            ? payload.title.trim()
            : rawCode;
        if (!rawCode || !rawName) {
          fail('Course code and name are required.');
          break;
        }
        const course: StudentCourse = {
          id: makeSafeId('course'),
          code: rawCode,
          name: rawName,
          instructor:
            typeof payload.instructor === 'string' ? payload.instructor.slice(0, 120) : '',
          schedule: typeof payload.schedule === 'string' ? payload.schedule.slice(0, 120) : '',
          credits: coerceNumeric(payload.credits, 0, 30) ?? 3,
          gradePoints: coerceNumeric(payload.gradePoints, 0, 5) ?? 0,
          letterGrade:
            typeof payload.letterGrade === 'string' && payload.letterGrade.trim()
              ? payload.letterGrade.trim().slice(0, 8)
              : 'N/A',
          semester:
            typeof payload.semester === 'string' && payload.semester.trim()
              ? payload.semester.trim().slice(0, 80)
              : 'Spring 2027',
        };
        working.courses = [...working.courses, course];
        succeed(`Added course "${course.code} — ${course.name}".`);
        break;
      }

      case 'update_course': {
        const current = findRecordByIdOrQuery(working.courses, payload, (c) => [c.code, c.name]);
        const patch = patchFor(
          [
            'code',
            'name',
            'instructor',
            'schedule',
            'credits',
            'gradePoints',
            'letterGrade',
            'semester',
          ],
          validPatchValue,
        );
        if (!current) {
          fail('Could not find that course in your workspace.');
          break;
        }
        if (!patch) {
          fail('Invalid course update fields.');
          break;
        }
        const updated = { ...current, ...(patch as Partial<StudentCourse>) };
        working.courses = working.courses.map((c) => (c.id === current.id ? updated : c));
        succeed(`Updated course "${updated.code}".`);
        break;
      }

      case 'delete_course': {
        const current = findRecordByIdOrQuery(working.courses, payload, (c) => [c.code, c.name]);
        if (!current) {
          fail('Could not find that course to delete.');
          break;
        }
        working.courses = working.courses.filter((c) => c.id !== current.id);
        succeed(`Deleted course "${current.code}".`);
        break;
      }

      case 'create_client': {
        const company = textValue(payload.company, 140)
          ? payload.company.trim()
          : textValue(payload.name, 140)
            ? payload.name.trim()
            : '';
        const name = textValue(payload.name, 140) ? payload.name.trim() : company;
        if (!company || !name) {
          fail('Client or company name is required.');
          break;
        }
        const monthlyValue = coerceNumeric(payload.monthlyValue, 0, 1000000000) ?? 0;
        const currency = working.currencyCode ?? 'USD';
        const client: AgencyClient = {
          id: makeSafeId('client'),
          name,
          company,
          serviceType:
            typeof payload.serviceType === 'string' ? payload.serviceType.slice(0, 120) : '',
          stage: ['lead', 'discovery', 'proposal', 'active', 'completed'].includes(
            String(payload.stage),
          )
            ? (payload.stage as ClientStage)
            : 'lead',
          monthlyValue,
          originalMonthlyValue: monthlyValue,
          originalCurrencyCode: currency,
          nextAction:
            typeof payload.nextAction === 'string' ? payload.nextAction.slice(0, 180) : '',
          nextActionDate: resolveIsoDateInput(payload.nextActionDate, today) ?? today,
        };
        working.clients = [client, ...working.clients];
        succeed(`Added "${client.company}" to the agency pipeline.`);
        break;
      }

      case 'update_client': {
        const current = findRecordByIdOrQuery(working.clients, payload, (c) => [
          c.company,
          c.name,
        ]);
        const patch = patchFor(
          ['name', 'company', 'serviceType', 'stage', 'monthlyValue', 'nextAction', 'nextActionDate'],
          validPatchValue,
        );
        if (!current) {
          fail('Could not find that client in your workspace.');
          break;
        }
        if (!patch) {
          fail('Invalid client update fields.');
          break;
        }
        const updated: AgencyClient = { ...current, ...(patch as Partial<AgencyClient>) };
        if (
          typeof patch.monthlyValue === 'number' &&
          patch.monthlyValue !== current.monthlyValue
        ) {
          updated.originalMonthlyValue = patch.monthlyValue;
          updated.originalCurrencyCode = working.currencyCode ?? 'USD';
        }
        working.clients = working.clients.map((c) => (c.id === current.id ? updated : c));
        succeed(`Updated client "${updated.company}".`);
        break;
      }

      case 'delete_client': {
        const current = findRecordByIdOrQuery(working.clients, payload, (c) => [
          c.company,
          c.name,
        ]);
        if (!current) {
          fail('Could not find that client to delete.');
          break;
        }
        working.clients = working.clients.filter((c) => c.id !== current.id);
        succeed(`Deleted client "${current.company}".`);
        break;
      }

      case 'create_finance': {
        const amount = coerceNumeric(payload.amount, 0, 100000000000);
        if (!textValue(payload.title, 160) || amount === null) {
          fail('Financial entry title and non-negative amount are required.');
          break;
        }
        const entryType: FinanceEntry['entryType'] = ['account', 'subscription'].includes(
          String(payload.entryType),
        )
          ? (payload.entryType as FinanceEntry['entryType'])
          : 'transaction';
        const txType: FinanceEntry['txType'] = ['income', 'expense', 'balance'].includes(
          String(payload.txType),
        )
          ? (payload.txType as FinanceEntry['txType'])
          : entryType === 'account'
            ? 'balance'
            : 'expense';
        const entry: FinanceEntry = {
          id: makeSafeId('finance'),
          entryType,
          title: payload.title.trim(),
          amount,
          originalAmount: amount,
          originalCurrencyCode: working.currencyCode ?? 'USD',
          txType,
          category: textValue(payload.category, 80) ? payload.category.trim() : 'General',
          accountName: textValue(payload.accountName, 120) ? payload.accountName.trim() : 'Main',
          date: resolveIsoDateInput(payload.date, today) ?? today,
          cadence: typeof payload.cadence === 'string' ? payload.cadence.slice(0, 40) : undefined,
        };
        working.finance = [entry, ...working.finance];
        succeed(`Logged ${entry.txType} "${entry.title}" (${entry.amount}).`);
        break;
      }

      case 'update_finance': {
        const current = findRecordByIdOrQuery(working.finance, payload, (f) => [f.title]);
        const patch = patchFor(
          ['entryType', 'title', 'amount', 'txType', 'category', 'accountName', 'date', 'cadence'],
          validPatchValue,
        );
        if (!current) {
          fail('Could not find that financial entry in your workspace.');
          break;
        }
        if (!patch) {
          fail('Invalid financial update fields.');
          break;
        }
        const updated: FinanceEntry = { ...current, ...(patch as Partial<FinanceEntry>) };
        if (typeof patch.amount === 'number' && patch.amount !== current.amount) {
          updated.originalAmount = patch.amount;
          updated.originalCurrencyCode = working.currencyCode ?? 'USD';
        }
        working.finance = working.finance.map((f) => (f.id === current.id ? updated : f));
        succeed(`Updated financial entry "${updated.title}".`);
        break;
      }

      case 'delete_finance': {
        const current = findRecordByIdOrQuery(working.finance, payload, (f) => [f.title]);
        if (!current) {
          fail('Could not find that financial entry to delete.');
          break;
        }
        working.finance = working.finance.filter((f) => f.id !== current.id);
        succeed(`Deleted financial entry "${current.title}".`);
        break;
      }

      case 'create_vault': {
        if (!textValue(payload.title, 180)) {
          fail('Entry title is required.');
          break;
        }
        const kind: VaultKind = VALID_VAULT_KINDS.has(payload.kind as VaultKind)
          ? (payload.kind as VaultKind)
          : 'note';
        const areaId =
          typeof payload.areaId === 'string' && payload.areaId.trim()
            ? payload.areaId.trim().slice(0, 64)
            : kind === 'contact'
              ? 'relationships'
              : kind === 'health'
                ? 'health_fitness'
                : 'knowledge';
        const entry: VaultEntry = {
          id: makeSafeId('vault'),
          kind,
          title: payload.title.trim(),
          body: typeof payload.body === 'string' ? payload.body.slice(0, 4000) : '',
          topic:
            typeof payload.topic === 'string' && payload.topic.trim()
              ? payload.topic.trim().slice(0, 64)
              : kind === 'contact'
                ? 'Contact'
                : 'General',
          areaId,
          favorite: payload.favorite === true,
          status:
            payload.status === 'to_review' || payload.status === 'archived'
              ? payload.status
              : kind === 'inbox'
                ? 'to_review'
                : 'active',
          createdDate: resolveIsoDateInput(payload.createdDate, today) ?? today,
          ...(typeof payload.url === 'string' && payload.url.trim()
            ? { url: payload.url.trim().slice(0, 500) }
            : {}),
          ...(typeof payload.contactEmail === 'string' && payload.contactEmail.trim()
            ? { contactEmail: payload.contactEmail.trim().slice(0, 200) }
            : {}),
          ...(typeof payload.contactPhone === 'string' && payload.contactPhone.trim()
            ? { contactPhone: payload.contactPhone.trim().slice(0, 100) }
            : {}),
          ...(typeof payload.contactOrganization === 'string' && payload.contactOrganization.trim()
            ? { contactOrganization: payload.contactOrganization.trim().slice(0, 200) }
            : {}),
          ...(typeof payload.contactRole === 'string' && payload.contactRole.trim()
            ? { contactRole: payload.contactRole.trim().slice(0, 200) }
            : {}),
          ...(resolveIsoDateInput(payload.contactLastContacted, today)
            ? { contactLastContacted: resolveIsoDateInput(payload.contactLastContacted, today)! }
            : {}),
          ...(resolveIsoDateInput(payload.contactFollowUpDate, today)
            ? { contactFollowUpDate: resolveIsoDateInput(payload.contactFollowUpDate, today)! }
            : {}),
          ...(Array.isArray(payload.contactTags)
            ? {
                contactTags: payload.contactTags
                  .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
                  .slice(0, 40),
              }
            : {}),
        };
        working.vault = [entry, ...working.vault];
        succeed(`Saved "${entry.title}" to ${entry.kind === 'contact' ? 'Contacts' : entry.kind === 'inbox' ? 'Inbox' : 'Knowledge Vault'}.`);
        break;
      }

      case 'update_vault': {
        const current = findRecordByIdOrQuery(working.vault, payload, (v) => [v.title]);
        const patch = patchFor(
          [
            'kind',
            'title',
            'body',
            'topic',
            'url',
            'areaId',
            'favorite',
            'status',
            'createdDate',
            'contactEmail',
            'contactPhone',
            'contactOrganization',
            'contactRole',
            'contactLastContacted',
            'contactFollowUpDate',
            'contactTags',
          ],
          validPatchValue,
        );
        if (!current) {
          fail('Could not find that vault or contact entry.');
          break;
        }
        if (!patch) {
          fail('Invalid vault update fields.');
          break;
        }
        const updated = { ...current, ...(patch as Partial<VaultEntry>) };
        working.vault = working.vault.map((v) => (v.id === current.id ? updated : v));
        succeed(`Updated "${updated.title}".`);
        break;
      }

      case 'delete_vault': {
        const current = findRecordByIdOrQuery(working.vault, payload, (v) => [v.title]);
        if (!current) {
          fail('Could not find that vault entry to delete.');
          break;
        }
        working.vault = working.vault.filter((v) => v.id !== current.id);
        succeed(`Deleted "${current.title}".`);
        break;
      }

      case 'promote_inbox_to_task': {
        const current = findRecordByIdOrQuery(working.vault, payload, (v) => [v.title]);
        if (!current) {
          fail('Could not find that inbox item.');
          break;
        }
        const task: TaskItem = {
          id: makeSafeId('task'),
          title: current.title,
          domain:
            current.areaId === 'studies'
              ? 'student'
              : current.areaId === 'business_agency'
                ? 'agency'
                : 'life',
          status: 'todo',
          priority: 'normal',
          dueDate: today,
          areaId: current.areaId || 'personal_dev',
          isExam: false,
        };
        working.tasks = [task, ...working.tasks];
        working.vault = working.vault.filter((v) => v.id !== current.id);
        succeed(`Promoted "${current.title}" from Inbox to Tasks.`);
        break;
      }

      case 'promote_inbox_to_project': {
        const current = findRecordByIdOrQuery(working.vault, payload, (v) => [v.title]);
        if (!current) {
          fail('Could not find that inbox item.');
          break;
        }
        const project: ProjectOrGoal = {
          id: makeSafeId('project'),
          kind: 'project',
          title: current.title,
          domain:
            current.areaId === 'studies'
              ? 'student'
              : current.areaId === 'business_agency'
                ? 'agency'
                : 'life',
          areaId: current.areaId || 'personal_dev',
          quarter: 'Q4',
          status: 'in_progress',
          actionSteps: current.body
            ? current.body
                .split('\n')
                .map((l) => l.trim())
                .filter(Boolean)
                .slice(0, 10)
            : [],
          dueDate: addDaysIso(today, 90),
        };
        project.actionStepIds = project.actionSteps.map(() => makeSafeId('step'));
        project.completedActionStepIds = [];
        working.projects = [project, ...working.projects];
        working.vault = working.vault.filter((v) => v.id !== current.id);
        succeed(`Promoted "${current.title}" from Inbox to Projects.`);
        break;
      }

      case 'file_inbox_to_vault': {
        const current = findRecordByIdOrQuery(working.vault, payload, (v) => [v.title]);
        if (!current) {
          fail('Could not find that inbox item.');
          break;
        }
        const nextKind: VaultKind =
          payload.kind && VALID_VAULT_KINDS.has(payload.kind as VaultKind) && payload.kind !== 'inbox'
            ? (payload.kind as VaultKind)
            : 'note';
        working.vault = working.vault.map((v) =>
          v.id === current.id ? { ...v, kind: nextKind, status: 'active' } : v,
        );
        succeed(`Filed "${current.title}" into Knowledge Vault (${nextKind}).`);
        break;
      }

      case 'set_gpa_scale': {
        if (payload.gpaScale !== '4.0' && payload.gpaScale !== '5.0_ph') {
          fail('GPA scale must be 4.0 or 5.0_ph.');
          break;
        }
        working.gpaScale = payload.gpaScale as GpaScale;
        succeed(`Switched GPA scale to ${payload.gpaScale}.`);
        break;
      }

      case 'increment_study_streak': {
        const amount = coerceNumeric(payload.amount, 1, 30) ?? 1;
        working.studyStreak = working.studyStreak + amount;
        succeed(`Incremented study streak to ${working.studyStreak} days.`);
        break;
      }

      case 'toggle_reset_step': {
        if (!textValue(payload.stepId, 64)) {
          fail('Reset step ID is required.');
          break;
        }
        const stepId = payload.stepId.trim();
        const exists = working.weeklyResetDoneIds.includes(stepId);
        const wantDone = typeof payload.done === 'boolean' ? payload.done : !exists;
        working.weeklyResetDoneIds = wantDone
          ? exists
            ? working.weeklyResetDoneIds
            : [...working.weeklyResetDoneIds, stepId]
          : working.weeklyResetDoneIds.filter((s) => s !== stepId);
        succeed(`Updated weekly review step "${stepId}".`);
        break;
      }

      case 'clear_reset_steps': {
        working.weeklyResetDoneIds = [];
        succeed('Cleared weekly review checklist for a fresh week.');
        break;
      }

      case 'navigate': {
        const view = typeof payload.view === 'string' ? payload.view.trim() : '';
        if (!VALID_VIEWS.has(view as WorkspaceView)) {
          fail('Target view is not valid.');
          break;
        }
        handlers.onNavigate?.(view as WorkspaceView);
        succeed(`Navigated to ${view}.`, false);
        break;
      }

      case 'set_display_name': {
        if (!textValue(payload.name, 80)) {
          fail('Display name is required.');
          break;
        }
        working.displayName = payload.name.trim();
        succeed(`Updated display name to "${working.displayName}".`);
        break;
      }

      case 'set_currency': {
        const code = String(payload.currencyCode || '').toUpperCase() as CurrencyCode;
        if (!VALID_CURRENCIES.has(code)) {
          fail('Unsupported currency code.');
          break;
        }
        const prevCode: CurrencyCode = working.currencyCode ?? 'USD';
        if (prevCode !== code) {
          working.finance = working.finance.map((entry) => {
            const originalAmount = entry.originalAmount ?? entry.amount;
            const originalCurrencyCode = entry.originalCurrencyCode ?? prevCode;
            return {
              ...entry,
              originalAmount,
              originalCurrencyCode,
              amount: convertCurrencyAmount(originalAmount, originalCurrencyCode, code),
            };
          });
          working.clients = working.clients.map((client) => {
            const originalMonthlyValue = client.originalMonthlyValue ?? client.monthlyValue;
            const originalCurrencyCode = client.originalCurrencyCode ?? prevCode;
            return {
              ...client,
              originalMonthlyValue,
              originalCurrencyCode,
              monthlyValue: convertCurrencyAmount(
                originalMonthlyValue,
                originalCurrencyCode,
                code,
              ),
            };
          });
          working.currencyCode = code;
        }
        succeed(`Changed workspace currency to ${code}.`);
        break;
      }

      case 'set_theme': {
        const fallback = resolveThemePolarity(handlers.activeThemeVariant);
        const variant = normalizeThemeVariant(payload.themeVariant, fallback);
        handlers.onSelectThemeVariant(variant);
        working.theme = resolveThemePolarity(variant);
        succeed(`Changed theme to ${variant}.`);
        break;
      }

      case 'toggle_module': {
        const moduleId = payload.moduleId;
        if (moduleId !== 'academics' && moduleId !== 'agency' && moduleId !== 'finance') {
          fail('Unsupported module ID.');
          break;
        }
        const currentModules = normalizeEnabledModules(working.enabledModules);
        const currentlyEnabled = currentModules.includes(moduleId);
        const wantEnabled =
          typeof payload.enabled === 'boolean' ? payload.enabled : !currentlyEnabled;
        if (wantEnabled !== currentlyEnabled) {
          working.enabledModules = wantEnabled
            ? normalizeEnabledModules([...currentModules, moduleId])
            : currentModules.filter((m) => m !== moduleId);
        }
        succeed(
          `${moduleId} module ${wantEnabled ? 'enabled' : 'hidden (all records preserved)'}.`,
        );
        break;
      }

      case 'update_preferences': {
        if (!isRecord(payload.patch)) {
          fail('Preference update patch is required.');
          break;
        }
        handlers.onUpdatePreferences?.(payload.patch as Partial<WorkspacePreferences>);
        succeed('Updated workspace preferences.', false);
        break;
      }

      default:
        fail(`Action "${type}" is not supported.`);
        break;
    }
  }

  const summaryText = results.map((r) => r.message).filter(Boolean).join('\n');
  return { nextData: working, results, summaryText, changed };
}
