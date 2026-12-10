import React, { useMemo, useState } from 'react';
import { Activity, ArrowLeft, ArrowRight, CalendarDays, Check, ChevronLeft, ChevronRight, Dumbbell, Plus, Save, Settings2, TrendingUp } from 'lucide-react';
import { HabitItem, ProjectOrGoal, TaskItem, VaultEntry } from '../types/os';
import { makeSafeId, toLocalIsoDate } from '../utils/osLogic';
import { ActionButton, EmptyState, SectionHeader, Surface } from './DesignSystem';

const AREA_ID = 'health_fitness';
const PLAN_TOPIC = 'Gym Programme';
const SESSION_TOPIC = 'Gym Session';
type GymDay = { day: number; title: string; focus: string; exercises: string[]; rest: boolean };
type GymPlan = { days: GymDay[]; updatedAt: string };
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const DEFAULT_PLAN: GymPlan = { updatedAt: '', days: DAY_NAMES.map((name, i) => ({ day: i, title: i === 6 ? 'Rest & recover' : 'Workout', focus: i === 6 ? 'Recovery' : 'Strength', exercises: [], rest: i === 6 })) };
const dateKey = (d: Date) => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
const parseDate = (iso: string) => new Date(iso + 'T12:00:00');
const shiftDate = (iso: string, amount: number) => { const d = parseDate(iso); d.setDate(d.getDate() + amount); return dateKey(d); };
const mondayOf = (iso: string) => { const d = parseDate(iso); const offset = (d.getDay() + 6) % 7; d.setDate(d.getDate() - offset); return dateKey(d); };
const labelDate = (iso: string, options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }) => parseDate(iso).toLocaleDateString(undefined, options);
const monthKey = (iso: string) => iso.slice(0, 7);
const monthLabel = (iso: string) => parseDate(iso.slice(0, 7) + '-01').toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
const parsePlan = (entry?: VaultEntry): GymPlan => {
  if (!entry) return DEFAULT_PLAN;
  try {
    const parsed = JSON.parse(entry.body) as GymPlan;
    if (Array.isArray(parsed.days) && parsed.days.length === 7) return { ...parsed, days: parsed.days.map((d, i) => ({ ...DEFAULT_PLAN.days[i], ...d, day: i })) };
  } catch { /* older notes are not programme data */ }
  return DEFAULT_PLAN;
};
const isSession = (entry: VaultEntry) => entry.kind === 'health' && entry.areaId === AREA_ID && entry.topic === SESSION_TOPIC && entry.status !== 'archived';
const blankDay = (day: number): GymDay => ({ day, title: 'Rest day', focus: 'Recovery', exercises: [], rest: true });

interface Props {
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

export const HealthFitnessView: React.FC<Props> = ({ tasks, habits, projects, entries, onAddTask, onUpdateTask, onToggleHabitDate, onAddHealthEntry, onUpdateHealthEntry, onNavigate }) => {
  const today = toLocalIsoDate();
  const [view, setView] = useState<'week' | 'programme' | 'progress'>('week');
  const [weekStart, setWeekStart] = useState(mondayOf(today));
  const [selectedDate, setSelectedDate] = useState(today);
  const [monthOffset, setMonthOffset] = useState(0);
  const [editingPlan, setEditingPlan] = useState(false);
  const [draftPlan, setDraftPlan] = useState<GymPlan>(DEFAULT_PLAN);
  const [sessionTitle, setSessionTitle] = useState('');
  const [sessionNotes, setSessionNotes] = useState('');
  const [sessionDate, setSessionDate] = useState(today);

  const planEntry = entries.find(e => e.kind === 'health' && e.areaId === AREA_ID && e.topic === PLAN_TOPIC && e.status !== 'archived');
  const plan = useMemo(() => parsePlan(planEntry), [planEntry]);
  const sessions = useMemo(() => entries.filter(isSession).sort((a, b) => b.createdDate.localeCompare(a.createdDate)), [entries]);
  const weekDays = useMemo(() => Array.from({ length: 7 }, (_, i) => shiftDate(weekStart, i)), [weekStart]);
  const selectedPlanDay = (iso: string) => plan.days[(parseDate(iso).getDay() + 6) % 7];
  const sessionsByDate = useMemo(() => sessions.reduce<Record<string, VaultEntry[]>>((acc, entry) => { (acc[entry.createdDate] ||= []).push(entry); return acc; }, {}), [sessions]);
  const selectedDay = selectedPlanDay(selectedDate);
  const healthTasks = tasks.filter(t => t.areaId === AREA_ID).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const openTasks = healthTasks.filter(t => t.status !== 'done');
  const healthHabits = habits.filter(h => /health|fitness|training|strength|workout|mobility|nutrition|sleep|recovery|conditioning/i.test(h.category + ' ' + h.title));
  const activeGoals = projects.filter(p => p.areaId === AREA_ID && p.status !== 'completed');
  const monthDate = new Date(parseDate(today).getFullYear(), parseDate(today).getMonth() + monthOffset, 1, 12);
  const currentMonth = monthDate.getFullYear() + '-' + String(monthDate.getMonth() + 1).padStart(2, '0');
  const monthSessions = sessions.filter(s => monthKey(s.createdDate) === currentMonth);
  const previousMonthDate = new Date(monthDate.getFullYear(), monthDate.getMonth() - 1, 1, 12);
  const previousMonth = previousMonthDate.getFullYear() + '-' + String(previousMonthDate.getMonth() + 1).padStart(2, '0');
  const previousSessions = sessions.filter(s => monthKey(s.createdDate) === previousMonth);
  const activeDays = new Set(monthSessions.map(s => s.createdDate)).size;
  const previousActiveDays = new Set(previousSessions.map(s => s.createdDate)).size;
  const monthPlanned = plan.days.filter(d => !d.rest).length * new Date(monthDate.getFullYear(), monthDate.getMonth() + 1, 0).getDate() / 7;
  const completion = monthPlanned > 0 ? Math.min(100, Math.round(activeDays / monthPlanned * 100)) : 0;
  const recentMonths = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(monthDate.getFullYear(), monthDate.getMonth() - 5 + i, 1, 12);
    const key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
    const records = sessions.filter(s => monthKey(s.createdDate) === key);
    return { key, label: d.toLocaleDateString(undefined, { month: 'short' }), count: records.length, days: new Set(records.map(s => s.createdDate)).size };
  });
  const maxMonthly = Math.max(1, ...recentMonths.map(m => m.count));

  const savePlan = () => {
    const next = { ...draftPlan, updatedAt: today };
    const payload: VaultEntry = { id: planEntry?.id || makeSafeId('gym-plan'), kind: 'health', title: 'Weekly gym split', body: JSON.stringify(next), topic: PLAN_TOPIC, areaId: AREA_ID, favorite: true, status: 'active', createdDate: planEntry?.createdDate || today };
    if (planEntry) onUpdateHealthEntry(planEntry.id, payload);
    else onAddHealthEntry(payload);
    setEditingPlan(false);
  };
  const startEditing = () => { setDraftPlan({ days: plan.days.map(d => ({ ...d, exercises: [...d.exercises] })), updatedAt: plan.updatedAt }); setEditingPlan(true); };
  const updateDay = (index: number, patch: Partial<GymDay>) => setDraftPlan(prev => ({ ...prev, days: prev.days.map((d, i) => i === index ? { ...d, ...patch, rest: patch.rest ?? d.rest } : d) }));
  const addSession = (event: React.FormEvent) => {
    event.preventDefault();
    const title = sessionTitle.trim() || (selectedPlanDay(sessionDate).rest ? 'Training session' : selectedPlanDay(sessionDate).title);
    onAddHealthEntry({ id: makeSafeId('gym-session'), kind: 'health', title, body: sessionNotes.trim(), topic: SESSION_TOPIC, areaId: AREA_ID, favorite: false, status: 'active', createdDate: sessionDate });
    setSessionTitle(''); setSessionNotes('');
  };
  const markSessionDone = () => {
    const day = selectedPlanDay(selectedDate);
    onAddHealthEntry({ id: makeSafeId('gym-session'), kind: 'health', title: day.rest ? 'Unplanned training session' : day.title, body: day.focus + (day.exercises.length ? '\n' + day.exercises.join('\n') : ''), topic: SESSION_TOPIC, areaId: AREA_ID, favorite: false, status: 'active', createdDate: selectedDate });
  };

  return <div className="space-y-5">
    <header className="relative overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-7">
      <div className="pointer-events-none absolute inset-y-0 right-0 w-2/3 bg-gradient-to-l from-[var(--accent-primary-soft)] via-[var(--accent-primary-soft)]/20 to-transparent"/>
      <div className="relative flex flex-wrap items-end justify-between gap-4">
        <div><div className="mb-2 flex items-center gap-2 text-[var(--accent-primary)]"><Dumbbell className="h-4 w-4"/><span className="font-mono text-[10px] uppercase tracking-[.2em]">Training floor · strength system</span></div><h2 className="text-3xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-4xl">Gym</h2><p className="mt-2 max-w-xl text-sm leading-relaxed text-[var(--text-secondary)]">Your split, your week, your training history. Plan sessions, record what you actually complete, and review the trend over time.</p></div>
        <div className="flex gap-2"><ActionButton size="sm" variant="secondary" onClick={() => onNavigate('habits')}>Training habits <ArrowRight className="h-3.5 w-3.5"/></ActionButton><ActionButton size="sm" variant="primary" onClick={startEditing}><Settings2 className="h-3.5 w-3.5"/> Edit split</ActionButton></div>
      </div>
      <div className="relative mt-6 grid grid-cols-3 gap-2 sm:max-w-xl">
        {[{ label: 'Sessions logged', value: sessions.length }, { label: 'This month', value: monthSessions.length }, { label: 'Active goals', value: activeGoals.length }].map(stat => <div key={stat.label} className="border border-[var(--border-subtle)] bg-[var(--bg-sunken)]/80 p-3"><p className="ui-section-label">{stat.label}</p><p className="mt-1 font-mono text-2xl text-[var(--text-primary)]">{stat.value}</p></div>)}
      </div>
    </header>

    <nav className="flex flex-wrap gap-1 border-b border-[var(--border-subtle)]" aria-label="Gym sections">
      {[{ id: 'week', label: 'This week', icon: CalendarDays }, { id: 'programme', label: 'My split', icon: Dumbbell }, { id: 'progress', label: 'Progress', icon: TrendingUp }].map(tab => <button key={tab.id} type="button" onClick={() => setView(tab.id as typeof view)} className={'flex items-center gap-2 border-b-2 px-4 py-3 text-xs font-semibold transition-colors ' + (view === tab.id ? 'border-[var(--accent-primary)] text-[var(--text-primary)]' : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]')}><tab.icon className="h-3.5 w-3.5"/>{tab.label}</button>)}
    </nav>

    {view === 'week' && <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="ui-section-label">Weekly schedule</p><h3 className="mt-1 text-xl font-semibold">{labelDate(weekStart)} – {labelDate(shiftDate(weekStart, 6), { month: 'short', day: 'numeric', year: 'numeric' })}</h3></div><div className="flex gap-1"><ActionButton size="xs" variant="secondary" onClick={() => setWeekStart(shiftDate(weekStart, -7))}><ChevronLeft className="h-3.5 w-3.5"/> Previous</ActionButton><ActionButton size="xs" variant="secondary" onClick={() => setWeekStart(mondayOf(today))}>Today</ActionButton><ActionButton size="xs" variant="secondary" onClick={() => setWeekStart(shiftDate(weekStart, 7))}>Next <ChevronRight className="h-3.5 w-3.5"/></ActionButton></div></div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-7">
        {weekDays.map((date, index) => { const day = selectedPlanDay(date); const done = sessionsByDate[date]?.length || 0; const isToday = date === today; const selected = selectedDate === date; return <button key={date} type="button" onClick={() => setSelectedDate(date)} aria-pressed={selected} className={'group min-h-36 border p-3 text-left transition-all ' + (selected ? 'border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] shadow-[inset_0_0_0_1px_var(--accent-primary)]' : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]') }><div className="flex items-center justify-between"><span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">{DAY_NAMES[index].slice(0, 3)}</span>{isToday && <span className="rounded bg-[var(--accent-primary)] px-1.5 py-0.5 text-[8px] font-bold text-white">TODAY</span>}</div><p className="mt-1 font-mono text-xl">{parseDate(date).getDate()}</p><div className="mt-3"><p className={'truncate text-xs font-semibold ' + (day.rest ? 'text-[var(--text-muted)]' : 'text-[var(--text-primary)]')}>{day.rest ? 'Rest day' : day.title}</p><p className="mt-1 truncate text-[10px] text-[var(--text-muted)]">{day.focus}</p></div><div className="mt-3 flex items-center justify-between"><span className="text-[9px] text-[var(--text-muted)]">{done ? done + ' logged' : day.rest ? 'Recovery' : 'Planned'}</span>{done > 0 && <Check className="h-3.5 w-3.5 text-[var(--semantic-success)]"/>}</div></button> })}
      </div>
      <Surface className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="ui-section-label">{labelDate(selectedDate, { weekday: 'long', month: 'long', day: 'numeric' })}</p><h3 className="mt-1 text-lg font-semibold">{selectedDay.rest ? 'Recovery day' : selectedDay.title}</h3><p className="text-xs text-[var(--text-secondary)]">{selectedDay.focus}</p></div>{!selectedDay.rest && <ActionButton size="sm" variant="primary" onClick={markSessionDone}><Check className="h-3.5 w-3.5"/> Log this workout</ActionButton>}</div>
        {selectedDay.exercises.length > 0 ? <div className="grid gap-2 sm:grid-cols-2">{selectedDay.exercises.map((exercise, i) => <div key={i} className="flex items-center gap-3 border border-[var(--border-subtle)] bg-[var(--bg-sunken)] p-3"><span className="font-mono text-[10px] text-[var(--accent-primary)]">{String(i + 1).padStart(2, '0')}</span><span className="text-xs text-[var(--text-primary)]">{exercise}</span></div>)}</div> : <p className="text-xs text-[var(--text-muted)]">{selectedDay.rest ? 'Keep it easy: recovery, mobility, walking and sleep.' : 'No exercises added to this day yet. Edit your split to add the movements you plan to do.'}</p>}
        <div className="border-t border-[var(--border-subtle)] pt-3"><div className="mb-2 flex items-center justify-between"><h4 className="text-xs font-semibold">What you logged</h4><span className="font-mono text-[10px] text-[var(--text-muted)]">{(sessionsByDate[selectedDate] || []).length} session(s)</span></div>{(sessionsByDate[selectedDate] || []).length === 0 ? <p className="text-xs text-[var(--text-muted)]">No workout has been recorded for this date.</p> : (sessionsByDate[selectedDate] || []).map(s => <div key={s.id} className="mb-2 border-l-2 border-[var(--semantic-success)] pl-3"><p className="text-xs font-semibold">{s.title}</p>{s.body && <p className="mt-1 whitespace-pre-wrap text-[11px] text-[var(--text-secondary)]">{s.body}</p>}</div>)}</div>
      </Surface>
      <Surface className="space-y-3"><SectionHeader title="Log a session" subtitle="Record a workout you completed. This is what powers your progress overview." icon={<Plus className="h-4 w-4 text-[var(--accent-primary)]"/>}/><form onSubmit={addSession} className="grid gap-2 sm:grid-cols-6"><input aria-label="Workout name" value={sessionTitle} onChange={e => setSessionTitle(e.target.value)} placeholder={selectedDay.rest ? 'Workout name' : selectedDay.title} className="ui-input px-3 py-2 text-xs sm:col-span-2"/><input aria-label="Workout date" type="date" value={sessionDate} onChange={e => setSessionDate(e.target.value)} className="ui-input px-3 py-2 text-xs sm:col-span-1"/><textarea aria-label="Workout notes" value={sessionNotes} onChange={e => setSessionNotes(e.target.value)} placeholder="Exercises, sets × reps × weight, personal bests, how it felt…" rows={2} className="ui-input px-3 py-2 text-xs sm:col-span-2"/><div className="flex items-end"><ActionButton type="submit" size="sm" variant="primary"><Save className="h-3.5 w-3.5"/> Save session</ActionButton></div></form></Surface>
    </div>}

    {view === 'programme' && <div className="space-y-4"><div className="flex flex-wrap items-end justify-between gap-3"><div><p className="ui-section-label">Seven-day training structure</p><h3 className="mt-1 text-xl font-semibold">Your weekly split</h3><p className="mt-1 text-xs text-[var(--text-secondary)]">Set a focus for every day, including rest days. Add the exercises you want to follow.</p></div><ActionButton size="sm" variant="primary" onClick={startEditing}><Settings2 className="h-3.5 w-3.5"/> Edit programme</ActionButton></div>
      <div className="grid gap-2 lg:grid-cols-2">{plan.days.map((day, i) => <article key={day.day} className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"><div className="flex items-start justify-between gap-3"><div><p className="ui-section-label">{DAY_NAMES[i]}</p><h4 className="mt-1 text-base font-semibold">{day.rest ? 'Rest & recovery' : day.title}</h4><p className="text-xs text-[var(--accent-primary)]">{day.focus}</p></div><span className="font-mono text-[10px] text-[var(--text-muted)]">{day.rest ? 'OFF' : String(day.exercises.length).padStart(2, '0') + ' EXERCISES'}</span></div>{day.exercises.length ? <ul className="mt-3 space-y-1.5">{day.exercises.map((ex, j) => <li key={j} className="flex gap-2 text-xs text-[var(--text-secondary)]"><span className="font-mono text-[var(--text-muted)]">{String(j + 1).padStart(2, '0')}</span>{ex}</li>)}</ul> : <p className="mt-3 text-[11px] text-[var(--text-muted)]">{day.rest ? 'Mobility, easy movement and recovery.' : 'No exercise list yet.'}</p>}</article>)}</div></div>}

    {view === 'progress' && <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="ui-section-label">Training review</p><h3 className="mt-1 text-xl font-semibold">Monthly performance</h3><p className="mt-1 text-xs text-[var(--text-secondary)]">A view of sessions you actually logged. No estimated strength scores or invented history.</p></div><div className="flex items-center gap-2"><ActionButton size="xs" variant="secondary" onClick={() => setMonthOffset(v => v - 1)}><ChevronLeft className="h-3.5 w-3.5"/> Previous</ActionButton><span className="min-w-32 text-center text-xs font-semibold">{monthLabel(currentMonth + '-01')}</span><ActionButton size="xs" variant="secondary" onClick={() => setMonthOffset(v => v + 1)} disabled={monthOffset >= 0}>Next <ChevronRight className="h-3.5 w-3.5"/></ActionButton></div></div>
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">{[{ label: 'Sessions', value: monthSessions.length, sub: 'Logged this month' }, { label: 'Training days', value: activeDays, sub: 'Distinct dates trained' }, { label: 'vs previous month', value: (monthSessions.length - previousSessions.length > 0 ? '+' : '') + (monthSessions.length - previousSessions.length), sub: previousSessions.length + ' sessions previously' }, { label: 'Days active', value: completion + '%', sub: 'Of estimated planned days' }].map(item => <div key={item.label} className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"><p className="ui-section-label">{item.label}</p><p className="mt-2 font-mono text-2xl tabular-nums">{item.value}</p><p className="mt-1 text-[10px] text-[var(--text-muted)]">{item.sub}</p></div>)}</div>
      <Surface className="space-y-4"><SectionHeader title="Six-month training rhythm" subtitle="Recorded sessions by month"/><div className="grid h-48 grid-cols-6 items-end gap-3 border-b border-[var(--border-subtle)] pb-2">{recentMonths.map(m => <div key={m.key} className="flex h-full flex-col items-center justify-end gap-2"><span className="font-mono text-[10px] text-[var(--text-secondary)]">{m.count}</span><div className="flex h-32 w-full items-end rounded-sm bg-[var(--bg-sunken)]"><div className="w-full rounded-sm bg-[var(--accent-primary)] transition-all duration-500" style={{ height: (m.count ? Math.max(5, m.count / maxMonthly * 100) : 2) + '%' }}/></div><span className="text-[10px] text-[var(--text-muted)]">{m.label}</span></div>)}</div><p className="text-[10px] text-[var(--text-muted)]">Counts are based only on saved Gym Session records. A month with no records is shown as zero, not assumed to mean no training.</p></Surface>
      <div className="grid gap-4 xl:grid-cols-2"><Surface className="space-y-3"><SectionHeader title="This month compared" subtitle={monthLabel(currentMonth + '-01') + ' vs ' + monthLabel(previousMonth + '-01')}/><div className="space-y-3">{[{ label: 'Sessions logged', now: monthSessions.length, before: previousSessions.length }, { label: 'Unique training days', now: activeDays, before: previousActiveDays }].map(row => <div key={row.label}><div className="mb-1 flex justify-between text-xs"><span>{row.label}</span><span className="font-mono">{row.now} <span className="text-[var(--text-muted)]">/ {row.before}</span></span></div><div className="flex h-2 overflow-hidden rounded-full bg-[var(--bg-sunken)]"><div className="rounded-full bg-[var(--accent-primary)] transition-all" style={{ width: Math.min(100, row.now / Math.max(1, row.now, row.before) * 100) + '%' }}/></div></div>)}</div></Surface>
      <Surface className="space-y-3"><SectionHeader title="Recent sessions" subtitle="Latest training records"/>{sessions.length === 0 ? <EmptyState title="No training history yet" description="Log your first gym session and your monthly overview will start building from real records."/> : sessions.slice(0, 6).map(s => <div key={s.id} className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-2 last:border-0"><div><p className="text-xs font-semibold">{s.title}</p>{s.body && <p className="mt-0.5 line-clamp-2 text-[10px] text-[var(--text-muted)]">{s.body}</p>}</div><span className="shrink-0 font-mono text-[10px] text-[var(--text-muted)]">{labelDate(s.createdDate)}</span></div>)}</Surface></div>
    </div>}

    {editingPlan && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="gym-plan-title"><div className="max-h-[92vh] w-full max-w-4xl overflow-y-auto border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 shadow-2xl sm:p-6"><div className="mb-4 flex items-start justify-between gap-3"><div><p className="ui-section-label">Programme builder</p><h3 id="gym-plan-title" className="mt-1 text-xl font-semibold">Build your seven-day split</h3><p className="mt-1 text-xs text-[var(--text-secondary)]">Workout days and rest days are both part of your schedule.</p></div><button type="button" onClick={() => setEditingPlan(false)} aria-label="Close programme editor" className="p-2 text-[var(--text-muted)] hover:text-[var(--text-primary)]">×</button></div><div className="space-y-3">{draftPlan.days.map((day, i) => <section key={i} className="grid gap-2 border border-[var(--border-subtle)] bg-[var(--bg-sunken)] p-3 sm:grid-cols-[100px_1fr_1fr]"><div><p className="text-xs font-semibold">{DAY_NAMES[i]}</p><label className="mt-2 flex items-center gap-2 text-[10px] text-[var(--text-muted)]"><input type="checkbox" checked={day.rest} onChange={e => updateDay(i, { rest: e.target.checked, title: e.target.checked ? 'Rest & recover' : (day.title === 'Rest & recover' || day.title === 'Rest day' ? 'Workout' : day.title), focus: e.target.checked ? 'Recovery' : (day.focus === 'Recovery' ? 'Strength' : day.focus) })}/> Rest day</label></div><div className="space-y-1"><label className="ui-section-label">Session name</label><input disabled={day.rest} value={day.title} onChange={e => updateDay(i, { title: e.target.value })} placeholder="e.g. Upper body" className="ui-input w-full px-2 py-2 text-xs disabled:opacity-40"/><label className="ui-section-label">Focus</label><input value={day.focus} onChange={e => updateDay(i, { focus: e.target.value })} placeholder="Strength, hypertrophy, recovery…" className="ui-input w-full px-2 py-2 text-xs"/></div><div className="space-y-1"><label className="ui-section-label">Exercises · one per line</label><textarea disabled={day.rest} rows={3} value={day.exercises.join('\n')} onChange={e => updateDay(i, { exercises: e.target.value.split('\n').map(x => x.trim()).filter(Boolean) })} placeholder={'Bench press — 4 × 5\nRow — 3 × 8'} className="ui-input w-full px-2 py-2 text-xs disabled:opacity-40"/></div></section>)}</div><div className="mt-4 flex justify-end gap-2"><ActionButton size="sm" variant="secondary" onClick={() => setEditingPlan(false)}>Cancel</ActionButton><ActionButton size="sm" variant="primary" onClick={savePlan}><Save className="h-3.5 w-3.5"/> Save weekly split</ActionButton></div></div></div>}
  </div>;
};
