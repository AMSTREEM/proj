import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Flame,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { HabitItem, HabitPolarity } from '../types/os';
import {
  addDaysIso,
  calculateHabitBehaviorInsights,
  calculateHabitWeeklyInsight,
  computeHabitStreak,
  getWeekDaysIso,
  makeSafeId,
  toLocalIsoDate,
} from '../utils/osLogic';
import {
  ActionButton,
  EmptyState,
  HabitStreakDots,
  HeroMetricsRow,
  PillSelect,
  ViewHeader,
} from './DesignSystem';
import { SPRINGS } from '../utils/motionConfig';
import { LivePulseDot, SegmentedControl } from './MotionPrimitives';
import { HabitConsistencyWaveform } from './VisualCharts';

type Range = 7 | 14 | 30 | 60 | 90;
type PolarityFilter = 'all' | HabitPolarity;

interface HabitMatrixViewProps {
  habits: HabitItem[];
  onToggleHabitDate: (habitId: string, dateIso: string) => void;
  onAddHabit: (habit: HabitItem) => void;
  onUpdateHabit: (habitId: string, patch: Partial<HabitItem>) => void;
  onDeleteHabit: (habitId: string) => void;
}

const CATEGORY_OPTIONS = [
  'Deen',
  'Health',
  'Fitness',
  'Study',
  'Productivity',
  'Sleep',
  'Career',
  'Personal',
];
const WEEKDAYS = [
  { value: 1, label: 'M' },
  { value: 2, label: 'T' },
  { value: 3, label: 'W' },
  { value: 4, label: 'T' },
  { value: 5, label: 'F' },
  { value: 6, label: 'S' },
  { value: 0, label: 'S' },
];

const dateLabel = (
  iso: string,
  options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' },
) => new Date(iso + 'T12:00:00').toLocaleDateString('en', options);

const daysBetween = (fromIso: string, toIso: string) => {
  const from = new Date(fromIso + 'T12:00:00').getTime();
  const to = new Date(toIso + 'T12:00:00').getTime();
  return Math.max(0, Math.floor((to - from) / 86400000));
};

export const HabitMatrixView: React.FC<HabitMatrixViewProps> = ({
  habits,
  onToggleHabitDate,
  onAddHabit,
  onUpdateHabit,
  onDeleteHabit,
}) => {
  const todayIso = toLocalIsoDate();
  const [range, setRange] = useState<Range>(30);
  const [polarityFilter, setPolarityFilter] = useState<PolarityFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [selectedHabitId, setSelectedHabitId] = useState<string | null>(habits[0]?.id ?? null);
  const [selectedDate, setSelectedDate] = useState(todayIso);
  const [showCreate, setShowCreate] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [habitTab, setHabitTab] = useState<'matrix' | 'analytics'>('matrix');
  const [editingHabitId, setEditingHabitId] = useState<string | null>(null);
  const newHabitInputRef = useRef<HTMLInputElement | null>(null);
  const editHabitInputRef = useRef<HTMLInputElement | null>(null);
  useEffect(() => {
    if (showCreate) {
      newHabitInputRef.current?.focus({ preventScroll: true });
    }
  }, [showCreate]);
  useEffect(() => {
    if (editingHabitId) {
      editHabitInputRef.current?.focus({ preventScroll: true });
    }
  }, [editingHabitId]);
  const [editTitle, setEditTitle] = useState('');
  const [editCategory, setEditCategory] = useState('Productivity');
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState('Productivity');
  const [newPolarity, setNewPolarity] = useState<HabitPolarity>('good');
  const [newTarget, setNewTarget] = useState(25);
  const [editTarget, setEditTarget] = useState(25);
  const [newScheduleDays, setNewScheduleDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [editScheduleDays, setEditScheduleDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [formError, setFormError] = useState('');

  const days = useMemo(
    () => Array.from({ length: range }, (_, index) => addDaysIso(todayIso, index - range + 1)),
    [range, todayIso],
  );
  const last7Days = useMemo(
    () => Array.from({ length: 7 }, (_, index) => addDaysIso(todayIso, index - 6)),
    [todayIso],
  );
  const goodHabits = habits.filter((habit) => habit.polarity === 'good');
  const badHabits = habits.filter((habit) => habit.polarity === 'bad');
  const categories = Array.from(
    new Set(habits.map((habit) => habit.category).filter(Boolean)),
  ).sort();

  const filteredHabits = useMemo(
    () =>
      habits.filter((habit) => {
        if (polarityFilter !== 'all' && habit.polarity !== polarityFilter) return false;
        if (categoryFilter !== 'all' && habit.category !== categoryFilter) return false;
        if (
          search.trim() &&
          !`${habit.title} ${habit.category}`.toLowerCase().includes(search.toLowerCase())
        ) {
          return false;
        }
        return true;
      }),
    [habits, polarityFilter, categoryFilter, search],
  );

  const selectedHabit =
    habits.find((habit) => habit.id === selectedHabitId) ?? filteredHabits[0] ?? null;
  const inRange = (habit: HabitItem) =>
    habit.completedDates.filter((iso) => iso >= days[0] && iso <= todayIso);
  const goodCheckoffs = goodHabits.reduce((sum, habit) => sum + inRange(habit).length, 0);
  const slipLogs = badHabits.reduce((sum, habit) => sum + inRange(habit).length, 0);
  const bestCurrentStreak = Math.max(
    0,
    ...goodHabits.map((habit) => computeHabitStreak(habit.completedDates, todayIso)),
  );
  const todayGood = goodHabits.filter((habit) => habit.completedDates.includes(todayIso)).length;
  const todaySlips = badHabits.filter((habit) => habit.completedDates.includes(todayIso)).length;
  const currentWeekDays = getWeekDaysIso(todayIso).map((day) => day.iso);
  const weeklyInsight = calculateHabitWeeklyInsight(habits, currentWeekDays, todayIso);
  const behaviorInsights = calculateHabitBehaviorInsights(habits, todayIso, 28);

  const activity = days.map((iso) => ({
    iso,
    good: goodHabits.filter((habit) => habit.completedDates.includes(iso)).length,
    slips: badHabits.filter((habit) => habit.completedDates.includes(iso)).length,
  }));
  const selectedActivity =
    activity.find((point) => point.iso === selectedDate) ?? activity[activity.length - 1];
  const selectedDayGood = goodHabits.filter((habit) => habit.completedDates.includes(selectedDate));
  const selectedDaySlips = badHabits.filter((habit) => habit.completedDates.includes(selectedDate));

  const selectedRangeLogs = selectedHabit ? inRange(selectedHabit).length : 0;
  const currentMonthLogs = selectedHabit
    ? selectedHabit.completedDates.filter((iso) => iso.slice(0, 7) === todayIso.slice(0, 7)).length
    : 0;
  const target = selectedHabit
    ? Math.max(1, Math.round((selectedHabit.targetDaysPerMonth * range) / 30))
    : 1;
  const targetPace = selectedHabit ? Math.min(100, Math.round((selectedRangeLogs / target) * 100)) : 0;
  const currentStreak =
    selectedHabit?.polarity === 'good'
      ? computeHabitStreak(selectedHabit.completedDates, todayIso)
      : 0;
  const lastPositiveLog =
    selectedHabit?.polarity === 'bad'
      ? [...selectedHabit.completedDates].filter((iso) => iso <= todayIso).sort().slice(-1)[0] ??
        null
      : null;
  const daysSinceSlip = lastPositiveLog ? daysBetween(lastPositiveLog, todayIso) : null;

  const handleCreate = (event: React.FormEvent) => {
    event.preventDefault();
    const clean = newTitle.trim();
    if (!clean) {
      setFormError('Give this habit a name before saving.');
      return;
    }
    onAddHabit({
      id: makeSafeId('habit'),
      title: clean.slice(0, 100),
      category: newCategory,
      polarity: newPolarity,
      targetDaysPerMonth: Math.min(31, Math.max(1, newTarget)),
      completedDates: [],
      ...(newPolarity === 'good'
        ? { scheduleDays: [...newScheduleDays], trackingStartDate: todayIso, missedDates: [] }
        : {}),
    });
    setNewTitle('');
    setNewTarget(newPolarity === 'good' ? 25 : 5);
    setFormError('');
    setShowCreate(false);
  };

  const saveEdit = (habit: HabitItem) => {
    const clean = editTitle.trim();
    if (clean) {
      onUpdateHabit(habit.id, {
        title: clean.slice(0, 100),
        category: editCategory,
        targetDaysPerMonth: Math.min(31, Math.max(1, editTarget)),
        ...(habit.polarity === 'good'
          ? {
              scheduleDays: [...editScheduleDays],
              trackingStartDate: habit.trackingStartDate ?? todayIso,
            }
          : {}),
      });
    }
    setEditingHabitId(null);
  };

  const setHabitOutcome = (
    habit: HabitItem,
    iso: string,
    outcome: 'completed' | 'missed' | 'unknown',
  ) => {
    const completedDates = (habit.completedDates ?? []).filter((date) => date !== iso);
    const missedDates = (habit.missedDates ?? []).filter((date) => date !== iso);
    if (outcome === 'completed') completedDates.push(iso);
    if (outcome === 'missed') missedDates.push(iso);
    onUpdateHabit(habit.id, { completedDates, missedDates });
  };

  const toggleLog = (habit: HabitItem, iso: string) => {
    if (habit.polarity === 'good') {
      setHabitOutcome(habit, iso, habit.completedDates.includes(iso) ? 'unknown' : 'completed');
    } else {
      onToggleHabitDate(habit.id, iso);
    }
  };

  const toggleScheduleDay = (
    daysValue: number[],
    day: number,
    setter: (days: number[]) => void,
  ) => {
    setter(
      daysValue.includes(day)
        ? daysValue.filter((value) => value !== day)
        : [...daysValue, day].sort((a, b) => a - b),
    );
  };

  return (
    <div className="oryn-module oryn-module--habits oryn-doc-wide space-y-8 pb-12">
      <ViewHeader
        entity="life"
        icon={<CheckSquare className="h-5 w-5" strokeWidth={1.6} />}
        title="Habit intelligence"
        subtitle="A record of repeated actions, streaks and patterns. Empty cells mean no check-off was recorded."
        rightSlot={
          <ActionButton variant="primary" size="sm" onClick={() => setShowCreate((value) => !value)}>
            <Plus className="h-3.5 w-3.5" /> {showCreate ? 'Close' : 'Add habit'}
          </ActionButton>
        }
      />

      <AnimatePresence initial={false}>
        {showCreate && (
          <motion.form
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            onSubmit={handleCreate}
            className="overflow-hidden border-b border-[var(--border-subtle)] pb-5"
          >
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={newHabitInputRef}
                value={newTitle}
                onChange={(event) => setNewTitle(event.target.value)}
                placeholder="Name the habit..."
                aria-label="New habit name"
                maxLength={100}
                className="ui-input h-8 min-w-[200px] flex-1 px-2.5 text-[13px]"
              />
              <PillSelect
                value={newCategory}
                onChange={(event) => setNewCategory(event.target.value)}
                aria-label="New habit category"
                containerClassName="h-8"
                options={CATEGORY_OPTIONS.map((c) => ({ value: c, label: c }))}
              />
              <PillSelect
                value={newPolarity}
                onChange={(event) => {
                  const value = event.target.value as HabitPolarity;
                  setNewPolarity(value);
                  setNewTarget(value === 'good' ? 25 : 5);
                }}
                aria-label="Habit direction"
                containerClassName="h-8"
                options={[
                  { value: 'good', label: 'Build / reinforce' },
                  { value: 'bad', label: 'Reduce / avoid' },
                ]}
              />
              <label className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--border-default)] px-2.5 text-[12px] text-[var(--text-muted)]">
                <span>Target</span>
                <input
                  type="number"
                  min={1}
                  max={31}
                  value={newTarget}
                  onChange={(event) =>
                    setNewTarget(Math.min(31, Math.max(1, Number(event.target.value) || 1)))
                  }
                  aria-label="Monthly target days"
                  className="w-10 bg-transparent text-right font-mono text-[12px] tabular-nums text-[var(--text-primary)] outline-none"
                />
                <span>/ mo</span>
              </label>
              {newPolarity === 'good' && (
                <div className="flex flex-wrap items-center gap-1 rounded-md border border-[var(--border-default)] px-2 py-0.5">
                  <span className="mr-1 text-[11px] text-[var(--text-muted)]">Days</span>
                  {WEEKDAYS.map((day) => (
                    <button
                      key={day.value}
                      type="button"
                      onClick={() => toggleScheduleDay(newScheduleDays, day.value, setNewScheduleDays)}
                      aria-pressed={newScheduleDays.includes(day.value)}
                      title={
                        ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][
                          day.value
                        ]
                      }
                      className={`h-6 w-6 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                        newScheduleDays.includes(day.value)
                          ? 'bg-[var(--text-primary)] text-[var(--bg-canvas)]'
                          : 'text-[var(--text-muted)] hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      {day.label}
                    </button>
                  ))}
                </div>
              )}
              <ActionButton type="submit" variant="primary" size="md">
                <Check className="h-3.5 w-3.5" /> Create
              </ActionButton>
            </div>
            {formError && (
              <p role="alert" className="mt-2 text-[12px] text-[var(--semantic-danger)]">
                {formError}
              </p>
            )}
          </motion.form>
        )}
      </AnimatePresence>

      <HeroMetricsRow
        items={[
          {
            label: 'Tracked habits',
            value: habits.length,
            subtext: `${goodHabits.length} build · ${badHabits.length} reduce`,
          },
          {
            label: 'Positive check-offs',
            value: goodCheckoffs,
            subtext: `Last ${range} days`,
          },
          {
            label: 'Slip records',
            value: slipLogs,
            subtext: 'Reduce / avoid habits',
          },
          {
            label: 'Best active streak',
            value: `${bestCurrentStreak}d`,
            subtext: `${todayGood} logged today · ${todaySlips} slips`,
          },
        ]}
      />

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
        <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">Habit architecture</h2>
        <SegmentedControl<'matrix' | 'analytics'>
          layoutId="habit-mode-switch"
          ariaLabel="Habit view mode"
          controlsPanels
          panelIdPrefix="habit-view"
          value={habitTab}
          onChange={setHabitTab}
          options={[
            { id: 'matrix', label: 'Matrix' },
            { id: 'analytics', label: 'Rhythm Analytics' },
          ]}
        />
      </div>

      <div
        key={habitTab}
        id={`habit-view-panel-${habitTab}`}
        role="tabpanel"
        aria-labelledby={`habit-view-tab-${habitTab}`}
        className="oryn-view-enter p-5 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[6px] space-y-7"
      >
        {habitTab === 'analytics' ? (
          <div className="space-y-6">
            {/* Activity Signal */}
            <section className="grid grid-cols-1 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] divide-y xl:divide-y-0 xl:divide-x divide-[var(--border-subtle)] xl:grid-cols-[minmax(0,1.65fr)_minmax(260px,0.75fr)]">
              <div className="min-w-0 space-y-3 p-5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                      30-day consistency waveform
                    </h2>
                    <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
                      Completion momentum and streak rhythm. Hover or click any day to inspect records.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex rounded-md border border-[var(--border-default)] p-0.5">
                      {([7, 14, 30, 60, 90] as Range[]).map((daysCount) => (
                        <button
                          key={daysCount}
                          type="button"
                          onClick={() => {
                            setRange(daysCount);
                            setSelectedDate(todayIso);
                          }}
                          aria-pressed={range === daysCount}
                          className={`h-6 rounded px-2 font-mono text-[11px] tabular-nums transition-colors cursor-pointer ${
                            range === daysCount
                              ? 'bg-[var(--bg-active)] text-[var(--text-primary)] font-medium'
                              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {daysCount}d
                        </button>
                      ))}
                    </div>
                    <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                      {dateLabel(days[0])} — {dateLabel(todayIso)}
                    </span>
                  </div>
                </div>
                <HabitConsistencyWaveform
                  habits={habits}
                  selectedDate={selectedDate}
                  onSelectDate={setSelectedDate}
                  daysCount={range}
                />
              </div>

              <div className="space-y-3 p-5">
                <div>
                  <p className="text-[11px] font-medium text-[var(--text-muted)]">Selected day</p>
                  <h3 className="mt-0.5 text-[14px] font-semibold text-[var(--text-primary)]">
                    {dateLabel(selectedDate, {
                      weekday: 'long',
                      month: 'long',
                      day: 'numeric',
                      year: 'numeric',
                    })}
                  </h3>
                  <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
                    <span className="font-mono tabular-nums text-[var(--accent-primary)]">
                      {selectedActivity?.good ?? 0}
                    </span>{' '}
                    positive ·{' '}
                    <span className="font-mono tabular-nums text-[var(--chart-expense)]">
                      {selectedActivity?.slips ?? 0}
                    </span>{' '}
                    slips
                  </p>
                </div>
                <div className="border-t border-[var(--border-subtle)] pt-3 space-y-1.5">
                  {selectedDayGood.length === 0 && selectedDaySlips.length === 0 ? (
                    <p className="text-[12px] text-[var(--text-muted)]">
                      No habit events recorded for this date.
                    </p>
                  ) : (
                    <>
                      {selectedDayGood.map((habit) => (
                        <p key={habit.id} className="truncate text-[12px] text-[var(--text-secondary)]">
                          <span className="mr-1.5 text-[var(--accent-primary)]">✓</span>
                          {habit.title}
                        </p>
                      ))}
                      {selectedDaySlips.map((habit) => (
                        <p key={habit.id} className="truncate text-[12px] text-[var(--text-secondary)]">
                          <span className="mr-1.5 text-[var(--chart-expense)]">!</span>
                          {habit.title}
                        </p>
                      ))}
                    </>
                  )}
                </div>
              </div>
            </section>

            {/* Weekly consistency & Behavioural signals */}
            <div className="grid grid-cols-1 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] divide-y lg:divide-y-0 lg:divide-x divide-[var(--border-subtle)] lg:grid-cols-2">
              <section className="space-y-3 p-5">
                <div className="flex items-baseline justify-between gap-2">
                  <div>
                    <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                      This week’s consistency
                    </h2>
                    <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
                      Explicit outcomes on scheduled build sessions only.
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="font-mono text-[18px] font-semibold tabular-nums text-[var(--text-primary)]">
                      {weeklyInsight.completionRate === null ? '—' : `${weeklyInsight.completionRate}%`}
                    </span>
                  </div>
                </div>
                {weeklyInsight.scheduled === 0 ? (
                  <p className="text-[12px] text-[var(--text-muted)]">
                    Set a weekly schedule on a build habit to begin tracking planned sessions.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <div className="grid min-w-[360px] grid-cols-7 gap-2 border-t border-b border-[var(--border-subtle)] py-3 sm:min-w-0">
                      {weeklyInsight.byDay.map((day) => (
                        <div key={day.day} className="text-center">
                          <p className="text-[11px] text-[var(--text-muted)]">{day.day}</p>
                          <div className="mx-auto mt-2 flex h-12 max-w-7 flex-col justify-end overflow-hidden rounded bg-[var(--bg-sunken)]">
                            <div
                              className="w-full bg-[var(--accent-primary)]"
                              style={{
                                height: `${day.scheduled ? (day.completed / day.scheduled) * 100 : 0}%`,
                              }}
                            />
                            <div
                              className="w-full bg-[var(--chart-expense)]"
                              style={{
                                height: `${day.scheduled ? (day.missed / day.scheduled) * 100 : 0}%`,
                              }}
                            />
                          </div>
                          <p className="mt-1.5 font-mono text-[11px] tabular-nums text-[var(--text-secondary)]">
                            {day.completed}/{day.scheduled}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>

              <section className="space-y-3 p-5">
                <div className="flex items-baseline justify-between gap-2">
                  <div>
                    <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                      What your patterns are showing
                    </h2>
                    <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
                      Rolling 28-day scheduled build habits.
                    </p>
                  </div>
                  <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                    {behaviorInsights.records.length}
                  </span>
                </div>
                {behaviorInsights.records.length === 0 ? (
                  <p className="text-[12px] text-[var(--text-muted)]">
                    Configure a weekly schedule on a build habit to start seeing behavioural patterns.
                  </p>
                ) : (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-4 border-t border-b border-[var(--border-subtle)] py-3 text-[12px]">
                      <div className="min-w-0">
                        <p className="text-[11px] text-[var(--text-muted)]">Most consistent</p>
                        <p className="mt-0.5 truncate font-medium text-[var(--text-primary)]">
                          {behaviorInsights.mostConsistent?.title ?? '—'}
                        </p>
                        {behaviorInsights.mostConsistent && (
                          <p className="font-mono text-[11px] tabular-nums text-[var(--accent-primary)]">
                            {behaviorInsights.mostConsistent.completionRate}%
                          </p>
                        )}
                      </div>
                      <div className="min-w-0 border-l border-[var(--border-subtle)] pl-4">
                        <p className="text-[11px] text-[var(--text-muted)]">Needs attention</p>
                        <p className="mt-0.5 truncate font-medium text-[var(--text-primary)]">
                          {behaviorInsights.needsAttention?.title ?? '—'}
                        </p>
                        {behaviorInsights.needsAttention && (
                          <p className="font-mono text-[11px] tabular-nums text-[var(--chart-expense)]">
                            {behaviorInsights.needsAttention.completionRate}%
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="oryn-table w-full min-w-[300px]">
                        <thead>
                          <tr>
                            <th>Habit</th>
                            <th className="text-right">Rate</th>
                            <th className="text-right">Trend</th>
                            <th className="text-right">Unknown</th>
                          </tr>
                        </thead>
                        <tbody>
                          {behaviorInsights.records.map((record) => (
                            <tr key={record.habitId}>
                              <td className="font-medium text-[var(--text-primary)] max-w-[160px] truncate">
                                {record.title}
                              </td>
                              <td className="text-right font-mono tabular-nums text-[var(--text-primary)]">
                                {record.completionRate === null ? '—' : `${record.completionRate}%`}
                              </td>
                              <td
                                className={`text-right font-mono tabular-nums ${
                                  record.trendDelta === null
                                    ? 'text-[var(--text-muted)]'
                                    : record.trendDelta > 0
                                      ? 'text-[var(--chart-income)]'
                                      : record.trendDelta < 0
                                        ? 'text-[var(--chart-expense)]'
                                        : 'text-[var(--text-muted)]'
                                }`}
                              >
                                {record.trendDelta === null
                                  ? '—'
                                  : `${record.trendDelta > 0 ? '+' : ''}${record.trendDelta}`}
                              </td>
                              <td className="text-right font-mono tabular-nums text-[var(--text-muted)]">
                                {record.unknown}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </section>
            </div>

            {/* Selected Habit Profile */}
            <AnimatePresence mode="wait">
              {selectedHabit && (
                <motion.section
                  key={selectedHabit.id}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.14 }}
                  className="grid grid-cols-1 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] divide-y lg:divide-y-0 lg:divide-x divide-[var(--border-subtle)] lg:grid-cols-[minmax(0,1.25fr)_minmax(260px,0.75fr)]"
                >
                  <div className="space-y-4 p-5">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div>
                        <h2 className="text-[16px] font-semibold text-[var(--text-primary)]">
                          {selectedHabit.title}
                        </h2>
                        <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
                          {selectedHabit.category} ·{' '}
                          {selectedHabit.polarity === 'good' ? 'Build / reinforce' : 'Reduce / avoid'}
                        </p>
                      </div>
                      <span className="text-[11px] text-[var(--text-muted)]">
                        <span className="font-mono tabular-nums">{range}</span>-day window
                      </span>
                    </div>
                    <div className="grid grid-cols-3 border-t border-b border-[var(--border-subtle)] divide-x divide-[var(--border-subtle)] py-3">
                      <div className="pr-3">
                        <p className="text-[11px] text-[var(--text-muted)]">
                          {selectedHabit.polarity === 'good' ? 'Check-offs' : 'Slip records'}
                        </p>
                        <p className="mt-1 font-mono text-[22px] font-semibold leading-none tabular-nums text-[var(--text-primary)]">
                          {selectedRangeLogs}
                        </p>
                      </div>
                      <div className="px-3">
                        <p className="text-[11px] text-[var(--text-muted)]">
                          {selectedHabit.polarity === 'good' ? 'Current streak' : 'Days since slip'}
                        </p>
                        <p className="mt-1 font-mono text-[22px] font-semibold leading-none tabular-nums text-[var(--text-primary)]">
                          {selectedHabit.polarity === 'good'
                            ? `${currentStreak}d`
                            : daysSinceSlip === null
                              ? '—'
                              : `${daysSinceSlip}d`}
                        </p>
                      </div>
                      <div className="pl-3">
                        <p className="text-[11px] text-[var(--text-muted)]">This month</p>
                        <p className="mt-1 font-mono text-[22px] font-semibold leading-none tabular-nums text-[var(--text-primary)]">
                          {currentMonthLogs}
                          <span className="text-[12px] font-normal text-[var(--text-muted)]">
                            /{selectedHabit.targetDaysPerMonth}
                          </span>
                        </p>
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-[12px] text-[var(--text-muted)]">
                        <span>Monthly target pace (scaled to window)</span>
                        <span className="font-mono tabular-nums text-[var(--text-primary)]">
                          {selectedRangeLogs}/{target}
                        </span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-[var(--bg-sunken)]">
                        <motion.div
                          initial={false}
                          animate={{ width: `${targetPace}%` }}
                          transition={{ duration: 0.3 }}
                          className={`h-full rounded-full ${
                            selectedHabit.polarity === 'good'
                              ? 'bg-[var(--accent-primary)]'
                              : 'bg-[var(--chart-expense)]'
                          }`}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="space-y-3 p-5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
                        Recent records
                      </h3>
                      <ActionButton
                        size="xs"
                        variant={selectedHabit.completedDates.includes(todayIso) ? 'secondary' : 'primary'}
                        onClick={() => toggleLog(selectedHabit, todayIso)}
                      >
                        {selectedHabit.completedDates.includes(todayIso)
                          ? 'Remove today'
                          : selectedHabit.polarity === 'good'
                            ? 'Log today'
                            : 'Log slip'}
                      </ActionButton>
                    </div>
                    <div className="max-h-48 overflow-y-auto divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
                      {[...selectedHabit.completedDates]
                        .filter((iso) => iso <= todayIso)
                        .sort()
                        .reverse()
                        .slice(0, 10)
                        .map((iso) => (
                          <button
                            key={iso}
                            type="button"
                            onClick={() => setSelectedDate(iso)}
                            className="flex w-full items-center justify-between py-2 text-left text-[12px] hover:bg-[var(--bg-hover)]/40 cursor-pointer"
                          >
                            <span className="font-mono text-[11px] tabular-nums text-[var(--text-secondary)]">
                              {dateLabel(iso, {
                                weekday: 'short',
                                month: 'short',
                                day: 'numeric',
                                year: 'numeric',
                              })}
                            </span>
                            <span
                              className={
                                selectedHabit.polarity === 'good'
                                  ? 'text-[var(--accent-primary)]'
                                  : 'text-[var(--chart-expense)]'
                              }
                            >
                              {selectedHabit.polarity === 'good' ? 'Completed' : 'Slip logged'}
                            </span>
                          </button>
                        ))}
                      {selectedHabit.completedDates.length === 0 && (
                        <p className="py-5 text-[12px] text-[var(--text-muted)]">
                          No records yet. Use the matrix to record the first event.
                        </p>
                      )}
                    </div>
                  </div>
                </motion.section>
              )}
            </AnimatePresence>
          </div>
        ) : (
          <div className="space-y-8">
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
              Today’s check-in
            </h2>
            <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
              Log what happened today. Unchecked does not automatically mean missed.
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            {goodHabits.length > 0 && todayGood === goodHabits.length && (
              <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--chart-income)]">
                <Check className="h-3.5 w-3.5" /> All logged
              </span>
            )}
            <span className="text-[12px] text-[var(--text-muted)]">
              <span className="font-mono tabular-nums text-[var(--text-primary)]">
                {todayGood}/{goodHabits.length}
              </span>{' '}
              build habits
            </span>
            <div className="h-1.5 w-20 overflow-hidden rounded-full bg-[var(--bg-sunken)]">
              <motion.div
                initial={false}
                animate={{ width: `${goodHabits.length ? (todayGood / goodHabits.length) * 100 : 0}%` }}
                className="h-full rounded-full bg-[var(--accent-primary)]"
              />
            </div>
          </div>
        </div>

        {habits.length === 0 ? (
          <div className="space-y-4">
            <EmptyState
              artwork="habits"
              title="Start with one repeatable action"
              description="Create a habit you want to build or a behaviour you want to reduce. Your history starts when you log it."
              action={
                <ActionButton size="sm" variant="primary" onClick={() => setShowCreate(true)}>
                  <Plus className="h-3.5 w-3.5" /> Create first habit
                </ActionButton>
              }
            />
            <div className="flex flex-wrap items-center justify-center gap-2">
              <span className="text-[11px] text-[var(--text-faint)]">Quick templates:</span>
              {[
                { title: 'Read 20 pages', category: 'Personal' },
                { title: 'Strength session', category: 'Fitness' },
                { title: 'Sleep 7.5h', category: 'Sleep' },
              ].map((tpl) => (
                <button
                  key={tpl.title}
                  type="button"
                  onClick={() =>
                    onAddHabit({
                      id: makeSafeId('habit'),
                      title: tpl.title,
                      category: tpl.category,
                      polarity: 'good',
                      targetDaysPerMonth: 25,
                      completedDates: [],
                      scheduleDays: [1, 2, 3, 4, 5],
                      trackingStartDate: todayIso,
                      missedDates: [],
                    })
                  }
                  className="rounded-[var(--radius-control)] border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 py-1 text-[12px] text-[var(--text-secondary)] hover:border-[var(--accent-primary-border)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                >
                  + {tpl.title}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-2 text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
              <span>Build / Reinforce</span>
              <span className="font-mono tabular-nums text-[var(--text-secondary)]">
                {todayGood}/{goodHabits.length} today
              </span>
            </div>
            {goodHabits.length === 0 ? (
              <p className="px-4 py-4 text-[12px] text-[var(--text-muted)]">No build habits yet.</p>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2">
                {goodHabits.map((habit, idx) => {
                  const done = habit.completedDates.includes(todayIso);
                  const isMissed = (habit.missedDates ?? []).includes(todayIso);
                  const streak = computeHabitStreak(habit.completedDates, todayIso);
                  const isScheduledToday = habit.scheduleDays?.includes(
                    new Date(todayIso + 'T12:00:00').getDay(),
                  );
                  const isLastRowDesktop =
                    goodHabits.length % 2 === 0
                      ? idx >= goodHabits.length - 2
                      : idx >= goodHabits.length - 1;
                  return (
                    <div
                      key={habit.id}
                      className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-2.5 transition-colors hover:bg-[var(--bg-hover)]/45 ${
                        idx % 2 === 0 ? 'lg:border-r lg:border-[var(--border-subtle)]' : ''
                      } ${
                        idx < goodHabits.length - 1 ? 'border-b border-[var(--border-subtle)]' : ''
                      } ${isLastRowDesktop ? 'lg:border-b-0' : ''}`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <motion.button
                          type="button"
                          initial={false}
                          whileTap={{ scale: 0.82 }}
                          whileHover={{ scale: 1.05 }}
                          transition={SPRINGS.toggle}
                          onClick={() =>
                            setHabitOutcome(habit, todayIso, done ? 'unknown' : 'completed')
                          }
                          aria-pressed={done}
                          aria-label={
                            done ? 'Completed ' + habit.title : 'Mark ' + habit.title + ' completed'
                          }
                          className={`oryn-check-pop flex h-7 w-7 shrink-0 items-center justify-center rounded-md border transition-colors cursor-pointer ${
                            done
                              ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--text-on-accent)]'
                              : 'border-[var(--border-strong)] bg-transparent text-transparent hover:border-[var(--accent-primary)]'
                          }`}
                        >
                          <motion.span
                            initial={false}
                            animate={{ scale: done ? 1 : 0.45, opacity: done ? 1 : 0 }}
                            transition={SPRINGS.toggle}
                            className="inline-flex items-center justify-center"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </motion.span>
                        </motion.button>
                        <button
                          type="button"
                          onClick={() => setSelectedHabitId(habit.id)}
                          className="min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <span className="block truncate text-[13px] font-medium text-[var(--text-primary)]">
                            {habit.title}
                          </span>
                          <span className="mt-0.5 block truncate text-[11px] text-[var(--text-muted)]">
                            {habit.category} ·{' '}
                            <span className="font-mono tabular-nums">{habit.targetDaysPerMonth}×/mo</span>{' '}
                            · {done ? 'Completed' : isMissed ? 'Marked missed' : isScheduledToday ? 'Scheduled' : 'Off-schedule'}
                          </span>
                        </button>
                      </div>
                      <div className="flex shrink-0 items-center justify-end gap-2.5">
                        <HabitStreakDots
                          className="hidden sm:inline-flex"
                          days={last7Days.map((iso) => ({
                            iso,
                            done: habit.completedDates.includes(iso),
                            isToday: iso === todayIso,
                          }))}
                        />
                        <span className="flex w-12 shrink-0 items-center justify-end gap-1 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                          {streak > 0 ? (
                            <LivePulseDot size="xs" />
                          ) : (
                            <Flame className="h-3 w-3" />
                          )}
                          {streak}d
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setHabitOutcome(habit, todayIso, isMissed ? 'unknown' : 'missed')
                          }
                          aria-pressed={isMissed}
                          aria-label={'Mark ' + habit.title + ' missed'}
                          title="Explicitly mark as missed"
                          className={`h-6 w-[58px] rounded-md border px-2 text-[11px] font-medium transition-colors cursor-pointer ${
                            isMissed
                              ? 'border-[var(--chart-expense)] bg-[var(--chart-expense)] text-[var(--text-on-accent)]'
                              : 'border-[var(--border-default)] text-[var(--text-muted)] hover:border-[var(--chart-expense)] hover:text-[var(--chart-expense)]'
                          }`}
                        >
                          Missed
                        </button>
                      </div>
                      <div className="col-span-2 grid grid-cols-[repeat(14,minmax(0,1fr))] gap-1 pt-1 sm:grid-cols-[repeat(30,minmax(0,1fr))]">
                        {days.slice(-30).map((iso) => {
                          const completed = habit.completedDates.includes(iso);
                          const missed = (habit.missedDates ?? []).includes(iso);
                          const weekday = new Date(iso + 'T12:00:00').toLocaleDateString('en', { weekday: 'short' });
                          const dayActivity = activity.find((point) => point.iso === iso);
                          const count = dayActivity?.good ?? 0;
                          const peak = Math.max(0, ...activity.map((point) => point.good));
                          return (
                            <motion.button
                              key={iso}
                              type="button"
                              initial={false}
                              whileTap={{ scale: 0.72 }}
                              whileHover={{ scale: 1.25 }}
                              animate={{ scale: completed ? 1.04 : 1 }}
                              transition={SPRINGS.toggle}
                              onClick={() => { setSelectedDate(iso); setHabitOutcome(habit, iso, completed ? 'unknown' : 'completed'); }}
                              onMouseEnter={() => setSelectedDate(iso)}
                              aria-pressed={completed}
                              aria-label={`${habit.title}, ${iso}, ${completed ? 'completed' : missed ? 'missed' : 'not logged'}`}
                              title={`${weekday} · ${iso} · ${completed ? 'Completed' : missed ? 'Missed' : 'Not logged'}${count === peak && peak > 0 ? ' · strongest day' : count === Math.min(...activity.map((point) => point.good)) ? ' · weakest day' : ''}`}
                              className={`h-3 min-w-0 rounded-[2px] border transition-colors duration-150 focus-visible:outline focus-visible:outline-1 focus-visible:outline-[var(--accent-primary)] cursor-pointer ${completed ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]' : missed ? 'border-[var(--chart-expense)] bg-[var(--chart-expense)]/70' : selectedDate === iso && count === peak && peak > 0 ? 'border-[var(--chart-income)] bg-[var(--chart-income)]/10' : selectedDate === iso && count === Math.min(...activity.map((point) => point.good)) ? 'border-[var(--border-strong)] bg-[var(--bg-elevated)]' : 'border-[var(--border-subtle)] bg-[var(--bg-sunken)] hover:border-[var(--accent-primary)]'}`}
                            />
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="border-t border-[var(--border-subtle)]">
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-2 text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
                <span>Reduce / Avoid</span>
                <span className="font-mono tabular-nums text-[var(--text-secondary)]">
                  {todaySlips} {todaySlips === 1 ? 'slip' : 'slips'} today
                </span>
              </div>
              {badHabits.length === 0 ? (
                <p className="px-4 py-3 text-[12px] text-[var(--text-muted)]">
                  No reduce / avoid habits tracked.
                </p>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-[var(--border-subtle)]">
                  {badHabits.map((habit) => {
                    const logged = habit.completedDates.includes(todayIso);
                    const last = [...habit.completedDates]
                      .filter((iso) => iso <= todayIso)
                      .sort()
                      .slice(-1)[0];
                    const clear = last ? daysBetween(last, todayIso) : null;
                    return (
                      <div
                        key={habit.id}
                        className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-2.5 transition-colors hover:bg-[var(--bg-hover)]/45"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <motion.button
                            type="button"
                            initial={false}
                            whileTap={{ scale: 0.82 }}
                            whileHover={{ scale: 1.05 }}
                            transition={SPRINGS.toggle}
                            onClick={() => onToggleHabitDate(habit.id, todayIso)}
                            aria-pressed={logged}
                            aria-label={
                              logged
                                ? 'Remove slip record for ' + habit.title
                                : 'Record slip for ' + habit.title
                            }
                            className={`oryn-check-pop flex h-7 w-7 shrink-0 items-center justify-center rounded-md border text-[12px] transition-colors cursor-pointer ${
                              logged
                                ? 'border-[var(--chart-expense)] bg-[var(--chart-expense)] text-[var(--text-on-accent)]'
                                : 'border-[var(--border-strong)] bg-transparent text-[var(--text-muted)] hover:border-[var(--chart-expense)]'
                            }`}
                          >
                            <motion.span
                              key={logged ? 'slip' : 'clear'}
                              initial={{ scale: 0.55, opacity: 0 }}
                              animate={{ scale: 1, opacity: 1 }}
                              transition={SPRINGS.toggle}
                            >
                              {logged ? '!' : '·'}
                            </motion.span>
                          </motion.button>
                          <button
                            type="button"
                            onClick={() => setSelectedHabitId(habit.id)}
                            className="min-w-0 flex-1 text-left cursor-pointer"
                          >
                            <span className="block truncate text-[13px] font-medium text-[var(--text-primary)]">
                              {habit.title}
                            </span>
                            <span className="mt-0.5 block truncate text-[11px] text-[var(--text-muted)]">
                              {habit.category} ·{' '}
                              {logged ? 'Slip recorded today' : 'No slip recorded today'}
                            </span>
                          </button>
                        </div>
                        <span className="w-20 shrink-0 text-right font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                          {clear === null ? '—' : `${clear}d clear`}
                        </span>
                        <div className="col-span-2 grid grid-cols-[repeat(14,minmax(0,1fr))] gap-1 pt-1 sm:grid-cols-[repeat(30,minmax(0,1fr))]">
                          {days.slice(-30).map((iso) => {
                            const slipped = habit.completedDates.includes(iso);
                            const weekday = new Date(iso + 'T12:00:00').toLocaleDateString('en', { weekday: 'short' });
                            const dayPoint = activity.find((point) => point.iso === iso);
                            const count = dayPoint?.slips ?? 0;
                            const peak = Math.max(0, ...activity.map((point) => point.slips));
                            const lowest = Math.min(...activity.map((point) => point.slips));
                            return <motion.button key={iso} type="button" initial={false} whileTap={{ scale: 0.72 }} whileHover={{ scale: 1.25 }} animate={{ scale: slipped ? 1.04 : 1 }} transition={SPRINGS.toggle} onClick={() => { setSelectedDate(iso); onToggleHabitDate(habit.id, iso); }} onMouseEnter={() => setSelectedDate(iso)} aria-pressed={slipped} aria-label={`${habit.title}, ${iso}, ${slipped ? 'slip recorded' : 'no slip recorded'}`} title={`${weekday} · ${iso} · ${slipped ? 'Slip recorded' : 'No slip'}${count === peak && peak > 0 ? ' · highest slip day' : count === lowest ? ' · lowest slip day' : ''}`} className={`h-3 min-w-0 rounded-[2px] border transition-colors duration-150 cursor-pointer ${slipped ? 'border-[var(--chart-expense)] bg-[var(--chart-expense)]' : selectedDate === iso && count === peak && peak > 0 ? 'border-[var(--chart-expense)] bg-[var(--chart-expense)]/10' : selectedDate === iso && count === lowest ? 'border-[var(--border-strong)] bg-[var(--bg-elevated)]' : 'border-[var(--border-subtle)] bg-[var(--bg-sunken)] hover:border-[var(--chart-expense)]'}`} />;
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Habit Matrix */}
      <section className="space-y-3 border-t border-[var(--border-subtle)] pt-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">Habit matrix</h2>
            <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
              Choose any cell to add or remove a dated record. Blank cells remain unclassified.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="flex rounded-md border border-[var(--border-default)] p-0.5">
              {([7, 14, 30, 60, 90] as Range[]).map((daysCount) => (
                <button
                  key={daysCount}
                  type="button"
                  onClick={() => {
                    setRange(daysCount);
                    setSelectedDate(todayIso);
                  }}
                  aria-pressed={range === daysCount}
                  className={`h-6 rounded px-2 font-mono text-[11px] tabular-nums transition-colors cursor-pointer ${
                    range === daysCount
                      ? 'bg-[var(--bg-active)] text-[var(--text-primary)] font-medium'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {daysCount}d
                </button>
              ))}
            </div>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Find habit..."
                aria-label="Search habits"
                className="ui-input h-7 w-36 pl-8 pr-2 text-[12px]"
              />
            </div>
            <ActionButton
              size="sm"
              variant="secondary"
              onClick={() => setShowFilters((value) => !value)}
            >
              <SlidersHorizontal className="h-3 w-3" /> Filters{' '}
              {showFilters ? (
                <ChevronUp className="h-3 w-3" />
              ) : (
                <ChevronDown className="h-3 w-3" />
              )}
            </ActionButton>
          </div>
        </div>

        <AnimatePresence initial={false}>
          {showFilters && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="overflow-hidden border-t border-b border-[var(--border-subtle)]"
            >
              <div className="flex flex-wrap items-center gap-2 py-2.5">
                <div className="flex rounded-md border border-[var(--border-default)] p-0.5">
                  {(['all', 'good', 'bad'] as PolarityFilter[]).map((value) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setPolarityFilter(value)}
                      aria-pressed={polarityFilter === value}
                      className={`h-6 rounded px-2.5 text-[11px] font-medium transition-colors cursor-pointer ${
                        polarityFilter === value
                          ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {value === 'all' ? 'All habits' : value === 'good' ? 'Build' : 'Reduce'}
                    </button>
                  ))}
                </div>
                <PillSelect
                  value={categoryFilter}
                  onChange={(event) => setCategoryFilter(event.target.value)}
                  aria-label="Filter by category"
                  options={[
                    { value: 'all', label: 'All categories' },
                    ...categories.map((c) => ({ value: c, label: c })),
                  ]}
                />
                <span className="text-[11px] text-[var(--text-muted)]">
                  <span className="font-mono tabular-nums text-[var(--text-secondary)]">
                    {filteredHabits.length}
                  </span>{' '}
                  of <span className="font-mono tabular-nums">{habits.length}</span> shown
                </span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="overflow-x-auto border-t border-b border-[var(--border-subtle)]">
          <table className="w-full min-w-max border-collapse text-left">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)]">
                <th className="sticky left-0 z-20 min-w-[160px] max-w-[180px] border-r border-[var(--border-subtle)] bg-[var(--bg-canvas)] pr-3 py-2 text-left font-medium sm:min-w-[220px] sm:max-w-none">
                  Habit / category
                </th>
                <th className="min-w-[76px] px-2.5 py-2 text-right font-medium">Current</th>
                {days.map((iso) => (
                  <th
                    key={iso}
                    className={`min-w-[28px] px-0.5 py-2 text-center font-mono tabular-nums ${
                      iso === todayIso
                        ? 'font-semibold text-[var(--accent-primary)] underline'
                        : 'font-normal'
                    }`}
                    title={dateLabel(iso, {
                      weekday: 'long',
                      year: 'numeric',
                      month: 'long',
                      day: 'numeric',
                    })}
                  >
                    {Number(iso.slice(8))}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {filteredHabits.map((habit) => {
                const selected = selectedHabit?.id === habit.id;
                const streak =
                  habit.polarity === 'good'
                    ? computeHabitStreak(habit.completedDates, todayIso)
                    : null;
                const lastSlip =
                  habit.polarity === 'bad'
                    ? [...habit.completedDates].filter((iso) => iso <= todayIso).sort().slice(-1)[0]
                    : null;
                const isEditing = editingHabitId === habit.id;
                return (
                  <tr
                    key={habit.id}
                    className={`group transition-colors ${
                      selected ? 'bg-[var(--bg-active)]/50' : 'hover:bg-[var(--bg-hover)]/40'
                    }`}
                  >
                    <td
                      className={`sticky left-0 z-10 min-w-[160px] max-w-[180px] border-r border-[var(--border-subtle)] bg-[var(--bg-canvas)] pr-3 py-1.5 sm:min-w-[220px] sm:max-w-none`}
                    >
                      {isEditing ? (
                        <div className="flex min-w-[180px] items-center gap-1">
                          <input
                            ref={editHabitInputRef}
                            value={editTitle}
                            onChange={(event) => setEditTitle(event.target.value)}
                            aria-label="Edit habit name"
                            onKeyDown={(event) => {
                              if (event.key === 'Enter') saveEdit(habit);
                              if (event.key === 'Escape') setEditingHabitId(null);
                            }}
                            className="ui-input h-7 min-w-0 flex-1 px-1.5 text-[12px]"
                          />
                          <select
                            value={editCategory}
                            onChange={(event) => setEditCategory(event.target.value)}
                            aria-label="Edit category"
                            className="ui-input h-7 max-w-[84px] px-1 text-[11px]"
                          >
                            {Array.from(new Set([...CATEGORY_OPTIONS, habit.category])).map(
                              (category) => (
                                <option key={category}>{category}</option>
                              ),
                            )}
                          </select>
                          <input
                            type="number"
                            min={1}
                            max={31}
                            value={editTarget}
                            onChange={(event) =>
                              setEditTarget(
                                Math.min(31, Math.max(1, Number(event.target.value) || 1)),
                              )
                            }
                            aria-label="Monthly target days"
                            className="ui-input h-7 w-12 px-1 font-mono text-[11px] tabular-nums"
                          />
                          {habit.polarity === 'good' && (
                            <select
                              multiple
                              value={editScheduleDays.map(String)}
                              onChange={(event) =>
                                setEditScheduleDays(
                                  Array.from(event.target.selectedOptions).map((option) =>
                                    Number(option.value),
                                  ),
                                )
                              }
                              aria-label="Scheduled weekdays (hold Ctrl or Command to select multiple)"
                              title="Hold Ctrl or Command to select multiple weekdays"
                              className="ui-input h-8 max-w-[84px] px-1 text-[11px]"
                            >
                              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(
                                (day, index) => (
                                  <option key={day} value={index}>
                                    {day}
                                  </option>
                                ),
                              )}
                            </select>
                          )}
                          <button
                            type="button"
                            onClick={() => saveEdit(habit)}
                            aria-label="Save habit"
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--accent-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingHabitId(null)}
                            aria-label="Cancel edit"
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-hover)] cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className={`h-2 w-2 shrink-0 rounded-[2px] ${
                              habit.polarity === 'good'
                                ? 'bg-[var(--accent-primary)]'
                                : 'bg-[var(--chart-expense)]'
                            }`}
                          />
                          <button
                            type="button"
                            onClick={() => setSelectedHabitId(habit.id)}
                            className="min-w-0 flex-1 text-left cursor-pointer"
                          >
                            <span
                              className={`block truncate text-[12px] font-medium ${
                                selected ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'
                              }`}
                            >
                              {habit.title}
                            </span>
                            <span className="block truncate text-[11px] text-[var(--text-muted)]">
                              {habit.category} · {habit.polarity === 'good' ? 'Build' : 'Reduce'}
                            </span>
                          </button>
                          <div className="ml-auto flex shrink-0 items-center justify-end gap-0.5 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 group-focus-within:opacity-100">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingHabitId(habit.id);
                                setEditTitle(habit.title);
                                setEditCategory(habit.category);
                                setEditTarget(habit.targetDaysPerMonth);
                                setEditScheduleDays(habit.scheduleDays ?? [1, 2, 3, 4, 5]);
                              }}
                              aria-label={`Edit ${habit.title}`}
                              className="inline-flex h-6 w-6 items-center justify-center rounded text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                            >
                              <Pencil className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteHabit(habit.id)}
                              aria-label={`Delete ${habit.title}`}
                              className="inline-flex h-6 w-6 items-center justify-center rounded text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--semantic-danger)] cursor-pointer"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      )}
                    </td>
                    <td className="px-2.5 py-1.5 text-right text-[11px] text-[var(--text-muted)] whitespace-nowrap">
                      {habit.polarity === 'good' ? (
                        <span className="font-mono tabular-nums text-[var(--text-secondary)]">
                          {streak}d
                        </span>
                      ) : lastSlip ? (
                        <span className="font-mono tabular-nums text-[var(--text-secondary)]">
                          {daysBetween(lastSlip, todayIso)}d
                        </span>
                      ) : (
                        <span>Clear</span>
                      )}
                    </td>
                    {days.map((iso) => {
                      const logged = habit.completedDates.includes(iso);
                      const missed =
                        habit.polarity === 'good' && (habit.missedDates ?? []).includes(iso);
                      const future = iso > todayIso;
                      return (
                        <td key={iso} className="px-0.5 py-1 text-center">
                          <motion.button
                            type="button"
                            disabled={future}
                            initial={false}
                            whileTap={future ? undefined : { scale: 0.78 }}
                            whileHover={future ? undefined : { scale: 1.08 }}
                            animate={{ scale: logged || missed ? 1.03 : 1 }}
                            transition={SPRINGS.toggle}
                            onClick={() => {
                              setSelectedDate(iso);
                              setSelectedHabitId(habit.id);
                              toggleLog(habit, iso);
                            }}
                            onFocus={() => {
                              setSelectedHabitId(habit.id);
                              setSelectedDate(iso);
                            }}
                            onMouseEnter={() => setSelectedDate(iso)}
                            aria-label={`${habit.title}: ${logged ? (habit.polarity === 'good' ? 'completed' : 'slip recorded') : missed ? 'explicitly missed' : 'no record'} on ${iso}`}
                            aria-pressed={logged || missed}
                            title={`${dateLabel(iso)} · ${logged ? (habit.polarity === 'good' ? 'Completed' : 'Slip recorded') : missed ? 'Explicitly missed' : 'No record'}`}
                            className={`oryn-check-pop mx-auto flex h-6 w-6 items-center justify-center rounded border transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-25 ${
                              logged
                                ? habit.polarity === 'good'
                                  ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--text-on-accent)]'
                                  : 'border-[var(--chart-expense)] bg-[var(--chart-expense)] text-[var(--text-on-accent)]'
                                : missed
                                  ? 'border-[var(--chart-expense)] bg-[var(--chart-expense)] text-[var(--text-on-accent)]'
                                  : iso === todayIso
                                    ? 'border-[var(--accent-primary)] bg-transparent'
                                    : 'border-[var(--border-default)] bg-transparent hover:border-[var(--border-strong)]'
                            }`}
                          >
                            <AnimatePresence initial={false} mode="popLayout">
                              {(logged || missed) && (
                                <motion.span
                                  key={missed ? 'missed' : 'logged'}
                                  initial={{ scale: 0.35, opacity: 0 }}
                                  animate={{ scale: 1, opacity: 1 }}
                                  exit={{ scale: 0.35, opacity: 0 }}
                                  transition={SPRINGS.toggle}
                                  className="text-[11px] leading-none"
                                >
                                  {missed ? '×' : habit.polarity === 'good' ? '✓' : '!'}
                                </motion.span>
                              )}
                            </AnimatePresence>
                          </motion.button>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
              {filteredHabits.length === 0 && (
                <tr>
                  <td colSpan={days.length + 2} className="py-8 text-center text-[12px] text-[var(--text-muted)]">
                    No habits match these filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-sm bg-[var(--accent-primary)]" /> Completed
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-sm bg-[var(--chart-expense)]" /> Slip / missed
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-sm border border-[var(--border-strong)]" /> No record
            </span>
          </div>
          <span>Future dates are locked</span>
        </div>
      </section>
          </div>
        )}
      </div>
    </div>
  );
};
