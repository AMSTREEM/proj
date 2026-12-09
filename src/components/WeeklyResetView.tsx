import React, { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, Check, RotateCcw } from 'lucide-react';
import { LIFE_AREAS, WEEKLY_RESET_STEPS } from '../data/seedData';
import { CurrencyCode, WorkspaceData, WorkspaceView } from '../types/os';
import {
  calculateFinanceSummary,
  calculateHabitStats,
  calculateProjectProgress,
  formatCurrency,
  getMonthDaysIso,
  toLocalIsoDate,
} from '../utils/osLogic';
import {
  ConsistencyHeatmap,
  ExecutionMomentumChart,
  RadarPoint,
  WheelOfLifeRadar,
} from './VisualCharts';

interface WeeklyResetViewProps {
  data: WorkspaceData;
  currencyCode: CurrencyCode;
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

const REFLECTION_STORAGE_KEY = 'arcos_2027_weekly_reflection_v1';

export const WeeklyResetView: React.FC<WeeklyResetViewProps> = ({
  data,
  currencyCode,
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

  const [activeNode, setActiveNode] = useState<SystemNode>('gtd');
  const [reflection, setReflection] = useState<WeeklyReflectionState>(() => {
    try {
      const raw = window.localStorage.getItem(REFLECTION_STORAGE_KEY);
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
      wins: 'Protected morning deep work block and moved primary agency deliverables forward.',
      bottleneck: 'Late afternoon context switching between coursework and outreach.',
      nextWeekFocus: 'Close proposal follow-ups and finish CS problem set 48h early.',
    };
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
      knowledge: 'Vault',
    };
    return LIFE_AREAS.slice(0, 6).map((area) => {
      const areaTasks = data.tasks.filter((t) => t.areaId === area.id);
      const areaProjects = data.projects.filter((p) => p.areaId === area.id);
      const doneRatio =
        areaTasks.length === 0
          ? 0.65
          : areaTasks.filter((t) => t.status === 'done').length / areaTasks.length;
      const projectBonus = Math.min(25, areaProjects.length * 14);
      const base = Math.round(45 + doneRatio * 30 + projectBonus);
      return {
        label: shortLabels[area.id] ?? area.name,
        score: Math.min(96, Math.max(35, base)),
      };
    });
  }, [data.tasks, data.projects]);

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
      role: 'Balance & Telemetry',
      summary: `Monitors whether Academics, Agency growth, Finance, and Health habits (${habitStats.overallPercent}% monthly consistency) stay aligned without burnout.`,
      ctaLabel: 'Open Habit Matrix',
      target: 'habits',
    },
  };

  const activeNodeInfo = nodeDetail[activeNode];

  return (
    <div className="border border-zinc-200 dark:border-[#141416] bg-white dark:bg-[#000000]">
      {/* Review Studio Top KPI Strip */}
      <section
        aria-label="Review Summary Metrics"
        className="border-b border-zinc-200 dark:border-[#141416] grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-zinc-200 dark:divide-[#141416]"
      >
        <div className="p-4 sm:p-5">
          <p className="font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-500 dark:text-[#71717A]">
            Sunday Audit
          </p>
          <p className="font-mono text-xl sm:text-2xl font-semibold tabular-nums text-zinc-950 dark:text-[#FAFAFA] mt-1">
            {pct}%
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-500 dark:text-[#71717A]">
            Monthly Habit Rate
          </p>
          <p className="font-mono text-xl sm:text-2xl font-semibold tabular-nums text-zinc-950 dark:text-[#FAFAFA] mt-1">
            {habitStats.overallPercent}%
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-500 dark:text-[#71717A]">
            Monthly Net Cashflow
          </p>
          <p
            className={`font-mono text-xl sm:text-2xl font-semibold tabular-nums mt-1 ${
              financeSummary.monthlyNet >= 0
                ? 'text-zinc-950 dark:text-[#FAFAFA]'
                : 'text-[#EF4444]'
            }`}
          >
            {formatCurrency(financeSummary.monthlyNet, currencyCode, { signed: true })}
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-500 dark:text-[#71717A]">
            Avg Roadmap Progress
          </p>
          <p className="font-mono text-xl sm:text-2xl font-semibold tabular-nums text-[#EF4444] mt-1">
            {avgGoalProgress}%
          </p>
        </div>
      </section>

      {/* Row 1: Interactive Second Brain Architecture Diagram + Wheel of Life Domain Radar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 border-b border-zinc-200 dark:border-[#141416] divide-y lg:divide-y-0 lg:divide-x divide-zinc-200 dark:divide-[#141416]">
        <section className="lg:col-span-6 p-4 sm:p-5 flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-500 dark:text-[#71717A]">
                Interactive System Diagram
              </p>
              <h2 className="text-xs font-semibold uppercase tracking-[0.06em] text-zinc-900 dark:text-[#FAFAFA] mt-0.5">
                GTD + PARA + Wheel of Life
              </h2>
            </div>
            <div className="flex items-center border border-zinc-200 dark:border-[#1F1F23] rounded-[2px] bg-zinc-50 dark:bg-[#050505] divide-x divide-zinc-200 dark:divide-[#1F1F23]">
              {(['gtd', 'para', 'wol'] as SystemNode[]).map((node) => (
                <button
                  key={node}
                  type="button"
                  onClick={() => setActiveNode(node)}
                  className={`px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.05em] transition-colors whitespace-nowrap ${
                    activeNode === node
                      ? 'bg-zinc-900 text-white dark:bg-[#09090B] dark:text-[#EF4444] font-semibold'
                      : 'text-zinc-500 hover:text-zinc-900 dark:text-[#71717A] dark:hover:text-[#FAFAFA]'
                  }`}
                >
                  {node === 'gtd' ? 'GTD' : node === 'para' ? 'PARA' : 'WoL'}
                </button>
              ))}
            </div>
          </div>

          <div className="flex justify-center py-1">
            <svg
              viewBox="0 0 320 235"
              className="w-full max-w-[280px]"
              aria-label="Interactive GTD, PARA, and Wheel of Life synergy diagram"
            >
              <circle
                cx="118"
                cy="90"
                r="70"
                onClick={() => setActiveNode('gtd')}
                fill="currentColor"
                fillOpacity={activeNode === 'gtd' ? '0.07' : '0'}
                stroke="currentColor"
                strokeWidth={activeNode === 'gtd' ? '1.5' : '0.85'}
                className={`cursor-pointer transition-all ${
                  activeNode === 'gtd'
                    ? 'text-[#EF4444]'
                    : 'text-zinc-300 dark:text-[#27272A] hover:text-zinc-500'
                }`}
              />
              <circle
                cx="202"
                cy="90"
                r="70"
                onClick={() => setActiveNode('para')}
                fill="currentColor"
                fillOpacity={activeNode === 'para' ? '0.07' : '0'}
                stroke="currentColor"
                strokeWidth={activeNode === 'para' ? '1.5' : '0.85'}
                className={`cursor-pointer transition-all ${
                  activeNode === 'para'
                    ? 'text-[#EF4444]'
                    : 'text-zinc-300 dark:text-[#27272A] hover:text-zinc-500'
                }`}
              />
              <circle
                cx="160"
                cy="154"
                r="70"
                onClick={() => setActiveNode('wol')}
                fill="currentColor"
                fillOpacity={activeNode === 'wol' ? '0.07' : '0'}
                stroke="currentColor"
                strokeWidth={activeNode === 'wol' ? '1.5' : '0.85'}
                className={`cursor-pointer transition-all ${
                  activeNode === 'wol'
                    ? 'text-[#EF4444]'
                    : 'text-zinc-300 dark:text-[#27272A] hover:text-zinc-500'
                }`}
              />

              <text
                x="84"
                y="82"
                fontSize="12"
                fontWeight="600"
                textAnchor="middle"
                onClick={() => setActiveNode('gtd')}
                className={`font-mono cursor-pointer ${
                  activeNode === 'gtd'
                    ? 'fill-[#EF4444]'
                    : 'fill-zinc-900 dark:fill-[#FAFAFA]'
                }`}
              >
                GTD
              </text>
              <text
                x="236"
                y="82"
                fontSize="12"
                fontWeight="600"
                textAnchor="middle"
                onClick={() => setActiveNode('para')}
                className={`font-mono cursor-pointer ${
                  activeNode === 'para'
                    ? 'fill-[#EF4444]'
                    : 'fill-zinc-900 dark:fill-[#FAFAFA]'
                }`}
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
                className={`font-mono cursor-pointer ${
                  activeNode === 'wol'
                    ? 'fill-[#EF4444]'
                    : 'fill-zinc-900 dark:fill-[#FAFAFA]'
                }`}
              >
                WoL
              </text>

              <rect
                x="122"
                y="50"
                width="76"
                height="18"
                rx="2"
                className="fill-zinc-100 dark:fill-[#09090B] stroke-zinc-200 dark:stroke-[#27272A] pointer-events-none"
              />
              <text
                x="160"
                y="62"
                fontSize="8.5"
                fontWeight="500"
                textAnchor="middle"
                className="font-mono uppercase fill-zinc-700 dark:fill-[#A1A1AA] pointer-events-none"
              >
                Maintenance
              </text>

              <rect
                x="78"
                y="124"
                width="74"
                height="18"
                rx="2"
                className="fill-zinc-100 dark:fill-[#09090B] stroke-zinc-200 dark:stroke-[#27272A] pointer-events-none"
              />
              <text
                x="115"
                y="136"
                fontSize="8.5"
                fontWeight="500"
                textAnchor="middle"
                className="font-mono uppercase fill-zinc-700 dark:fill-[#A1A1AA] pointer-events-none"
              >
                Organization
              </text>

              <rect
                x="182"
                y="124"
                width="52"
                height="18"
                rx="2"
                className="fill-zinc-100 dark:fill-[#09090B] stroke-zinc-200 dark:stroke-[#27272A] pointer-events-none"
              />
              <text
                x="208"
                y="136"
                fontSize="8.5"
                fontWeight="500"
                textAnchor="middle"
                className="font-mono uppercase fill-zinc-700 dark:fill-[#A1A1AA] pointer-events-none"
              >
                Areas
              </text>

              <circle cx="160" cy="112" r="3.5" className="fill-[#EF4444]" />
            </svg>
          </div>

          <div className="pt-3 border-t border-zinc-200 dark:border-[#141416] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-zinc-900 dark:text-[#FAFAFA]">
                {activeNodeInfo.title}
              </span>
              <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-[#EF4444]">
                {activeNodeInfo.role}
              </span>
            </div>
            <p className="text-xs text-zinc-600 dark:text-[#A1A1AA] leading-relaxed">
              {activeNodeInfo.summary}
            </p>
            <button
              type="button"
              onClick={() => onNavigate(activeNodeInfo.target)}
              className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.06em] text-[#EF4444] hover:underline pt-0.5"
            >
              <span>{activeNodeInfo.ctaLabel}</span>
              <ArrowUpRight className="h-3 w-3" />
            </button>
          </div>
        </section>

        {/* Wheel of Life Radar + Live Domain Scores */}
        <section className="lg:col-span-6 p-4 sm:p-5 flex flex-col justify-between gap-4">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-500 dark:text-[#71717A]">
              Domain Equilibrium
            </p>
            <h2 className="text-xs font-semibold uppercase tracking-[0.06em] text-zinc-900 dark:text-[#FAFAFA] mt-0.5">
              Wheel of Life Balance Breakdown
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
            <WheelOfLifeRadar points={radarPoints} />

            <div className="space-y-3">
              {radarPoints.map((pt) => (
                <div key={pt.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono text-[10.5px] uppercase tracking-[0.04em] text-zinc-700 dark:text-[#A1A1AA]">
                      {pt.label}
                    </span>
                    <span className="font-mono text-[11px] tabular-nums text-zinc-900 dark:text-[#FAFAFA]">
                      {pt.score}%
                    </span>
                  </div>
                  <div className="h-1 w-full bg-zinc-100 dark:bg-[#141416] overflow-hidden">
                    <div
                      className={`h-full transition-all duration-500 ${
                        pt.score >= 80 ? 'bg-[#EF4444]' : 'bg-zinc-900 dark:bg-[#FAFAFA]'
                      }`}
                      style={{ width: `${pt.score}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 divide-x divide-zinc-200 dark:divide-[#141416] pt-3 border-t border-zinc-200 dark:border-[#141416] text-xs">
            <div className="pr-3">
              <p className="font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-500 dark:text-[#71717A]">
                Inbox Waiting
              </p>
              <p className="font-mono text-base font-semibold tabular-nums text-zinc-900 dark:text-[#FAFAFA] mt-0.5">
                {inboxWaiting} {inboxWaiting === 1 ? 'item' : 'items'}
              </p>
            </div>
            <div className="pl-4">
              <p className="font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-500 dark:text-[#71717A]">
                Overdue Tasks
              </p>
              <p
                className={`font-mono text-base font-semibold tabular-nums mt-0.5 ${
                  overdueTasks > 0 ? 'text-[#EF4444]' : 'text-zinc-900 dark:text-[#FAFAFA]'
                }`}
              >
                {overdueTasks} {overdueTasks === 1 ? 'item' : 'items'}
              </p>
            </div>
          </div>
        </section>
      </div>

      {/* Row 2: 14-Day Momentum Chart & 28-Day Discipline Heatmap */}
      <div className="grid grid-cols-1 lg:grid-cols-12 border-b border-zinc-200 dark:border-[#141416] divide-y lg:divide-y-0 lg:divide-x divide-zinc-200 dark:divide-[#141416]">
        <section className="lg:col-span-7 p-4 sm:p-5">
          <ExecutionMomentumChart habits={data.habits} tasks={data.tasks} daysCount={14} />
        </section>

        <section className="lg:col-span-5 p-4 sm:p-5">
          <ConsistencyHeatmap habits={data.habits} tasks={data.tasks} />
        </section>
      </div>

      {/* Row 3: Weekly Reflection Tool & Sunday Audit Checklist */}
      <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-zinc-200 dark:divide-[#141416]">
        <section className="lg:col-span-5 p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-xs font-semibold uppercase tracking-[0.06em] text-zinc-900 dark:text-[#FAFAFA]">
                Weekly Reflection Log
              </h2>
              <p className="font-mono text-[11px] text-zinc-500 dark:text-[#71717A] mt-0.5">
                Close the loop before starting Monday
              </p>
            </div>
            <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-400 dark:text-[#52525B]">
              Saved locally
            </span>
          </div>

          <div className="space-y-3">
            <div className="space-y-1">
              <label
                htmlFor="rev-wins"
                className="block font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-600 dark:text-[#A1A1AA]"
              >
                Key Wins This Week
              </label>
              <textarea
                id="rev-wins"
                rows={2}
                value={reflection.wins}
                onChange={(e) => setReflection((prev) => ({ ...prev, wins: e.target.value }))}
                className="w-full rounded-[2px] border border-zinc-200 dark:border-[#1F1F23] bg-zinc-50 dark:bg-[#09090B] px-3 py-2 text-xs text-zinc-900 dark:text-[#FAFAFA] focus:outline-none focus:border-[#EF4444]"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="rev-bottleneck"
                className="block font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-600 dark:text-[#A1A1AA]"
              >
                Primary Friction / Bottleneck
              </label>
              <textarea
                id="rev-bottleneck"
                rows={2}
                value={reflection.bottleneck}
                onChange={(e) => setReflection((prev) => ({ ...prev, bottleneck: e.target.value }))}
                className="w-full rounded-[2px] border border-zinc-200 dark:border-[#1F1F23] bg-zinc-50 dark:bg-[#09090B] px-3 py-2 text-xs text-zinc-900 dark:text-[#FAFAFA] focus:outline-none focus:border-[#EF4444]"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="rev-next"
                className="block font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-600 dark:text-[#A1A1AA]"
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
                className="w-full rounded-[2px] border border-zinc-200 dark:border-[#1F1F23] bg-zinc-50 dark:bg-[#09090B] px-3 py-2 text-xs text-zinc-900 dark:text-[#FAFAFA] focus:outline-none focus:border-[#EF4444]"
              />
            </div>
          </div>
        </section>

        {/* Weekly Reset Checklist */}
        <section className="lg:col-span-7 p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xs font-semibold uppercase tracking-[0.06em] text-zinc-900 dark:text-[#FAFAFA]">
                Sunday Weekly Review
              </h2>
              <p className="font-mono text-[11px] text-zinc-500 dark:text-[#71717A] mt-0.5">
                15-minute operational audit across Academics, Agency, and Personal systems.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span className="font-mono text-sm font-semibold tabular-nums text-zinc-900 dark:text-[#FAFAFA]">
                {pct}%
              </span>
              <button
                type="button"
                onClick={onClearResetSteps}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-[2px] font-mono text-[10px] uppercase tracking-[0.06em] border border-zinc-200 dark:border-[#27272A] bg-white dark:bg-[#09090B] text-zinc-700 dark:text-[#A1A1AA] hover:border-[#EF4444] hover:text-[#FAFAFA] whitespace-nowrap"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Start New Week</span>
              </button>
            </div>
          </div>

          <div className="h-1 w-full bg-zinc-100 dark:bg-[#141416] overflow-hidden">
            <div
              className="h-full bg-[#EF4444] transition-all duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>

          <ul className="divide-y divide-zinc-100 dark:divide-[#141416]">
            {WEEKLY_RESET_STEPS.map((step, idx) => {
              const checked = data.weeklyResetDoneIds.includes(step.id);
              return (
                <li key={step.id} className="py-3">
                  <button
                    type="button"
                    onClick={() => onToggleResetStep(step.id)}
                    aria-pressed={checked}
                    className="w-full flex items-start gap-3 text-left group"
                  >
                    <span
                      className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-[2px] border transition-colors ${
                        checked
                          ? 'bg-[#EF4444]/15 border-[#EF4444] text-[#EF4444]'
                          : 'border-zinc-300 dark:border-[#27272A] bg-white dark:bg-[#09090B] group-hover:border-zinc-500'
                      }`}
                    >
                      {checked && <Check className="h-2.5 w-2.5" />}
                    </span>
                    <div>
                      <p
                        className={`text-[13px] font-medium ${
                          checked
                            ? 'line-through text-zinc-400 dark:text-[#52525B]'
                            : 'text-zinc-900 dark:text-[#FAFAFA]'
                        }`}
                      >
                        {String(idx + 1).padStart(2, '0')}. {step.title}
                      </p>
                      <p className="text-xs text-zinc-500 dark:text-[#71717A] mt-0.5">
                        {step.detail}
                      </p>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </div>
  );
};
