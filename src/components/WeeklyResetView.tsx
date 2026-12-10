import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowUpRight, Compass, RotateCcw } from 'lucide-react';
import { LIFE_AREAS, WEEKLY_RESET_STEPS } from '../data/seedData';
import { CurrencyCode, OptionalModuleId, WorkspaceData, WorkspaceView } from '../types/os';
import {
  calculateFinanceSummary,
  calculateHabitStats,
  calculateProjectProgress,
  DEFAULT_ENABLED_MODULES,
  formatCurrency,
  getMonthDaysIso,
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
import { ActionButton, SectionHeader, Surface } from './DesignSystem';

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

const REFLECTION_STORAGE_KEY = 'oryn_weekly_reflection_v1';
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
  const now = new Date();
  const monthDays = useMemo(
    () => getMonthDaysIso(now.getFullYear(), now.getMonth()),
    [now.getFullYear(), now.getMonth()],
  );

  const financeEnabled = isModuleEnabled(enabledModules, 'finance');

  const [activeNode, setActiveNode] = useState<SystemNode>('gtd');
  const [lifeRatings, setLifeRatings] = useState<Record<string, number>>(() => {
    try {
      const raw = window.localStorage.getItem('oryn_wheel_ratings_v1');
      return raw ? JSON.parse(raw) as Record<string, number> : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem('oryn_wheel_ratings_v1', JSON.stringify(lifeRatings));
    } catch {
      // Keep the review usable when storage is unavailable.
    }
  }, [lifeRatings]);
  const [reflection, setReflection] = useState<WeeklyReflectionState>(() => {
    try {
      const raw =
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
    return { wins: '', bottleneck: '', nextWeekFocus: '' };
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(REFLECTION_STORAGE_KEY, JSON.stringify(reflection));
    } catch {
      // Ignore storage quota errors
    }
  }, [reflection]);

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
    if (data.projects.length === 0) return 0;
    const sum = data.projects.reduce((acc, p) => acc + calculateProjectProgress(p, data.tasks), 0);
    return Math.round(sum / data.projects.length);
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
      knowledge: 'Knowledge',
    };
    return LIFE_AREAS.map((area) => ({
      label: shortLabels[area.id] ?? area.name,
      score: (lifeRatings[area.id] ?? 0) * 10,
    }));
  }, [lifeRatings]);

  const nodeDetail: Record<
    SystemNode,
    { title: string; role: string; summary: string; ctaLabel: string; target: WorkspaceView }
  > = {
    gtd: {
      title: 'GTD · Getting Things Done',
      role: 'Execution Engine',
      summary: `Capture everything once, clarify what it means, then route it into a next action, a project, a reference, or the archive. There are ${inboxWaiting} items waiting for clarification and ${overdueTasks} overdue actions.`,
      ctaLabel: 'Open Inbox Triage',
      target: 'inbox',
    },
    para: {
      title: 'PARA · Projects, Areas, Resources, Archives',
      role: 'Structural Memory',
      summary: `Keeps commitments in Projects, ongoing responsibilities in Areas, useful material in Resources, and inactive material in Archives. Your workspace currently contains ${data.projects.length} projects and ${data.vault.filter((entry) => entry.kind !== 'inbox').length} library entries.`,
      ctaLabel: 'Open Projects',
      target: 'projects',
    },
    wol: {
      title: 'WoL · Wheel of Life Equilibrium',
      role: 'Balance & Discipline',
      summary: `A deliberate 1–10 check-in across your life areas. These are your own assessments—not scores inferred from task counts or habit check-offs. ${Object.keys(lifeRatings).length} of ${LIFE_AREAS.length} areas rated.`,
      ctaLabel: 'Open Habit Records',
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

  return (
    <div className="space-y-4">
      {/* Flush 1px Hairline Review Summary KPIs */}
      <section
        aria-label="Review Summary Metrics"
        className={`grid ${
          financeEnabled ? 'grid-cols-2 lg:grid-cols-4' : 'grid-cols-1 sm:grid-cols-3'
        } border border-[var(--border-subtle)] rounded-md bg-[var(--bg-surface)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--border-subtle)] overflow-hidden`}
      >
        <div className="px-4 py-3">
          <p className="ui-section-label">Sunday Audit</p>
          <p className="font-mono text-xl font-semibold tabular-nums text-[var(--text-primary)] mt-1">
            {pct}%
          </p>
        </div>
        <div className="px-4 py-3">
          <p className="ui-section-label">Monthly Habit Rate</p>
          <p className="font-mono text-xl font-semibold tabular-nums text-[var(--domain-life)] mt-1">
            {habitStats.overallPercent}%
          </p>
        </div>
        {financeEnabled && (
          <div className="px-4 py-3">
            <p className="ui-section-label">Monthly Net Cashflow</p>
            <p
              className={`font-mono text-xl font-semibold tabular-nums mt-1 ${
                financeSummary.monthlyNet >= 0
                  ? 'text-[var(--semantic-success)]'
                  : 'text-[var(--accent-primary)]'
              }`}
            >
              {formatCurrency(financeSummary.monthlyNet, currencyCode, { signed: true })}
            </p>
          </div>
        )}
        <div className="px-4 py-3">
          <p className="ui-section-label">Avg Roadmap Progress</p>
          <p className="font-mono text-xl font-semibold tabular-nums text-[var(--accent-primary)] mt-1">
            {avgGoalProgress}%
          </p>
        </div>
      </section>

      {/* Row 1: Flush Structural Split — Architecture Diagram + Wheel of Life Radar */}
      <div className="border border-[var(--border-subtle)] rounded-md bg-[var(--bg-surface)] grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[var(--border-subtle)] overflow-hidden">
        <div className="lg:col-span-6 p-4 flex flex-col justify-between gap-3.5">
          <SectionHeader
            title="One system · three connected practices"
            subtitle="Capture and clarify → organize commitments and knowledge → review life balance."
            icon={<Compass className="h-4 w-4 text-[var(--accent-primary)]" />}
            rightSlot={
              <SegmentedControl<SystemNode>
                layoutId="reset-system-node"
                ariaLabel="Select second brain methodology node"
                value={activeNode}
                onChange={setActiveNode}
                options={[
                  { id: 'gtd', label: 'GTD' },
                  { id: 'para', label: 'PARA' },
                  { id: 'wol', label: 'WoL' },
                ]}
              />
            }
          />

          <div className="flex justify-center py-2 rounded border border-[var(--border-subtle)] bg-[var(--bg-sunken)]">
            <svg
              viewBox="0 0 320 235"
              className="w-full max-w-[280px]"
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
                opacity="0.55"
                className="pointer-events-none"
              />

              <circle
                cx="118"
                cy="90"
                r="70"
                onClick={() => setActiveNode('gtd')}
                fill={activeNode === 'gtd' ? 'var(--accent-primary)' : 'transparent'}
                fillOpacity={activeNode === 'gtd' ? '0.1' : '0'}
                stroke={activeNode === 'gtd' ? 'var(--accent-primary)' : 'var(--border-default)'}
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
                stroke={activeNode === 'para' ? 'var(--accent-primary)' : 'var(--border-default)'}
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
                stroke={activeNode === 'wol' ? 'var(--accent-primary)' : 'var(--border-default)'}
                strokeWidth={activeNode === 'wol' ? '1.5' : '1'}
                className="cursor-pointer transition-all duration-200"
              />

              <text
                x="84"
                y="82"
                fontSize="12"
                fontWeight="700"
                textAnchor="middle"
                onClick={() => setActiveNode('gtd')}
                fill={activeNode === 'gtd' ? 'var(--accent-primary)' : 'var(--text-primary)'}
                className="cursor-pointer transition-colors"
              >
                GTD
              </text>
              <text
                x="236"
                y="82"
                fontSize="12"
                fontWeight="700"
                textAnchor="middle"
                onClick={() => setActiveNode('para')}
                fill={activeNode === 'para' ? 'var(--accent-primary)' : 'var(--text-primary)'}
                className="cursor-pointer transition-colors"
              >
                PARA
              </text>
              <text
                x="160"
                y="198"
                fontSize="12"
                fontWeight="700"
                textAnchor="middle"
                onClick={() => setActiveNode('wol')}
                fill={activeNode === 'wol' ? 'var(--accent-primary)' : 'var(--text-primary)'}
                className="cursor-pointer transition-colors"
              >
                WoL
              </text>

              <rect
                x="121"
                y="50"
                width="78"
                height="19"
                rx="4"
                fill="var(--bg-surface)"
                stroke="var(--border-default)"
                className="pointer-events-none"
              />
              <text
                x="160"
                y="62.5"
                fontSize="8.5"
                fontWeight="600"
                textAnchor="middle"
                fill="var(--text-secondary)"
                className="pointer-events-none"
              >
                Maintenance
              </text>

              <rect
                x="76"
                y="124"
                width="78"
                height="19"
                rx="4"
                fill="var(--bg-surface)"
                stroke="var(--border-default)"
                className="pointer-events-none"
              />
              <text
                x="115"
                y="136.5"
                fontSize="8.5"
                fontWeight="600"
                textAnchor="middle"
                fill="var(--text-secondary)"
                className="pointer-events-none"
              >
                Organization
              </text>

              <rect
                x="181"
                y="124"
                width="54"
                height="19"
                rx="4"
                fill="var(--bg-surface)"
                stroke="var(--border-default)"
                className="pointer-events-none"
              />
              <text
                x="208"
                y="136.5"
                fontSize="8.5"
                fontWeight="600"
                textAnchor="middle"
                fill="var(--text-secondary)"
                className="pointer-events-none"
              >
                Areas
              </text>

              <circle cx="160" cy="112" r="3.5" fill="var(--accent-primary)" />
            </svg>
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={activeNode}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.14, ease: EASE_SETTLE }}
              className="pt-3 border-t border-[var(--border-subtle)] space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--text-primary)]">
                  {activeNodeInfo.title}
                </span>
                <span className="px-2 py-0.5 rounded bg-[var(--accent-primary-soft)] text-[10.5px] font-medium text-[var(--accent-primary)]">
                  {activeNodeInfo.role}
                </span>
              </div>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                {activeNodeInfo.summary}
              </p>
              <ActionButton
                variant="ghost"
                size="xs"
                onClick={() => onNavigate(activeNodeInfo.target)}
                className="!px-0 text-[var(--accent-primary)] hover:bg-transparent hover:underline"
              >
                <span>{activeNodeInfo.ctaLabel}</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </ActionButton>
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Wheel of Life Radar + Live Domain Scores */}
        <div className="lg:col-span-6 p-4 flex flex-col justify-between gap-3.5">
          <SectionHeader
            title="Wheel of Life · self-assessment"
            subtitle="Rate each area honestly from 1–10. Unrated areas stay visibly unrated."
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
            <WheelOfLifeRadar points={radarPoints} />

            <div className="max-h-[280px] space-y-2 overflow-y-auto pr-1">
              {LIFE_AREAS.map((area) => {
                const rating = lifeRatings[area.id];
                const label = radarPoints.find((point) => point.label === ({
                  personal_dev: 'Growth', business_agency: 'Agency', studies: 'Studies',
                  health_fitness: 'Health', finances: 'Finance', relationships: 'Social',
                  environment: 'Space', knowledge: 'Knowledge',
                }[area.id] ?? area.name))?.label ?? area.name;
                return (
                  <label key={area.id} className="block space-y-1.5 border-b border-[var(--border-subtle)] pb-2 last:border-0">
                    <span className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-[var(--text-secondary)]">{label}</span>
                      <span className="font-mono text-[11px] tabular-nums text-[var(--text-primary)]">{rating ? `${rating}/10` : 'Not rated'}</span>
                    </span>
                    <input type="range" min="1" max="10" step="1" value={rating ?? 5}
                      onChange={(event) => setLifeRatings((current) => ({ ...current, [area.id]: Number(event.target.value) }))}
                      aria-label={`Self-assess ${area.name} from 1 to 10`}
                      className="w-full accent-[var(--accent-primary)]" />
                  </label>
                );
              })}
              <p className="text-[10px] leading-relaxed text-[var(--text-muted)]">Saved on this device. A neutral slider position is only a starting point; it is not recorded until you move it.</p>
            </div>
          </div>

          <div className="grid grid-cols-2 divide-x divide-[var(--border-subtle)] pt-3 border-t border-[var(--border-subtle)] text-xs">
            <div className="pr-3">
              <p className="ui-section-label">Inbox Waiting</p>
              <p className="font-mono text-base font-semibold tabular-nums text-[var(--text-primary)] mt-0.5">
                {inboxWaiting} {inboxWaiting === 1 ? 'item' : 'items'}
              </p>
            </div>
            <div className="pl-4">
              <p className="ui-section-label">Overdue Tasks</p>
              <p
                className={`font-mono text-base font-semibold tabular-nums mt-0.5 ${
                  overdueTasks > 0 ? 'text-[var(--accent-primary)]' : 'text-[var(--text-primary)]'
                }`}
              >
                {overdueTasks} {overdueTasks === 1 ? 'item' : 'items'}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Row 2: Flush 1px Split — 14-Day Momentum Chart & 28-Day Discipline Heatmap */}
      <div className="border border-[var(--border-subtle)] rounded-md bg-[var(--bg-surface)] grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[var(--border-subtle)] overflow-hidden">
        <div className="lg:col-span-7 p-4">
          <ExecutionMomentumChart habits={data.habits} tasks={data.tasks} daysCount={14} />
        </div>
        <div className="lg:col-span-5 p-4">
          <ConsistencyHeatmap habits={data.habits} tasks={data.tasks} />
        </div>
      </div>

      {/* Row 3: Flush 1px Split — Weekly Reflection Tool & Sunday Audit Checklist */}
      <div className="border border-[var(--border-subtle)] rounded-md bg-[var(--bg-surface)] grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[var(--border-subtle)] overflow-hidden">
        <div className="lg:col-span-5 p-4 space-y-3.5">
          <SectionHeader
            title="Weekly Reflection Log"
            subtitle="Close the loop before starting Monday"
            rightSlot={
              <span className="text-[11px] font-mono text-[var(--text-muted)]">Saved locally</span>
            }
          />

          <div className="space-y-3">
            <div className="space-y-1">
              <label
                htmlFor="rev-wins"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                Key Wins This Week
              </label>
              <textarea
                id="rev-wins"
                rows={2}
                value={reflection.wins}
                onChange={(e) => setReflection((prev) => ({ ...prev, wins: e.target.value }))}
                className="ui-input w-full px-2.5 py-2 text-xs"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="rev-bottleneck"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                Primary Friction / Bottleneck
              </label>
              <textarea
                id="rev-bottleneck"
                rows={2}
                value={reflection.bottleneck}
                onChange={(e) => setReflection((prev) => ({ ...prev, bottleneck: e.target.value }))}
                className="ui-input w-full px-2.5 py-2 text-xs"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="rev-next"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                Next Week Non-Negotiable
              </label>
              <textarea
                id="rev-next"
                rows={2}
                value={reflection.nextWeekFocus}
                onChange={(e) =>
                  setReflection((prev) => ({ ...prev, nextWeekFocus: e.target.value }))
                }
                className="ui-input w-full px-2.5 py-2 text-xs"
              />
            </div>
          </div>
        </div>

        {/* Weekly Reset Checklist */}
        <div className="lg:col-span-7 p-4 space-y-3.5">
          <SectionHeader
            title="Sunday Weekly Review"
            subtitle="15-minute operational audit across your active workspace systems."
            rightSlot={
              <div className="flex items-center gap-3">
                <span className="font-mono text-sm font-semibold tabular-nums text-[var(--text-primary)]">
                  {pct}%
                </span>
                <ActionButton variant="secondary" size="xs" onClick={onClearResetSteps}>
                  <RotateCcw className="h-3 w-3" />
                  <span>Start New Week</span>
                </ActionButton>
              </div>
            }
          />

          <MotionProgressBar percent={pct} accent="crimson" heightClass="h-1" />

          <ul className="divide-y divide-[var(--border-subtle)]">
            {WEEKLY_RESET_STEPS.map((step, idx) => {
              const checked = data.weeklyResetDoneIds.includes(step.id);
              return (
                <li key={step.id} className="py-2.5">
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.995 }}
                    transition={SPRING_SNAPPY}
                    onClick={() => onToggleResetStep(step.id)}
                    aria-pressed={checked}
                    className="w-full flex items-start gap-3 text-left group"
                  >
                    <span
                      className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                        checked
                          ? 'bg-[var(--accent-primary)] border-[var(--accent-primary)] text-[var(--text-on-accent)]'
                          : 'border-[var(--border-default)] bg-[var(--bg-surface)] group-hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <AnimatePresence initial={false}>
                        {checked && (
                          <motion.svg
                            key="step-check"
                            viewBox="0 0 12 12"
                            className="h-2.5 w-2.5"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            initial={{ opacity: 0, scale: 0.7 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.7 }}
                            transition={{ duration: 0.14, ease: EASE_SETTLE }}
                          >
                            <motion.path
                              d="M2.5 6.2L4.9 8.6L9.6 3.5"
                              initial={{ pathLength: 0 }}
                              animate={{ pathLength: 1 }}
                              transition={{ duration: 0.18, ease: EASE_SETTLE }}
                            />
                          </motion.svg>
                        )}
                      </AnimatePresence>
                    </span>
                    <div>
                      <p
                        className={`text-[13px] font-medium transition-colors ${
                          checked
                            ? 'line-through text-[var(--text-muted)]'
                            : 'text-[var(--text-primary)]'
                        }`}
                      >
                        <span className="font-mono text-xs text-[var(--text-muted)] mr-1.5">
                          {String(idx + 1).padStart(2, '0')}.
                        </span>
                        {step.title}
                      </p>
                      <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-relaxed">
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
      <Surface padding="sm" className="flex items-center justify-between text-xs">
        <span className="text-[var(--text-muted)]">
          Need to adjust enabled modules or backup your system?
        </span>
        <button
          type="button"
          onClick={() => onNavigate('command')}
          className="font-medium text-[var(--accent-primary)] hover:underline"
        >
          Return to Overview →
        </button>
      </Surface>
    </div>
  );
};
