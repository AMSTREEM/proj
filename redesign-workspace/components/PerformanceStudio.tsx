import React, { useMemo, useState } from 'react';
import { ArrowUpRight, CheckCircle2, PauseCircle } from 'lucide-react';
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
import { useReducedMotion } from 'motion/react';
import { SingleRowDiagramHeader } from './MotionPrimitives';
import {
  CurrencyCode,
  DomainType,
  OptionalModuleId,
  ProjectStatus,
  WorkspaceData,
  WorkspaceView,
} from '../types/os';
import {
  calculateProjectProgress,
  formatCurrency,
  isModuleEnabled,
  toLocalIsoDate,
} from '../utils/osLogic';
import {
  aggregatePeriodAnalytics,
  computeHabitPeriodAdherence,
  computePeriodFocusTelemetry,
  FocusBlockInput,
  getReviewPeriodBounds,
  HabitPeriodAdherenceRow,
  PeriodFocusTelemetry,
  ReviewAnalyticsBundle,
  ReviewPeriodBounds,
} from '../utils/reviewStudioLogic';
import {
  buildExecutionRadarModel,
  buildTaskFlowSankeyModel,
} from '../utils/visualDiagrams';
import {
  ConsistencyHeatmap,
  ExecutionRadarChart,
  TaskFlowSankeyChart,
} from './VisualCharts';

export type PerformanceDomainFilter = 'all' | 'life' | 'student' | 'agency';
type HabitTab = 'adherence' | 'heatmap';
export type PerformanceSectionMode = 'full' | 'diagrams' | 'audit';

interface PerformanceStudioProps {
  data: WorkspaceData;
  currencyCode?: CurrencyCode;
  enabledModules: OptionalModuleId[];
  bounds?: ReviewPeriodBounds;
  prevBounds?: ReviewPeriodBounds;
  analytics?: ReviewAnalyticsBundle;
  habitAdherence?: HabitPeriodAdherenceRow[];
  focusTelemetry?: PeriodFocusTelemetry;
  prevFocusTelemetry?: PeriodFocusTelemetry;
  focusBlocks?: Array<FocusBlockInput & { domain?: DomainType }>;
  domainFilter?: PerformanceDomainFilter;
  onChangeDomainFilter?: (next: PerformanceDomainFilter) => void;
  sectionMode?: PerformanceSectionMode;
  onJumpToTriage?: () => void;
  onUpdateProjectStatus?: (projectId: string, status: ProjectStatus) => void;
  onNavigate: (view: WorkspaceView) => void;
}

function signedDelta(current: number, previous: number, suffix = ''): {
  label: string;
  tone: 'positive' | 'negative' | 'neutral';
} {
  const diff = current - previous;
  if (diff === 0) return { label: `0${suffix}`, tone: 'neutral' };
  return {
    label: `${diff > 0 ? '+' : ''}${diff}${suffix}`,
    tone: diff > 0 ? 'positive' : 'negative',
  };
}

export const PerformanceStudio: React.FC<PerformanceStudioProps> = ({
  data,
  currencyCode = 'USD',
  enabledModules,
  bounds: propBounds,
  prevBounds: propPrevBounds,
  analytics: propAnalytics,
  habitAdherence: propHabitAdherence,
  focusTelemetry: propFocusTelemetry,
  prevFocusTelemetry: propPrevFocusTelemetry,
  focusBlocks = [],
  domainFilter: propDomainFilter,
  onChangeDomainFilter,
  sectionMode = 'full',
  onJumpToTriage,
  onUpdateProjectStatus,
  onNavigate,
}) => {
  const reduced = Boolean(useReducedMotion());
  const todayIso = toLocalIsoDate();
  const [internalDomainFilter, setInternalDomainFilter] = useState<PerformanceDomainFilter>('all');
  const domainFilter = propDomainFilter ?? internalDomainFilter;
  const setDomainFilter = onChangeDomainFilter ?? setInternalDomainFilter;
  const [habitTab, setHabitTab] = useState<HabitTab>('adherence');

  const bounds = useMemo(
    () => propBounds ?? getReviewPeriodBounds('weekly', todayIso, 'mon', todayIso),
    [propBounds, todayIso],
  );
  const prevBounds = useMemo(
    () =>
      propPrevBounds ??
      getReviewPeriodBounds(bounds.horizon, bounds.previousAnchorIso, 'mon', todayIso),
    [propPrevBounds, bounds.horizon, bounds.previousAnchorIso, todayIso],
  );

  const scopedData = useMemo<WorkspaceData>(() => {
    const academicsOn = isModuleEnabled(enabledModules, 'academics');
    const agencyOn = isModuleEnabled(enabledModules, 'agency');
    const filteredTasks = data.tasks.filter((task) => {
      if (task.domain === 'student' && !academicsOn) return false;
      if (task.domain === 'agency' && !agencyOn) return false;
      if (domainFilter !== 'all' && task.domain !== domainFilter) return false;
      return true;
    });
    const filteredProjects = data.projects.filter((project) => {
      if (project.domain === 'student' && !academicsOn) return false;
      if (project.domain === 'agency' && !agencyOn) return false;
      if (domainFilter !== 'all' && project.domain !== domainFilter) return false;
      return true;
    });
    return {
      ...data,
      tasks: filteredTasks,
      projects: filteredProjects,
    };
  }, [data, domainFilter, enabledModules]);

  const scopedFocusBlocks = useMemo(
    () =>
      focusBlocks.filter((block) => {
        if (domainFilter !== 'all' && block.domain && block.domain !== domainFilter) {
          return false;
        }
        return true;
      }),
    [focusBlocks, domainFilter],
  );

  const analytics = useMemo(() => {
    if (domainFilter === 'all' && propAnalytics) return propAnalytics;
    return aggregatePeriodAnalytics(scopedData, bounds, prevBounds, enabledModules, todayIso);
  }, [domainFilter, propAnalytics, scopedData, bounds, prevBounds, enabledModules, todayIso]);

  const habitAdherence = useMemo(
    () =>
      propHabitAdherence ??
      computeHabitPeriodAdherence(data, bounds.startDate, bounds.endDate, todayIso),
    [propHabitAdherence, data, bounds.startDate, bounds.endDate, todayIso],
  );

  const focusTelemetry = useMemo(() => {
    if (domainFilter === 'all' && propFocusTelemetry) return propFocusTelemetry;
    return computePeriodFocusTelemetry(
      scopedData,
      bounds.startDate,
      bounds.endDate,
      scopedFocusBlocks,
    );
  }, [
    domainFilter,
    propFocusTelemetry,
    scopedData,
    bounds.startDate,
    bounds.endDate,
    scopedFocusBlocks,
  ]);

  const prevFocusTelemetry = useMemo(() => {
    if (domainFilter === 'all' && propPrevFocusTelemetry) return propPrevFocusTelemetry;
    return computePeriodFocusTelemetry(
      scopedData,
      prevBounds.startDate,
      prevBounds.endDate,
      scopedFocusBlocks,
    );
  }, [
    domainFilter,
    propPrevFocusTelemetry,
    scopedData,
    prevBounds.startDate,
    prevBounds.endDate,
    scopedFocusBlocks,
  ]);

  const radarModel = useMemo(
    () =>
      buildExecutionRadarModel({
        data: scopedData,
        bounds,
        prevBounds,
        analytics,
        focusTelemetry,
        prevFocusTelemetry,
        enabledModules,
        currencyCode,
        domainFilter,
      }),
    [
      scopedData,
      bounds,
      prevBounds,
      analytics,
      focusTelemetry,
      prevFocusTelemetry,
      enabledModules,
      currencyCode,
      domainFilter,
    ],
  );

  const sankeyModel = useMemo(
    () =>
      buildTaskFlowSankeyModel({
        tasks: data.tasks,
        vault: data.vault,
        bounds,
        domainFilter,
        enabledModules,
      }),
    [data.tasks, data.vault, bounds, domainFilter, enabledModules],
  );

  const taskDelta = signedDelta(analytics.current.tasksCompleted, analytics.previous.tasksCompleted);
  const habitDelta = signedDelta(analytics.current.habitCheckIns, analytics.previous.habitCheckIns);
  const rateDelta =
    analytics.current.completionRate !== null && analytics.previous.completionRate !== null
      ? signedDelta(analytics.current.completionRate, analytics.previous.completionRate, '%')
      : null;

  const activeProjects = scopedData.projects.filter((p) => p.status === 'in_progress');
  const completedProjects = scopedData.projects.filter((p) => p.status === 'completed');
  const financeOn = isModuleEnabled(enabledModules, 'finance');
  const academicsOn = isModuleEnabled(enabledModules, 'academics');
  const agencyOn = isModuleEnabled(enabledModules, 'agency');

  const showDiagrams = sectionMode === 'full' || sectionMode === 'diagrams';
  const showAudit = sectionMode === 'full' || sectionMode === 'audit';

  const domainFilterOptions: Array<{ id: PerformanceDomainFilter; label: string }> = [
    { id: 'all', label: 'All' },
    { id: 'life', label: 'Personal' },
    ...(academicsOn ? [{ id: 'student' as const, label: 'Study' }] : []),
    ...(agencyOn ? [{ id: 'agency' as const, label: 'Agency' }] : []),
  ];

  return (
    <div className="space-y-4">
      {showDiagrams && (
        <div className="space-y-2.5">
          <SingleRowDiagramHeader
            title={
              <span className="text-[12.5px] font-semibold text-[var(--text-primary)]">
                Execution topology &amp; commitment flow
              </span>
            }
            leftSlot={
              <span className="font-mono text-[11px] text-[var(--text-muted)]">
                {bounds.shortLabel}
              </span>
            }
            rightSlot={
              <div className="flex items-center gap-0.5 rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-sunken)] p-0.5 font-sans">
                {domainFilterOptions.map((opt) => {
                  const active = domainFilter === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setDomainFilter(opt.id)}
                      aria-pressed={active}
                      className={`rounded-[3px] px-2.5 py-1 text-[11px] font-medium transition-colors [transition-duration:180ms] cursor-pointer ${
                        active
                          ? 'bg-[var(--bg-floating)] text-[var(--text-primary)] shadow-[var(--surface-highlight)]'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            }
          />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
            <div className="min-w-0 lg:col-span-5">
              <ExecutionRadarChart model={radarModel} />
            </div>
            <div className="min-w-0 lg:col-span-7">
              <TaskFlowSankeyChart
                model={sankeyModel}
                periodLabel={bounds.shortLabel}
                onJumpToTriage={onJumpToTriage}
              />
            </div>
          </div>
        </div>
      )}

      {showAudit && (
        <>
          {/* 1. PERIOD-OVER-PERIOD EXECUTION AUDIT */}
          <section
            aria-label="Period execution comparison"
            className="oryn-surface overflow-hidden rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-5 py-4">
              <div>
                <p className="font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
                  LIVE AUDIT · {bounds.shortLabel} VS {prevBounds.shortLabel}
                </p>
                <h3 className="mt-0.5 text-[13px] font-semibold text-[var(--text-primary)]">
                  Execution comparison &amp; cadence curve
                </h3>
              </div>
              <div className="flex items-center gap-0.5 rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-sunken)] p-0.5">
                {domainFilterOptions.map((opt) => {
                  const active = domainFilter === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setDomainFilter(opt.id)}
                      aria-pressed={active}
                      className={`rounded-[3px] px-2.5 py-1 font-mono text-[10px] font-medium uppercase tracking-[0.06em] transition-colors cursor-pointer ${
                        active
                          ? 'bg-[var(--bg-floating)] text-[var(--text-primary)] shadow-[var(--surface-highlight)]'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

        {/* Period vs Previous Comparison Strip */}
        <div className="grid grid-cols-3 border-b border-[var(--border-subtle)] divide-x divide-[var(--border-subtle)]">
          <div className="px-5 py-4">
            <p className="font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
              Tasks Done
            </p>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="font-mono text-[18px] font-semibold tabular-nums text-[var(--text-primary)]">
                {analytics.current.tasksCompleted}
              </span>
              <span className="font-mono text-[11px] tabular-nums text-[var(--text-faint)]">
                vs {analytics.previous.tasksCompleted}
              </span>
              <span
                className={`font-mono text-[11px] tabular-nums ${
                  taskDelta.tone === 'positive'
                    ? 'text-[var(--chart-income)]'
                    : taskDelta.tone === 'negative'
                      ? 'text-[var(--chart-expense)]'
                      : 'text-[var(--text-muted)]'
                }`}
              >
                {taskDelta.label}
              </span>
            </div>
            <p className="mt-1 font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
              {analytics.current.completionRate !== null
                ? `${analytics.current.completionRate}% rate${rateDelta ? ` (${rateDelta.label})` : ''}`
                : 'No dated tasks'}
            </p>
          </div>

          <div className="px-5 py-4">
            <p className="font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
              Habit Logs
            </p>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="font-mono text-[18px] font-semibold tabular-nums text-[var(--text-primary)]">
                {analytics.current.habitCheckIns}
              </span>
              <span className="font-mono text-[11px] tabular-nums text-[var(--text-faint)]">
                vs {analytics.previous.habitCheckIns}
              </span>
              <span
                className={`font-mono text-[11px] tabular-nums ${
                  habitDelta.tone === 'positive'
                    ? 'text-[var(--chart-income)]'
                    : habitDelta.tone === 'negative'
                      ? 'text-[var(--chart-expense)]'
                      : 'text-[var(--text-muted)]'
                }`}
              >
                {habitDelta.label}
              </span>
            </div>
            <p className="mt-1 font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
              {analytics.current.habitAdherenceRate !== null
                ? `${analytics.current.habitAdherenceRate}% adherence`
                : 'No active habits'}
            </p>
          </div>

          <div className="px-5 py-4">
            <p className="font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
              {financeOn ? 'Period Cash Net' : 'Vault & Training'}
            </p>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="font-mono text-[18px] font-semibold tabular-nums text-[var(--text-primary)]">
                {financeOn
                  ? formatCurrency(analytics.current.financeNet, currencyCode, {
                      compact: true,
                      signed: true,
                    })
                  : analytics.current.vaultEntriesCreated}
              </span>
            </div>
            <p className="mt-1 font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
              {financeOn
                ? `In ${formatCurrency(analytics.current.financeIncome, currencyCode, { compact: true })} · Out ${formatCurrency(analytics.current.financeExpense, currencyCode, { compact: true })}`
                : `${focusTelemetry.gymSessionsCount} gym · ${analytics.current.vaultEntriesCreated} notes`}
            </p>
          </div>
        </div>

        {/* Warm Obsidian Composed Comparison Chart */}
        <div className="px-5 py-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-[var(--text-muted)]">
              Period execution rhythm ({bounds.horizon})
            </span>
            <div className="flex items-center gap-3 text-[10px] font-mono uppercase tracking-[0.06em] text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-[2px] bg-[var(--accent-primary)]" /> Tasks done
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-0.5 w-3 rounded-full bg-[var(--entity-student)]" /> Habit logs
              </span>
            </div>
          </div>

          <div className="h-[184px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={analytics.activitySeries}
                margin={{ top: 8, right: 6, left: -18, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 4" vertical={false} stroke="var(--border-subtle)" />
                <XAxis
                  dataKey="label"
                  tick={{ fill: 'var(--text-muted)', fontSize: 10, fontFamily: 'var(--font-mono)' }}
                  axisLine={false}
                  tickLine={false}
                  interval="preserveStartEnd"
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: 'var(--text-muted)', fontSize: 10, fontFamily: 'var(--font-mono)' }}
                  axisLine={false}
                  tickLine={false}
                />
                <RechartsTooltip
                  cursor={{ fill: 'var(--bg-hover)' }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const pt = payload[0].payload as {
                      label: string;
                      tasksCompleted: number;
                      habitsLogged: number;
                    };
                    return (
                      <div className="rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-floating)] px-3 py-2 font-mono text-[11px] tabular-nums text-[var(--text-primary)] shadow-[var(--shadow-md)]">
                        <p className="text-[10px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
                          {pt.label}
                        </p>
                        <p className="mt-1 text-[var(--accent-primary)]">Tasks done: {pt.tasksCompleted}</p>
                        <p className="text-[var(--entity-student)]">Habit logs: {pt.habitsLogged}</p>
                      </div>
                    );
                  }}
                />
                <Bar
                  dataKey="tasksCompleted"
                  fill="var(--accent-primary)"
                  fillOpacity={0.85}
                  radius={[3, 3, 0, 0]}
                  maxBarSize={18}
                  isAnimationActive={!reduced}
                />
                <Line
                  type="monotone"
                  dataKey="habitsLogged"
                  stroke="var(--entity-student)"
                  strokeWidth={1.75}
                  dot={{ r: 2, fill: 'var(--bg-surface)', stroke: 'var(--entity-student)', strokeWidth: 1.5 }}
                  activeDot={{ r: 3.5, fill: 'var(--entity-student)' }}
                  isAnimationActive={!reduced}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          <p className="mt-3 border-t border-[var(--border-subtle)] pt-2.5 text-[11px] text-[var(--text-faint)]">
            Counts derive strictly from recorded tasks by due date and logged habit events — zero estimated hours.
          </p>
        </div>
      </section>

      {/* 2. HABIT CONSISTENCY MATRIX */}
      <section
        aria-label="Habit consistency audit"
        className="oryn-surface overflow-hidden rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-5 py-4">
          <div>
            <p className="font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
              DISCIPLINE LEDGER
            </p>
            <h3 className="mt-0.5 text-[13px] font-semibold text-[var(--text-primary)]">
              Habit consistency matrix
            </h3>
          </div>
          <div className="flex items-center gap-0.5 rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-sunken)] p-0.5">
            <button
              type="button"
              onClick={() => setHabitTab('adherence')}
              aria-pressed={habitTab === 'adherence'}
              className={`rounded-[3px] px-2.5 py-1 font-mono text-[10px] font-medium uppercase tracking-[0.06em] transition-colors cursor-pointer ${
                habitTab === 'adherence'
                  ? 'bg-[var(--bg-floating)] text-[var(--text-primary)] shadow-[var(--surface-highlight)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              Period Breakdown
            </button>
            <button
              type="button"
              onClick={() => setHabitTab('heatmap')}
              aria-pressed={habitTab === 'heatmap'}
              className={`rounded-[3px] px-2.5 py-1 font-mono text-[10px] font-medium uppercase tracking-[0.06em] transition-colors cursor-pointer ${
                habitTab === 'heatmap'
                  ? 'bg-[var(--bg-floating)] text-[var(--text-primary)] shadow-[var(--surface-highlight)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              28D Matrix
            </button>
          </div>
        </div>

        {habitTab === 'heatmap' ? (
          <div className="p-5">
            <ConsistencyHeatmap habits={data.habits} tasks={data.tasks} />
          </div>
        ) : habitAdherence.length === 0 ? (
          <div className="px-5 py-6 flex items-center justify-between gap-3">
            <p className="text-[12px] text-[var(--text-muted)]">
              No active habits tracked yet. Add daily protocols to audit consistency.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('habits')}
              className="inline-flex items-center gap-1 rounded-[4px] border border-[var(--border-default)] px-3 py-1.5 text-[11px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer shrink-0 transition-colors"
            >
              Open Habits <ArrowUpRight className="h-3 w-3" />
            </button>
          </div>
        ) : (
          <div className="p-2 space-y-1">
            {habitAdherence.map((row) => (
              <div
                key={row.id}
                className="grid min-h-11 grid-cols-[minmax(0,1fr)_96px_76px] items-center gap-3 rounded-[4px] px-3 py-2 text-[12px] transition-colors hover:bg-[var(--bg-hover)]/75"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-[var(--text-primary)]">{row.title}</p>
                  <p className="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--text-faint)]">
                    {row.category}
                  </p>
                </div>
                <div className="space-y-1">
                  <div className="h-[2px] w-full overflow-hidden bg-[var(--bg-sunken)]">
                    <div
                      className="h-full bg-[var(--accent-primary)] transition-all"
                      style={{ width: `${row.adherencePct ?? 0}%` }}
                    />
                  </div>
                </div>
                <div className="text-right font-mono text-[11px] tabular-nums">
                  <span className="text-[var(--text-primary)]">
                    {row.adherencePct !== null ? `${row.adherencePct}%` : '—'}
                  </span>
                  <span className="ml-1.5 text-[var(--text-faint)]">
                    {row.completedCount}/{row.expectedCount}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 3. PROJECT HEALTH PULSE */}
      <section
        aria-label="Project health pulse"
        className="oryn-surface overflow-hidden rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-5 py-4">
          <div>
            <p className="font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
              PROJECT HEALTH PULSE
            </p>
            <h3 className="mt-0.5 text-[13px] font-semibold text-[var(--text-primary)]">
              Active milestones &amp; stalled goals
            </h3>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('projects')}
            className="inline-flex items-center gap-1 text-[11px] font-mono text-[var(--accent-primary)] hover:underline cursor-pointer"
          >
            Projects &amp; Goals <ArrowUpRight className="h-3 w-3" />
          </button>
        </div>

        <div className="grid grid-cols-4 border-b border-[var(--border-subtle)] divide-x divide-[var(--border-subtle)] text-[11px]">
          <div className="px-4 py-3">
            <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--text-faint)]">Active</p>
            <p className="mt-1 font-mono text-[15px] font-semibold tabular-nums text-[var(--text-primary)]">
              {activeProjects.length}
            </p>
          </div>
          <div className="px-4 py-3">
            <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--text-faint)]">Done</p>
            <p className="mt-1 font-mono text-[15px] font-semibold tabular-nums text-[var(--text-primary)]">
              {completedProjects.length}
            </p>
          </div>
          <div className="px-4 py-3">
            <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--text-faint)]">Stalled</p>
            <p
              className={`mt-1 font-mono text-[15px] font-semibold tabular-nums ${
                analytics.stalledProjects.length > 0
                  ? 'text-[var(--chart-expense)]'
                  : 'text-[var(--text-primary)]'
              }`}
            >
              {analytics.stalledProjects.length}
            </p>
          </div>
          <div className="px-4 py-3">
            <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--text-faint)]">Avg Prog</p>
            <p className="mt-1 font-mono text-[15px] font-semibold tabular-nums text-[var(--text-primary)]">
              {analytics.avgGoalProgress !== null ? `${analytics.avgGoalProgress}%` : '—'}
            </p>
          </div>
        </div>

        {analytics.stalledProjects.length > 0 ? (
          <div className="p-2 space-y-1">
            {analytics.stalledProjects.slice(0, 5).map((project) => {
              const progress = calculateProjectProgress(project, data.tasks);
              return (
                <div
                  key={project.id}
                  className="group flex min-h-11 items-center justify-between gap-3 rounded-[4px] px-3 py-2 text-[12px] transition-colors hover:bg-[var(--bg-hover)]/75"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-[var(--text-primary)]">
                      {project.title}
                    </p>
                    <p className="font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
                      {project.status === 'on_hold' ? 'Paused' : `Overdue (${project.dueDate})`}
                      {progress !== null ? ` · ${progress}%` : ''}
                    </p>
                  </div>
                  {onUpdateProjectStatus && (
                    <div className="flex items-center gap-1.5 shrink-0 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 [@media(hover:none)]:opacity-100">
                      <button
                        type="button"
                        onClick={() => onUpdateProjectStatus(project.id, 'completed')}
                        className="inline-flex h-7 items-center gap-1 rounded-[4px] border border-[var(--border-default)] bg-[var(--bg-sunken)] px-2 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
                      >
                        <CheckCircle2 className="h-3 w-3" /> Complete
                      </button>
                      {project.status !== 'on_hold' && (
                        <button
                          type="button"
                          onClick={() => onUpdateProjectStatus(project.id, 'on_hold')}
                          className="inline-flex h-7 items-center gap-1 rounded-[4px] border border-[var(--border-default)] bg-[var(--bg-sunken)] px-2 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
                        >
                          <PauseCircle className="h-3 w-3" /> Pause
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="px-5 py-4 flex items-center justify-between gap-2 text-[12px] text-[var(--text-muted)]">
            <span>
              {scopedData.projects.length === 0
                ? 'No active projects recorded.'
                : 'All active projects are on schedule.'}
            </span>
            {academicsOn && analytics.activeGpa !== null && (
              <span className="font-mono text-[11px] tabular-nums text-[var(--text-secondary)]">
                GPA {analytics.activeGpa.toFixed(2)}
              </span>
            )}
            {agencyOn && analytics.activeMrr > 0 && (
              <span className="font-mono text-[11px] tabular-nums text-[var(--text-secondary)]">
                MRR {formatCurrency(analytics.activeMrr, currencyCode, { compact: true })}
              </span>
            )}
          </div>
        )}
      </section>
        </>
      )}
    </div>
  );
};

