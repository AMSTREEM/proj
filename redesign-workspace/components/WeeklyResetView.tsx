import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BookmarkCheck,
  CalendarClock,
  CheckCircle2,
  Compass,
  Flame,
  RefreshCw,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { motion, useReducedMotion } from 'motion/react';
import { auth } from '../firebase';
import { WEEKLY_RESET_STEPS } from '../data/seedData';
import {
  CurrencyCode,
  OptionalModuleId,
  ProjectStatus,
  TaskItem,
  VaultEntry,
  WorkspaceData,
  WorkspaceView,
} from '../types/os';
import {
  addDaysIso,
  DEFAULT_ENABLED_MODULES,
  formatCurrency,
  getWeekDaysIso,
  makeSafeId,
  toLocalIsoDate,
} from '../utils/osLogic';
import { SPRING_SNAPPY } from '../utils/motionConfig';
import {
  computeHorizonMetrics,
  formatReviewForVault,
  getHorizonMeta,
  listArchivedReviews,
  readLegacyWeeklyReflection,
  readReviewArchive,
  REVIEW_HORIZONS,
  ReviewArchiveStore,
  ReviewHorizon,
  ReviewReflectionEntry,
  shiftHorizonAnchor,
  upsertReviewEntry,
  writeReviewArchive,
} from '../utils/reviewStudio';
import { MotionProgressBar, SegmentedControl } from './MotionPrimitives';
import {
  ConsistencyHeatmap,
  RadarPoint,
  WheelOfLifeRadar,
} from './VisualCharts';
import {
  ActionButton,
  CompletionRing,
  DomainDot,
  EmptyState,
  IconButton,
  StatusGlyph,
  ViewHeader,
} from './DesignSystem';

interface WeeklyResetViewProps {
  data: WorkspaceData;
  currencyCode: CurrencyCode;
  enabledModules?: OptionalModuleId[];
  storageScope?: string | null;
  isSignedIn?: boolean;
  onToggleResetStep: (stepId: string) => void;
  onClearResetSteps: () => void;
  onNavigate: (view: WorkspaceView) => void;
  onToggleTask?: (taskId: string) => void;
  onRescheduleTask?: (taskId: string, nextDueDate: string) => void;
  onUpdateTask?: (taskId: string, patch: Partial<TaskItem>) => void;
  onAddTask?: (task: TaskItem) => void;
  onUpdateProjectStatus?: (projectId: string, status: ProjectStatus) => void;
  onAddVault?: (entry: VaultEntry) => void;
  onOpenAssistant?: () => void;
}

interface ReflectionDraft {
  wins: string;
  lessons: string;
  bottleneck: string;
  nextFocus: string;
}

function deltaTone(delta: number | null): string {
  if (delta === null || delta === 0) return 'text-[var(--text-muted)]';
  return delta > 0 ? 'text-[var(--chart-income)]' : 'text-[var(--chart-expense)]';
}

function formatSignedDelta(delta: number | null, suffix = ''): string {
  if (delta === null) return '—';
  if (delta === 0) return `0${suffix}`;
  return `${delta > 0 ? '+' : ''}${delta}${suffix}`;
}

export const WeeklyResetView: React.FC<WeeklyResetViewProps> = ({
  data,
  currencyCode,
  enabledModules = DEFAULT_ENABLED_MODULES,
  storageScope = null,
  isSignedIn = false,
  onToggleResetStep,
  onClearResetSteps,
  onNavigate,
  onToggleTask,
  onRescheduleTask,
  onUpdateProjectStatus,
  onAddVault,
  onOpenAssistant,
}) => {
  const todayIso = toLocalIsoDate();
  const tomorrowIso = addDaysIso(todayIso, 1);
  const nextMondayIso = useMemo(() => {
    const thisWeek = getWeekDaysIso(todayIso, 'mon');
    return addDaysIso(thisWeek[0].iso, 7);
  }, [todayIso]);
  const reducedMotion = Boolean(useReducedMotion());

  const [horizon, setHorizon] = useState<ReviewHorizon>('weekly');
  const [anchorIso, setAnchorIso] = useState<string>(todayIso);
  const [visualMode, setVisualMode] = useState<'balance' | 'discipline'>('balance');
  const [archiveOpen, setArchiveOpen] = useState(false);

  const [archiveStore, setArchiveStore] = useState<ReviewArchiveStore>(() =>
    readReviewArchive(storageScope),
  );
  const [vaultSavedNotice, setVaultSavedNotice] = useState<string | null>(null);

  // Real Gemini synthesis state (strictly separated from recorded workspace metrics)
  const [aiStatus, setAiStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [aiSummary, setAiSummary] = useState<string>('');
  const [aiError, setAiError] = useState<string>('');

  useEffect(() => {
    setArchiveStore(readReviewArchive(storageScope));
  }, [storageScope]);

  const metrics = useMemo(
    () =>
      computeHorizonMetrics({
        data,
        horizon,
        anchorIso,
        todayIso,
        enabledModules,
      }),
    [data, horizon, anchorIso, todayIso, enabledModules],
  );

  const horizonMeta = useMemo(() => getHorizonMeta(horizon), [horizon]);
  const { periodKey, title: periodTitle } = metrics.bounds;

  // Resolve draft for the active horizon + periodKey (with legacy migration for weekly)
  const activeSavedEntry = archiveStore.entriesByKey[periodKey];
  const [draft, setDraft] = useState<ReflectionDraft>(() => {
    if (activeSavedEntry) {
      return {
        wins: activeSavedEntry.wins,
        lessons: activeSavedEntry.lessons,
        bottleneck: activeSavedEntry.bottleneck,
        nextFocus: activeSavedEntry.nextFocus,
      };
    }
    if (horizon === 'weekly') {
      const legacy = readLegacyWeeklyReflection(metrics.bounds.startIso);
      if (legacy) {
        return {
          wins: legacy.wins,
          lessons: '',
          bottleneck: legacy.bottleneck,
          nextFocus: legacy.nextFocus,
        };
      }
    }
    return { wins: '', lessons: '', bottleneck: '', nextFocus: '' };
  });

  // Sync draft when switching periodKey / horizon / scope
  useEffect(() => {
    const existing = archiveStore.entriesByKey[periodKey];
    if (existing) {
      setDraft({
        wins: existing.wins,
        lessons: existing.lessons,
        bottleneck: existing.bottleneck,
        nextFocus: existing.nextFocus,
      });
    } else if (horizon === 'weekly') {
      const legacy = readLegacyWeeklyReflection(metrics.bounds.startIso);
      setDraft(
        legacy
          ? {
              wins: legacy.wins,
              lessons: '',
              bottleneck: legacy.bottleneck,
              nextFocus: legacy.nextFocus,
            }
          : { wins: '', lessons: '', bottleneck: '', nextFocus: '' },
      );
    } else {
      setDraft({ wins: '', lessons: '', bottleneck: '', nextFocus: '' });
    }
    setVaultSavedNotice(null);
    setAiStatus('idle');
    setAiSummary('');
    setAiError('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [periodKey, horizon, storageScope]);

  const persistReflection = (nextDraft: ReflectionDraft, savedToVaultId?: string) => {
    const hasContent = Boolean(
      nextDraft.wins.trim() ||
        nextDraft.lessons.trim() ||
        nextDraft.bottleneck.trim() ||
        nextDraft.nextFocus.trim(),
    );
    if (!hasContent && !archiveStore.entriesByKey[periodKey]) return;
    const nextStore = upsertReviewEntry(archiveStore, {
      horizon,
      periodKey,
      periodTitle,
      wins: nextDraft.wins,
      lessons: nextDraft.lessons,
      bottleneck: nextDraft.bottleneck,
      nextFocus: nextDraft.nextFocus,
      savedToVaultId,
    });
    setArchiveStore(nextStore);
    writeReviewArchive(storageScope, nextStore);
  };

  const handleFieldChange = (field: keyof ReflectionDraft, value: string) => {
    const nextDraft = { ...draft, [field]: value };
    setDraft(nextDraft);
    persistReflection(nextDraft);
  };

  const handleSaveToVault = () => {
    if (!onAddVault) return;
    const vaultId = makeSafeId('vault');
    const body = formatReviewForVault(
      {
        horizon,
        periodTitle,
        ...draft,
      },
      metrics,
      currencyCode,
    );
    onAddVault({
      id: vaultId,
      kind: 'journal',
      title: `${horizonMeta.label} Review · ${periodTitle}`,
      body,
      topic: `${horizonMeta.label} Review`,
      areaId: 'personal_dev',
      favorite: false,
      status: 'active',
      createdDate: todayIso,
    });
    persistReflection(draft, vaultId);
    setVaultSavedNotice('Saved journal snapshot to Knowledge Vault.');
  };

  const handleGenerateAiSynthesis = async () => {
    const currentUser = auth.currentUser;
    if (!currentUser) {
      setAiStatus('error');
      setAiError('Sign in to generate an AI synthesis from your recorded workspace metrics.');
      return;
    }

    setAiStatus('loading');
    setAiError('');
    try {
      const idToken = await currentUser.getIdToken();
      const prompt = [
        `Provide a concise, grounded ${horizonMeta.label.toLowerCase()} operational review for "${periodTitle}" (${metrics.bounds.startIso} to ${metrics.bounds.endIso}).`,
        'Use ONLY recorded metrics below. Separate factual observations from recommended next steps (3 bullets max).',
        JSON.stringify({
          tasks: metrics.tasks,
          habits: metrics.habits,
          gym: metrics.gym,
          finance: metrics.finance.enabled ? metrics.finance : undefined,
          diagnostics: {
            overdueCount: metrics.diagnostics.overdueCount,
            dueTodayCount: metrics.diagnostics.dueTodayCount,
            inboxWaitingCount: metrics.diagnostics.inboxWaitingCount,
            stalledProjects: metrics.projects.stalledCount,
          },
          userReflection: draft,
        }),
      ].join('\n\n');

      const res = await fetch('/api/assistant', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          message: prompt,
          today: todayIso,
          includeWorkspaceContext: true,
          responseStyle: 'concise analytical review',
          runtimeContext: {
            activeView: 'reset',
            horizon,
            periodKey,
          },
          workspaceContext: {
            tasks: data.tasks.slice(0, 60),
            projects: data.projects.slice(0, 30),
            habits: data.habits.slice(0, 25),
          },
        }),
      });

      const payload = (await res.json().catch(() => ({}))) as {
        reply?: string;
        error?: string;
      };
      if (!res.ok) {
        setAiStatus('error');
        setAiError(payload.error || 'Could not generate review synthesis.');
        return;
      }

      setAiSummary(payload.reply || 'Review synthesis ready.');
      setAiStatus('ready');
    } catch (err) {
      setAiStatus('error');
      setAiError(err instanceof Error ? err.message : 'Request failed.');
    }
  };

  const archivedList = useMemo(() => listArchivedReviews(archiveStore), [archiveStore]);

  const radarPoints = useMemo<RadarPoint[]>(
    () => metrics.areaRadar.map((pt) => ({ label: pt.label, score: pt.score })),
    [metrics.areaRadar],
  );

  const completedReset = data.weeklyResetDoneIds.length;
  const resetPct = Math.round((completedReset / WEEKLY_RESET_STEPS.length) * 100);

  const jumpToArchived = (entry: ReviewReflectionEntry) => {
    setHorizon(entry.horizon);
    // Extract ISO anchor from periodKey if possible
    const suffix = entry.periodKey.split(':')[1] ?? '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(suffix)) {
      setAnchorIso(suffix);
    } else if (/^\d{4}-\d{2}$/.test(suffix)) {
      setAnchorIso(`${suffix}-15`);
    } else if (/^\d{4}-Q([1-4])$/.test(suffix)) {
      const [yr, qStr] = suffix.split('-Q');
      const monthNum = String((Number(qStr) - 1) * 3 + 1).padStart(2, '0');
      setAnchorIso(`${yr}-${monthNum}-15`);
    } else if (/^\d{4}$/.test(suffix)) {
      setAnchorIso(`${suffix}-06-15`);
    }
    setArchiveOpen(false);
  };

  return (
    <div className="oryn-module oryn-module--review oryn-doc-wide space-y-7 pb-12">
      <ViewHeader
        entity="accent"
        icon={<RefreshCw className="h-5 w-5" strokeWidth={1.6} />}
        title="Review studio"
        subtitle="Multi-horizon diagnostics, period comparisons, reflection boards, and commitment triage."
        rightSlot={
          <div className="flex flex-wrap items-center gap-2">
            <ActionButton
              size="sm"
              variant="secondary"
              icon={<Archive className="h-3.5 w-3.5" />}
              onClick={() => setArchiveOpen((v) => !v)}
            >
              Archive ({archivedList.length})
            </ActionButton>
            {onAddVault && (
              <ActionButton
                size="sm"
                variant="primary"
                icon={<BookmarkCheck className="h-3.5 w-3.5" />}
                onClick={handleSaveToVault}
              >
                Save to Vault
              </ActionButton>
            )}
          </div>
        }
      />

      {/* Horizon Switcher + Period Navigator Bar */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-[var(--radius-panel)] border border-[var(--border-default)] bg-[var(--bg-surface)] p-4">
        <div className="flex flex-wrap items-center gap-3">
          <SegmentedControl<ReviewHorizon>
            layoutId="review-horizon-tabs"
            ariaLabel="Review time horizon"
            value={horizon}
            onChange={(next) => setHorizon(next)}
            options={REVIEW_HORIZONS.map((h) => ({ id: h.id, label: h.label }))}
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="text-right hidden sm:block">
            <p className="text-[13px] font-semibold text-[var(--text-primary)]">{periodTitle}</p>
            <p data-num="" className="font-mono text-[11px] text-[var(--text-muted)]">
              {metrics.bounds.startIso} → {metrics.bounds.endIso} · Day {metrics.bounds.elapsedDays} of{' '}
              {metrics.bounds.totalDays}
            </p>
          </div>
          <div className="inline-flex items-center gap-1 rounded-[var(--radius-control)] border border-[var(--border-default)] bg-[var(--bg-sunken)] p-0.5">
            <IconButton
              size="xs"
              aria-label={`Previous ${horizonMeta.shortLabel.toLowerCase()}`}
              onClick={() => setAnchorIso((cur) => shiftHorizonAnchor(cur, horizon, -1))}
            >
              <ArrowLeft className="h-3.5 w-3.5" />
            </IconButton>
            <button
              type="button"
              onClick={() => setAnchorIso(todayIso)}
              className="px-2.5 py-1 text-[12px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] rounded-[6px] transition-colors whitespace-nowrap cursor-pointer"
            >
              Current
            </button>
            <IconButton
              size="xs"
              aria-label={`Next ${horizonMeta.shortLabel.toLowerCase()}`}
              onClick={() => setAnchorIso((cur) => shiftHorizonAnchor(cur, horizon, 1))}
            >
              <ArrowRight className="h-3.5 w-3.5" />
            </IconButton>
          </div>
        </div>
      </section>

      {vaultSavedNotice && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-[var(--radius-control)] border border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] px-3.5 py-2 text-[12px] text-[var(--text-primary)]"
        >
          <span>{vaultSavedNotice}</span>
          <button
            type="button"
            onClick={() => onNavigate('vault')}
            className="font-medium text-[var(--accent-primary)] underline cursor-pointer"
          >
            Open Vault →
          </button>
        </div>
      )}

      {/* Expandable Archive Drawer */}
      {archiveOpen && (
        <section className="rounded-[var(--radius-panel)] border border-[var(--border-default)] bg-[var(--bg-elevated)] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
                Saved review archive
              </h2>
              <p className="text-[12px] text-[var(--text-muted)]">
                Jump back into past daily, weekly, monthly, quarterly, or annual logs.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setArchiveOpen(false)}
              className="text-[12px] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              Close
            </button>
          </div>
          {archivedList.length === 0 ? (
            <p className="text-[12px] text-[var(--text-muted)] py-2">
              No saved reflections yet. Fill out any prompt below and it will archive automatically.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
              {archivedList.map((entry) => (
                <button
                  key={entry.periodKey}
                  type="button"
                  onClick={() => jumpToArchived(entry)}
                  className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-left hover:border-[var(--border-strong)] transition-colors cursor-pointer space-y-1"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-semibold uppercase tracking-wide text-[var(--accent-primary)]">
                      {getHorizonMeta(entry.horizon).label}
                    </span>
                    <span className="font-mono text-[var(--text-muted)]">
                      {entry.updatedAt.slice(0, 10)}
                    </span>
                  </div>
                  <p className="text-[13px] font-semibold text-[var(--text-primary)] truncate">
                    {entry.periodTitle}
                  </p>
                  <p className="text-[12px] text-[var(--text-secondary)] line-clamp-2">
                    {entry.wins || entry.nextFocus || entry.lessons || entry.bottleneck}
                  </p>
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Recorded Telemetry Cards with Period-over-Period Deltas */}
      <section aria-label="Recorded Workspace Telemetry" className="space-y-2">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-[13px] font-semibold uppercase tracking-[0.05em] text-[var(--text-muted)]">
            Recorded workspace telemetry · {periodTitle}
          </h2>
          <span className="text-[11px] text-[var(--text-faint)]">
            Strictly derived from saved records · {metrics.bounds.comparisonLabel} ({metrics.bounds.prevTitle})
          </span>
        </div>

        <div
          className={`grid grid-cols-2 gap-3 ${
            metrics.finance.enabled ? 'lg:grid-cols-5' : 'lg:grid-cols-4'
          }`}
        >
          <div className="rounded-[var(--radius-surface)] border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 space-y-1.5">
            <p className="text-[12px] text-[var(--text-muted)]">Tasks completed</p>
            <div className="flex items-baseline justify-between gap-2">
              <span data-num="" className="font-mono text-[24px] font-semibold tabular-nums text-[var(--text-primary)]">
                {metrics.tasks.completedCount}
                <span className="text-[15px] text-[var(--text-faint)]">/{metrics.tasks.dueCount}</span>
              </span>
              <span data-num="" className={`font-mono text-[11px] font-medium tabular-nums ${deltaTone(metrics.tasks.rateDelta)}`}>
                {metrics.tasks.completionRate !== null
                  ? `${metrics.tasks.completionRate}% (${formatSignedDelta(metrics.tasks.rateDelta, '%')})`
                  : 'No dated tasks'}
              </span>
            </div>
            <p className="text-[11px] text-[var(--text-faint)]">
              Prior window: {metrics.tasks.prevCompletedCount}/{metrics.tasks.prevDueCount} done
            </p>
          </div>

          <div className="rounded-[var(--radius-surface)] border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 space-y-1.5">
            <p className="text-[12px] text-[var(--text-muted)]">Habit check-ins</p>
            <div className="flex items-baseline justify-between gap-2">
              <span data-num="" className="font-mono text-[24px] font-semibold tabular-nums text-[var(--text-primary)]">
                {metrics.habits.adherenceRate !== null
                  ? `${metrics.habits.adherenceRate}%`
                  : metrics.habits.loggedSessions}
              </span>
              <span data-num="" className={`font-mono text-[11px] font-medium tabular-nums ${deltaTone(metrics.habits.adherenceDelta)}`}>
                {metrics.habits.adherenceDelta !== null
                  ? formatSignedDelta(metrics.habits.adherenceDelta, '%')
                  : `${metrics.habits.loggedSessions} logs`}
              </span>
            </div>
            <p className="text-[11px] text-[var(--text-faint)]">
              Prior window: {metrics.habits.prevLoggedSessions} logs · {metrics.habits.explicitMissed} missed
            </p>
          </div>

          <div className="rounded-[var(--radius-surface)] border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 space-y-1.5">
            <p className="text-[12px] text-[var(--text-muted)]">Gym sessions</p>
            <div className="flex items-baseline justify-between gap-2">
              <span data-num="" className="font-mono text-[24px] font-semibold tabular-nums text-[var(--text-primary)]">
                {metrics.gym.sessionsCount}
              </span>
              <span data-num="" className={`font-mono text-[11px] font-medium tabular-nums ${deltaTone(metrics.gym.delta)}`}>
                {formatSignedDelta(metrics.gym.delta)} vs prior
              </span>
            </div>
            <p className="text-[11px] text-[var(--text-faint)]">
              Prior window: {metrics.gym.prevSessionsCount} logged
            </p>
          </div>

          {metrics.finance.enabled && (
            <div className="rounded-[var(--radius-surface)] border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 space-y-1.5">
              <p className="text-[12px] text-[var(--text-muted)]">Period net cashflow</p>
              <div className="flex items-baseline justify-between gap-2">
                <span
                  data-num=""
                  className={`font-mono text-[22px] font-semibold tabular-nums ${
                    metrics.finance.net >= 0
                      ? 'text-[var(--chart-income)]'
                      : 'text-[var(--chart-expense)]'
                  }`}
                >
                  {formatCurrency(metrics.finance.net, currencyCode, { signed: true, compact: true })}
                </span>
                <span data-num="" className={`font-mono text-[11px] font-medium tabular-nums ${deltaTone(metrics.finance.netDelta)}`}>
                  {formatCurrency(metrics.finance.netDelta, currencyCode, { signed: true, compact: true })}
                </span>
              </div>
              <p className="text-[11px] text-[var(--text-faint)]">
                In {formatCurrency(metrics.finance.income, currencyCode, { compact: true })} · Out{' '}
                {formatCurrency(metrics.finance.expense, currencyCode, { compact: true })}
              </p>
            </div>
          )}

          <div className="rounded-[var(--radius-surface)] border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 space-y-1.5">
            <p className="text-[12px] text-[var(--text-muted)]">Active goals & carry-over</p>
            <div className="flex items-baseline justify-between gap-2">
              <span data-num="" className="font-mono text-[24px] font-semibold tabular-nums text-[var(--text-primary)]">
                {metrics.projects.avgProgress !== null ? `${metrics.projects.avgProgress}%` : '—'}
              </span>
              <span
                data-num=""
                className={`font-mono text-[11px] font-medium tabular-nums ${
                  metrics.diagnostics.overdueCount > 0
                    ? 'text-[var(--semantic-danger)]'
                    : 'text-[var(--text-muted)]'
                }`}
              >
                {metrics.diagnostics.overdueCount} overdue
              </span>
            </div>
            <p className="text-[11px] text-[var(--text-faint)]">
              {metrics.projects.totalActive} active · {metrics.projects.stalledCount} need focus
            </p>
          </div>
        </div>
      </section>

      {/* Interactive Analytics Row: Period Execution Chart + Area Balance / 28-Day Discipline */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-[var(--radius-panel)] border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                {horizonMeta.label} Execution Rhythm
              </h2>
              <p className="text-[12px] text-[var(--text-muted)]">
                Tasks completed, due load, habit check-offs, and training sessions inside {periodTitle}
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-sm bg-[var(--entity-student)]" />
                Tasks done
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[var(--accent-primary)]" />
                Habits
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-sm bg-[var(--entity-health)]" />
                Gym
              </span>
            </div>
          </div>

          <div className="h-[240px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={metrics.timeline} margin={{ top: 10, right: 10, left: -14, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 4" vertical={false} stroke="var(--border-subtle)" />
                <XAxis
                  dataKey="label"
                  tick={{ fill: 'var(--text-muted)', fontSize: 11, fontFamily: 'var(--font-mono)' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: 'var(--text-muted)', fontSize: 11, fontFamily: 'var(--font-mono)' }}
                  axisLine={false}
                  tickLine={false}
                />
                <RechartsTooltip
                  cursor={{ fill: 'var(--bg-hover)' }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const row = payload[0].payload as (typeof metrics.timeline)[number];
                    return (
                      <div className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-floating)] px-3 py-2 text-[11.5px] font-mono tabular-nums space-y-1 shadow-[var(--shadow-md)]">
                        <p className="text-[var(--text-muted)]">{row.label}</p>
                        <p className="text-[var(--text-primary)]">
                          Tasks: {row.tasksDone}/{row.tasksDue}
                        </p>
                        <p className="text-[var(--text-primary)]">Habits: {row.habitLogs}</p>
                        <p className="text-[var(--text-primary)]">Gym: {row.gymSessions}</p>
                      </div>
                    );
                  }}
                />
                <Bar
                  dataKey="tasksDone"
                  barSize={14}
                  radius={[4, 4, 0, 0]}
                  fill="var(--entity-student)"
                  fillOpacity={0.8}
                  isAnimationActive={!reducedMotion}
                />
                <Bar
                  dataKey="gymSessions"
                  barSize={10}
                  radius={[4, 4, 0, 0]}
                  fill="var(--entity-health)"
                  fillOpacity={0.8}
                  isAnimationActive={!reducedMotion}
                />
                <Line
                  type="monotone"
                  dataKey="habitLogs"
                  stroke="var(--accent-primary)"
                  strokeWidth={2}
                  dot={{ r: 3, fill: 'var(--accent-primary)' }}
                  isAnimationActive={!reducedMotion}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-[var(--radius-panel)] border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                {visualMode === 'balance' ? 'Life-Area Balance' : '28-Day Discipline'}
              </h2>
              <p className="text-[12px] text-[var(--text-muted)]">
                {visualMode === 'balance'
                  ? 'Execution across tracked life areas (untracked areas omitted)'
                  : 'Rolling 28-day combined habit and task cadence'}
              </p>
            </div>
            <SegmentedControl<'balance' | 'discipline'>
              layoutId="review-visual-toggle"
              ariaLabel="Select diagnostic chart"
              value={visualMode}
              onChange={setVisualMode}
              options={[
                { id: 'balance', label: 'Balance' },
                { id: 'discipline', label: 'Heatmap' },
              ]}
            />
          </div>

          {visualMode === 'balance' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              {radarPoints.length >= 3 ? (
                <WheelOfLifeRadar points={radarPoints} compact />
              ) : (
                <div className="min-h-44 flex flex-col items-center justify-center text-center px-3 rounded-lg border border-dashed border-[var(--border-subtle)]">
                  <Compass className="h-5 w-5 text-[var(--text-muted)]" />
                  <p className="text-[12px] font-medium text-[var(--text-secondary)] mt-2">
                    Need 3+ tracked areas
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)] mt-1">
                    Assign tasks or milestones across 3 areas for radar view.
                  </p>
                </div>
              )}

              <div className="space-y-2.5">
                {metrics.areaRadar.length === 0 ? (
                  <p className="text-[12px] text-[var(--text-muted)]">
                    No recorded area execution data yet.
                  </p>
                ) : (
                  metrics.areaRadar.map((pt) => (
                    <div key={pt.areaId} className="space-y-1">
                      <div className="flex items-center justify-between text-[12px]">
                        <span className="font-medium text-[var(--text-secondary)]">{pt.label}</span>
                        <span data-num="" className="font-mono text-[11px] font-semibold tabular-nums text-[var(--text-primary)]">
                          {pt.completedUnits}/{pt.trackedUnits} · {pt.score}%
                        </span>
                      </div>
                      <MotionProgressBar percent={pt.score} accent="accent" />
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : (
            <ConsistencyHeatmap habits={data.habits} tasks={data.tasks} />
          )}
        </div>
      </div>

      {/* Main Split Studio: Left = Reflection Boards + Sunday Audit; Right = Triage + Review Intelligence */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Structured Reflection Studio & Weekly Audit Checklist */}
        <div className="lg:col-span-6 space-y-6">
          <section className="rounded-[var(--radius-panel)] border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                  {horizonMeta.label} Reflection Board
                </h2>
                <p className="text-[12px] text-[var(--text-muted)]">
                  Auto-saved locally per period for {periodTitle}
                </p>
              </div>
              <span className="font-mono text-[11px] text-[var(--text-faint)]">
                {periodKey}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1.5">
                <label htmlFor="rev-wins" className="flex items-center gap-1.5 text-[12px] font-medium text-[var(--text-secondary)]">
                  <Flame className="h-3.5 w-3.5 text-[var(--chart-income)]" />
                  <span>{horizonMeta.winsPrompt}</span>
                </label>
                <textarea
                  id="rev-wins"
                  rows={3}
                  value={draft.wins}
                  onChange={(e) => handleFieldChange('wins', e.target.value)}
                  placeholder="Concrete wins and shipped milestones..."
                  className="ui-input w-full px-2.5 py-2 text-[13px]"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="rev-lessons" className="flex items-center gap-1.5 text-[12px] font-medium text-[var(--text-secondary)]">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                  <span>{horizonMeta.lessonsPrompt}</span>
                </label>
                <textarea
                  id="rev-lessons"
                  rows={3}
                  value={draft.lessons}
                  onChange={(e) => handleFieldChange('lessons', e.target.value)}
                  placeholder="What worked reliably and why..."
                  className="ui-input w-full px-2.5 py-2 text-[13px]"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="rev-bottleneck" className="flex items-center gap-1.5 text-[12px] font-medium text-[var(--text-secondary)]">
                  <AlertTriangle className="h-3.5 w-3.5 text-[var(--semantic-warning)]" />
                  <span>{horizonMeta.bottleneckPrompt}</span>
                </label>
                <textarea
                  id="rev-bottleneck"
                  rows={3}
                  value={draft.bottleneck}
                  onChange={(e) => handleFieldChange('bottleneck', e.target.value)}
                  placeholder="Carry-over friction or energy leaks..."
                  className="ui-input w-full px-2.5 py-2 text-[13px]"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="rev-next" className="flex items-center gap-1.5 text-[12px] font-medium text-[var(--text-secondary)]">
                  <ArrowUpRight className="h-3.5 w-3.5 text-[var(--entity-life)]" />
                  <span>{horizonMeta.nextFocusPrompt}</span>
                </label>
                <textarea
                  id="rev-next"
                  rows={3}
                  value={draft.nextFocus}
                  onChange={(e) => handleFieldChange('nextFocus', e.target.value)}
                  placeholder="Clear non-negotiables to schedule next..."
                  className="ui-input w-full px-2.5 py-2 text-[13px]"
                />
              </div>
            </div>
          </section>

          {/* Sunday Weekly Operational Audit Checklist (preserves weeklyResetDoneIds) */}
          <section className="rounded-[var(--radius-panel)] border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                  Operational reset checklist
                </h2>
                <p className="text-[12px] text-[var(--text-muted)]">
                  6-step workspace hygiene sweep synced to your profile
                </p>
              </div>
              <div className="flex items-center gap-2.5">
                <CompletionRing percent={resetPct} size={24} />
                <span data-num="" className="font-mono text-[13px] font-semibold tabular-nums text-[var(--text-primary)]">
                  {resetPct}%
                </span>
                <ActionButton variant="secondary" size="xs" onClick={onClearResetSteps}>
                  <RotateCcw className="h-3 w-3" />
                  <span>Reset</span>
                </ActionButton>
              </div>
            </div>

            <MotionProgressBar percent={resetPct} accent={resetPct === 100 ? 'success' : 'accent'} heightClass="h-1" />

            <ul className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
              {WEEKLY_RESET_STEPS.map((step, idx) => {
                const checked = data.weeklyResetDoneIds.includes(step.id);
                return (
                  <li key={step.id}>
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.995 }}
                      transition={SPRING_SNAPPY}
                      onClick={() => onToggleResetStep(step.id)}
                      aria-pressed={checked}
                      className="w-full py-2.5 px-2 -mx-2 rounded-md flex items-start gap-2.5 text-left hover:bg-[var(--bg-hover)]/50 transition-colors cursor-pointer"
                    >
                      <StatusGlyph status={checked ? 'done' : 'todo'} className="mt-0.5" />
                      <div className="min-w-0">
                        <p
                          className={`text-[13px] font-medium transition-colors ${
                            checked
                              ? 'line-through text-[var(--text-muted)]'
                              : 'text-[var(--text-primary)]'
                          }`}
                        >
                          <span className="font-mono text-[11px] tabular-nums text-[var(--text-faint)] mr-1.5">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          {step.title}
                        </p>
                        <p className="text-[12px] text-[var(--text-muted)] mt-0.5 leading-relaxed">
                          {step.detail}
                        </p>
                      </div>
                    </motion.button>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>

        {/* Right: Carry-Over Diagnostics, Triage Queue & Review Intelligence */}
        <div className="lg:col-span-6 space-y-6">
          {/* Diagnostics + Unfinished Commitments Triage */}
          <section className="rounded-[var(--radius-panel)] border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                  Carry-over diagnostics & commitment triage
                </h2>
                <p className="text-[12px] text-[var(--text-muted)]">
                  Resolve overdue tasks, unactioned goals, and pending follow-ups directly
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('inbox')}
                className="text-[12px] font-medium text-[var(--accent-primary)] hover:underline cursor-pointer"
              >
                Inbox ({metrics.diagnostics.inboxWaitingCount}) →
              </button>
            </div>

            <div className="grid grid-cols-4 gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-sunken)] p-2.5 text-center">
              <div>
                <p className="text-[11px] text-[var(--text-muted)]">Overdue</p>
                <p data-num="" className={`font-mono text-[16px] font-semibold tabular-nums ${metrics.diagnostics.overdueCount > 0 ? 'text-[var(--semantic-danger)]' : 'text-[var(--text-primary)]'}`}>
                  {metrics.diagnostics.overdueCount}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[var(--text-muted)]">Stale 7d+</p>
                <p data-num="" className="font-mono text-[16px] font-semibold tabular-nums text-[var(--text-primary)]">
                  {metrics.diagnostics.staleTasksCount}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[var(--text-muted)]">Stalled goals</p>
                <p data-num="" className="font-mono text-[16px] font-semibold tabular-nums text-[var(--text-primary)]">
                  {metrics.projects.stalledCount}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[var(--text-muted)]">Follow-ups</p>
                <p data-num="" className="font-mono text-[16px] font-semibold tabular-nums text-[var(--text-primary)]">
                  {metrics.diagnostics.overdueFollowupsCount}
                </p>
              </div>
            </div>

            {metrics.diagnostics.triageQueue.length === 0 ? (
              <EmptyState
                artwork="tasks"
                title="Zero unresolved carry-overs"
                description="All dated tasks, goal milestones, and follow-ups are up to date."
              />
            ) : (
              <ul className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)] max-h-[380px] overflow-y-auto pr-1">
                {metrics.diagnostics.triageQueue.slice(0, 14).map((item) => (
                  <li key={item.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <DomainDot domain={item.domain} />
                        <span className="truncate text-[13px] font-medium text-[var(--text-primary)]">
                          {item.title}
                        </span>
                      </div>
                      <p className="text-[11px] font-mono text-[var(--text-muted)] truncate pl-3.5">
                        {item.detail}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1 shrink-0">
                      {item.kind === 'task' && (
                        <>
                          {onToggleTask && (
                            <button
                              type="button"
                              onClick={() => onToggleTask(item.sourceId)}
                              className="rounded border border-[var(--border-default)] px-2 py-1 text-[11px] font-medium text-[var(--text-primary)] hover:border-[var(--accent-primary-border)] hover:bg-[var(--accent-primary-soft)] transition-colors cursor-pointer"
                            >
                              Done
                            </button>
                          )}
                          {onRescheduleTask && item.dueDate !== todayIso && (
                            <button
                              type="button"
                              onClick={() => onRescheduleTask(item.sourceId, todayIso)}
                              className="rounded border border-[var(--border-subtle)] px-2 py-1 text-[11px] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] cursor-pointer"
                            >
                              Today
                            </button>
                          )}
                          {onRescheduleTask && (
                            <button
                              type="button"
                              onClick={() => onRescheduleTask(item.sourceId, tomorrowIso)}
                              className="rounded border border-[var(--border-subtle)] px-2 py-1 text-[11px] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] cursor-pointer"
                            >
                              Tomorrow
                            </button>
                          )}
                          {onRescheduleTask && (
                            <button
                              type="button"
                              onClick={() => onRescheduleTask(item.sourceId, nextMondayIso)}
                              title={`Move to next Monday (${nextMondayIso})`}
                              className="rounded border border-[var(--border-subtle)] px-2 py-1 text-[11px] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] cursor-pointer"
                            >
                              <CalendarClock className="inline h-3 w-3 mr-0.5" />
                              Next wk
                            </button>
                          )}
                        </>
                      )}

                      {item.kind === 'project' && (
                        <>
                          {onUpdateProjectStatus && (
                            <>
                              <button
                                type="button"
                                onClick={() => onUpdateProjectStatus(item.sourceId, 'completed')}
                                className="rounded border border-[var(--border-default)] px-2 py-1 text-[11px] font-medium text-[var(--text-primary)] hover:bg-[var(--accent-primary-soft)] cursor-pointer"
                              >
                                Complete
                              </button>
                              <button
                                type="button"
                                onClick={() => onUpdateProjectStatus(item.sourceId, 'on_hold')}
                                className="rounded border border-[var(--border-subtle)] px-2 py-1 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                              >
                                Pause
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => onNavigate('projects')}
                            className="rounded border border-[var(--border-subtle)] px-2 py-1 text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                          >
                            Open
                          </button>
                        </>
                      )}

                      {(item.kind === 'client' || item.kind === 'followup') && (
                        <button
                          type="button"
                          onClick={() => onNavigate(item.kind === 'client' ? 'agency' : 'contacts')}
                          className="rounded border border-[var(--border-default)] px-2 py-1 text-[11px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                        >
                          Open CRM
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Review Intelligence (Strictly separated AI synthesis via /api/assistant) */}
          <section className="rounded-[var(--radius-panel)] border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[var(--accent-primary)]" strokeWidth={1.7} />
                <div>
                  <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                    Review Intelligence
                  </h2>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    AI synthesis grounded in your recorded {horizonMeta.label.toLowerCase()} metrics
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {onOpenAssistant && (
                  <ActionButton size="xs" variant="secondary" onClick={onOpenAssistant}>
                    Assistant
                  </ActionButton>
                )}
                <ActionButton
                  size="xs"
                  variant="primary"
                  disabled={aiStatus === 'loading'}
                  onClick={handleGenerateAiSynthesis}
                >
                  {aiStatus === 'loading' ? 'Synthesizing...' : 'Synthesize period'}
                </ActionButton>
              </div>
            </div>

            {aiStatus === 'idle' && (
              <p className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-sunken)] p-3 text-[12px] text-[var(--text-muted)] leading-relaxed">
                {isSignedIn
                  ? 'Generate a concise synthesis separating recorded patterns from suggested adjustments for the next horizon.'
                  : 'Running in local workspace mode. Sign in to run Gemini Review Intelligence on your recorded metrics, or open Assistant.'}
              </p>
            )}

            {aiStatus === 'error' && (
              <p className="rounded-md border border-[var(--semantic-danger)]/35 bg-[var(--semantic-danger-soft)] p-3 text-[12px] text-[var(--text-primary)]">
                {aiError}
              </p>
            )}

            {aiStatus === 'ready' && aiSummary && (
              <div className="rounded-md border border-[var(--accent-primary-border)] bg-[var(--bg-sunken)] p-3.5 space-y-1.5">
                <p className="text-[11px] font-mono uppercase tracking-[0.06em] text-[var(--accent-primary)]">
                  AI Synthesis · {periodTitle}
                </p>
                <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-[var(--text-primary)]">
                  {aiSummary}
                </p>
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Footer Quick Link */}
      <div className="pt-3 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2 text-[12px]">
        <span className="text-[var(--text-muted)]">
          Recorded telemetry above never fabricates missing scores; untracked areas stay omitted.
        </span>
        <button
          type="button"
          onClick={() => onNavigate('command')}
          className="font-medium text-[var(--text-primary)] underline hover:opacity-80 cursor-pointer"
        >
          Return to Overview →
        </button>
      </div>
    </div>
  );
};
