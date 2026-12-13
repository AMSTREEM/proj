import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowUpRight, RefreshCw, RotateCcw } from 'lucide-react';
import { LIFE_AREAS, WEEKLY_RESET_STEPS } from '../data/seedData';
import { CurrencyCode, OptionalModuleId, WorkspaceData, WorkspaceView } from '../types/os';
import {
  calculateAreaExecutionSummary,
  calculateFinanceSummary,
  calculateHabitStats,
  calculateHabitWeeklyInsight,
  calculateProjectProgress,
  DEFAULT_ENABLED_MODULES,
  formatCurrency,
  getMonthDaysIso,
  getWeekDaysIso,
  isModuleEnabled,
  toLocalIsoDate,
} from '../utils/osLogic';
import { EASE_SETTLE, SPRING_SNAPPY } from '../utils/motionConfig';
import { MotionProgressBar, SegmentedControl } from './MotionPrimitives';
import {
  ConsistencyHeatmap,
  ExecutionMomentumChart,
  RadarPoint,
  WheelOfLifeRadar,
} from './VisualCharts';
import {
  ActionButton,
  CompletionRing,
  HeroMetricsRow,
  StatusGlyph,
  ViewHeader,
} from './DesignSystem';

interface WeeklyResetViewProps {
  data: WorkspaceData;
  currencyCode: CurrencyCode;
  enabledModules?: OptionalModuleId[];
  onToggleResetStep: (stepId: string) => void;
  onClearResetSteps: () => void;
  onNavigate: (view: WorkspaceView) => void;
}

type SystemNode = 'gtd' | 'para' | 'wol';

interface WeeklyReflectionState {
  wins: string;
  bottleneck: string;
  nextWeekFocus: string;
}

const REFLECTION_STORAGE_KEY = 'kairos_weekly_reflection_v1';
const LEGACY_REFLECTION_STORAGE_KEY = 'arcos_2027_weekly_reflection_v1';

export const WeeklyResetView: React.FC<WeeklyResetViewProps> = ({
  data,
  currencyCode,
  enabledModules = DEFAULT_ENABLED_MODULES,
  onToggleResetStep,
  onClearResetSteps,
  onNavigate,
}) => {
  const todayIso = toLocalIsoDate();
  const monthPrefix = todayIso.slice(0, 7);
  const weekDays = useMemo(() => getWeekDaysIso(todayIso).map((day) => day.iso), [todayIso]);
  const weekStartIso = weekDays[0];
  const weekEndIso = weekDays[6];
  const reflectionStorageKey = `${REFLECTION_STORAGE_KEY}:${weekStartIso}`;
  const monthDays = useMemo(() => {
    const [year, month] = monthPrefix.split('-').map(Number);
    return getMonthDaysIso(year, month - 1);
  }, [monthPrefix]);

  const financeEnabled = isModuleEnabled(enabledModules, 'finance');

  const [activeNode, setActiveNode] = useState<SystemNode>('gtd');
  const [reflection, setReflection] = useState<WeeklyReflectionState>(() => {
    try {
      const raw =
        window.localStorage.getItem(reflectionStorageKey) ??
        window.localStorage.getItem(REFLECTION_STORAGE_KEY) ??
        window.localStorage.getItem(LEGACY_REFLECTION_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as WeeklyReflectionState;
        return {
          wins: parsed.wins ?? '',
          bottleneck: parsed.bottleneck ?? '',
          nextWeekFocus: parsed.nextWeekFocus ?? '',
        };
      }
    } catch {
      // Ignore parse failure
    }
    return {
      wins: '',
      bottleneck: '',
      nextWeekFocus: '',
    };
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(reflectionStorageKey, JSON.stringify(reflection));
    } catch {
      // Ignore storage quota errors
    }
  }, [reflection, reflectionStorageKey]);

  const inboxWaiting = data.vault.filter((v) => v.kind === 'inbox').length;
  const overdueTasks = data.tasks.filter((t) => t.dueDate < todayIso && t.status !== 'done').length;
  const completedReset = data.weeklyResetDoneIds.length;
  const pct = Math.round((completedReset / WEEKLY_RESET_STEPS.length) * 100);

  const habitStats = useMemo(
    () => calculateHabitStats(data.habits, monthDays, todayIso),
    [data.habits, monthDays, todayIso],
  );
  const financeSummary = useMemo(
    () => calculateFinanceSummary(data.finance, monthPrefix),
    [data.finance, monthPrefix],
  );
  const avgGoalProgress = useMemo(() => {
    const measured = data.projects
      .map((project) => calculateProjectProgress(project, data.tasks))
      .filter((value): value is number => value !== null);
    if (measured.length === 0) return null;
    return Math.round(measured.reduce((sum, value) => sum + value, 0) / measured.length);
  }, [data.projects, data.tasks]);

  const radarPoints = useMemo<RadarPoint[]>(() => {
    const shortLabels: Record<string, string> = {
      personal_dev: 'Growth',
      business_agency: 'Agency',
      studies: 'Studies',
      health_fitness: 'Health',
      finances: 'Finance',
      relationships: 'Social',
      environment: 'Space',
      knowledge: 'Vault',
    };
    return LIFE_AREAS.flatMap((area) => {
      if (area.domain === 'student' && !isModuleEnabled(enabledModules, 'academics')) return [];
      if (area.domain === 'agency' && !isModuleEnabled(enabledModules, 'agency')) return [];
      const summary = calculateAreaExecutionSummary(area.id, data.projects, data.tasks);
      if (summary.completionRate === null) return [];
      return [{ label: shortLabels[area.id] ?? area.name, score: summary.completionRate }];
    });
  }, [data.tasks, data.projects, enabledModules]);

  const weeklyTaskSummary = useMemo(() => {
    const dueThisWeek = data.tasks.filter(
      (task) => task.dueDate >= weekStartIso && task.dueDate <= weekEndIso,
    );
    const overdueOpen = data.tasks.filter(
      (task) => task.dueDate < todayIso && task.status !== 'done',
    );
    return {
      due: dueThisWeek.length,
      completed: dueThisWeek.filter((task) => task.status === 'done').length,
      open: dueThisWeek.filter((task) => task.status !== 'done').length,
      overdue: overdueOpen.length,
      priorityOpen: data.tasks.filter(
        (task) => task.status !== 'done' && (task.priority === 'now' || task.priority === 'high'),
      ).length,
    };
  }, [data.tasks, todayIso, weekStartIso, weekEndIso]);

  const weeklyHabitInsight = useMemo(
    () => calculateHabitWeeklyInsight(data.habits, weekDays, todayIso),
    [data.habits, weekDays, todayIso],
  );

  const nodeDetail: Record<
    SystemNode,
    { title: string; role: string; summary: string; ctaLabel: string; target: WorkspaceView }
  > = {
    gtd: {
      title: 'GTD · Getting Things Done',
      role: 'Execution Engine',
      summary: `Captures loose thoughts into your Inbox (${inboxWaiting} waiting) and turns them into dated Priority, Quick, and Deep Work actions (${overdueTasks} overdue).`,
      ctaLabel: 'Open Inbox Triage',
      target: 'inbox',
    },
    para: {
      title: 'PARA · Projects, Areas, Resources, Archives',
      role: 'Structural Memory',
      summary: `Organizes ${data.projects.length} active goals & quarterly projects across 8 life areas and stores searchable notes in your Knowledge Vault.`,
      ctaLabel: 'Open Projects & Areas',
      target: 'projects',
    },
    wol: {
      title: 'WoL · Wheel of Life Equilibrium',
      role: 'Balance & Discipline',
      summary: `Monitors whether active goals, personal routines, and habits (${habitStats.overallPercent}% monthly consistency) stay aligned without burnout.`,
      ctaLabel: 'Open Habit Matrix',
      target: 'habits',
    },
  };

  const activeNodeInfo = nodeDetail[activeNode];

  const nodeCoords: Record<SystemNode, { cx: number; cy: number }> = {
    gtd: { cx: 118, cy: 90 },
    para: { cx: 202, cy: 90 },
    wol: { cx: 160, cy: 154 },
  };
  const activeCoord = nodeCoords[activeNode];

  const heroItems = [
    { label: 'Sunday audit', value: `${pct}%` },
    { label: 'Monthly habit rate', value: `${habitStats.overallPercent}%` },
    ...(financeEnabled
      ? [
          {
            label: 'Monthly net cashflow',
            value: (
              <span
                className={
                  financeSummary.monthlyNet >= 0
                    ? 'text-[var(--chart-income)]'
                    : 'text-[var(--chart-expense)]'
                }
              >
                {formatCurrency(financeSummary.monthlyNet, currencyCode, { signed: true })}
              </span>
            ),
          },
        ]
      : []),
    {
      label: 'Avg roadmap progress',
      value: avgGoalProgress === null ? '—' : `${avgGoalProgress}%`,
    },
  ];

  const weekLabel = new Date(weekStartIso + 'T12:00:00').toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
  });

  return (
    <div className="oryn-module oryn-module--review oryn-doc-wide space-y-8 pb-12">
      <ViewHeader
        entity="accent"
        icon={<RefreshCw className="h-5 w-5" strokeWidth={1.6} />}
        title="Review studio"
        subtitle="Use recorded activity to reflect, correct course and set the next commitments."
        rightSlot={
          <div className="flex items-center gap-2">
            <CompletionRing percent={pct} size={28} />
            <span className="font-mono text-[13px] font-semibold tabular-nums text-[var(--text-primary)]">
              {pct}%
            </span>
          </div>
        }
      />

      <section aria-label="Review Summary Metrics">
        <HeroMetricsRow items={heroItems} />
      </section>

      {/* Weekly pulse */}
      <section className="space-y-3">
        <div>
          <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">Weekly pulse</h2>
          <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
            Week of {weekLabel} · live workspace evidence
          </p>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 border-t border-b border-[var(--border-subtle)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--border-subtle)]">
          {[
            { label: 'Due this week', value: weeklyTaskSummary.due, detail: 'dated tasks' },
            { label: 'Completed', value: weeklyTaskSummary.completed, detail: 'marked done' },
            { label: 'Still open', value: weeklyTaskSummary.open, detail: 'due this week' },
            { label: 'Overdue', value: weeklyTaskSummary.overdue, detail: 'past-due open' },
          ].map((metric, idx) => (
            <div
              key={metric.label}
              className={`py-3 ${idx > 0 ? 'sm:pl-4' : ''} ${idx < 3 ? 'sm:pr-4' : ''} ${idx % 2 === 1 ? 'border-l border-[var(--border-subtle)] pl-4' : 'pr-4'}`}
            >
              <p className="text-[12px] text-[var(--text-muted)]">{metric.label}</p>
              <p className="font-mono text-[22px] font-semibold tabular-nums text-[var(--text-primary)] mt-1 leading-none">
                {metric.value}
              </p>
              <p className="text-[11px] text-[var(--text-faint)] mt-1">{metric.detail}</p>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-[12px]">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-[var(--text-secondary)]">
                Scheduled habit check-ins
              </span>
              <span className="font-mono tabular-nums text-[var(--text-primary)]">
                {weeklyHabitInsight.completionRate === null
                  ? '—'
                  : `${weeklyHabitInsight.completionRate}%`}
              </span>
            </div>
            <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
              <span className="font-mono tabular-nums">{weeklyHabitInsight.completed}</span>{' '}
              completed ·{' '}
              <span className="font-mono tabular-nums">{weeklyHabitInsight.missed}</span> explicitly
              missed ·{' '}
              <span className="font-mono tabular-nums">
                {weeklyHabitInsight.scheduled - weeklyHabitInsight.classified}
              </span>{' '}
              unclassified
            </p>
          </div>
          <div>
            <span className="font-medium text-[var(--text-secondary)]">Priority pressure</span>
            <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
              <span className="font-mono tabular-nums">{weeklyTaskSummary.priorityOpen}</span> open
              Now / High priority tasks. Unknown habit sessions are not counted as failures.
            </p>
          </div>
        </div>
      </section>

      {/* Architecture Diagram + Wheel of Life Radar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 border-t border-[var(--border-subtle)] pt-6">
        <div className="lg:col-span-6 flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                GTD + PARA + Wheel of Life
              </h2>
              <p className="text-[12px] text-[var(--text-muted)]">
                Execution, structural memory, and habit balance
              </p>
            </div>
            <SegmentedControl<SystemNode>
              layoutId="reset-system-node"
              ariaLabel="Select methodology node"
              value={activeNode}
              onChange={setActiveNode}
              options={[
                { id: 'gtd', label: 'GTD' },
                { id: 'para', label: 'PARA' },
                { id: 'wol', label: 'WoL' },
              ]}
            />
          </div>

          <div className="flex justify-center py-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-sunken)]">
            <svg
              viewBox="0 0 320 235"
              className="w-full max-w-[300px]"
              aria-label="Interactive GTD, PARA, and Wheel of Life synergy diagram"
            >
              <motion.circle
                initial={false}
                animate={{ cx: activeCoord.cx, cy: activeCoord.cy }}
                transition={{ duration: 0.25, ease: EASE_SETTLE }}
                r="74"
                fill="none"
                stroke="var(--accent-primary)"
                strokeWidth="1"
                strokeDasharray="3 4"
                opacity="0.6"
                className="pointer-events-none"
              />

              <circle
                cx="118"
                cy="90"
                r="70"
                onClick={() => setActiveNode('gtd')}
                fill={activeNode === 'gtd' ? 'var(--accent-primary)' : 'transparent'}
                fillOpacity={activeNode === 'gtd' ? '0.1' : '0'}
                stroke={activeNode === 'gtd' ? 'var(--accent-primary)' : 'var(--border-strong)'}
                strokeWidth={activeNode === 'gtd' ? '1.5' : '1'}
                className="cursor-pointer transition-all duration-200"
              />
              <circle
                cx="202"
                cy="90"
                r="70"
                onClick={() => setActiveNode('para')}
                fill={activeNode === 'para' ? 'var(--accent-primary)' : 'transparent'}
                fillOpacity={activeNode === 'para' ? '0.1' : '0'}
                stroke={activeNode === 'para' ? 'var(--accent-primary)' : 'var(--border-strong)'}
                strokeWidth={activeNode === 'para' ? '1.5' : '1'}
                className="cursor-pointer transition-all duration-200"
              />
              <circle
                cx="160"
                cy="154"
                r="70"
                onClick={() => setActiveNode('wol')}
                fill={activeNode === 'wol' ? 'var(--accent-primary)' : 'transparent'}
                fillOpacity={activeNode === 'wol' ? '0.1' : '0'}
                stroke={activeNode === 'wol' ? 'var(--accent-primary)' : 'var(--border-strong)'}
                strokeWidth={activeNode === 'wol' ? '1.5' : '1'}
                className="cursor-pointer transition-all duration-200"
              />

              <text
                x="84"
                y="84"
                fontSize="12"
                fontWeight="600"
                textAnchor="middle"
                onClick={() => setActiveNode('gtd')}
                fill={activeNode === 'gtd' ? 'var(--text-primary)' : 'var(--text-secondary)'}
                className="cursor-pointer transition-colors"
              >
                GTD
              </text>
              <text
                x="236"
                y="84"
                fontSize="12"
                fontWeight="600"
                textAnchor="middle"
                onClick={() => setActiveNode('para')}
                fill={activeNode === 'para' ? 'var(--text-primary)' : 'var(--text-secondary)'}
                className="cursor-pointer transition-colors"
              >
                PARA
              </text>
              <text
                x="160"
                y="198"
                fontSize="12"
                fontWeight="600"
                textAnchor="middle"
                onClick={() => setActiveNode('wol')}
                fill={activeNode === 'wol' ? 'var(--text-primary)' : 'var(--text-secondary)'}
                className="cursor-pointer transition-colors"
              >
                WoL
              </text>

              <rect
                x="116"
                y="48"
                width="88"
                height="20"
                rx="4"
                fill="var(--bg-canvas)"
                stroke="var(--border-default)"
                className="pointer-events-none"
              />
              <text
                x="160"
                y="62"
                fontSize="11"
                fontWeight="500"
                textAnchor="middle"
                fill="var(--text-secondary)"
                className="pointer-events-none"
              >
                Maintenance
              </text>

              <rect
                x="69"
                y="123"
                width="86"
                height="20"
                rx="4"
                fill="var(--bg-canvas)"
                stroke="var(--border-default)"
                className="pointer-events-none"
              />
              <text
                x="112"
                y="137"
                fontSize="11"
                fontWeight="500"
                textAnchor="middle"
                fill="var(--text-secondary)"
                className="pointer-events-none"
              >
                Organization
              </text>

              <rect
                x="183"
                y="123"
                width="54"
                height="20"
                rx="4"
                fill="var(--bg-canvas)"
                stroke="var(--border-default)"
                className="pointer-events-none"
              />
              <text
                x="210"
                y="137"
                fontSize="11"
                fontWeight="500"
                textAnchor="middle"
                fill="var(--text-secondary)"
                className="pointer-events-none"
              >
                Areas
              </text>

              <circle cx="160" cy="112" r="3" fill="var(--accent-primary)" />
            </svg>
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={activeNode}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.14, ease: EASE_SETTLE }}
              className="space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-semibold text-[var(--text-primary)]">
                  {activeNodeInfo.title}
                </span>
                <span className="text-[11px] text-[var(--text-muted)]">{activeNodeInfo.role}</span>
              </div>
              <p className="text-[12px] text-[var(--text-secondary)] leading-relaxed">
                {activeNodeInfo.summary}
              </p>
              <button
                type="button"
                onClick={() => onNavigate(activeNodeInfo.target)}
                className="inline-flex items-center gap-1 pt-1 text-[12px] font-medium text-[var(--text-primary)] underline hover:opacity-80 cursor-pointer"
              >
                <span>{activeNodeInfo.ctaLabel}</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Recorded execution by life area */}
        <div className="lg:col-span-6 lg:border-l lg:border-[var(--border-subtle)] lg:pl-8 flex flex-col justify-between gap-4">
          <div>
            <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
              Execution by life area
            </h2>
            <p className="text-[12px] text-[var(--text-muted)]">
              Completion across recorded tasks and project steps. Untracked areas are omitted.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
            {radarPoints.length >= 3 ? (
              <WheelOfLifeRadar points={radarPoints} />
            ) : (
              <div className="min-h-48 flex flex-col items-center justify-center text-center px-4">
                <span className="font-mono text-[24px] text-[var(--text-muted)]">—</span>
                <p className="text-[12px] text-[var(--text-secondary)] mt-2">
                  Not enough tracked areas
                </p>
                <p className="text-[11px] text-[var(--text-muted)] mt-1">
                  Record work in at least three areas to compare execution.
                </p>
              </div>
            )}

            <div className="space-y-2.5">
              {radarPoints.length ? (
                radarPoints.map((pt) => (
                  <div key={pt.label} className="space-y-1">
                    <div className="flex items-center justify-between text-[12px]">
                      <span className="font-medium text-[var(--text-secondary)]">{pt.label}</span>
                      <span className="font-mono text-[11px] font-semibold tabular-nums text-[var(--text-primary)]">
                        {pt.score}%
                      </span>
                    </div>
                    <MotionProgressBar percent={pt.score} accent="neutral" />
                  </div>
                ))
              ) : (
                <p className="text-[12px] text-[var(--text-muted)]">No area execution data yet.</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 divide-x divide-[var(--border-subtle)] pt-3 border-t border-[var(--border-subtle)] text-[12px]">
            <div className="pr-3">
              <p className="text-[var(--text-muted)]">Inbox waiting</p>
              <p className="mt-0.5 text-[14px] font-semibold text-[var(--text-primary)]">
                <span className="font-mono tabular-nums">{inboxWaiting}</span>{' '}
                {inboxWaiting === 1 ? 'item' : 'items'}
              </p>
            </div>
            <div className="pl-4">
              <p className="text-[var(--text-muted)]">Overdue tasks</p>
              <p
                className={`mt-0.5 text-[14px] font-semibold ${
                  overdueTasks > 0
                    ? 'text-[var(--semantic-danger)]'
                    : 'text-[var(--text-primary)]'
                }`}
              >
                <span className="font-mono tabular-nums">{overdueTasks}</span>{' '}
                {overdueTasks === 1 ? 'item' : 'items'}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* 14-Day Momentum Chart & 28-Day Discipline Heatmap */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 border-t border-[var(--border-subtle)] pt-6">
        <div className="lg:col-span-7">
          <ExecutionMomentumChart habits={data.habits} tasks={data.tasks} daysCount={14} />
        </div>
        <div className="lg:col-span-5 lg:border-l lg:border-[var(--border-subtle)] lg:pl-8">
          <ConsistencyHeatmap habits={data.habits} tasks={data.tasks} />
        </div>
      </div>

      {/* Weekly Reflection Tool & Sunday Audit Checklist */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 border-t border-[var(--border-subtle)] pt-6">
        <div className="lg:col-span-5 space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                Weekly reflection log
              </h2>
              <p className="text-[12px] text-[var(--text-muted)]">
                Close the loop before starting Monday
              </p>
            </div>
            <span className="text-[11px] text-[var(--text-faint)]">Saved locally</span>
          </div>

          <div className="space-y-3">
            <div className="space-y-1">
              <label
                htmlFor="rev-wins"
                className="block text-[12px] font-medium text-[var(--text-secondary)]"
              >
                Key wins this week
              </label>
              <textarea
                id="rev-wins"
                rows={2}
                value={reflection.wins}
                onChange={(e) => setReflection((prev) => ({ ...prev, wins: e.target.value }))}
                className="ui-input w-full px-2.5 py-2 text-[13px]"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="rev-bottleneck"
                className="block text-[12px] font-medium text-[var(--text-secondary)]"
              >
                Primary friction or bottleneck
              </label>
              <textarea
                id="rev-bottleneck"
                rows={2}
                value={reflection.bottleneck}
                onChange={(e) => setReflection((prev) => ({ ...prev, bottleneck: e.target.value }))}
                className="ui-input w-full px-2.5 py-2 text-[13px]"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="rev-next"
                className="block text-[12px] font-medium text-[var(--text-secondary)]"
              >
                Next week non-negotiable
              </label>
              <textarea
                id="rev-next"
                rows={2}
                value={reflection.nextWeekFocus}
                onChange={(e) =>
                  setReflection((prev) => ({ ...prev, nextWeekFocus: e.target.value }))
                }
                className="ui-input w-full px-2.5 py-2 text-[13px]"
              />
            </div>
          </div>
        </div>

        {/* Weekly Reset Checklist */}
        <div className="lg:col-span-7 lg:border-l lg:border-[var(--border-subtle)] lg:pl-8 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                Sunday weekly review
              </h2>
              <p className="text-[12px] text-[var(--text-muted)]">
                15-minute operational audit across your active workspace systems.
              </p>
            </div>
            <div className="flex items-center gap-2.5">
              <span className="font-mono text-[13px] font-semibold tabular-nums text-[var(--text-primary)]">
                {pct}%
              </span>
              <ActionButton variant="secondary" size="xs" onClick={onClearResetSteps}>
                <RotateCcw className="h-3 w-3" />
                <span>Start New Week</span>
              </ActionButton>
            </div>
          </div>

          <MotionProgressBar percent={pct} accent="neutral" heightClass="h-1" />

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
                    className="w-full py-2.5 px-2 -mx-2 rounded-md flex items-start gap-2.5 text-left group hover:bg-[var(--bg-hover)]/50 transition-colors cursor-pointer"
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
        </div>
      </div>

      {/* Footer Quick Link */}
      <div className="pt-4 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2 text-[12px]">
        <span className="text-[var(--text-muted)]">
          Need to adjust enabled modules or backup your system?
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
