import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BookmarkCheck,
  CalendarClock,
  Check,
  CheckCircle2,
  Inbox,
  Plus,
  RotateCcw,
  Sparkles,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import { auth } from '../firebase';
import {
  CurrencyCode,
  DomainType,
  OptionalModuleId,
  ProjectOrGoal,
  ProjectStatus,
  ReviewHorizon,
  ReviewLifeAreaScores,
  ReviewRecord,
  TaskItem,
  VaultEntry,
  WorkspaceData,
  WorkspaceView,
} from '../types/os';
import {
  addDaysIso,
  DEFAULT_ENABLED_MODULES,
  getProjectActionStepIds,
  getWeekDaysIso,
  makeSafeId,
  toLocalIsoDate,
} from '../utils/osLogic';
import { readPreferences } from '../utils/preferences';
import {
  listArchivedReviews,
  readLegacyWeeklyReflection,
  readReviewArchive,
  REVIEW_HORIZONS,
} from '../utils/reviewStudio';
import {
  aggregatePeriodAnalytics,
  buildDefaultReviewRecord,
  buildReviewId,
  computeHabitPeriodAdherence,
  computePeriodFocusTelemetry,
  getHorizonChecklist,
  getHorizonPromptSpec,
  getReviewPeriodBounds,
  LIFE_AREA_SCORE_META,
  mergeReviewsWithLegacyArchive,
} from '../utils/reviewStudioLogic';
import { readPlannerOverrides } from '../utils/weeklyPlanner';
import { ActionButton, HeroMetricsRow } from './DesignSystem';
import { PerformanceDomainFilter, PerformanceStudio } from './PerformanceStudio';
import { RadarPoint, WheelOfLifeRadar } from './VisualCharts';

interface WeeklyResetViewProps {
  data: WorkspaceData;
  currencyCode: CurrencyCode;
  enabledModules?: OptionalModuleId[];
  storageScope?: string | null;
  isSignedIn?: boolean;
  onToggleResetStep: (stepId: string) => void;
  onClearResetSteps: () => void;
  onSaveReview: (review: ReviewRecord, toastMessage?: string) => void;
  onNavigate: (view: WorkspaceView) => void;
  onToggleTask?: (taskId: string) => void;
  onRescheduleTask?: (taskId: string, nextDueDate: string) => void;
  onUpdateTask?: (taskId: string, patch: Partial<TaskItem>) => void;
  onAddTask?: (task: TaskItem) => void;
  onDeleteTask?: (taskId: string) => void;
  onUpdateProjectStatus?: (projectId: string, status: ProjectStatus) => void;
  onUpdateProject?: (projectId: string, patch: Partial<ProjectOrGoal>) => void;
  onAddProject?: (project: ProjectOrGoal) => void;
  onAddVault?: (entry: VaultEntry) => void;
  onOpenAssistant?: () => void;
}

const HORIZON_TABS: Array<{ id: ReviewHorizon; label: string; tag: string }> = [
  { id: 'daily', label: 'Daily', tag: 'DAY' },
  { id: 'weekly', label: 'Weekly', tag: 'WK' },
  { id: 'monthly', label: 'Monthly', tag: 'MO' },
  { id: 'quarterly', label: 'Quarterly', tag: 'QTR' },
  { id: 'annual', label: 'Annual', tag: 'YR' },
];

const HORIZON_TAG_MAP: Record<ReviewHorizon, string> = {
  daily: 'DAY',
  weekly: 'WK',
  monthly: 'MO',
  quarterly: 'QTR',
  annual: 'YR',
};

function formatSignedDelta(delta: number | null, suffix = ''): string | undefined {
  if (delta === null) return undefined;
  if (delta === 0) return `0${suffix}`;
  return `${delta > 0 ? '+' : ''}${delta}${suffix}`;
}

function deltaTone(delta: number | null): 'positive' | 'negative' | 'neutral' {
  if (delta === null || delta === 0) return 'neutral';
  return delta > 0 ? 'positive' : 'negative';
}

function formatReviewMarkdown(
  review: ReviewRecord,
  summaryLine: string,
): string {
  const sections: string[] = [
    `# ${review.horizon.toUpperCase()} REVIEW · ${review.periodLabel}`,
    `Period: ${review.startDate} to ${review.endDate}`,
    `Status: ${review.status === 'completed' ? 'Completed' : 'In Progress'}`,
    '',
    `## Snapshot`,
    summaryLine,
  ];
  const pushList = (heading: string, items: string[]) => {
    if (items.length === 0) return;
    sections.push('', `## ${heading}`);
    items.forEach((item) => sections.push(`- ${item}`));
  };
  pushList('Wins & Proof', review.wins);
  pushList('Friction & Root Causes', review.obstacles);
  pushList('Key Lessons', review.lessons);
  pushList('Decisions', review.decisions);
  pushList('Next-Period Priorities', review.nextPriorities);
  if (review.reflectionSummary.trim()) {
    sections.push('', '## Narrative Summary', review.reflectionSummary.trim());
  }
  if (review.aiObservation?.trim()) {
    sections.push('', '## AI Synthesis (Advisory)', review.aiObservation.trim());
  }
  return sections.join('\n');
}

interface StructuredListEditorProps {
  title: string;
  items: string[];
  placeholder: string;
  onChange: (next: string[]) => void;
  maxItems?: number;
  renderRowAction?: (item: string, index: number) => React.ReactNode;
}

const StructuredListEditor: React.FC<StructuredListEditorProps> = ({
  title,
  items,
  placeholder,
  onChange,
  maxItems = 15,
  renderRowAction,
}) => {
  const [draft, setDraft] = useState('');

  const handleAdd = () => {
    const clean = draft.trim().slice(0, 240);
    if (!clean || items.length >= maxItems) return;
    onChange([...items, clean]);
    setDraft('');
  };

  return (
    <div className="border-b border-[var(--border-subtle)] px-5 py-4 last:border-b-0">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <span className="font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
          {title}
        </span>
        <span className="font-mono text-[10px] tabular-nums text-[var(--text-faint)]">
          {items.length}/{maxItems}
        </span>
      </div>

      {items.length > 0 && (
        <ul className="mb-3 space-y-1.5">
          {items.map((item, idx) => (
            <li
              key={`${idx}-${item.slice(0, 16)}`}
              className="group flex min-h-11 items-start justify-between gap-2.5 rounded-[4px] bg-[var(--bg-sunken)]/65 px-3 py-2.5 text-[12px] transition-colors hover:bg-[var(--bg-hover)]/75"
            >
              <div className="flex min-w-0 flex-1 items-start gap-2.5">
                <span className="mt-0.5 font-mono text-[10px] tabular-nums text-[var(--text-faint)]">
                  {String(idx + 1).padStart(2, '0')}
                </span>
                <span className="min-w-0 flex-1 text-[var(--text-primary)] leading-snug break-words">
                  {item}
                </span>
              </div>
              <div className="flex items-center gap-1 shrink-0 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 [@media(hover:none)]:opacity-100">
                {renderRowAction?.(item, idx)}
                <button
                  type="button"
                  onClick={() => onChange(items.filter((_, i) => i !== idx))}
                  aria-label={`Remove item ${idx + 1} from ${title}`}
                  className="inline-flex h-6 w-6 items-center justify-center rounded-[4px] text-[var(--text-faint)] hover:bg-[var(--bg-active)] hover:text-[var(--semantic-danger)] transition-colors cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className="flex items-center gap-2">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleAdd();
            }
          }}
          placeholder={placeholder}
          disabled={items.length >= maxItems}
          className="ui-input h-8 min-w-0 flex-1 rounded-[4px] px-3 text-[12px]"
        />
        <button
          type="button"
          onClick={handleAdd}
          disabled={!draft.trim() || items.length >= maxItems}
          aria-label={`Add to ${title}`}
          className="inline-flex h-8 items-center gap-1 rounded-[4px] border border-[var(--border-default)] bg-[var(--bg-sunken)] px-3 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-40 cursor-pointer shrink-0 transition-colors"
        >
          <Plus className="h-3 w-3" /> Add
        </button>
      </div>
    </div>
  );
};

export const WeeklyResetView: React.FC<WeeklyResetViewProps> = ({
  data,
  currencyCode,
  enabledModules = DEFAULT_ENABLED_MODULES,
  storageScope = null,
  onToggleResetStep,
  onClearResetSteps,
  onSaveReview,
  onNavigate,
  onToggleTask,
  onRescheduleTask,
  onAddTask,
  onDeleteTask,
  onUpdateProjectStatus,
  onUpdateProject,
  onAddVault,
  onOpenAssistant,
}) => {
  const todayIso = useMemo(() => toLocalIsoDate(), []);
  const tomorrowIso = useMemo(() => addDaysIso(todayIso, 1), [todayIso]);
  const weekStartsOn = useMemo(
    () => readPreferences(storageScope).weekStartsOn,
    [storageScope],
  );
  const nextMondayIso = useMemo(() => {
    const thisWeek = getWeekDaysIso(todayIso, weekStartsOn);
    return addDaysIso(thisWeek[0].iso, 7);
  }, [todayIso, weekStartsOn]);

  const [horizon, setHorizon] = useState<ReviewHorizon>('weekly');
  const [anchorIso, setAnchorIso] = useState<string>(todayIso);
  const [timelineScope, setTimelineScope] = useState<'cadence' | 'all'>('cadence');
  const [showAreaRadar, setShowAreaRadar] = useState(false);
  const [studioDomainFilter, setStudioDomainFilter] = useState<PerformanceDomainFilter>('all');
  const triageSectionRef = useRef<HTMLElement | null>(null);

  // Commitment conversion feedback & project target state
  const [convertedPriorityIdx, setConvertedPriorityIdx] = useState<Record<string, string>>({});
  const [goalStepPicker, setGoalStepPicker] = useState<{ reviewId: string; idx: number } | null>(
    null,
  );
  const [selectedGoalId, setSelectedGoalId] = useState<string>('');
  const [commitmentDomain, setCommitmentDomain] = useState<DomainType>('life');

  // Optional AI synthesis state (clearly isolated from recorded data)
  const [aiLoading, setAiLoading] = useState(false);
  const [aiErrorState, setAiErrorState] = useState<{ reviewId: string; text: string } | null>(null);
  const [vaultNoticeState, setVaultNoticeState] = useState<{ reviewId: string; text: string } | null>(
    null,
  );

  const bounds = useMemo(
    () => getReviewPeriodBounds(horizon, anchorIso, weekStartsOn, todayIso),
    [horizon, anchorIso, weekStartsOn, todayIso],
  );
  const prevBounds = useMemo(
    () => getReviewPeriodBounds(horizon, bounds.previousAnchorIso, weekStartsOn, todayIso),
    [horizon, bounds.previousAnchorIso, weekStartsOn, todayIso],
  );
  const nextBounds = useMemo(
    () => getReviewPeriodBounds(horizon, bounds.nextAnchorIso, weekStartsOn, todayIso),
    [horizon, bounds.nextAnchorIso, weekStartsOn, todayIso],
  );

  // Merge Firestore reviews with any historical localStorage entries for zero data loss
  const mergedReviews = useMemo(() => {
    const store = readReviewArchive(storageScope);
    const legacyArchived = listArchivedReviews(store);
    const legacyWeek = readLegacyWeeklyReflection(bounds.startDate);
    const extraLegacy = legacyWeek
      ? [
          {
            horizon: 'weekly' as const,
            periodKey: `weekly:${bounds.startDate}`,
            periodTitle: bounds.periodLabel,
            wins: legacyWeek.wins,
            lessons: '',
            bottleneck: legacyWeek.bottleneck,
            nextFocus: legacyWeek.nextFocus,
            updatedAt: todayIso,
          },
        ]
      : [];
    return mergeReviewsWithLegacyArchive(
      data.reviews,
      [...legacyArchived, ...extraLegacy],
      todayIso,
    );
  }, [data.reviews, storageScope, bounds.startDate, bounds.periodLabel, todayIso]);

  const activeReview: ReviewRecord = useMemo(() => {
    const found = mergedReviews.find((r) => r.periodKey === bounds.periodKey);
    if (found) {
      // Preserve legacy weeklyResetDoneIds on the active current week if stepDoneIds is empty
      if (
        horizon === 'weekly' &&
        bounds.isCurrentPeriod &&
        found.stepDoneIds.length === 0 &&
        data.weeklyResetDoneIds.length > 0
      ) {
        return { ...found, stepDoneIds: data.weeklyResetDoneIds };
      }
      return found;
    }
    const base = buildDefaultReviewRecord(bounds, todayIso);
    if (horizon === 'weekly' && bounds.isCurrentPeriod && data.weeklyResetDoneIds.length > 0) {
      return { ...base, stepDoneIds: data.weeklyResetDoneIds };
    }
    return base;
  }, [mergedReviews, bounds, horizon, data.weeklyResetDoneIds, todayIso]);

  const [summaryDraftState, setSummaryDraftState] = useState<{
    reviewId: string;
    text: string;
  } | null>(null);
  const summaryDraft =
    summaryDraftState?.reviewId === activeReview.id
      ? summaryDraftState.text
      : activeReview.reflectionSummary;
  const vaultNotice =
    vaultNoticeState?.reviewId === activeReview.id ? vaultNoticeState.text : null;
  const aiError = aiErrorState?.reviewId === activeReview.id ? aiErrorState.text : '';
  const goalStepPickerIdx =
    goalStepPicker?.reviewId === activeReview.id ? goalStepPicker.idx : null;

  const plannerOverrides = useMemo(
    () => readPlannerOverrides(storageScope),
    [storageScope],
  );

  const analytics = useMemo(
    () => aggregatePeriodAnalytics(data, bounds, prevBounds, enabledModules, todayIso),
    [data, bounds, prevBounds, enabledModules, todayIso],
  );

  const focusTelemetry = useMemo(
    () =>
      computePeriodFocusTelemetry(
        data,
        bounds.startDate,
        bounds.endDate,
        plannerOverrides.focusBlocks,
      ),
    [data, bounds.startDate, bounds.endDate, plannerOverrides.focusBlocks],
  );

  const prevFocusTelemetry = useMemo(
    () =>
      computePeriodFocusTelemetry(
        data,
        prevBounds.startDate,
        prevBounds.endDate,
        plannerOverrides.focusBlocks,
      ),
    [data, prevBounds.startDate, prevBounds.endDate, plannerOverrides.focusBlocks],
  );

  const habitAdherence = useMemo(
    () => computeHabitPeriodAdherence(data, bounds.startDate, bounds.endDate, todayIso),
    [data, bounds.startDate, bounds.endDate, todayIso],
  );

  const checklistSteps = useMemo(
    () => getHorizonChecklist(horizon, enabledModules),
    [horizon, enabledModules],
  );

  const promptSpec = useMemo(() => getHorizonPromptSpec(horizon), [horizon]);

  // Carry-over tasks: unfinished in period + overdue tasks (deduped)
  const triageTasks = useMemo(() => {
    const seen = new Set<string>();
    const combined: TaskItem[] = [];
    for (const task of [...analytics.unfinishedTasks, ...analytics.overdueTasks]) {
      if (seen.has(task.id)) continue;
      seen.add(task.id);
      combined.push(task);
    }
    return combined;
  }, [analytics.unfinishedTasks, analytics.overdueTasks]);

  const inboxWaitingCount = useMemo(
    () => data.vault.filter((v) => v.kind === 'inbox').length,
    [data.vault],
  );

  const activeGoalsList = useMemo(
    () => data.projects.filter((p) => p.status !== 'completed'),
    [data.projects],
  );
  const effectiveSelectedGoalId = activeGoalsList.some((p) => p.id === selectedGoalId)
    ? selectedGoalId
    : (activeGoalsList[0]?.id ?? '');

  const saveReviewPatch = (patch: Partial<ReviewRecord>, toastMessage?: string) => {
    const updated: ReviewRecord = {
      ...activeReview,
      ...patch,
      id: activeReview.id || buildReviewId(bounds.horizon, bounds.periodKey),
      horizon: bounds.horizon,
      periodKey: bounds.periodKey,
      periodLabel: bounds.periodLabel,
      startDate: bounds.startDate,
      endDate: bounds.endDate,
      updatedDate: todayIso,
    };
    onSaveReview(updated, toastMessage);
  };

  const handleToggleChecklistStep = (stepId: string) => {
    const exists = activeReview.stepDoneIds.includes(stepId);
    const nextSteps = exists
      ? activeReview.stepDoneIds.filter((id) => id !== stepId)
      : [...activeReview.stepDoneIds, stepId];
    saveReviewPatch({ stepDoneIds: nextSteps });

    if (horizon === 'weekly' && bounds.isCurrentPeriod) {
      onToggleResetStep(stepId);
    }
  };

  const handleResetChecklist = () => {
    saveReviewPatch({ stepDoneIds: [] });
    if (horizon === 'weekly' && bounds.isCurrentPeriod) {
      onClearResetSteps();
    }
  };

  const handleToggleCompleteStatus = () => {
    const nextStatus = activeReview.status === 'completed' ? 'in_progress' : 'completed';
    saveReviewPatch(
      { status: nextStatus },
      nextStatus === 'completed'
        ? `Marked ${bounds.shortLabel} review completed`
        : `Reopened ${bounds.shortLabel} review`,
    );
  };

  const handleSaveToVault = () => {
    if (!onAddVault) return;
    const committedReview: ReviewRecord = {
      ...activeReview,
      reflectionSummary: summaryDraft,
      updatedDate: todayIso,
    };
    const summaryLine = [
      `Tasks: ${analytics.current.tasksCompleted}/${analytics.current.tasksDue} (${analytics.current.completionRate ?? '—'}%)`,
      `Habits: ${analytics.current.habitCheckIns} logs (${analytics.current.habitAdherenceRate ?? '—'}%)`,
      `Focus logged: ${focusTelemetry.formattedLoggedHours ?? 'Unlogged'}`,
      `Active goals: ${activeGoalsList.length}`,
    ].join(' · ');
    onAddVault({
      id: makeSafeId('vault'),
      kind: 'journal',
      title: `${promptSpec.label} Review · ${bounds.periodLabel}`,
      body: formatReviewMarkdown(committedReview, summaryLine),
      topic: `${promptSpec.label} Review`,
      areaId: 'personal_dev',
      favorite: false,
      status: 'active',
      createdDate: todayIso,
    });
    setVaultNoticeState({
      reviewId: activeReview.id,
      text: 'Snapshot archived to Knowledge Vault.',
    });
  };

  const handleMoveTaskToInbox = (task: TaskItem) => {
    if (!onAddVault || !onDeleteTask) return;
    const recordDate = bounds.endDate < todayIso ? bounds.endDate : todayIso;
    onAddVault({
      id: makeSafeId('vault'),
      kind: 'inbox',
      title: task.title,
      body: `Triaged from ${bounds.periodLabel} review (previous due date: ${task.dueDate || 'none'}).`,
      topic: 'Carry-over Triage',
      areaId: task.areaId || 'personal_dev',
      favorite: false,
      status: 'to_review',
      createdDate: recordDate >= bounds.startDate ? recordDate : bounds.endDate,
    });
    onDeleteTask(task.id);
  };

  const handleDropTriageTask = (task: TaskItem) => {
    if (!onDeleteTask) return;
    if (onAddVault) {
      const recordDate = bounds.endDate < todayIso ? bounds.endDate : todayIso;
      onAddVault({
        id: makeSafeId('vault'),
        kind: 'inbox',
        title: task.title,
        body: `Dropped from ${bounds.periodLabel} review triage (previous due date: ${task.dueDate || 'none'}).`,
        topic: 'Carry-over Triage',
        areaId: task.areaId || 'personal_dev',
        favorite: false,
        status: 'archived',
        createdDate: recordDate >= bounds.startDate ? recordDate : bounds.endDate,
      });
    }
    onDeleteTask(task.id);
  };

  const handleCreateTaskFromPriority = (priorityText: string, index: number) => {
    if (!onAddTask || !priorityText.trim()) return;
    const dueIso = horizon === 'daily' ? tomorrowIso : nextBounds.startDate;
    onAddTask({
      id: makeSafeId('task'),
      title: priorityText.trim().slice(0, 200),
      domain: commitmentDomain,
      status: 'todo',
      priority: 'high',
      dueDate: dueIso,
      areaId:
        commitmentDomain === 'agency'
          ? 'business_agency'
          : commitmentDomain === 'student'
            ? 'studies'
            : 'personal_dev',
      isExam: false,
    });
    setConvertedPriorityIdx((prev) => ({
      ...prev,
      [`${activeReview.id}:${index}`]: `Task (${dueIso})`,
    }));
  };

  const handleAttachPriorityToGoal = (priorityText: string, index: number) => {
    if (!onUpdateProject || !effectiveSelectedGoalId || !priorityText.trim()) return;
    const target = data.projects.find((p) => p.id === effectiveSelectedGoalId);
    if (!target || target.actionSteps.length >= 15) return;
    const existingIds = getProjectActionStepIds(target);
    const nextStepId = makeSafeId('step');
    onUpdateProject(target.id, {
      actionSteps: [...target.actionSteps, priorityText.trim().slice(0, 150)],
      actionStepIds: [...existingIds, nextStepId],
    });
    setConvertedPriorityIdx((prev) => ({
      ...prev,
      [`${activeReview.id}:${index}`]: `Step -> ${target.title.slice(0, 18)}`,
    }));
    setGoalStepPicker(null);
  };

  const handleGenerateAiSynthesis = async () => {
    const currentUser = auth.currentUser;
    if (!currentUser) {
      setAiErrorState({
        reviewId: activeReview.id,
        text: 'Sign in to generate an AI synthesis grounded in your recorded workspace metrics.',
      });
      return;
    }
    setAiLoading(true);
    setAiErrorState(null);
    try {
      const idToken = await currentUser.getIdToken();
      const prompt = [
        `Provide a concise, grounded ${promptSpec.label.toLowerCase()} operational synthesis for "${bounds.periodLabel}" (${bounds.startDate} to ${bounds.endDate}).`,
        'Use ONLY the recorded telemetry below. Separate factual observations from 2-3 high-leverage recommendations.',
        JSON.stringify({
          telemetry: {
            tasksCompleted: analytics.current.tasksCompleted,
            tasksDue: analytics.current.tasksDue,
            completionRate: analytics.current.completionRate,
            prevTasksCompleted: analytics.previous.tasksCompleted,
            habitCheckIns: analytics.current.habitCheckIns,
            habitAdherenceRate: analytics.current.habitAdherenceRate,
            loggedFocusMinutes: focusTelemetry.loggedMinutes,
            timedBlocksCount: focusTelemetry.timedBlocksCount,
            overdueTasksCount: analytics.overdueTasks.length,
            stalledProjectsCount: analytics.stalledProjects.length,
          },
          reflection: {
            wins: activeReview.wins,
            obstacles: activeReview.obstacles,
            lessons: activeReview.lessons,
            decisions: activeReview.decisions,
            nextPriorities: activeReview.nextPriorities,
            summary: summaryDraft,
          },
        }),
      ].join('\n\n');

      const res = await fetch('/api/assistant', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ message: prompt, context: { activeView: 'reset', todayIso } }),
      });
      const payload = (await res.json().catch(() => ({}))) as { reply?: string; error?: string };
      if (!res.ok || !payload.reply) {
        throw new Error(payload.error || `AI synthesis request failed (${res.status})`);
      }
      saveReviewPatch({ aiObservation: payload.reply.trim().slice(0, 2000) });
    } catch (err) {
      setAiErrorState({
        reviewId: activeReview.id,
        text: err instanceof Error ? err.message : 'Could not reach AI synthesis service.',
      });
    } finally {
      setAiLoading(false);
    }
  };

  // Timeline items: current draft + historical reviews with period-over-period delta
  const timelineItems = useMemo(() => {
    const baseList = mergedReviews.filter(
      (r) => timelineScope === 'all' || r.horizon === horizon,
    );
    const hasCurrentInList = baseList.some((r) => r.periodKey === bounds.periodKey);
    const listWithCurrent = hasCurrentInList ? baseList : [activeReview, ...baseList];

    return listWithCurrent
      .slice()
      .sort((a, b) => b.startDate.localeCompare(a.startDate))
      .map((item) => {
        const itemBounds = getReviewPeriodBounds(item.horizon, item.startDate, weekStartsOn, todayIso);
        const itemPrevBounds = getReviewPeriodBounds(
          item.horizon,
          itemBounds.previousAnchorIso,
          weekStartsOn,
          todayIso,
        );
        const itemAnalytics = aggregatePeriodAnalytics(
          data,
          itemBounds,
          itemPrevBounds,
          enabledModules,
          todayIso,
        );
        const deltaTasks =
          itemAnalytics.current.tasksCompleted - itemAnalytics.previous.tasksCompleted;
        return {
          review: item,
          bounds: itemBounds,
          tasksDone: itemAnalytics.current.tasksCompleted,
          deltaTasks,
        };
      });
  }, [mergedReviews, timelineScope, horizon, bounds.periodKey, activeReview, weekStartsOn, todayIso, data, enabledModules]);

  const checklistDoneCount = checklistSteps.filter((s) =>
    activeReview.stepDoneIds.includes(s.id),
  ).length;

  const taskRateDelta =
    analytics.current.completionRate !== null && analytics.previous.completionRate !== null
      ? analytics.current.completionRate - analytics.previous.completionRate
      : null;
  const habitRateDelta =
    analytics.current.habitAdherenceRate !== null && analytics.previous.habitAdherenceRate !== null
      ? analytics.current.habitAdherenceRate - analytics.previous.habitAdherenceRate
      : null;

  const areaRadarPoints: RadarPoint[] = useMemo(
    () =>
      LIFE_AREA_SCORE_META.map((area) => ({
        label: area.shortLabel,
        score: ((activeReview.areaScores?.[area.key] ?? 5) * 10),
      })),
    [activeReview.areaScores],
  );

  return (
    <div className="oryn-module oryn-module--review oryn-doc-wide space-y-5 pb-12">
      {/* 1. EDITORIAL HEADER */}
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
        <div className="min-w-0 space-y-1">
          <p className="font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-[var(--text-muted)]">
            06 / REFLECTION · {promptSpec.depthTag.toUpperCase()}
          </p>
          <h1 className="text-[24px] font-semibold tracking-[-0.025em] text-[var(--text-primary)] leading-tight">
            Review Studio
          </h1>
          <p className="text-[13px] text-[var(--text-muted)]">{promptSpec.cadenceDescription}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Period Navigator */}
          <div className="oryn-surface flex items-center overflow-hidden rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-x divide-[var(--border-subtle)]">
            <button
              type="button"
              onClick={() => setAnchorIso(bounds.previousAnchorIso)}
              aria-label={`Previous ${horizon} period`}
              className="inline-flex h-8 w-8 items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
            </button>
            <span className="px-3.5 font-mono text-[11px] font-medium tabular-nums text-[var(--text-primary)] whitespace-nowrap">
              {bounds.periodLabel}
            </span>
            {!bounds.isCurrentPeriod && (
              <button
                type="button"
                onClick={() => setAnchorIso(todayIso)}
                className="px-2.5 h-8 font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--accent-primary)] hover:bg-[var(--bg-hover)] cursor-pointer transition-colors"
              >
                Current
              </button>
            )}
            <button
              type="button"
              onClick={() => setAnchorIso(bounds.nextAnchorIso)}
              aria-label={`Next ${horizon} period`}
              className="inline-flex h-8 w-8 items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
            >
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Completion Status Toggle */}
          <button
            type="button"
            onClick={handleToggleCompleteStatus}
            aria-pressed={activeReview.status === 'completed'}
            className={`inline-flex h-8 items-center gap-1.5 rounded-[4px] border px-3 font-mono text-[10.5px] uppercase tracking-[0.06em] transition-colors cursor-pointer ${
              activeReview.status === 'completed'
                ? 'border-[var(--semantic-success)]/35 bg-[var(--semantic-success-soft)] text-[var(--chart-income)]'
                : 'border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
            }`}
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>{activeReview.status === 'completed' ? 'Completed' : 'In Progress'}</span>
          </button>

          {onAddVault && (
            <ActionButton
              variant="secondary"
              size="sm"
              onClick={handleSaveToVault}
            >
              <BookmarkCheck className="h-3.5 w-3.5" />
              <span>Save to Vault</span>
            </ActionButton>
          )}
        </div>
      </header>

      {vaultNotice && (
        <div className="oryn-surface flex items-center justify-between gap-2 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 text-[12px] text-[var(--text-primary)]">
          <span>{vaultNotice}</span>
          <button
            type="button"
            onClick={() => onNavigate('vault')}
            className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--accent-primary)] hover:underline cursor-pointer"
          >
            Open Knowledge Vault <ArrowUpRight className="h-3 w-3" />
          </button>
        </div>
      )}

      {/* 2. MULTI-CADENCE SWITCHER */}
      <div
        role="tablist"
        aria-label="Review cadence"
        className="oryn-surface grid grid-cols-2 sm:grid-cols-5 gap-1 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1"
      >
        {HORIZON_TABS.map((tab) => {
          const active = horizon === tab.id;
          const completedCount = mergedReviews.filter(
            (r) => r.horizon === tab.id && r.status === 'completed',
          ).length;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setHorizon(tab.id)}
              className={`flex items-center justify-between gap-2 rounded-[4px] border px-3 py-2 text-left transition-all cursor-pointer ${
                active
                  ? 'border-[var(--border-subtle)] bg-[var(--bg-floating)] text-[var(--text-primary)] shadow-[var(--surface-highlight)]'
                  : 'border-transparent text-[var(--text-muted)] hover:bg-[var(--bg-hover)]/65 hover:text-[var(--text-primary)]'
              }`}
            >
              <div className="min-w-0">
                <span
                  className={`block font-mono text-[10px] uppercase tracking-[0.08em] ${
                    active ? 'text-[var(--accent-primary)]' : 'text-[var(--text-faint)]'
                  }`}
                >
                  {tab.tag}
                </span>
                <span className="block truncate text-[12px] font-medium">{tab.label}</span>
              </div>
              <span className="hidden sm:inline font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                {completedCount}
              </span>
            </button>
          );
        })}
      </div>

      {/* 3. EQUAL-WIDTH 4-COLUMN LIVE TELEMETRY BAR */}
      <HeroMetricsRow
        items={[
          {
            label: 'Tasks Completed',
            value: analytics.current.tasksCompleted,
            delta: formatSignedDelta(taskRateDelta, '%'),
            deltaTone: deltaTone(taskRateDelta),
            subtext:
              analytics.current.tasksDue > 0
                ? `${analytics.current.completionRate ?? 0}% of ${analytics.current.tasksDue} scheduled`
                : 'No tasks due in period',
          },
          {
            label: 'Habit Consistency',
            value:
              analytics.current.habitAdherenceRate !== null
                ? `${analytics.current.habitAdherenceRate}%`
                : '—',
            delta: formatSignedDelta(habitRateDelta, '%'),
            deltaTone: deltaTone(habitRateDelta),
            subtext:
              analytics.current.habitPossible > 0
                ? `${analytics.current.habitCheckIns}/${analytics.current.habitPossible} logs recorded`
                : 'No active habits',
          },
          {
            label: 'Focus / Scheduled Hours',
            value: focusTelemetry.formattedLoggedHours ?? '—',
            subtext:
              focusTelemetry.timedBlocksCount > 0
                ? `${focusTelemetry.completedBlocksCount}/${focusTelemetry.timedBlocksCount} timed blocks completed`
                : 'No timed blocks logged',
          },
          {
            label: 'Active Goals',
            value: activeGoalsList.length,
            subtext:
              analytics.avgGoalProgress !== null
                ? `${analytics.avgGoalProgress}% avg progress${analytics.stalledProjects.length > 0 ? ` · ${analytics.stalledProjects.length} stalled` : ''}`
                : analytics.stalledProjects.length > 0
                  ? `${analytics.stalledProjects.length} stalled`
                  : 'No active goals',
          },
        ]}
      />

      {/* 3B. MULTI-DOMAIN EXECUTION RADAR & TASK FLOW SANKEY DIAGNOSTICS */}
      <PerformanceStudio
        data={data}
        currencyCode={currencyCode}
        enabledModules={enabledModules}
        bounds={bounds}
        prevBounds={prevBounds}
        analytics={analytics}
        habitAdherence={habitAdherence}
        focusTelemetry={focusTelemetry}
        prevFocusTelemetry={prevFocusTelemetry}
        focusBlocks={plannerOverrides.focusBlocks}
        domainFilter={studioDomainFilter}
        onChangeDomainFilter={setStudioDomainFilter}
        sectionMode="diagrams"
        onJumpToTriage={() =>
          triageSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
        }
        onUpdateProjectStatus={onUpdateProjectStatus}
        onNavigate={onNavigate}
      />

      {/* 4. THREE-REGION ARCHITECTURAL WORKSPACE */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* LEFT RAIL — REVIEW TIMELINE & AUDIT PROTOCOL */}
        <aside className="xl:col-span-3 space-y-6">
          {/* Review Timeline & History */}
          <section
            aria-label="Review timeline and history"
            className="oryn-surface overflow-hidden rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
          >
            <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-5 py-4">
              <div>
                <p className="font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
                  TIMELINE
                </p>
                <h2 className="mt-0.5 text-[13px] font-semibold text-[var(--text-primary)]">
                  Review history
                </h2>
              </div>
              <div className="flex items-center gap-0.5 rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-sunken)] p-0.5">
                <button
                  type="button"
                  onClick={() => setTimelineScope('cadence')}
                  className={`rounded-[3px] px-2 py-0.5 font-mono text-[10px] uppercase transition-colors cursor-pointer ${
                    timelineScope === 'cadence'
                      ? 'bg-[var(--bg-floating)] text-[var(--text-primary)] shadow-[var(--surface-highlight)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {HORIZON_TAG_MAP[horizon]}
                </button>
                <button
                  type="button"
                  onClick={() => setTimelineScope('all')}
                  className={`rounded-[3px] px-2 py-0.5 font-mono text-[10px] uppercase transition-colors cursor-pointer ${
                    timelineScope === 'all'
                      ? 'bg-[var(--bg-floating)] text-[var(--text-primary)] shadow-[var(--surface-highlight)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  All
                </button>
              </div>
            </div>

            <div className="max-h-[360px] overflow-y-auto p-2 space-y-1">
              {timelineItems.map(({ review, bounds: itemBounds, tasksDone, deltaTasks }) => {
                const isSelected = review.periodKey === bounds.periodKey;
                return (
                  <button
                    key={review.periodKey}
                    type="button"
                    onClick={() => {
                      setHorizon(review.horizon);
                      setAnchorIso(review.startDate || itemBounds.startDate);
                    }}
                    className={`w-full rounded-[4px] border px-3 py-2.5 text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-[var(--border-subtle)] bg-[var(--bg-floating)] shadow-[var(--surface-highlight)]'
                        : 'border-transparent hover:bg-[var(--bg-hover)]/75'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
                      <span className="uppercase tracking-[0.07em] text-[var(--text-muted)]">
                        {HORIZON_TAG_MAP[review.horizon]} · {itemBounds.shortLabel}
                      </span>
                      <span
                        className={
                          review.status === 'completed'
                            ? 'text-[var(--chart-income)]'
                            : 'text-[var(--text-faint)]'
                        }
                      >
                        {review.status === 'completed' ? 'DONE' : 'DRAFT'}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-[12px] font-medium text-[var(--text-primary)]">
                      {review.periodLabel || itemBounds.periodLabel}
                    </p>
                    <div className="mt-1 flex items-center justify-between font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
                      <span>{tasksDone} tasks done</span>
                      <span
                        className={
                          deltaTasks > 0
                            ? 'text-[var(--chart-income)]'
                            : deltaTasks < 0
                              ? 'text-[var(--chart-expense)]'
                              : 'text-[var(--text-faint)]'
                        }
                      >
                        {deltaTasks > 0 ? `+${deltaTasks}` : deltaTasks} vs prior
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Cadence Audit Protocol Checklist */}
          <section
            aria-label="Cadence audit protocol"
            className="oryn-surface overflow-hidden rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
          >
            <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-5 py-4">
              <div>
                <p className="font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
                  CADENCE PROTOCOL
                </p>
                <h2 className="mt-0.5 text-[13px] font-semibold text-[var(--text-primary)]">
                  {promptSpec.label} checklist
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-[11px] tabular-nums text-[var(--text-primary)]">
                  {checklistDoneCount}/{checklistSteps.length}
                </span>
                {activeReview.stepDoneIds.length > 0 && (
                  <button
                    type="button"
                    onClick={handleResetChecklist}
                    aria-label="Reset checklist steps"
                    title="Reset checks"
                    className="inline-flex h-6 w-6 items-center justify-center rounded-[4px] border border-[var(--border-subtle)] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
                  >
                    <RotateCcw className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>

            <div className="h-[2px] w-full bg-[var(--bg-sunken)]">
              <div
                className="h-full bg-[var(--accent-primary)] transition-all duration-300"
                style={{
                  width: `${checklistSteps.length ? (checklistDoneCount / checklistSteps.length) * 100 : 0}%`,
                }}
              />
            </div>

            <div className="p-2 space-y-1">
              {checklistSteps.map((step) => {
                const checked = activeReview.stepDoneIds.includes(step.id);
                return (
                  <button
                    key={step.id}
                    type="button"
                    role="checkbox"
                    aria-checked={checked}
                    onClick={() => handleToggleChecklistStep(step.id)}
                    className="flex min-h-11 w-full items-start gap-2.5 rounded-[4px] px-3 py-2.5 text-left hover:bg-[var(--bg-hover)]/75 transition-colors cursor-pointer"
                  >
                    <span
                      className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-[3px] border transition-colors ${
                        checked
                          ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--text-on-accent)]'
                          : 'border-[var(--border-strong)] bg-transparent'
                      }`}
                    >
                      {checked && <Check className="h-2.5 w-2.5" strokeWidth={2.5} />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-[12px] font-medium leading-snug ${
                          checked
                            ? 'line-through text-[var(--text-muted)]'
                            : 'text-[var(--text-primary)]'
                        }`}
                      >
                        {step.title}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[var(--text-faint)] leading-snug">
                        {step.detail}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </aside>

        {/* MAIN LEFT COLUMN — LIVE AUDIT & CARRY-OVER TRIAGE */}
        <div className="xl:col-span-5 space-y-6">
          <PerformanceStudio
            data={data}
            currencyCode={currencyCode}
            enabledModules={enabledModules}
            bounds={bounds}
            prevBounds={prevBounds}
            analytics={analytics}
            habitAdherence={habitAdherence}
            focusTelemetry={focusTelemetry}
            prevFocusTelemetry={prevFocusTelemetry}
            focusBlocks={plannerOverrides.focusBlocks}
            domainFilter={studioDomainFilter}
            onChangeDomainFilter={setStudioDomainFilter}
            sectionMode="audit"
            onUpdateProjectStatus={onUpdateProjectStatus}
            onNavigate={onNavigate}
          />

          {/* Carry-Over Triage Board */}
          <section
            ref={triageSectionRef}
            aria-label="Carry-over triage board"
            className="oryn-surface overflow-hidden rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-5 py-4">
              <div>
                <p className="font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
                  CARRY-OVER TRIAGE BOARD
                </p>
                <h2 className="mt-0.5 text-[13px] font-semibold text-[var(--text-primary)]">
                  Unfinished &amp; overdue items ({triageTasks.length})
                </h2>
              </div>
              {inboxWaitingCount > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigate('inbox')}
                  className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--accent-primary)] hover:underline cursor-pointer"
                >
                  {inboxWaitingCount} in Inbox <ArrowUpRight className="h-3 w-3" />
                </button>
              )}
            </div>

            {triageTasks.length === 0 ? (
              <div className="px-5 py-6 text-[12px] text-[var(--text-muted)]">
                Zero carry-over or overdue tasks for {bounds.shortLabel}. Runway is clear.
              </div>
            ) : (
              <div className="p-2 space-y-1">
                {triageTasks.slice(0, 12).map((task) => {
                  const isOverdue = task.dueDate < todayIso;
                  const targetDate = horizon === 'daily' ? tomorrowIso : nextMondayIso;
                  return (
                    <div
                      key={task.id}
                      className="group flex min-h-11 flex-wrap sm:flex-nowrap items-center justify-between gap-3 rounded-[4px] px-3 py-2.5 text-[12px] transition-colors hover:bg-[var(--bg-hover)]/75"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium text-[var(--text-primary)]">
                          {task.title}
                        </p>
                        <p className="mt-0.5 font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
                          <span className="uppercase">{task.domain}</span>
                          <span> · </span>
                          <span className={isOverdue ? 'text-[var(--chart-expense)]' : ''}>
                            Due {task.dueDate || 'unscheduled'}
                          </span>
                          {task.priority !== 'normal' && <span> · {task.priority.toUpperCase()}</span>}
                        </p>
                      </div>

                      <div className="flex items-center gap-1 shrink-0 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 [@media(hover:none)]:opacity-100">
                        {onToggleTask && (
                          <button
                            type="button"
                            onClick={() => onToggleTask(task.id)}
                            title="Mark done"
                            className="inline-flex h-7 items-center gap-1 rounded-[4px] border border-[var(--border-default)] bg-[var(--bg-sunken)] px-2 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
                          >
                            <Check className="h-3 w-3" /> Done
                          </button>
                        )}
                        {onRescheduleTask && (
                          <button
                            type="button"
                            onClick={() => onRescheduleTask(task.id, targetDate)}
                            title={`Reschedule to ${targetDate}`}
                            className="inline-flex h-7 items-center gap-1 rounded-[4px] border border-[var(--border-default)] bg-[var(--bg-sunken)] px-2 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
                          >
                            <CalendarClock className="h-3 w-3" /> {promptSpec.triageActionLabel}
                          </button>
                        )}
                        {onAddVault && onDeleteTask && (
                          <button
                            type="button"
                            onClick={() => handleMoveTaskToInbox(task)}
                            title="Move back to Inbox"
                            className="inline-flex h-7 items-center gap-1 rounded-[4px] border border-[var(--border-default)] bg-[var(--bg-sunken)] px-2 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
                          >
                            <Inbox className="h-3 w-3" /> Inbox
                          </button>
                        )}
                        {onDeleteTask && (
                          <button
                            type="button"
                            onClick={() => handleDropTriageTask(task)}
                            title="Drop task"
                            aria-label={`Drop ${task.title}`}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-[4px] border border-[var(--border-default)] bg-[var(--bg-sunken)] text-[var(--text-muted)] hover:border-[var(--semantic-danger)]/50 hover:text-[var(--semantic-danger)] cursor-pointer transition-colors"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* MAIN RIGHT COLUMN — STRUCTURED REFLECTION & COMMITMENTS */}
        <div className="xl:col-span-4 space-y-6">
          {/* Guided Reflection Prompts */}
          <section
            aria-label="Structured reflection"
            className="oryn-surface overflow-hidden rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
          >
            <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-5 py-4">
              <div>
                <p className="font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
                  STRUCTURED REFLECTION
                </p>
                <h2 className="mt-0.5 text-[13px] font-semibold text-[var(--text-primary)]">
                  {promptSpec.label} debrief
                </h2>
              </div>
              <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--text-faint)]">
                Synced · {activeReview.updatedDate || todayIso}
              </span>
            </div>

            <StructuredListEditor
              title={promptSpec.winsTitle}
              items={activeReview.wins}
              placeholder={promptSpec.winsPlaceholder}
              onChange={(wins) => saveReviewPatch({ wins })}
            />
            <StructuredListEditor
              title={promptSpec.obstaclesTitle}
              items={activeReview.obstacles}
              placeholder={promptSpec.obstaclesPlaceholder}
              onChange={(obstacles) => saveReviewPatch({ obstacles })}
            />
            <StructuredListEditor
              title={promptSpec.lessonsTitle}
              items={activeReview.lessons}
              placeholder={promptSpec.lessonsPlaceholder}
              onChange={(lessons) => saveReviewPatch({ lessons })}
            />
            <StructuredListEditor
              title={promptSpec.decisionsTitle}
              items={activeReview.decisions}
              placeholder={promptSpec.decisionsPlaceholder}
              onChange={(decisions) => saveReviewPatch({ decisions })}
            />

            <div className="border-t border-[var(--border-subtle)] px-5 py-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
                  {promptSpec.summaryTitle}
                </span>
                <span className="font-mono text-[10px] tabular-nums text-[var(--text-faint)]">
                  {summaryDraft.length}/2000
                </span>
              </div>
              <textarea
                rows={3}
                value={summaryDraft}
                onChange={(e) =>
                  setSummaryDraftState({
                    reviewId: activeReview.id,
                    text: e.target.value.slice(0, 2000),
                  })
                }
                onBlur={() => {
                  if (summaryDraft !== activeReview.reflectionSummary) {
                    saveReviewPatch({ reflectionSummary: summaryDraft });
                  }
                  setSummaryDraftState(null);
                }}
                placeholder={promptSpec.summaryPlaceholder}
                className="ui-input w-full rounded-[4px] px-3 py-2.5 text-[12px] leading-relaxed"
              />
            </div>

            {/* Energy / Focus / Alignment Calibration for Weekly+ */}
            {promptSpec.showRatings && (
              <div className="border-t border-[var(--border-subtle)] px-5 py-4 space-y-3">
                <p className="font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
                  Self-calibration (1–5)
                </p>
                <div className="grid grid-cols-3 gap-2.5">
                  {(
                    [
                      { key: 'energyRating', label: 'Energy' },
                      { key: 'focusRating', label: 'Focus' },
                      { key: 'alignmentRating', label: 'Align' },
                    ] as const
                  ).map((metric) => {
                    const currentVal = activeReview[metric.key];
                    return (
                      <div key={metric.key} className="space-y-1.5">
                        <span className="block font-mono text-[10px] uppercase text-[var(--text-faint)]">
                          {metric.label}
                        </span>
                        <div className="grid grid-cols-5 gap-0.5 rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-sunken)] p-0.5">
                          {[1, 2, 3, 4, 5].map((n) => {
                            const selected = currentVal === n;
                            return (
                              <button
                                key={n}
                                type="button"
                                onClick={() => saveReviewPatch({ [metric.key]: n })}
                                className={`h-6 rounded-[3px] font-mono text-[10px] tabular-nums cursor-pointer transition-colors ${
                                  selected
                                    ? 'bg-[var(--accent-primary)] text-[var(--text-on-accent)] font-semibold'
                                    : 'text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                                }`}
                              >
                                {n}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Quarterly / Annual Life-Area Matrix */}
            {promptSpec.showAreaScores && (
              <div className="border-t border-[var(--border-subtle)] px-5 py-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
                    Life-area calibration (1–10)
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowAreaRadar((v) => !v)}
                    className="font-mono text-[10px] uppercase text-[var(--accent-primary)] hover:underline cursor-pointer"
                  >
                    {showAreaRadar ? 'Sliders' : 'Radar'}
                  </button>
                </div>

                {showAreaRadar ? (
                  <WheelOfLifeRadar points={areaRadarPoints} compact />
                ) : (
                  <div className="grid grid-cols-2 gap-x-4 gap-y-2.5">
                    {LIFE_AREA_SCORE_META.map((area) => {
                      const val = activeReview.areaScores?.[area.key] ?? 5;
                      return (
                        <label key={area.key} className="space-y-1 text-[11px]">
                          <span className="flex items-center justify-between text-[var(--text-secondary)]">
                            <span>{area.shortLabel}</span>
                            <span className="font-mono tabular-nums text-[var(--text-primary)]">
                              {val}/10
                            </span>
                          </span>
                          <input
                            type="range"
                            min={1}
                            max={10}
                            value={val}
                            onChange={(e) => {
                              const nextScores: ReviewLifeAreaScores = {
                                ...(activeReview.areaScores ?? {}),
                                [area.key]: Number(e.target.value),
                              };
                              saveReviewPatch({ areaScores: nextScores });
                            }}
                            className="w-full accent-[var(--accent-primary)]"
                          />
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Actionable Next-Period Priorities */}
          <section
            aria-label="Actionable next-period priorities"
            className="oryn-surface overflow-hidden rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-5 py-4">
              <div>
                <p className="font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
                  NEXT-PERIOD COMMITMENTS
                </p>
                <h2 className="mt-0.5 text-[13px] font-semibold text-[var(--text-primary)]">
                  Convert priorities into tasks or goals
                </h2>
              </div>
              <select
                value={commitmentDomain}
                onChange={(e) => setCommitmentDomain(e.target.value as DomainType)}
                aria-label="Default domain for created tasks"
                className="ui-input h-7 rounded-[4px] px-2.5 font-mono text-[10px] uppercase"
              >
                <option value="life">Personal</option>
                {enabledModules.includes('academics') && <option value="student">Study</option>}
                {enabledModules.includes('agency') && <option value="agency">Agency</option>}
              </select>
            </div>

            <StructuredListEditor
              title={promptSpec.prioritiesTitle}
              items={activeReview.nextPriorities}
              placeholder={promptSpec.prioritiesPlaceholder}
              onChange={(nextPriorities) => saveReviewPatch({ nextPriorities })}
              renderRowAction={(priorityText, idx) => {
                const badge = convertedPriorityIdx[`${activeReview.id}:${idx}`];
                return (
                  <div className="flex items-center gap-1">
                    {badge && (
                      <span className="font-mono text-[10px] text-[var(--chart-income)] mr-1">
                        {badge}
                      </span>
                    )}
                    {onAddTask && (
                      <button
                        type="button"
                        onClick={() => handleCreateTaskFromPriority(priorityText, idx)}
                        title="Create scheduled task"
                        className="inline-flex h-6 items-center gap-1 rounded-[4px] border border-[var(--border-default)] bg-[var(--bg-sunken)] px-2 font-mono text-[10px] text-[var(--text-secondary)] hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
                      >
                        + Task
                      </button>
                    )}
                    {onUpdateProject && activeGoalsList.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setGoalStepPicker(
                            goalStepPickerIdx === idx
                              ? null
                              : { reviewId: activeReview.id, idx },
                          )
                        }
                        title="Attach as step on an active goal"
                        className="inline-flex h-6 items-center gap-1 rounded-[4px] border border-[var(--border-default)] bg-[var(--bg-sunken)] px-2 font-mono text-[10px] text-[var(--text-secondary)] hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
                      >
                        <Target className="h-2.5 w-2.5" /> Goal
                      </button>
                    )}
                  </div>
                );
              }}
            />

            {goalStepPickerIdx !== null && activeGoalsList.length > 0 && (
              <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-sunken)] px-5 py-3.5 space-y-2">
                <p className="font-mono text-[10px] uppercase tracking-[0.07em] text-[var(--text-muted)]">
                  Append step #{goalStepPickerIdx + 1} to active goal
                </p>
                <div className="flex items-center gap-2">
                  <select
                    value={effectiveSelectedGoalId}
                    onChange={(e) => setSelectedGoalId(e.target.value)}
                    className="ui-input h-8 min-w-0 flex-1 rounded-[4px] px-2.5 text-[11px]"
                  >
                    {activeGoalsList.map((proj) => (
                      <option key={proj.id} value={proj.id}>
                        {proj.title} ({proj.actionSteps.length}/15 steps)
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() =>
                      handleAttachPriorityToGoal(
                        activeReview.nextPriorities[goalStepPickerIdx] ?? '',
                        goalStepPickerIdx,
                      )
                    }
                    className="h-8 rounded-[4px] border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 text-[11px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer transition-colors"
                  >
                    Attach
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Optional AI Period Synthesis (strictly separated from recorded data) */}
          <section
            aria-label="AI period synthesis"
            className="oryn-surface overflow-hidden rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
          >
            <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-5 py-4">
              <div>
                <p className="font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
                  AI SYNTHESIS · SEPARATE FROM TELEMETRY
                </p>
                <h2 className="mt-0.5 text-[13px] font-semibold text-[var(--text-primary)]">
                  Period executive brief
                </h2>
              </div>
              <div className="flex items-center gap-1.5">
                {onOpenAssistant && (
                  <button
                    type="button"
                    onClick={onOpenAssistant}
                    className="inline-flex h-7 items-center gap-1 rounded-[4px] border border-[var(--border-default)] px-2.5 font-mono text-[10px] uppercase text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
                  >
                    Assistant
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleGenerateAiSynthesis}
                  disabled={aiLoading}
                  className="inline-flex h-7 items-center gap-1 rounded-[4px] border border-[var(--border-default)] bg-[var(--bg-floating)] px-2.5 font-mono text-[10px] uppercase text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-50 cursor-pointer transition-colors"
                >
                  <Sparkles className="h-3 w-3 text-[var(--accent-primary)]" />
                  {aiLoading ? 'Synthesizing...' : activeReview.aiObservation ? 'Refresh' : 'Synthesize'}
                </button>
              </div>
            </div>

            <div className="px-5 py-4 text-[12px]">
              {aiError && (
                <p className="text-[11px] text-[var(--semantic-danger)]">{aiError}</p>
              )}
              {activeReview.aiObservation ? (
                <div className="space-y-3">
                  <p className="whitespace-pre-wrap leading-relaxed text-[var(--text-secondary)]">
                    {activeReview.aiObservation}
                  </p>
                  <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-2.5 font-mono text-[10px] text-[var(--text-faint)]">
                    <span>AI-generated interpretation of recorded metrics</span>
                    <button
                      type="button"
                      onClick={() => saveReviewPatch({ aiObservation: '' })}
                      className="hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                </div>
              ) : (
                !aiError && (
                  <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
                    Optionally synthesize recorded execution metrics and your written debrief into a concise 3-point brief.
                  </p>
                )
              )}
            </div>
          </section>
        </div>
      </div>

      {/* Preserve unused import guard check if any horizon metadata is referenced */}
      <span className="sr-only">{REVIEW_HORIZONS.length}</span>
    </div>
  );
};
