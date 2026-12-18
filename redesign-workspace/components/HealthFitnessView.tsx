'use client';

import React, { useMemo, useRef, useState } from 'react';
import { ArrowRight, Check, Dumbbell, Plus, Save, Settings2, Trash2, X } from 'lucide-react';
import { HabitItem, ProjectOrGoal, TaskItem, VaultEntry } from '../types/os';
import { makeSafeId, toLocalIsoDate } from '../utils/osLogic';
import {
  EnergyFilament,
  FloatingHudDrawer,
  useNBodyPhysics,
  useReducedMotionFlag,
} from './SpatialPhysicsEngine';
import { NBodyNodeInput } from '../utils/spatialPhysics';
import { dispatchCanvasRipple } from './AmbientConstellationCanvas';

const AREA_ID = 'health_fitness';
const PLAN_TOPIC = 'Gym Programme';
const SESSION_TOPIC = 'Gym Session';

type GymDay = { day: number; title: string; focus: string; exercises: string[]; rest: boolean };
type GymPlan = { days: GymDay[]; updatedAt: string };

const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const SHORT_DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const DEFAULT_PLAN: GymPlan = {
  updatedAt: '',
  days: DAY_NAMES.map((_, i) => ({
    day: i,
    title: i === 6 ? 'Rest & recover' : 'Workout',
    focus: i === 6 ? 'Recovery' : 'Strength',
    exercises: [],
    rest: i === 6,
  })),
};

const parseDate = (iso: string) => new Date(iso + 'T12:00:00');
const monthKey = (iso: string) => iso.slice(0, 7);

const parsePlan = (entry?: VaultEntry): GymPlan => {
  if (!entry) return DEFAULT_PLAN;
  try {
    const parsed = JSON.parse(entry.body) as GymPlan;
    if (Array.isArray(parsed.days) && parsed.days.length === 7) {
      return {
        ...parsed,
        days: parsed.days.map((d, i) => ({ ...DEFAULT_PLAN.days[i], ...d, day: i })),
      };
    }
  } catch {
    /* older notes are not programme data */
  }
  return DEFAULT_PLAN;
};

const isSession = (entry: VaultEntry) =>
  entry.kind === 'health' &&
  entry.areaId === AREA_ID &&
  entry.topic === SESSION_TOPIC &&
  entry.status !== 'archived';

interface HealthFitnessViewProps {
  tasks: TaskItem[];
  habits: HabitItem[];
  projects: ProjectOrGoal[];
  entries: VaultEntry[];
  onAddTask: (task: TaskItem) => void;
  onUpdateTask: (id: string, patch: Partial<TaskItem>) => void;
  onToggleHabitDate: (id: string, date: string) => void;
  onAddHealthEntry: (entry: VaultEntry) => void;
  onUpdateHealthEntry: (id: string, patch: Partial<VaultEntry>) => void;
  onNavigate: (view: 'habits' | 'projects' | 'vault') => void;
}

const STAGE_SIZE = 580;
const CENTER = STAGE_SIZE / 2;
const ORBIT_RADIUS = 205;

export const HealthFitnessView: React.FC<HealthFitnessViewProps> = ({
  habits,
  projects,
  entries,
  onToggleHabitDate,
  onAddHealthEntry,
  onUpdateHealthEntry,
  onNavigate,
}) => {
  const reducedMotion = useReducedMotionFlag();
  const stageRef = useRef<HTMLDivElement | null>(null);
  const today = toLocalIsoDate();
  const todayDayIndex = (parseDate(today).getDay() + 6) % 7;

  const [selectedDayIndex, setSelectedDayIndex] = useState<number | null>(null);
  const [editingPlan, setEditingPlan] = useState(false);
  const [draftPlan, setDraftPlan] = useState<GymPlan>(DEFAULT_PLAN);
  const [quickExercise, setQuickExercise] = useState('');
  const [sessionTitle, setSessionTitle] = useState('');
  const [sessionNotes, setSessionNotes] = useState('');

  const planEntry = entries.find(
    (e) =>
      e.kind === 'health' &&
      e.areaId === AREA_ID &&
      e.topic === PLAN_TOPIC &&
      e.status !== 'archived',
  );
  const plan = useMemo(() => parsePlan(planEntry), [planEntry]);

  const sessions = useMemo(
    () => entries.filter(isSession).sort((a, b) => b.createdDate.localeCompare(a.createdDate)),
    [entries],
  );

  const activeGoals = useMemo(
    () => projects.filter((p) => p.areaId === AREA_ID && p.status !== 'completed'),
    [projects],
  );

  const fitnessHabits = useMemo(
    () =>
      habits.filter(
        (h) =>
          h.category.toLowerCase().includes('health') ||
          h.category.toLowerCase().includes('fitness') ||
          /gym|workout|run|lift|train|stretch/i.test(h.title),
      ),
    [habits],
  );

  const currentMonth = today.slice(0, 7);
  const monthSessions = useMemo(
    () => sessions.filter((s) => monthKey(s.createdDate) === currentMonth),
    [sessions, currentMonth],
  );
  const activeDays = useMemo(
    () => new Set(monthSessions.map((s) => s.createdDate)).size,
    [monthSessions],
  );
  const trainingDaysCount = useMemo(
    () => plan.days.filter((d) => !d.rest).length,
    [plan.days],
  );
  const loggedToday = useMemo(
    () => sessions.some((s) => s.createdDate === today),
    [sessions, today],
  );

  // Determine which weekday indices in the current week (Mon..Sun) have logged sessions
  const weekLoggedDayIndices = useMemo(() => {
    const base = parseDate(today);
    const monday = new Date(base);
    monday.setDate(base.getDate() - todayDayIndex);
    const set = new Set<number>();
    for (let i = 0; i < 7; i++) {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      if (sessions.some((s) => s.createdDate === iso)) {
        set.add(i);
      }
    }
    return set;
  }, [sessions, today, todayDayIndex]);

  const splitNodes = useMemo(() => {
    return plan.days.map((day, idx) => {
      const angle = (idx / 7) * Math.PI * 2 - Math.PI / 2;
      const isToday = idx === todayDayIndex;
      const isLoggedThisWeek = weekLoggedDayIndices.has(idx);
      const tone = isLoggedThisWeek
        ? '#6B9E7E'
        : isToday
          ? '#C89B6E'
          : day.rest
            ? '#6E85A3'
            : '#9A9389';
      return {
        day,
        idx,
        isToday,
        isLoggedThisWeek,
        tone,
        x: CENTER + Math.cos(angle) * ORBIT_RADIUS,
        y: CENTER + Math.sin(angle) * ORBIT_RADIUS,
      };
    });
  }, [plan.days, todayDayIndex, weekLoggedDayIndices]);

  const physicsTargets = useMemo<NBodyNodeInput[]>(
    () =>
      splitNodes.map((n, idx) => ({
        id: `day-${n.idx}`,
        homeX: n.x,
        homeY: n.y,
        radius: 43,
        mass: 1.05,
        charge: 1,
        phase: (idx * 0.92) % (Math.PI * 2),
        driftAmp: n.isToday ? 9 : 7,
      })),
    [splitNodes],
  );

  const splitPhysics = useNBodyPhysics(physicsTargets, {
    width: STAGE_SIZE,
    height: STAGE_SIZE,
    springK: 0.034,
    damping: 0.88,
    repelStrength: 0.65,
    magnetStrength: 0.32,
    magnetRadius: 160,
  });

  const persistPlan = (nextPlan: GymPlan) => {
    const payload: VaultEntry = {
      id: planEntry?.id || makeSafeId('gym-plan'),
      kind: 'health',
      title: 'Weekly gym split',
      body: JSON.stringify(nextPlan),
      topic: PLAN_TOPIC,
      areaId: AREA_ID,
      favorite: true,
      status: 'active',
      createdDate: planEntry?.createdDate || today,
    };
    if (planEntry) onUpdateHealthEntry(planEntry.id, payload);
    else onAddHealthEntry(payload);
  };

  const triggerVitalityBurst = (x?: number, y?: number) => {
    if (x !== undefined && y !== undefined) {
      dispatchCanvasRipple({ x, y, tone: 'sage' });
      return;
    }
    const rect = stageRef.current?.getBoundingClientRect();
    if (rect) {
      dispatchCanvasRipple({
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
        tone: 'sage',
      });
    }
  };

  const handleQuickLogToday = (e: React.MouseEvent<HTMLButtonElement>) => {
    const todayDay = plan.days[todayDayIndex] ?? plan.days[0];
    const resolvedTitle = todayDay.rest
      ? 'Active recovery session'
      : `${todayDay.title} session`;
    onAddHealthEntry({
      id: makeSafeId('gym-session'),
      kind: 'health',
      title: resolvedTitle,
      body: todayDay.exercises.length > 0 ? todayDay.exercises.join(', ') : '',
      topic: SESSION_TOPIC,
      areaId: AREA_ID,
      favorite: false,
      status: 'active',
      createdDate: today,
    });
    const rect = e.currentTarget.getBoundingClientRect();
    triggerVitalityBurst(rect.left + rect.width / 2, rect.top + rect.height / 2);
  };

  const handleLogDaySession = (e: React.FormEvent, day: GymDay) => {
    e.preventDefault();
    const resolvedTitle =
      sessionTitle.trim() || (day.rest ? 'Active recovery session' : `${day.title} session`);
    onAddHealthEntry({
      id: makeSafeId('gym-session'),
      kind: 'health',
      title: resolvedTitle,
      body: sessionNotes.trim(),
      topic: SESSION_TOPIC,
      areaId: AREA_ID,
      favorite: false,
      status: 'active',
      createdDate: today,
    });
    setSessionTitle('');
    setSessionNotes('');
    triggerVitalityBurst();
  };

  const handleQuickAddExercise = (e: React.FormEvent, dayIndex: number) => {
    e.preventDefault();
    const label = quickExercise.trim();
    if (!label) return;
    const next: GymPlan = {
      updatedAt: today,
      days: plan.days.map((d, i) =>
        i === dayIndex
          ? {
              ...d,
              rest: false,
              title:
                d.rest && (d.title === 'Rest & recover' || d.title === 'Rest day')
                  ? 'Workout'
                  : d.title,
              focus: d.rest && d.focus === 'Recovery' ? 'Strength' : d.focus,
              exercises: [...d.exercises, label],
            }
          : d,
      ),
    };
    persistPlan(next);
    setQuickExercise('');
  };

  const handleQuickRemoveExercise = (dayIndex: number, exerciseIndex: number) => {
    const next: GymPlan = {
      updatedAt: today,
      days: plan.days.map((d, i) =>
        i === dayIndex
          ? { ...d, exercises: d.exercises.filter((_, idx) => idx !== exerciseIndex) }
          : d,
      ),
    };
    persistPlan(next);
  };

  const startEditingPlan = () => {
    setDraftPlan({
      days: plan.days.map((d) => ({ ...d, exercises: [...d.exercises] })),
      updatedAt: plan.updatedAt,
    });
    setSelectedDayIndex(null);
    setEditingPlan(true);
  };

  const savePlan = () => {
    persistPlan({ ...draftPlan, updatedAt: today });
    setEditingPlan(false);
    triggerVitalityBurst();
  };

  const selectedDay = selectedDayIndex !== null ? plan.days[selectedDayIndex] : null;
  const activeTodaySplit = plan.days[todayDayIndex] ?? plan.days[0];
  const weekPercent = Math.round(
    (weekLoggedDayIndices.size / Math.max(1, trainingDaysCount)) * 100,
  );

  return (
    <div className="oryn-view-enter relative min-h-[calc(100vh-48px)] w-full flex flex-col justify-between pb-24">
      {/* Top HUD */}
      <header className="flex flex-wrap items-start justify-between gap-4 px-2 pt-2 pr-36 sm:pr-44">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.14em] text-[var(--semantic-success)]">
            <Dumbbell className="h-3.5 w-3.5" />
            <span>Vitality Constellation</span>
          </div>
          <h1 className="mt-1 text-[26px] font-light tracking-[-0.02em] text-[var(--text-primary)]">
            Gym &amp; Split
          </h1>
          <p className="mt-1 text-[13px] text-[var(--text-secondary)] tabular-nums">
            {sessions.length} sessions logged · {monthSessions.length} this month · {activeDays}{' '}
            active days · {activeGoals.length} active goals
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('habits')}
            className="oryn-dock-glass inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <span>Training Habits</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={startEditingPlan}
            className="oryn-dock-glass inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <Settings2 className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            <span>Edit Split</span>
          </button>
        </div>
      </header>

      {/* Main Muscle-Split Constellation Stage */}
      <div className="relative flex-1 flex flex-col items-center justify-center my-4">
        <div
          ref={stageRef}
          onPointerMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            if (rect.width > 0) {
              splitPhysics.setCursor(
                ((e.clientX - rect.left) / rect.width) * STAGE_SIZE,
                ((e.clientY - rect.top) / rect.height) * STAGE_SIZE,
                true,
              );
            }
          }}
          onPointerLeave={() => splitPhysics.clearCursor()}
          className="relative w-full max-w-[580px] aspect-square flex items-center justify-center"
        >
          <svg
            viewBox={`0 0 ${STAGE_SIZE} ${STAGE_SIZE}`}
            className="absolute inset-0 h-full w-full overflow-visible"
          >
            <defs>
              <radialGradient id="vitality-glow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="rgba(107, 158, 126, 0.16)" />
                <stop offset="65%" stopColor="rgba(200, 155, 110, 0.06)" />
                <stop offset="100%" stopColor="rgba(200, 155, 110, 0)" stopOpacity={0} />
              </radialGradient>
            </defs>

            <circle cx={CENTER} cy={CENTER} r={145} fill="url(#vitality-glow)" />

            <circle
              cx={CENTER}
              cy={CENTER}
              r={ORBIT_RADIUS}
              fill="none"
              stroke="var(--border-subtle)"
              strokeWidth={1}
            />

            {/* Filaments & Motion Trails connecting adjacent split days + core */}
            {splitNodes.map((node, i) => {
              const next = splitNodes[(i + 1) % splitNodes.length];
              const pState = splitPhysics.stateMap.get(`day-${node.idx}`);
              const nextState = splitPhysics.stateMap.get(`day-${next.idx}`);
              const nx = pState?.x ?? node.x;
              const ny = pState?.y ?? node.y;
              const tx = nextState?.x ?? next.x;
              const ty = nextState?.y ?? next.y;
              const trailPts =
                pState && pState.trail.length > 1
                  ? pState.trail.map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(' ')
                  : '';
              return (
                <React.Fragment key={`split-fil-${node.idx}`}>
                  {trailPts && (
                    <polyline
                      points={trailPts}
                      fill="none"
                      stroke={node.tone}
                      strokeOpacity={0.24}
                      strokeWidth={1.6}
                      strokeLinecap="round"
                    />
                  )}
                  <EnergyFilament
                    x1={CENTER}
                    y1={CENTER}
                    x2={nx}
                    y2={ny}
                    color={node.tone}
                    opacity={node.isLoggedThisWeek || node.isToday ? 0.62 : 0.26}
                    strokeWidth={node.isToday ? 1.65 : 1.1}
                    curveOffset={10}
                    animated={!reducedMotion}
                  />
                  <EnergyFilament
                    x1={nx}
                    y1={ny}
                    x2={tx}
                    y2={ty}
                    color={
                      node.isLoggedThisWeek && next.isLoggedThisWeek
                        ? '#6B9E7E'
                        : 'var(--border-strong)'
                    }
                    opacity={node.isLoggedThisWeek && next.isLoggedThisWeek ? 0.55 : 0.35}
                    strokeWidth={1}
                    curveOffset={6}
                    animated={false}
                  />
                </React.Fragment>
              );
            })}
          </svg>

          {/* Central Vitality Core */}
          <div className="relative z-10 flex flex-col items-center justify-center text-center px-4">
            <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--semantic-success)]">
              Today · {DAY_NAMES[todayDayIndex]}
            </span>
            <span className="mt-1 text-[20px] font-light text-[var(--text-primary)] max-w-[170px] truncate">
              {activeTodaySplit.title}
            </span>
            <span className="mt-0.5 font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
              {weekLoggedDayIndices.size}/{trainingDaysCount} this week ({Math.min(100, weekPercent)}%)
            </span>

            <button
              type="button"
              onClick={handleQuickLogToday}
              className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-[var(--semantic-success)]/50 bg-[var(--semantic-success)]/15 px-4 py-1.5 text-[12px] font-medium text-[var(--text-primary)] hover:bg-[var(--semantic-success)]/25 transition-all cursor-pointer"
            >
              <Check className="h-3.5 w-3.5 text-[var(--semantic-success)]" />
              <span>{loggedToday ? 'Log Extra Session' : 'Log Today'}</span>
            </button>
          </div>

          {/* 7-Day Split Constellation Orbs */}
          {splitNodes.map((node) => {
            const pState = splitPhysics.stateMap.get(`day-${node.idx}`);
            const x = pState?.x ?? node.x;
            const y = pState?.y ?? node.y;
            const isSelected = selectedDayIndex === node.idx;
            const leftPct = (x / STAGE_SIZE) * 100;
            const topPct = (y / STAGE_SIZE) * 100;
            return (
              <button
                key={node.idx}
                type="button"
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  dispatchCanvasRipple({
                    x: rect.left + rect.width / 2,
                    y: rect.top + rect.height / 2,
                    tone: node.isLoggedThisWeek ? 'sage' : 'amber',
                  });
                  setEditingPlan(false);
                  setSelectedDayIndex(node.idx);
                }}
                style={{
                  left: `${leftPct}%`,
                  top: `${topPct}%`,
                  transform: 'translate(-50%, -50%)',
                  borderColor: isSelected ? 'var(--text-primary)' : `${node.tone}B3`,
                  boxShadow: isSelected
                    ? `0 0 24px ${node.tone}55`
                    : node.isLoggedThisWeek
                      ? '0 0 18px rgba(107, 158, 126, 0.28)'
                      : `0 0 12px ${node.tone}22`,
                }}
                className="group absolute z-20 flex flex-col items-center justify-center rounded-full border bg-[var(--bg-floating)]/95 px-2.5 py-2 min-w-[84px] min-h-[84px] transition-[transform,border-color,box-shadow] duration-200 hover:scale-110 cursor-pointer"
              >
                <span
                  style={{ color: node.tone }}
                  className="font-mono text-[10px] uppercase tracking-[0.12em]"
                >
                  {SHORT_DAY_NAMES[node.idx]}
                  {node.isToday ? ' · NOW' : ''}
                </span>
                <span className="mt-0.5 max-w-[74px] truncate text-[11.5px] font-medium text-[var(--text-primary)]">
                  {node.day.title}
                </span>
                <span className="mt-0.5 font-mono text-[9.5px] text-[var(--text-muted)]">
                  {node.day.rest
                    ? 'Recovery'
                    : node.day.exercises.length > 0
                      ? `${node.day.exercises.length} lifts`
                      : node.day.focus}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Bottom Floating Fitness Habits & Recent Session Capsules */}
      <div className="mx-auto flex flex-wrap items-center justify-center gap-2.5 px-4">
        {fitnessHabits.slice(0, 3).map((habit) => {
          const doneToday = habit.completedDates.includes(today);
          return (
            <button
              key={habit.id}
              type="button"
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                dispatchCanvasRipple({
                  x: rect.left + rect.width / 2,
                  y: rect.top + rect.height / 2,
                  tone: 'sage',
                });
                onToggleHabitDate(habit.id, today);
              }}
              className={`oryn-dock-glass inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[12px] cursor-pointer transition-colors ${
                doneToday
                  ? 'text-[var(--semantic-success)] border-[var(--semantic-success)]/40'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  doneToday ? 'bg-[var(--semantic-success)]' : 'bg-[var(--border-strong)]'
                }`}
              />
              <span>{habit.title}</span>
            </button>
          );
        })}

        {sessions.slice(0, 2).map((session) => (
          <div
            key={session.id}
            className="oryn-dock-glass inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[11.5px] text-[var(--text-muted)]"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--semantic-success)]" />
            <span className="text-[var(--text-primary)] max-w-[140px] truncate">{session.title}</span>
            <span className="font-mono text-[10px] tabular-nums">{session.createdDate.slice(5)}</span>
          </div>
        ))}
      </div>

      {/* Selected Day Split Inspector */}
      <FloatingHudDrawer
        open={selectedDay !== null && !editingPlan}
        eyebrow={selectedDay ? `${DAY_NAMES[selectedDay.day]} · ${selectedDay.focus}` : undefined}
        title={selectedDay?.title ?? ''}
        onClose={() => setSelectedDayIndex(null)}
        ariaLabel="Training Day Inspector"
      >
        {selectedDay && selectedDayIndex !== null && (
          <div className="space-y-4">
            {/* Inline Day Split Editor */}
            <div className="grid grid-cols-2 gap-2 text-[11.5px]">
              <label className="text-[var(--text-muted)]">
                Day Title
                <input
                  type="text"
                  value={selectedDay.title}
                  onChange={(e) => {
                    const next: GymPlan = {
                      updatedAt: today,
                      days: plan.days.map((d, i) =>
                        i === selectedDayIndex ? { ...d, title: e.target.value } : d,
                      ),
                    };
                    persistPlan(next);
                  }}
                  className="ui-input mt-1 w-full rounded-[6px] px-2 py-1 text-[12px]"
                />
              </label>
              <label className="text-[var(--text-muted)]">
                Focus
                <input
                  type="text"
                  value={selectedDay.focus}
                  onChange={(e) => {
                    const next: GymPlan = {
                      updatedAt: today,
                      days: plan.days.map((d, i) =>
                        i === selectedDayIndex ? { ...d, focus: e.target.value } : d,
                      ),
                    };
                    persistPlan(next);
                  }}
                  className="ui-input mt-1 w-full rounded-[6px] px-2 py-1 text-[12px]"
                />
              </label>
            </div>

            <label className="inline-flex items-center gap-2 text-[11.5px] text-[var(--text-secondary)] cursor-pointer">
              <input
                type="checkbox"
                checked={selectedDay.rest}
                onChange={(e) => {
                  const next: GymPlan = {
                    updatedAt: today,
                    days: plan.days.map((d, i) =>
                      i === selectedDayIndex ? { ...d, rest: e.target.checked } : d,
                    ),
                  };
                  persistPlan(next);
                }}
                className="accent-[var(--entity-student)]"
              />
              <span>Rest &amp; Recovery Day</span>
            </label>

            {/* Exercises for this day */}
            <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
              <span className="block font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                Movements ({selectedDay.exercises.length})
              </span>
              <div className="space-y-1.5 max-h-44 overflow-y-auto">
                {selectedDay.exercises.map((exercise, idx) => (
                  <div
                    key={`${exercise}-${idx}`}
                    className="flex items-center justify-between gap-2 rounded-[8px] bg-[var(--bg-sunken)] border border-[var(--border-subtle)] px-3 py-1.5 text-[12.5px] text-[var(--text-primary)]"
                  >
                    <span className="truncate">{exercise}</span>
                    <button
                      type="button"
                      onClick={() => handleQuickRemoveExercise(selectedDayIndex, idx)}
                      aria-label="Remove movement"
                      className="text-[var(--text-muted)] hover:text-[var(--semantic-danger)] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
                {selectedDay.exercises.length === 0 && (
                  <p className="text-[12px] text-[var(--text-muted)]">
                    {selectedDay.rest
                      ? 'Scheduled recovery day. Add a movement anytime to turn it into a training day.'
                      : 'No movements added yet for this split day.'}
                  </p>
                )}
              </div>

              <form
                onSubmit={(e) => handleQuickAddExercise(e, selectedDayIndex)}
                className="flex items-center gap-2 pt-1"
              >
                <input
                  type="text"
                  value={quickExercise}
                  onChange={(e) => setQuickExercise(e.target.value)}
                  placeholder="Add movement (e.g. Incline DB Press)"
                  className="ui-input flex-1 rounded-[8px] px-2.5 py-1.5 text-[12px]"
                />
                <button
                  type="submit"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] bg-[var(--bg-hover)] border border-[var(--border-default)] text-[var(--text-primary)] hover:bg-[var(--bg-active)] cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </form>
            </div>

            {/* Log Session Form */}
            <form
              onSubmit={(e) => handleLogDaySession(e, selectedDay)}
              className="pt-3 border-t border-[var(--border-subtle)] space-y-2.5"
            >
              <span className="block font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--semantic-success)]">
                Record Completed Session
              </span>
              <input
                type="text"
                value={sessionTitle}
                onChange={(e) => setSessionTitle(e.target.value)}
                placeholder={`${selectedDay.title} session`}
                className="ui-input w-full rounded-[8px] px-3 py-1.5 text-[12px]"
              />
              <textarea
                rows={2}
                value={sessionNotes}
                onChange={(e) => setSessionNotes(e.target.value)}
                placeholder="Top sets, PRs, or energy notes..."
                className="ui-input w-full rounded-[8px] px-3 py-1.5 text-[12px] resize-none"
              />
              <button
                type="submit"
                className="w-full rounded-[8px] bg-[var(--semantic-success)] py-2 text-[12px] font-medium text-[var(--accent-contrast)] hover:opacity-90 cursor-pointer"
              >
                Log Session Today
              </button>
            </form>

            {/* Recent Sessions */}
            {sessions.length > 0 && (
              <div className="pt-3 border-t border-[var(--border-subtle)] space-y-1.5">
                <span className="block font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                  Recent Sessions
                </span>
                <div className="space-y-1.5 max-h-36 overflow-y-auto">
                  {sessions.slice(0, 6).map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center justify-between gap-2 text-[11.5px] text-[var(--text-muted)]"
                    >
                      <span className="truncate text-[var(--text-primary)]">{s.title}</span>
                      <span className="font-mono text-[10px] shrink-0 tabular-nums">{s.createdDate}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </FloatingHudDrawer>

      {/* Weekly Split Editor Drawer */}
      <FloatingHudDrawer
        open={editingPlan}
        eyebrow="Weekly Architecture"
        title="Configure 7-Day Split"
        onClose={() => setEditingPlan(false)}
        ariaLabel="Edit Weekly Gym Split"
      >
        <div className="space-y-3">
          {draftPlan.days.map((day, idx) => (
            <div
              key={day.day}
              className="rounded-[10px] bg-[var(--bg-sunken)] p-2.5 space-y-2 border border-[var(--border-subtle)]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-[var(--accent-primary)]">
                  {DAY_NAMES[idx]}
                </span>
                <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={day.rest}
                    onChange={(e) =>
                      setDraftPlan((prev) => ({
                        ...prev,
                        days: prev.days.map((d, i) =>
                          i === idx ? { ...d, rest: e.target.checked } : d,
                        ),
                      }))
                    }
                    className="accent-[var(--entity-student)]"
                  />
                  Rest day
                </label>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="text"
                  value={day.title}
                  onChange={(e) =>
                    setDraftPlan((prev) => ({
                      ...prev,
                      days: prev.days.map((d, i) =>
                        i === idx ? { ...d, title: e.target.value } : d,
                      ),
                    }))
                  }
                  placeholder="Day title"
                  className="ui-input rounded-[6px] px-2 py-1 text-[12px]"
                />
                <input
                  type="text"
                  value={day.focus}
                  onChange={(e) =>
                    setDraftPlan((prev) => ({
                      ...prev,
                      days: prev.days.map((d, i) =>
                        i === idx ? { ...d, focus: e.target.value } : d,
                      ),
                    }))
                  }
                  placeholder="Focus (e.g. Push)"
                  className="ui-input rounded-[6px] px-2 py-1 text-[12px]"
                />
              </div>
            </div>
          ))}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditingPlan(false)}
              className="inline-flex items-center gap-1 rounded-[8px] px-3 py-1.5 text-[12px] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" /> Cancel
            </button>
            <button
              type="button"
              onClick={savePlan}
              className="inline-flex items-center gap-1.5 rounded-[8px] bg-[var(--accent-primary)] px-3.5 py-1.5 text-[12px] font-medium text-[var(--accent-contrast)] hover:bg-[var(--accent-primary-hover)] cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" /> Save Split
            </button>
          </div>
        </div>
      </FloatingHudDrawer>
    </div>
  );
};
