'use client';

import React, { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Flame, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { HabitItem, HabitPolarity } from '../types/os';
import { addDaysIso, makeSafeId, toLocalIsoDate } from '../utils/osLogic';
import { isReducedMotionActive } from '../utils/motionConfig';
import { RollingNumber } from './MotionPrimitives';
import { buildHabitConstellationChain } from '../utils/spatialPhysics';
import { dispatchCanvasRipple } from './AmbientConstellationCanvas';
import { SupernovaBurstSvg } from './SpatialPhysicsEngine';

export interface HabitMatrixViewProps {
  habits: HabitItem[];
  onToggleHabitDate: (habitId: string, dateIso: string) => void;
  onAddHabit: (habit: HabitItem) => void;
  onUpdateHabit: (habitId: string, patch: Partial<HabitItem>) => void;
  onDeleteHabit: (habitId: string) => void;
}

interface StarBurst {
  id: string;
  habitId: string;
  x: number;
  y: number;
  tone: 'sage' | 'amber';
}

const CATEGORY_OPTIONS = ['Productivity', 'Health', 'Fitness', 'Deen', 'Study', 'Sleep', 'Personal'];
const WEEKDAYS = [
  { value: 1, label: 'M' },
  { value: 2, label: 'T' },
  { value: 3, label: 'W' },
  { value: 4, label: 'T' },
  { value: 5, label: 'F' },
  { value: 6, label: 'S' },
  { value: 0, label: 'S' },
];

const SVG_W = 860;
const SVG_H = 92;

const subscribeMotion = (cb: () => void) => {
  if (typeof window === 'undefined') return () => {};
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  mq.addEventListener('change', cb);
  return () => mq.removeEventListener('change', cb);
};

function getReducedSnapshot() {
  return typeof window !== 'undefined' && isReducedMotionActive();
}

function getServerReducedSnapshot() {
  return false;
}

export const HabitMatrixView: React.FC<HabitMatrixViewProps> = ({
  habits,
  onToggleHabitDate,
  onAddHabit,
  onUpdateHabit,
  onDeleteHabit,
}) => {
  const reducedMotion = useSyncExternalStore(
    subscribeMotion,
    getReducedSnapshot,
    getServerReducedSnapshot,
  );
  const todayIso = toLocalIsoDate();

  const [windowDays, setWindowDays] = useState<14 | 28>(14);
  const [selectedHabitId, setSelectedHabitId] = useState<string | null>(null);
  const [pulsingHabitIds, setPulsingHabitIds] = useState<Record<string, number>>({});
  const [bursts, setBursts] = useState<StarBurst[]>([]);

  // Quick ignite orb form
  const [igniteOpen, setIgniteOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState('Productivity');
  const [newPolarity, setNewPolarity] = useState<HabitPolarity>('good');

  useEffect(() => {
    if (bursts.length === 0) return;
    const timer = window.setTimeout(() => {
      setBursts((prev) => prev.slice(1));
    }, 760);
    return () => window.clearTimeout(timer);
  }, [bursts]);

  const dates = useMemo(() => {
    const arr: string[] = [];
    for (let i = windowDays - 1; i >= 0; i -= 1) {
      arr.push(addDaysIso(todayIso, -i));
    }
    return arr;
  }, [todayIso, windowDays]);

  const chains = useMemo(
    () =>
      habits.map((habit, idx) =>
        buildHabitConstellationChain({
          habit,
          dates,
          todayIso,
          width: SVG_W,
          baselineY: SVG_H / 2,
          rowIndex: idx,
        }),
      ),
    [habits, dates, todayIso],
  );

  const selectedHabit = useMemo(
    () => habits.find((h) => h.id === selectedHabitId) ?? null,
    [habits, selectedHabitId],
  );

  const todayDoneCount = useMemo(
    () => habits.filter((h) => h.completedDates.includes(todayIso)).length,
    [habits, todayIso],
  );

  const handleIgniteHabit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newTitle.trim();
    if (!clean) return;
    const id = makeSafeId('habit');
    onAddHabit({
      id,
      title: clean,
      category: newCategory,
      polarity: newPolarity,
      targetDaysPerMonth: 25,
      completedDates: [],
    });
    setNewTitle('');
    setIgniteOpen(false);
    setSelectedHabitId(id);
  };

  return (
    <div className="oryn-module oryn-module--habits relative w-full min-h-[calc(100vh-88px)] px-2 sm:px-6 pb-20 select-none">
      {/* Whisper Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 pt-1 mb-8">
        <div>
          <h1 className="text-[16px] font-medium tracking-[-0.015em] text-[var(--text-primary)]">
            Supernova Streak Constellations
          </h1>
          <p className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
            {todayDoneCount}/{habits.length} ignited today · Click any day star to toggle
          </p>
        </div>

        <div className="flex items-center gap-2 pr-36 sm:pr-44">
          <div className="oryn-dock-glass rounded-[6px] p-0.5 flex items-center">
            {([14, 28] as const).map((days) => (
              <button
                key={days}
                type="button"
                onClick={() => setWindowDays(days)}
                className={`h-7 px-2.5 rounded-[5px] font-mono text-[10.5px] transition-colors cursor-pointer ${
                  windowDays === days
                    ? 'bg-[var(--accent-primary)]/20 text-[var(--accent-primary)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {days}D
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setIgniteOpen((v) => !v)}
            className="h-8 px-3 rounded-[6px] text-[11.5px] font-medium inline-flex items-center gap-1.5 oryn-dock-glass text-[var(--text-primary)] hover:border-[var(--accent-primary)]/50 transition-colors cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            <span>Ignite Habit</span>
          </button>
        </div>
      </header>

      {/* Open Constellation Chains */}
      {chains.length === 0 ? (
        <div className="min-h-[420px] flex flex-col items-center justify-center text-center">
          <Sparkles className="h-6 w-6 text-[var(--accent-primary)] mb-2 opacity-80" />
          <p className="text-[14px] text-[var(--text-primary)] font-medium">
            No habit constellations yet
          </p>
          <p className="text-[12px] text-[var(--text-muted)] mt-1">
            Click Ignite Habit to launch your first streak filament.
          </p>
        </div>
      ) : (
        <div className="max-w-[1160px] mx-auto space-y-6">
          {chains.map((chain) => {
            const isGood = chain.habit.polarity === 'good';
            const accentHex = isGood ? '#6B9E7E' : '#C89B6E';
            const pulseNonce = pulsingHabitIds[chain.habit.id] ?? 0;
            const habitBursts = bursts.filter((b) => b.habitId === chain.habit.id);

            return (
              <div
                key={chain.habit.id}
                data-habit-chain={chain.habit.id}
                className="group relative flex flex-col lg:flex-row lg:items-center gap-3 lg:gap-6 py-2"
              >
                {/* Habit Label & Morphing Streak */}
                <button
                  type="button"
                  onClick={() => setSelectedHabitId(chain.habit.id)}
                  className="lg:w-[230px] shrink-0 text-left flex items-center justify-between gap-3 rounded-[8px] px-3 py-2 hover:bg-white/[0.03] transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        style={{
                          backgroundColor: accentHex,
                          boxShadow: `0 0 10px ${accentHex}`,
                        }}
                        className="h-2 w-2 rounded-full shrink-0"
                      />
                      <span className="truncate text-[13.5px] font-medium text-[var(--text-primary)]">
                        {chain.habit.title}
                      </span>
                    </div>
                    <span className="block pl-4 font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                      {chain.habit.category} · {chain.completedCount}/{dates.length}d
                    </span>
                  </div>

                  <div className="flex items-center gap-1 font-mono text-[12px] text-[var(--accent-primary)] tabular-nums shrink-0">
                    <Flame className="h-3.5 w-3.5" />
                    <RollingNumber value={chain.streak} />
                    <span className="text-[10px] text-[var(--text-muted)]">d</span>
                  </div>
                </button>

                {/* Luminous Star Filament SVG */}
                <div className="relative flex-1 min-w-0 overflow-x-auto no-scrollbar">
                  <svg
                    viewBox={`0 0 ${SVG_W} ${SVG_H}`}
                    className="w-full min-w-[540px] h-[88px] overflow-visible"
                  >
                    {/* Base subtle filament */}
                    <path
                      d={chain.pathD}
                      fill="none"
                      stroke="rgba(255, 248, 238, 0.1)"
                      strokeWidth={1.2}
                    />

                    {/* Active glowing streak filament */}
                    <path
                      key={`pulse-${chain.habit.id}-${pulseNonce}`}
                      d={chain.pathD}
                      fill="none"
                      stroke={accentHex}
                      strokeOpacity={pulseNonce > 0 ? 0.88 : 0.36}
                      strokeWidth={pulseNonce > 0 ? 2.2 : 1.35}
                      className={
                        reducedMotion
                          ? ''
                          : pulseNonce > 0
                            ? 'oryn-streak-pulse'
                            : 'oryn-filament-flow'
                      }
                    />

                    {/* Neural Lightning Electric Arc racing node-by-node on ignition */}
                    {pulseNonce > 0 && !reducedMotion && chain.points.length > 1 && (
                      <path
                        key={`lightning-${chain.habit.id}-${pulseNonce}`}
                        d={chain.points
                          .map((p, idx) => {
                            if (idx === 0) return `M ${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
                            const prev = chain.points[idx - 1];
                            const mx = ((prev.x + p.x) / 2).toFixed(1);
                            const jag = idx % 2 === 0 ? -9 : 9;
                            const my = (((prev.y + p.y) / 2) + jag).toFixed(1);
                            return `L ${mx} ${my} L ${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
                          })
                          .join(' ')}
                        fill="none"
                        stroke="#F4F1EA"
                        strokeWidth={1.8}
                        strokeLinecap="round"
                        style={{ filter: `drop-shadow(0 0 8px ${accentHex})` }}
                        className="oryn-lightning-arc"
                      />
                    )}

                    {/* Day Star Nodes */}
                    {chain.points.map((pt) => {
                      const dayNum = Number(pt.dateIso.slice(8, 10));
                      return (
                        <g
                          key={pt.dateIso}
                          transform={`translate(${pt.x}, ${pt.y})`}
                          className="cursor-pointer"
                          onClick={(e) => {
                            const wasDone = pt.done;
                            onToggleHabitDate(chain.habit.id, pt.dateIso);
                            if (!wasDone) {
                              setPulsingHabitIds((prev) => ({
                                ...prev,
                                [chain.habit.id]: (prev[chain.habit.id] ?? 0) + 1,
                              }));
                              setBursts((prev) => [
                                ...prev,
                                {
                                  id: `${chain.habit.id}-${pt.dateIso}-${Date.now()}`,
                                  habitId: chain.habit.id,
                                  x: pt.x,
                                  y: pt.y,
                                  tone: isGood ? 'sage' : 'amber',
                                },
                              ]);
                            }
                            dispatchCanvasRipple({
                              x: e.clientX,
                              y: e.clientY,
                              tone: wasDone ? 'ivory' : isGood ? 'sage' : 'amber',
                              burst: !wasDone,
                            });
                          }}
                        >
                          {/* Invisible generous hit target */}
                          <circle r={15} fill="transparent" />

                          {pt.isToday && (
                            <circle
                              r={11.5}
                              fill="none"
                              stroke="#C89B6E"
                              strokeOpacity={0.45}
                              strokeDasharray="2 3"
                            />
                          )}

                          <circle
                            r={pt.done ? (pt.isToday ? 7.2 : 5.8) : pt.isToday ? 5 : 3.6}
                            fill={pt.done ? accentHex : '#141210'}
                            stroke={pt.done ? '#F4F1EA' : pt.isToday ? '#C89B6E' : 'rgba(255,248,238,0.22)'}
                            strokeWidth={pt.done ? 1.4 : 1}
                            style={
                              pt.done
                                ? { filter: `drop-shadow(0 0 8px ${accentHex})` }
                                : undefined
                            }
                            className={!reducedMotion && pt.isToday ? 'oryn-orb-breathe' : ''}
                          />

                          {(pt.isToday || dayNum % 7 === 1) && (
                            <text
                              y={21}
                              textAnchor="middle"
                              fill={pt.isToday ? '#C89B6E' : '#6D675F'}
                              fontSize="9.5"
                              fontFamily="var(--font-mono)"
                            >
                              {pt.isToday ? 'TODAY' : dayNum}
                            </text>
                          )}
                        </g>
                      );
                    })}

                    {/* 30-Particle Supernova Shockwaves */}
                    {habitBursts.map((burst) => (
                      <SupernovaBurstSvg
                        key={burst.id}
                        x={burst.x}
                        y={burst.y}
                        tone={burst.tone}
                      />
                    ))}
                  </svg>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Quick Ignite Habit Orb */}
      {igniteOpen && (
        <form
          onSubmit={handleIgniteHabit}
          className="oryn-dock-glass oryn-view-enter fixed top-20 right-6 z-30 w-[300px] rounded-[10px] p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--accent-primary)]">
              Ignite Habit Constellation
            </span>
            <button
              type="button"
              aria-label="Close new habit form"
              onClick={() => setIgniteOpen(false)}
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <input
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Daily ritual..."
            autoFocus
            className="ui-input w-full h-8 px-2.5 text-[12.5px]"
          />

          <div className="grid grid-cols-2 gap-1.5">
            {(['good', 'bad'] as HabitPolarity[]).map((pol) => (
              <button
                key={pol}
                type="button"
                onClick={() => setNewPolarity(pol)}
                className={`h-7 rounded-[4px] text-[11px] capitalize cursor-pointer ${
                  newPolarity === pol
                    ? 'bg-[var(--accent-primary)]/20 text-[var(--accent-primary)] border border-[var(--accent-primary)]/40'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {pol === 'good' ? 'Build Ritual' : 'Avoid Habit'}
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between gap-2">
            <select
              aria-label="Habit category"
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              className="ui-input h-8 px-2 text-[11.5px]"
            >
              {CATEGORY_OPTIONS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <button
              type="submit"
              className="h-8 px-3.5 rounded-[5px] bg-[var(--accent-primary)] text-[#11100E] text-[11.5px] font-semibold cursor-pointer"
            >
              Ignite
            </button>
          </div>
        </form>
      )}

      {/* Floating Glass Habit Inspector Drawer */}
      {selectedHabit && (
        <aside
          aria-label="Habit Inspector"
          className="oryn-dock-glass oryn-view-enter fixed top-20 right-4 z-30 w-[320px] max-w-[calc(100vw-32px)] rounded-[12px] p-4 space-y-4"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--accent-primary)]">
                {selectedHabit.category}
              </span>
              <h2 className="text-[15px] font-medium text-[var(--text-primary)] mt-0.5">
                {selectedHabit.title}
              </h2>
            </div>
            <button
              type="button"
              aria-label="Close inspector"
              onClick={() => setSelectedHabitId(null)}
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="space-y-1.5">
            <label className="block font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
              Title
            </label>
            <input
              type="text"
              value={selectedHabit.title}
              onChange={(e) => onUpdateHabit(selectedHabit.id, { title: e.target.value })}
              className="ui-input w-full h-8 px-2.5 text-[12.5px]"
            />
          </div>

          <div className="space-y-1.5">
            <span className="block font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
              Monthly Target ({selectedHabit.targetDaysPerMonth} days)
            </span>
            <input
              type="range"
              min={5}
              max={31}
              value={selectedHabit.targetDaysPerMonth}
              onChange={(e) =>
                onUpdateHabit(selectedHabit.id, { targetDaysPerMonth: Number(e.target.value) })
              }
              className="w-full accent-[var(--accent-primary)]"
            />
          </div>

          <div className="space-y-1.5">
            <span className="block font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
              Cadence Days
            </span>
            <div className="flex items-center gap-1">
              {WEEKDAYS.map((wd) => {
                const days = selectedHabit.scheduleDays ?? [0, 1, 2, 3, 4, 5, 6];
                const active = days.includes(wd.value);
                return (
                  <button
                    key={wd.value}
                    type="button"
                    onClick={() => {
                      const next = active
                        ? days.filter((d) => d !== wd.value)
                        : [...days, wd.value];
                      onUpdateHabit(selectedHabit.id, {
                        scheduleDays: next.length > 0 ? next : [wd.value],
                      });
                    }}
                    className={`h-7 w-7 rounded-full font-mono text-[10.5px] border transition-colors cursor-pointer ${
                      active
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]/20 text-[var(--text-primary)]'
                        : 'border-[var(--border-subtle)] text-[var(--text-muted)]'
                    }`}
                  >
                    {wd.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between">
            <button
              type="button"
              onClick={(e) => {
                onToggleHabitDate(selectedHabit.id, todayIso);
                dispatchCanvasRipple({ x: e.clientX, y: e.clientY, tone: 'sage', burst: true });
              }}
              className="h-8 px-3 rounded-[5px] border border-[#6B9E7E]/50 bg-[#6B9E7E]/18 text-[#6B9E7E] text-[11.5px] font-medium cursor-pointer"
            >
              {selectedHabit.completedDates.includes(todayIso) ? 'Uncheck Today' : 'Ignite Today'}
            </button>

            <button
              type="button"
              onClick={() => {
                onDeleteHabit(selectedHabit.id);
                setSelectedHabitId(null);
              }}
              className="inline-flex items-center gap-1 text-[11.5px] text-[var(--semantic-danger)] hover:opacity-80 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Delete</span>
            </button>
          </div>
        </aside>
      )}
    </div>
  );
};
