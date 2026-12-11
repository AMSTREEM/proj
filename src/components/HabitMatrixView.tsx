import React, { useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronUp, Flame, Pencil, Plus, Search, SlidersHorizontal, Target, Trash2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { HabitItem, HabitPolarity } from '../types/os';
import { addDaysIso, calculateHabitBehaviorInsights, calculateHabitWeeklyInsight, computeHabitStreak, getWeekDaysIso, makeSafeId, toLocalIsoDate } from '../utils/osLogic';
import { ActionButton, SectionHeader, Surface } from './DesignSystem';

type Range = 7 | 14 | 30 | 60 | 90;
type PolarityFilter = 'all' | HabitPolarity;

interface HabitMatrixViewProps {
  habits: HabitItem[];
  onToggleHabitDate: (habitId: string, dateIso: string) => void;
  onAddHabit: (habit: HabitItem) => void;
  onUpdateHabit: (habitId: string, patch: Partial<HabitItem>) => void;
  onDeleteHabit: (habitId: string) => void;
}

const CATEGORY_OPTIONS = ['Deen', 'Health', 'Fitness', 'Study', 'Productivity', 'Sleep', 'Career', 'Personal'];
const WEEKDAYS = [{ value: 1, label: 'M' }, { value: 2, label: 'T' }, { value: 3, label: 'W' }, { value: 4, label: 'T' }, { value: 5, label: 'F' }, { value: 6, label: 'S' }, { value: 0, label: 'S' }];

const dateLabel = (iso: string, options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }) =>
  new Date(iso + 'T12:00:00').toLocaleDateString('en', options);

const daysBetween = (fromIso: string, toIso: string) => {
  const from = new Date(fromIso + 'T12:00:00').getTime();
  const to = new Date(toIso + 'T12:00:00').getTime();
  return Math.max(0, Math.floor((to - from) / 86400000));
};

export const HabitMatrixView: React.FC<HabitMatrixViewProps> = ({
  habits, onToggleHabitDate, onAddHabit, onUpdateHabit, onDeleteHabit,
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
  const [editingHabitId, setEditingHabitId] = useState<string | null>(null);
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

  const days = useMemo(() => Array.from({ length: range }, (_, index) => addDaysIso(todayIso, index - range + 1)), [range, todayIso]);
  const goodHabits = habits.filter((habit) => habit.polarity === 'good');
  const badHabits = habits.filter((habit) => habit.polarity === 'bad');
  const categories = Array.from(new Set(habits.map((habit) => habit.category).filter(Boolean))).sort();

  const filteredHabits = useMemo(() => habits.filter((habit) => {
    if (polarityFilter !== 'all' && habit.polarity !== polarityFilter) return false;
    if (categoryFilter !== 'all' && habit.category !== categoryFilter) return false;
    if (search.trim() && !`${habit.title} ${habit.category}`.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  }), [habits, polarityFilter, categoryFilter, search]);

  const selectedHabit = habits.find((habit) => habit.id === selectedHabitId) ?? filteredHabits[0] ?? null;
  const inRange = (habit: HabitItem) => habit.completedDates.filter((iso) => iso >= days[0] && iso <= todayIso);
  const goodCheckoffs = goodHabits.reduce((sum, habit) => sum + inRange(habit).length, 0);
  const slipLogs = badHabits.reduce((sum, habit) => sum + inRange(habit).length, 0);
  const bestCurrentStreak = Math.max(0, ...goodHabits.map((habit) => computeHabitStreak(habit.completedDates, todayIso)));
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
  const selectedActivity = activity.find((point) => point.iso === selectedDate) ?? activity[activity.length - 1];
  const selectedDayGood = goodHabits.filter((habit) => habit.completedDates.includes(selectedDate));
  const selectedDaySlips = badHabits.filter((habit) => habit.completedDates.includes(selectedDate));

  const selectedRangeLogs = selectedHabit ? inRange(selectedHabit).length : 0;
  const currentMonthLogs = selectedHabit
    ? selectedHabit.completedDates.filter((iso) => iso.slice(0, 7) === todayIso.slice(0, 7)).length
    : 0;
  const target = selectedHabit ? Math.max(1, Math.round(selectedHabit.targetDaysPerMonth * range / 30)) : 1;
  const targetPace = selectedHabit ? Math.min(100, Math.round((selectedRangeLogs / target) * 100)) : 0;
  const currentStreak = selectedHabit?.polarity === 'good'
    ? computeHabitStreak(selectedHabit.completedDates, todayIso)
    : 0;
  const lastPositiveLog = selectedHabit?.polarity === 'bad'
    ? [...selectedHabit.completedDates].filter((iso) => iso <= todayIso).sort().slice(-1)[0] ?? null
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
      ...(newPolarity === 'good' ? { scheduleDays: [...newScheduleDays], trackingStartDate: todayIso, missedDates: [] } : {}),
    });
    setNewTitle('');
    setNewTarget(newPolarity === 'good' ? 25 : 5);
    setFormError('');
    setShowCreate(false);
  };

  const saveEdit = (habit: HabitItem) => {
    const clean = editTitle.trim();
    if (clean) onUpdateHabit(habit.id, { title: clean.slice(0, 100), category: editCategory, targetDaysPerMonth: Math.min(31, Math.max(1, editTarget)), ...(habit.polarity === 'good' ? { scheduleDays: [...editScheduleDays], trackingStartDate: habit.trackingStartDate ?? todayIso } : {}) });
    setEditingHabitId(null);
  };

  const toggleLog = (habit: HabitItem, iso: string) => {
    if (habit.polarity === 'good') setHabitOutcome(habit, iso, habit.completedDates.includes(iso) ? 'unknown' : 'completed');
    else onToggleHabitDate(habit.id, iso);
  };
  const setHabitOutcome = (habit: HabitItem, iso: string, outcome: 'completed' | 'missed' | 'unknown') => {
    const completedDates = (habit.completedDates ?? []).filter((date) => date !== iso);
    const missedDates = (habit.missedDates ?? []).filter((date) => date !== iso);
    if (outcome === 'completed') completedDates.push(iso);
    if (outcome === 'missed') missedDates.push(iso);
    onUpdateHabit(habit.id, { completedDates, missedDates });
  };
  const toggleScheduleDay = (daysValue: number[], day: number, setter: (days: number[]) => void) => {
    setter(daysValue.includes(day) ? daysValue.filter((value) => value !== day) : [...daysValue, day].sort((a, b) => a - b));
  };
  const chartMax = Math.max(1, ...activity.flatMap((point) => [point.good, point.slips]));
  const chartWidth = 720;
  const chartHeight = 132;
  const xAt = (index: number) => 8 + (index / Math.max(1, activity.length - 1)) * (chartWidth - 16);
  const yAt = (count: number) => chartHeight - 14 - (count / chartMax) * (chartHeight - 28);
  const positivePath = activity.map((point, index) => `${xAt(index)},${yAt(point.good)}`).join(' ');
  const slipPath = activity.map((point, index) => `${xAt(index)},${yAt(point.slips)}`).join(' ');

  return (
    <div className="oryn-module oryn-module--habits space-y-3">
      <header className="oryn-module-heading">
        <div>
          <p className="ui-section-label">Behavioural analytics</p>
          <h1>Habit intelligence</h1>
          <p>A record of repeated actions, streaks and patterns. Empty cells mean no check-off was recorded; they are not automatically classified as failures.</p>
        </div>
        <ActionButton variant="primary" size="sm" onClick={() => setShowCreate((value) => !value)}>
          <Plus className="h-3.5 w-3.5" /> {showCreate ? 'Close' : 'Add habit'}
        </ActionButton>
      </header>

      <AnimatePresence initial={false}>
        {showCreate && (
          <motion.form initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
            onSubmit={handleCreate} className="surface-elevated overflow-hidden rounded-[12px] border border-[var(--border-default)] p-3">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(180px,1fr)_140px_150px_110px_auto]">
              <input autoFocus value={newTitle} onChange={(event) => setNewTitle(event.target.value)} placeholder="Name the habit…" aria-label="New habit name" maxLength={100} className="ui-input min-w-0 px-3 py-2 text-xs" />
              <select value={newCategory} onChange={(event) => setNewCategory(event.target.value)} aria-label="New habit category" className="ui-input px-2.5 py-2 text-xs">
                {CATEGORY_OPTIONS.map((category) => <option key={category}>{category}</option>)}
              </select>
              <select value={newPolarity} onChange={(event) => { const value = event.target.value as HabitPolarity; setNewPolarity(value); setNewTarget(value === 'good' ? 25 : 5); }} aria-label="Habit direction" className="ui-input px-2.5 py-2 text-xs">
                <option value="good">Build / reinforce</option><option value="bad">Reduce / avoid</option>
              </select>
              <label className="flex items-center gap-1.5 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[10px] text-[var(--text-muted)]">Target <input type="number" min={1} max={31} value={newTarget} onChange={(event) => setNewTarget(Math.min(31, Math.max(1, Number(event.target.value) || 1)))} aria-label="Monthly target days" className="w-10 bg-transparent text-right font-mono text-xs tabular-nums text-[var(--text-primary)] outline-none" /> / mo</label>
              {newPolarity === 'good' && <div className="flex flex-wrap items-center gap-1 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] px-2 py-1"><span className="mr-1 text-[10px] text-[var(--text-muted)]">Days</span>{WEEKDAYS.map((day) => <button key={day.value} type="button" onClick={() => toggleScheduleDay(newScheduleDays, day.value, setNewScheduleDays)} aria-pressed={newScheduleDays.includes(day.value)} title={['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][day.value]} className={`h-7 w-7 rounded-[6px] font-mono text-[10px] font-medium transition-colors ${newScheduleDays.includes(day.value) ? 'bg-[var(--text-primary)] text-[var(--bg-surface)]' : 'text-[var(--text-muted)] hover:bg-[var(--bg-hover)]'}`}>{day.label}</button>)}</div>}
              <ActionButton type="submit" variant="primary"><Check className="h-3.5 w-3.5" /> Create</ActionButton>
            </div>
            {formError && <p role="alert" className="mt-2 text-xs text-[var(--semantic-danger)]">{formError}</p>}
          </motion.form>
        )}
      </AnimatePresence>

      <Surface padding="none" className="overflow-hidden">
        <div className="grid grid-cols-2 sm:grid-cols-4">
          <div className="border-b border-r border-[var(--border-subtle)] p-3 sm:border-b-0"><p className="ui-section-label">Tracked habits</p><p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]">{habits.length}</p><p className="font-mono text-[10px] tabular-nums text-[var(--text-muted)]">{goodHabits.length} build · {badHabits.length} reduce</p></div>
          <div className="border-b border-[var(--border-subtle)] p-3 sm:border-b-0 sm:border-r"><p className="ui-section-label">Positive check-offs</p><p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]">{goodCheckoffs}</p><p className="font-mono text-[10px] tabular-nums text-[var(--text-muted)]">Recorded · {range} days</p></div>
          <div className="border-r border-[var(--border-subtle)] p-3"><p className="ui-section-label">Slip records</p><p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]">{slipLogs}</p><p className="text-[10px] text-[var(--text-muted)]">Reduce / avoid habits</p></div>
          <div className="p-3"><p className="ui-section-label">Best active streak</p><p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]">{bestCurrentStreak}<span className="ml-1 text-xs font-normal text-[var(--text-muted)]">days</span></p><p className="font-mono text-[10px] tabular-nums text-[var(--text-muted)]">{todayGood} logged today · {todaySlips} slips</p></div>
        </div>
      </Surface>


      <Surface padding="none" className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-3">
          <div><p className="ui-section-label">Daily execution</p><h2 className="font-display mt-0.5 text-base font-normal text-[var(--text-primary)]">Today’s check-in</h2><p className="mt-0.5 text-[10px] text-[var(--text-muted)]">Log what happened today. Unchecked does not automatically mean missed.</p></div>
          <div className="flex items-center gap-2"><span className="font-mono text-xs tabular-nums text-[var(--text-muted)]">{todayGood} / {goodHabits.length} build habits</span><div className="h-1.5 w-20 overflow-hidden rounded-[6px] bg-[var(--bg-sunken)]"><motion.div initial={false} animate={{ width: (goodHabits.length ? todayGood / goodHabits.length * 100 : 0) + '%' }} className="h-full rounded-[6px] bg-[var(--semantic-success)]" /></div></div>
        </div>
        {habits.length === 0 ? <div className="flex flex-col items-center px-4 py-8 text-center"><div className="surface-sunken mb-2.5 flex h-10 w-10 items-center justify-center rounded-[10px] border border-[var(--border-default)]"><Target className="h-4 w-4 text-[var(--text-primary)]" /></div><p className="text-sm font-medium text-[var(--text-primary)]">Start with one repeatable action</p><p className="mt-1 max-w-sm text-xs text-[var(--text-muted)]">Create a habit you want to build or a behaviour you want to reduce. Your history starts when you log it.</p><ActionButton className="mt-3" size="sm" variant="primary" onClick={() => setShowCreate(true)}><Plus className="h-3.5 w-3.5" /> Create first habit</ActionButton></div> : <div className="grid grid-cols-1 divide-y divide-[var(--border-subtle)] md:grid-cols-2 md:divide-x md:divide-y-0">
          <div className="divide-y divide-[var(--border-subtle)]">{goodHabits.length === 0 ? <p className="p-3.5 text-xs text-[var(--text-muted)]">No build habits yet.</p> : goodHabits.map((habit) => { const done = habit.completedDates.includes(todayIso); const streak = computeHabitStreak(habit.completedDates, todayIso); return <div key={habit.id} className="flex items-center gap-2.5 px-3.5 py-2.5 transition-colors hover:bg-[var(--bg-hover)]"><div className="flex shrink-0 items-center gap-1.5"><button type="button" onClick={() => setHabitOutcome(habit, todayIso, done ? 'unknown' : 'completed')} aria-pressed={done} aria-label={done ? "Completed " + habit.title : "Mark " + habit.title + " completed"} className={"flex h-8 w-8 items-center justify-center rounded-[8px] border transition-all " + (done ? "border-[var(--semantic-success)] bg-[var(--semantic-success)] text-white" : "border-[var(--border-strong)] bg-[var(--bg-sunken)] text-transparent hover:border-[var(--semantic-success)]")}><Check className="h-3.5 w-3.5" /></button><button type="button" onClick={() => setHabitOutcome(habit, todayIso, (habit.missedDates ?? []).includes(todayIso) ? 'unknown' : 'missed')} aria-pressed={(habit.missedDates ?? []).includes(todayIso)} aria-label={"Mark " + habit.title + " missed"} title="Explicitly mark as missed" className={"min-h-[32px] rounded-[8px] border px-2 text-[10px] font-medium transition-colors " + ((habit.missedDates ?? []).includes(todayIso) ? "border-[var(--semantic-danger)] bg-[var(--semantic-danger)] text-white" : "border-[var(--border-default)] text-[var(--text-muted)] hover:border-[var(--semantic-danger)]")}>Missed</button></div><button type="button" onClick={() => setSelectedHabitId(habit.id)} className="min-w-0 flex-1 text-left"><span className="block truncate text-xs font-medium text-[var(--text-primary)]">{habit.title}</span><span className="mt-0.5 block font-mono text-[10px] tabular-nums text-[var(--text-muted)]">{habit.category} · {habit.targetDaysPerMonth}×/mo · {done ? 'Completed' : (habit.missedDates ?? []).includes(todayIso) ? 'Marked missed' : habit.scheduleDays?.includes(new Date(todayIso + 'T12:00:00').getDay()) ? 'Scheduled' : 'Off-schedule'}</span></button><span className="flex shrink-0 items-center gap-1 font-mono text-[10px] tabular-nums text-[var(--text-muted)]"><Flame className="h-3 w-3" />{streak}d</span></div>; })}</div>
          <div className="divide-y divide-[var(--border-subtle)]">{badHabits.length === 0 ? <p className="p-3.5 text-xs text-[var(--text-muted)]">No reduce / avoid habits yet.</p> : badHabits.map((habit) => { const logged = habit.completedDates.includes(todayIso); const last = [...habit.completedDates].filter((iso) => iso <= todayIso).sort().slice(-1)[0]; const clear = last ? daysBetween(last, todayIso) : null; return <div key={habit.id} className="flex items-center gap-2.5 px-3.5 py-2.5 transition-colors hover:bg-[var(--bg-hover)]"><button type="button" onClick={() => onToggleHabitDate(habit.id, todayIso)} aria-pressed={logged} aria-label={logged ? "Remove slip record for " + habit.title : "Record slip for " + habit.title} className={"flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] border text-xs transition-all " + (logged ? "border-[var(--semantic-danger)] bg-[var(--semantic-danger)] text-white" : "border-[var(--border-strong)] bg-[var(--bg-sunken)] text-[var(--text-muted)] hover:border-[var(--semantic-danger)]")}>{logged ? "!" : "·"}</button><button type="button" onClick={() => setSelectedHabitId(habit.id)} className="min-w-0 flex-1 text-left"><span className="block truncate text-xs font-medium text-[var(--text-primary)]">{habit.title}</span><span className="mt-0.5 block text-[10px] text-[var(--text-muted)]">{habit.category} · {logged ? "Slip recorded today" : "No slip recorded today"}</span></button><span className="shrink-0 font-mono text-[10px] tabular-nums text-[var(--text-muted)]">{clear === null ? "—" : clear + "d clear"}</span></div>; })}</div>
        </div>}
      </Surface>

      <Surface padding="none" className="overflow-hidden">
        <div className="flex flex-wrap items-end justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-3">
          <div><p className="ui-section-label">Schedule intelligence</p><h2 className="mt-0.5 text-sm font-semibold text-[var(--text-primary)]">This week’s consistency</h2><p className="mt-0.5 text-[10px] text-[var(--text-muted)]">Only scheduled sessions with an explicit outcome are included in the rate.</p></div>
          <div className="text-right"><p className="font-mono text-xl font-semibold tabular-nums text-[var(--text-primary)]">{weeklyInsight.completionRate === null ? '—' : weeklyInsight.completionRate + '%'}</p><p className="font-mono text-[10px] tabular-nums text-[var(--text-muted)]">{weeklyInsight.classified} classified / {weeklyInsight.scheduled} scheduled</p></div>
        </div>
        {weeklyInsight.scheduled === 0 ? <p className="px-3.5 py-4 text-xs text-[var(--text-muted)]">Set a weekly schedule on a build habit to begin tracking planned sessions. Existing history is not backfilled.</p> : <div className="overflow-x-auto"><div className="grid min-w-[440px] grid-cols-7 divide-x divide-[var(--border-subtle)] sm:min-w-0">
          {weeklyInsight.byDay.map((day) => <div key={day.day} className="min-w-0 px-1.5 py-3 text-center"><p className="font-mono text-[10px] text-[var(--text-muted)]">{day.day}</p><div className="mx-auto mt-2 flex h-12 max-w-8 flex-col justify-end overflow-hidden rounded-[6px] bg-[var(--bg-sunken)]"><div className="w-full bg-[var(--semantic-success)]" style={{ height: (day.scheduled ? day.completed / day.scheduled * 100 : 0) + '%' }} /><div className="w-full bg-[var(--semantic-danger)]" style={{ height: (day.scheduled ? day.missed / day.scheduled * 100 : 0) + '%' }} /></div><p className="mt-1 font-mono text-[10px] tabular-nums text-[var(--text-secondary)]">{day.completed}/{day.scheduled}</p><p className="font-mono text-[9px] tabular-nums text-[var(--text-muted)]">{day.unknown ? day.unknown + ' unknown' : day.missed ? day.missed + ' missed' : 'classified'}</p></div>)}
        </div></div>}
        {weeklyInsight.scheduled > 0 && <div className="flex flex-wrap gap-3 border-t border-[var(--border-subtle)] px-3.5 py-2 font-mono text-[10px] tabular-nums text-[var(--text-muted)]"><span className="text-[var(--semantic-success)]">{weeklyInsight.completed} completed</span><span className="text-[var(--semantic-danger)]">{weeklyInsight.missed} explicitly missed</span><span>{weeklyInsight.scheduled - weeklyInsight.classified} unknown — excluded</span></div>}
      </Surface>

      <Surface padding="none" className="overflow-hidden">
        <div className="flex flex-wrap items-end justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-3">
          <div><p className="ui-section-label">Behavioural signals</p><h2 className="mt-0.5 text-sm font-semibold text-[var(--text-primary)]">What your patterns are showing</h2><p className="mt-0.5 text-[10px] text-[var(--text-muted)]">Rolling 28-day view · scheduled build habits · explicit outcomes only.</p></div>
          <span className="font-mono text-[10px] tabular-nums text-[var(--text-muted)]">{behaviorInsights.records.length} scheduled habits analysed</span>
        </div>
        {behaviorInsights.records.length === 0 ? <p className="px-3.5 py-4 text-xs text-[var(--text-muted)]">Configure a weekly schedule on a build habit to start seeing behavioural patterns.</p> : <>
          <div className="grid grid-cols-1 divide-y divide-[var(--border-subtle)] sm:grid-cols-2 sm:divide-x sm:divide-y-0">
            <div className="p-3">
              <p className="ui-section-label">Most consistent</p>
              {behaviorInsights.mostConsistent ? <><div className="mt-1 flex items-baseline justify-between gap-2"><p className="truncate text-sm font-medium text-[var(--text-primary)]">{behaviorInsights.mostConsistent.title}</p><p className="font-mono text-lg font-semibold tabular-nums text-[var(--semantic-success)]">{behaviorInsights.mostConsistent.completionRate}%</p></div><p className="font-mono text-[10px] tabular-nums text-[var(--text-muted)]">{behaviorInsights.mostConsistent.completed} completed · {behaviorInsights.mostConsistent.missed} missed · {behaviorInsights.mostConsistent.classified} classified</p></> : <p className="mt-2 text-xs text-[var(--text-muted)]">Not enough classified sessions yet. At least 3 are needed.</p>}
            </div>
            <div className="p-3">
              <p className="ui-section-label">Needs attention</p>
              {behaviorInsights.needsAttention ? <><div className="mt-1 flex items-baseline justify-between gap-2"><p className="truncate text-sm font-medium text-[var(--text-primary)]">{behaviorInsights.needsAttention.title}</p><p className="font-mono text-lg font-semibold tabular-nums text-[var(--semantic-danger)]">{behaviorInsights.needsAttention.completionRate}%</p></div><p className="font-mono text-[10px] tabular-nums text-[var(--text-muted)]">{behaviorInsights.needsAttention.completed} completed · {behaviorInsights.needsAttention.missed} missed · {behaviorInsights.needsAttention.classified} classified</p></> : <p className="mt-2 text-xs text-[var(--text-muted)]">Not enough classified sessions yet. At least 3 are needed.</p>}
            </div>
          </div>
          <div className="grid grid-cols-1 divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)] sm:grid-cols-2 sm:divide-x sm:divide-y-0">
            <div className="flex items-center justify-between gap-2 px-3 py-2.5"><div className="min-w-0"><p className="ui-section-label">Improving</p><p className="truncate text-xs text-[var(--text-primary)]">{behaviorInsights.improving?.title ?? 'No confirmed upward trend'}</p></div>{behaviorInsights.improving && <span className="shrink-0 font-mono text-xs tabular-nums text-[var(--semantic-success)]">+{behaviorInsights.improving.trendDelta} pts</span>}</div>
            <div className="flex items-center justify-between gap-2 px-3 py-2.5"><div className="min-w-0"><p className="ui-section-label">Declining</p><p className="truncate text-xs text-[var(--text-primary)]">{behaviorInsights.declining?.title ?? 'No confirmed downward trend'}</p></div>{behaviorInsights.declining && <span className="shrink-0 font-mono text-xs tabular-nums text-[var(--semantic-danger)]">{behaviorInsights.declining.trendDelta} pts</span>}</div>
          </div>
          <div className="overflow-x-auto border-t border-[var(--border-subtle)]">
            <div className="min-w-[340px]">
              <div className="grid grid-cols-[minmax(0,1fr)_48px_68px_62px] gap-2 px-3 py-2 text-[9px] uppercase tracking-wider text-[var(--text-muted)]"><span>Habit</span><span className="text-right">Rate</span><span className="text-right">Trend</span><span className="text-right">Unknown</span></div>
              {behaviorInsights.records.map((record) => <div key={record.habitId} className="grid grid-cols-[minmax(0,1fr)_48px_68px_62px] items-center gap-2 border-t border-[var(--border-subtle)] px-3 py-2"><div className="min-w-0"><p className="truncate text-xs text-[var(--text-primary)]">{record.title}</p><p className="font-mono text-[9px] tabular-nums text-[var(--text-muted)]">{record.category} · {record.classified} classified</p></div><span className="text-right font-mono text-xs tabular-nums text-[var(--text-primary)]">{record.completionRate === null ? '—' : record.completionRate + '%'}</span><span className={"text-right font-mono text-[10px] tabular-nums " + (record.trendDelta === null ? "text-[var(--text-muted)]" : record.trendDelta > 0 ? "text-[var(--semantic-success)]" : record.trendDelta < 0 ? "text-[var(--semantic-danger)]" : "text-[var(--text-muted)]")}>{record.trendDelta === null ? '—' : (record.trendDelta > 0 ? '+' : '') + record.trendDelta + ' pts'}</span><span className="text-right font-mono text-[10px] tabular-nums text-[var(--text-muted)]">{record.unknown}</span></div>)}
            </div>
          </div>
          <p className="border-t border-[var(--border-subtle)] px-3 py-2 text-[9px] text-[var(--text-muted)]">Trend compares the latest 14 days with the previous 14 days. Each period needs at least 2 classified sessions; overall rankings need at least 3. Unknown sessions are excluded from rates.</p>
        </>}
      </Surface>

      <Surface padding="none" className="grid grid-cols-1 overflow-hidden xl:grid-cols-[minmax(0,1.65fr)_minmax(250px,0.75fr)]">
        <div className="min-w-0 border-b border-[var(--border-subtle)] p-3.5 xl:border-b-0 xl:border-r">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div><p className="ui-section-label">Activity signal</p><h2 className="mt-0.5 text-sm font-semibold text-[var(--text-primary)]">Daily recorded behaviour</h2><p className="mt-0.5 text-[10px] text-[var(--text-muted)]">Event counts, not a judgement score. Select any day to inspect its records.</p></div>
            <div className="surface-sunken flex rounded-[8px] border border-[var(--border-default)] p-0.5">
              {([7, 14, 30, 60, 90] as Range[]).map((daysCount) => <button key={daysCount} type="button" onClick={() => { setRange(daysCount); setSelectedDate(todayIso); }} aria-pressed={range === daysCount} className={`min-h-[28px] rounded-[6px] px-2 py-1 font-mono text-[10px] tabular-nums transition-colors ${range === daysCount ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]' : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'}`}>{daysCount}D</button>)}
            </div>
          </div>
          <div className="surface-sunken relative mt-3 h-[150px] rounded-[10px] border border-[var(--border-subtle)] p-1.5">
            <svg viewBox={`0 0 ${chartWidth} ${chartHeight}`} preserveAspectRatio="none" className="h-full w-full" role="img" aria-label="Daily habit check-offs and slip records">
              {[0, 0.5, 1].map((fraction) => { const y = 8 + fraction * (chartHeight - 22); return <g key={fraction}><line x1="8" x2={chartWidth - 8} y1={y} y2={y} stroke="var(--border-subtle)" strokeDasharray="3 5" /><text x="0" y={y - 2} fontSize="9" fill="var(--text-muted)">{Math.round(chartMax * (1 - fraction))}</text></g>; })}
              <polyline points={positivePath} fill="none" stroke="var(--semantic-success)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
              <polyline points={slipPath} fill="none" stroke="var(--semantic-danger)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              {activity.map((point, index) => <g key={point.iso}><circle cx={xAt(index)} cy={yAt(point.good)} r={point.iso === selectedDate ? 5 : 2.3} fill="var(--semantic-success)" stroke="var(--bg-surface)" strokeWidth="1.3" /><circle cx={xAt(index)} cy={yAt(point.slips)} r={point.iso === selectedDate ? 5 : 2.3} fill="var(--semantic-danger)" stroke="var(--bg-surface)" strokeWidth="1.3" /></g>)}
            </svg>
            <div className="absolute inset-1.5 flex">{activity.map((point) => <button key={point.iso} type="button" onClick={() => setSelectedDate(point.iso)} title={`${point.iso}: ${point.good} check-offs, ${point.slips} slips`} aria-label={`Inspect ${point.iso}`} className={`flex-1 rounded-[4px] border-x border-transparent hover:bg-[var(--bg-hover)] ${selectedDate === point.iso ? 'bg-[var(--bg-elevated)]/40' : ''}`} />)}</div>
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[10px] text-[var(--text-muted)]"><div className="flex gap-3"><span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-[2px] bg-[var(--semantic-success)]" /> Positive check-offs</span><span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-[2px] bg-[var(--semantic-danger)]" /> Slip records</span></div><span className="font-mono tabular-nums">{dateLabel(days[0])} — {dateLabel(todayIso)}</span></div>
        </div>
        <div className="space-y-3 p-3.5">
          <div><p className="ui-section-label">Selected day</p><h3 className="mt-1 text-sm font-semibold text-[var(--text-primary)]">{dateLabel(selectedDate, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</h3><p className="mt-1 font-mono text-xs tabular-nums text-[var(--text-muted)]">{selectedActivity?.good ?? 0} positive · {selectedActivity?.slips ?? 0} slips</p></div>
          <div className="grid grid-cols-2 gap-2">
            <div className="surface-sunken rounded-[10px] border border-[var(--border-subtle)] p-2.5"><p className="text-[10px] text-[var(--text-muted)]">Positive logs</p><p className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--semantic-success)]">{selectedDayGood.length}</p></div>
            <div className="surface-sunken rounded-[10px] border border-[var(--border-subtle)] p-2.5"><p className="text-[10px] text-[var(--text-muted)]">Slip logs</p><p className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--semantic-danger)]">{selectedDaySlips.length}</p></div>
          </div>
          <div className="space-y-1.5">
            <p className="ui-section-label">Recorded on this day</p>
            {selectedDayGood.length === 0 && selectedDaySlips.length === 0 ? <p className="text-[11px] text-[var(--text-muted)]">No habit events were recorded for this date.</p> : <>{selectedDayGood.map((habit) => <p key={habit.id} className="truncate text-[11px] text-[var(--text-secondary)]"><span className="mr-1 text-[var(--semantic-success)]">✓</span>{habit.title}</p>)}{selectedDaySlips.map((habit) => <p key={habit.id} className="truncate text-[11px] text-[var(--text-secondary)]"><span className="mr-1 text-[var(--semantic-danger)]">!</span>{habit.title}</p>)}</>}
          </div>
        </div>
      </Surface>

      <Surface padding="none" className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-3">
          <div><p className="ui-section-label">Behaviour log</p><h2 className="mt-0.5 text-sm font-semibold text-[var(--text-primary)]">Habit matrix</h2><p className="mt-0.5 text-[10px] text-[var(--text-muted)]">Choose any cell to add or remove a dated record. Blank cells remain unclassified.</p></div>
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="relative"><Search className="pointer-events-none absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-[var(--text-muted)]" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Find habit…" aria-label="Search habits" className="ui-input w-36 py-1.5 pl-7 pr-2 text-[11px]" /></div>
            <ActionButton size="xs" variant="secondary" onClick={() => setShowFilters((value) => !value)}><SlidersHorizontal className="h-3 w-3" /> Filters {showFilters ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}</ActionButton>
          </div>
        </div>
        <AnimatePresence initial={false}>{showFilters && <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden border-b border-[var(--border-subtle)] bg-[var(--bg-sunken)]/50"><div className="flex flex-wrap items-center gap-2 p-3"><div className="surface-sunken flex rounded-[8px] border border-[var(--border-default)] p-0.5">{(['all', 'good', 'bad'] as PolarityFilter[]).map((value) => <button key={value} type="button" onClick={() => setPolarityFilter(value)} aria-pressed={polarityFilter === value} className={`min-h-[28px] rounded-[6px] px-2.5 py-1 text-[10px] capitalize transition-colors ${polarityFilter === value ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]' : 'text-[var(--text-muted)]'}`}>{value === 'all' ? 'All habits' : value === 'good' ? 'Build' : 'Reduce'}</button>)}</div><select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)} aria-label="Filter by category" className="ui-input px-2 py-1.5 text-[10px]"><option value="all">All categories</option>{categories.map((category) => <option key={category}>{category}</option>)}</select><span className="font-mono text-[10px] tabular-nums text-[var(--text-muted)]">{filteredHabits.length} of {habits.length} habits shown</span></div></motion.div>}</AnimatePresence>
        <div className="overflow-x-auto">
          <table className="w-full min-w-max border-collapse text-left">
            <thead><tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[10px] text-[var(--text-muted)]"><th className="sticky left-0 z-20 min-w-[156px] max-w-[172px] border-r border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-left font-medium sm:min-w-[220px] sm:max-w-none">Habit / category</th><th className="min-w-[70px] px-2 py-2 text-right font-medium">Current</th>{days.map((iso) => <th key={iso} className={`min-w-[30px] px-0.5 py-2 text-center font-mono tabular-nums sm:min-w-[28px] ${iso === todayIso ? 'font-semibold text-[var(--text-primary)] underline' : 'font-normal'}`} title={dateLabel(iso, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}>{Number(iso.slice(8))}</th>)}</tr></thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {filteredHabits.map((habit) => {
                const selected = selectedHabit?.id === habit.id;
                const streak = habit.polarity === 'good' ? computeHabitStreak(habit.completedDates, todayIso) : null;
                const lastSlip = habit.polarity === 'bad' ? [...habit.completedDates].filter((iso) => iso <= todayIso).sort().slice(-1)[0] : null;
                const isEditing = editingHabitId === habit.id;
                return <tr key={habit.id} className={`group transition-colors ${selected ? 'bg-[var(--bg-elevated)]' : 'hover:bg-[var(--bg-hover)]'}`}>
                  <td className={`sticky left-0 z-10 min-w-[156px] max-w-[172px] border-r border-[var(--border-subtle)] px-3 py-2 sm:min-w-[220px] sm:max-w-none ${selected ? 'bg-[var(--bg-elevated)]' : 'bg-[var(--bg-surface)] group-hover:bg-[var(--bg-hover)]'}`}>
                    {isEditing ? <div className="flex min-w-[180px] items-center gap-1"><input autoFocus value={editTitle} onChange={(event) => setEditTitle(event.target.value)} aria-label="Edit habit name" onKeyDown={(event) => { if (event.key === 'Enter') saveEdit(habit); if (event.key === 'Escape') setEditingHabitId(null); }} className="ui-input min-w-0 flex-1 px-1.5 py-1 text-xs" /><select value={editCategory} onChange={(event) => setEditCategory(event.target.value)} aria-label="Edit category" className="ui-input max-w-[84px] px-1 py-1 text-[10px]">{Array.from(new Set([...CATEGORY_OPTIONS, habit.category])).map((category) => <option key={category}>{category}</option>)}</select><input type="number" min={1} max={31} value={editTarget} onChange={(event) => setEditTarget(Math.min(31, Math.max(1, Number(event.target.value) || 1)))} aria-label="Monthly target days" className="ui-input w-12 px-1 py-1 font-mono text-[10px] tabular-nums" />{habit.polarity === 'good' && <select multiple value={editScheduleDays.map(String)} onChange={(event) => setEditScheduleDays(Array.from(event.target.selectedOptions).map((option) => Number(option.value)))} aria-label="Scheduled weekdays (hold Ctrl or Command to select multiple)" title="Hold Ctrl or Command to select multiple weekdays" className="ui-input h-8 max-w-[84px] px-1 text-[9px]">{['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map((day, index) => <option key={day} value={index}>{day}</option>)}</select>}<button type="button" onClick={() => saveEdit(habit)} aria-label="Save habit" className="inline-flex min-h-[28px] min-w-[28px] items-center justify-center rounded-[6px] text-[var(--semantic-success)] hover:bg-[var(--bg-hover)]"><Check className="h-3.5 w-3.5" /></button><button type="button" onClick={() => setEditingHabitId(null)} aria-label="Cancel edit" className="inline-flex min-h-[28px] min-w-[28px] items-center justify-center rounded-[6px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"><X className="h-3.5 w-3.5" /></button></div> : <div className="flex min-w-0 items-center gap-2">
                      <span className={`h-2 w-2 shrink-0 rounded-[2px] ${habit.polarity === 'good' ? 'bg-[var(--semantic-success)]' : 'bg-[var(--semantic-danger)]'}`} />
                      <button type="button" onClick={() => setSelectedHabitId(habit.id)} className="min-w-0 flex-1 text-left"><span className={`block truncate text-xs font-medium ${selected ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'}`}>{habit.title}</span><span className="block truncate text-[10px] text-[var(--text-muted)]">{habit.category} · {habit.polarity === 'good' ? 'Build' : 'Reduce'}</span></button>
                      <div className="ml-auto flex shrink-0 items-center justify-end gap-0.5 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 group-focus-within:opacity-100"><button type="button" onClick={() => { setEditingHabitId(habit.id); setEditTitle(habit.title); setEditCategory(habit.category); setEditTarget(habit.targetDaysPerMonth); setEditScheduleDays(habit.scheduleDays ?? [1, 2, 3, 4, 5]); }} aria-label={`Edit ${habit.title}`} className="inline-flex min-h-[28px] min-w-[28px] items-center justify-center rounded-[6px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"><Pencil className="h-3 w-3" /></button><button type="button" onClick={() => onDeleteHabit(habit.id)} aria-label={`Delete ${habit.title}`} className="inline-flex min-h-[28px] min-w-[28px] items-center justify-center rounded-[6px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--semantic-danger)]"><Trash2 className="h-3 w-3" /></button></div>
                    </div>}
                  </td>
                  <td className="px-2 py-2 text-right font-mono text-[10px] tabular-nums text-[var(--text-secondary)] whitespace-nowrap">{habit.polarity === 'good' ? `${streak}d streak` : lastSlip ? `${daysBetween(lastSlip, todayIso)}d clear` : 'No slips'}</td>
                  {days.map((iso) => {
                    const logged = habit.completedDates.includes(iso);
                    const missed = habit.polarity === 'good' && (habit.missedDates ?? []).includes(iso);
                    const future = iso > todayIso;
                    return <td key={iso} className="px-0.5 py-1 text-center">
                      <motion.button type="button" disabled={future} whileTap={future ? undefined : { scale: 0.85 }} onClick={() => { setSelectedDate(iso); setSelectedHabitId(habit.id); toggleLog(habit, iso); }} onFocus={() => { setSelectedHabitId(habit.id); setSelectedDate(iso); }} onMouseEnter={() => setSelectedDate(iso)} aria-label={`${habit.title}: ${logged ? (habit.polarity === 'good' ? 'completed' : 'slip recorded') : missed ? 'explicitly missed' : 'no record'} on ${iso}`} aria-pressed={logged || missed} title={`${dateLabel(iso)} · ${logged ? (habit.polarity === 'good' ? 'Completed' : 'Slip recorded') : missed ? 'Explicitly missed' : 'No record'}`}
                        className={`mx-auto flex h-7 w-7 items-center justify-center rounded-[6px] border transition-colors disabled:cursor-not-allowed disabled:opacity-25 sm:h-6 sm:w-6 ${logged ? (habit.polarity === 'good' ? 'border-[var(--semantic-success)] bg-[var(--semantic-success)] text-white' : 'border-[var(--semantic-danger)] bg-[var(--semantic-danger)] text-white') : missed ? 'border-[var(--semantic-danger)] bg-[var(--semantic-danger)] text-white' : 'border-[var(--border-default)] bg-[var(--bg-sunken)] hover:border-[var(--border-strong)]'} ${iso === todayIso ? 'outline outline-1 outline-offset-1 outline-[var(--border-strong)]' : ''}`}>
                        {(logged || missed) && <span className="text-[10px] leading-none">{missed ? '×' : habit.polarity === 'good' ? '✓' : '!'}</span>}
                      </motion.button>
                    </td>;
                  })}
                </tr>;
              })}
              {filteredHabits.length === 0 && <tr><td colSpan={days.length + 2} className="p-8 text-center text-xs text-[var(--text-muted)]">No habits match these filters.</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-sunken)]/50 px-3.5 py-2 text-[10px] text-[var(--text-muted)]"><div className="flex items-center gap-3"><span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-[2px] bg-[var(--semantic-success)]" /> Completed</span><span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-[2px] bg-[var(--semantic-danger)]" /> Slip logged</span><span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-[2px] border border-[var(--border-default)] bg-[var(--bg-sunken)]" /> No record</span></div><span>Future dates are locked</span></div>
      </Surface>

      <AnimatePresence mode="wait">
        {selectedHabit && <motion.section key={selectedHabit.id} initial={{ opacity: 0, y: 7 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -5 }} transition={{ duration: 0.16 }} className="surface-card grid grid-cols-1 overflow-hidden rounded-[12px] border border-[var(--border-subtle)] lg:grid-cols-[minmax(0,1.3fr)_minmax(250px,0.7fr)]">
          <div className="space-y-3 p-3.5 lg:border-r lg:border-[var(--border-subtle)]">
            <div className="flex flex-wrap items-start justify-between gap-2"><div><p className="ui-section-label">Habit profile</p><h2 className="font-display mt-0.5 text-lg font-normal text-[var(--text-primary)]">{selectedHabit.title}</h2><p className="mt-0.5 text-[11px] text-[var(--text-muted)]">{selectedHabit.category} · {selectedHabit.polarity === 'good' ? 'Build / reinforce' : 'Reduce / avoid'}</p></div><span className="rounded-[6px] border border-[var(--border-default)] px-2 py-1 font-mono text-[10px] tabular-nums text-[var(--text-muted)]">{range}-day view</span></div>
            <div className="surface-sunken flex flex-col divide-y divide-[var(--border-subtle)] overflow-hidden rounded-[10px] border border-[var(--border-subtle)] sm:flex-row sm:divide-x sm:divide-y-0">
              <div className="flex-1 p-2.5"><p className="text-[10px] text-[var(--text-muted)]">{selectedHabit.polarity === 'good' ? 'Check-offs' : 'Slip records'}</p><p className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--text-primary)]">{selectedRangeLogs}</p></div>
              <div className="flex-1 p-2.5"><p className="text-[10px] text-[var(--text-muted)]">{selectedHabit.polarity === 'good' ? 'Current streak' : 'Days since last slip'}</p><p className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--text-primary)]">{selectedHabit.polarity === 'good' ? currentStreak + 'd' : daysSinceSlip === null ? '—' : daysSinceSlip + 'd'}</p></div>
              <div className="flex-1 p-2.5"><p className="text-[10px] text-[var(--text-muted)]">This month</p><p className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--text-primary)]">{currentMonthLogs}<span className="text-xs font-normal text-[var(--text-muted)]"> / {selectedHabit.targetDaysPerMonth}</span></p></div>
            </div>
            <div className="space-y-1.5"><div className="flex justify-between text-[10px] text-[var(--text-muted)]"><span>Monthly target pace · scaled to selected window</span><span className="font-mono tabular-nums">{selectedRangeLogs}/{target}</span></div><div className="h-1.5 overflow-hidden rounded-[6px] bg-[var(--bg-sunken)]"><motion.div initial={false} animate={{ width: targetPace + '%' }} transition={{ duration: 0.35 }} className={`h-full rounded-[6px] ${selectedHabit.polarity === 'good' ? 'bg-[var(--semantic-success)]' : 'bg-[var(--semantic-danger)]'}`} /></div><p className="text-[10px] text-[var(--text-muted)]">This compares recorded events with the habit's configured monthly target; it is not a missed-day or adherence calculation.</p></div>
          </div>
          <div className="space-y-3 p-3.5">
            <SectionHeader title="Recent records" subtitle="Latest dated events for this habit" />
            <div className="max-h-[190px] space-y-1 overflow-y-auto">{[...selectedHabit.completedDates].filter((iso) => iso <= todayIso).sort().reverse().slice(0, 10).map((iso) => <button key={iso} type="button" onClick={() => setSelectedDate(iso)} className="flex w-full items-center justify-between border-b border-[var(--border-subtle)] py-1.5 text-left font-mono text-[11px] tabular-nums hover:text-[var(--text-primary)]"><span>{dateLabel(iso, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}</span><span className={selectedHabit.polarity === 'good' ? 'text-[var(--semantic-success)]' : 'text-[var(--semantic-danger)]'}>{selectedHabit.polarity === 'good' ? 'Completed' : 'Slip logged'}</span></button>)}
            {selectedHabit.completedDates.length === 0 && <p className="py-5 text-center text-[11px] text-[var(--text-muted)]">No records yet. Use the matrix to record the first event.</p>}</div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2"><span className="font-mono text-[10px] tabular-nums text-[var(--text-muted)]">Quick action · {dateLabel(todayIso)}</span><ActionButton size="xs" variant={selectedHabit.completedDates.includes(todayIso) ? 'secondary' : 'primary'} onClick={() => toggleLog(selectedHabit, todayIso)}>{selectedHabit.completedDates.includes(todayIso) ? 'Remove today’s log' : selectedHabit.polarity === 'good' ? 'Log completion' : 'Log a slip'}</ActionButton></div>
          </div>
        </motion.section>}
      </AnimatePresence>

      <p className="px-1 text-[10px] leading-relaxed text-[var(--text-muted)]">Note: current records contain dated check-offs and slip logs only. ORYN does not infer missed sessions, effort, or causes from an empty cell. Schedule-based insights begin from the day a schedule is configured. Unknown days remain unknown; mark a session completed or explicitly missed to include it in consistency analysis.</p>
    </div>
  );
};
