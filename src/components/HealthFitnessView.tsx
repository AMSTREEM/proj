import React, { useMemo, useState } from 'react';
import { Activity, ArrowLeft, ArrowRight, CalendarDays, Check, ChevronLeft, ChevronRight, Dumbbell, Plus, Save, Settings2, TrendingUp } from 'lucide-react';
import { HabitItem, ProjectOrGoal, TaskItem, VaultEntry } from '../types/os';
import { makeSafeId, toLocalIsoDate } from '../utils/osLogic';
import { SegmentedControl } from './MotionPrimitives';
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
  const [view, setView] = useState<'programme' | 'progress'>('programme');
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

  return <div className="oryn-module oryn-module--gym space-y-3">
    <header className="oryn-module-heading">
      <div>
        <div className="mb-1 flex items-center gap-1.5 text-[var(--text-muted)]"><Dumbbell className="h-3.5 w-3.5"/><span className="ui-section-label">Training schedule · session log</span></div>
        <h1>Gym</h1>
        <p>Your weekly split, training sessions, and recorded session volume across months.</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <ActionButton size="sm" variant="secondary" onClick={() => onNavigate('habits')}>Training habits <ArrowRight className="h-3.5 w-3.5"/></ActionButton>
        <ActionButton size="sm" variant="primary" onClick={startEditing}><Settings2 className="h-3.5 w-3.5"/> Edit split</ActionButton>
      </div>
    </header>

    <Surface padding="none" className="overflow-hidden">
      <div className="grid grid-cols-2 sm:grid-cols-4">
        {[{ label: 'Sessions logged', value: sessions.length }, { label: 'This month', value: monthSessions.length }, { label: 'Active days', value: activeDays }, { label: 'Active goals', value: activeGoals.length }].map((stat, idx) => (
          <div key={stat.label} className={`p-3 border-[var(--border-subtle)] ${idx < 2 ? 'border-b sm:border-b-0' : ''} ${idx % 2 === 0 ? 'border-r' : 'sm:border-r sm:last:border-r-0'}`}>
            <p className="ui-section-label">{stat.label}</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]">{stat.value}</p>
          </div>
        ))}
      </div>
    </Surface>

    <div className="flex items-center justify-between gap-2">
      <SegmentedControl<'programme' | 'progress'>
        layoutId="gym-section-tabs"
        ariaLabel="Gym sections"
        value={view}
        onChange={setView}
        options={[
          { id: 'programme', label: 'My split' },
          { id: 'progress', label: 'Progress' },
        ]}
      />
    </div>

    {view === 'programme' && <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div><p className="ui-section-label">Seven-day training structure</p><h2 className="mt-0.5 font-display text-xl font-normal">Your weekly split</h2><p className="mt-0.5 text-xs text-[var(--text-secondary)]">Set a focus for every day, including rest days, and list planned exercises.</p></div>
        <ActionButton size="sm" variant="primary" onClick={startEditing}><Settings2 className="h-3.5 w-3.5"/> Edit programme</ActionButton>
      </div>
      <Surface padding="none" className="overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-2">
          {plan.days.map((day, i) => <article key={day.day} className={`p-3.5 border-[var(--border-subtle)] ${i < plan.days.length - 1 ? 'border-b' : ''} ${i % 2 === 0 ? 'lg:border-r' : ''} ${i >= plan.days.length - 2 ? 'lg:border-b-0' : ''}`}>
            <div className="flex items-start justify-between gap-3">
              <div><p className="ui-section-label">{DAY_NAMES[i]}</p><h3 className="mt-0.5 font-display text-lg font-normal text-[var(--text-primary)]">{day.rest ? 'Rest & recovery' : day.title}</h3><p className="font-mono text-[11px] text-[var(--text-secondary)]">{day.focus}</p></div>
              <span className="surface-sunken rounded-[6px] border border-[var(--border-subtle)] px-2 py-0.5 font-mono text-[10px] tabular-nums text-[var(--text-muted)]">{day.rest ? 'OFF' : String(day.exercises.length).padStart(2, '0') + ' EX'}</span>
            </div>
            {day.exercises.length ? <ul className="mt-2.5 space-y-1 border-t border-[var(--border-subtle)] pt-2">{day.exercises.map((ex, j) => <li key={j} className="flex gap-2 text-xs text-[var(--text-secondary)]"><span className="font-mono tabular-nums text-[var(--text-muted)]">{String(j + 1).padStart(2, '0')}</span><span>{ex}</span></li>)}</ul> : <p className="mt-2.5 border-t border-[var(--border-subtle)] pt-2 text-[11px] text-[var(--text-muted)]">{day.rest ? 'Mobility, easy movement and recovery.' : 'No exercise list recorded.'}</p>}
          </article>)}
        </div>
      </Surface>
    </div>}

    {view === 'progress' && <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div><p className="ui-section-label">Training review</p><h2 className="mt-0.5 font-display text-xl font-normal">Monthly performance</h2><p className="mt-0.5 text-xs text-[var(--text-secondary)]">A view of sessions you actually logged. No estimated strength scores or inferred history.</p></div>
        <div className="flex items-center gap-1.5"><ActionButton size="xs" variant="secondary" onClick={() => setMonthOffset(v => v - 1)}><ChevronLeft className="h-3.5 w-3.5"/> Previous</ActionButton><span className="min-w-[128px] text-center font-mono text-xs font-semibold tabular-nums">{monthLabel(currentMonth + '-01')}</span><ActionButton size="xs" variant="secondary" onClick={() => setMonthOffset(v => v + 1)} disabled={monthOffset >= 0}>Next <ChevronRight className="h-3.5 w-3.5"/></ActionButton></div>
      </div>
      <Surface padding="none" className="overflow-hidden">
        <div className="grid grid-cols-2 xl:grid-cols-4">
          {[{ label: 'Sessions', value: monthSessions.length, sub: 'Logged this month' }, { label: 'Training days', value: activeDays, sub: 'Distinct dates trained' }, { label: 'vs previous month', value: (monthSessions.length - previousSessions.length > 0 ? '+' : '') + (monthSessions.length - previousSessions.length), sub: previousSessions.length + ' sessions previously' }, { label: 'Days active', value: completion + '%', sub: 'Of estimated planned days' }].map((item, idx) => (
            <div key={item.label} className={`p-3.5 border-[var(--border-subtle)] ${idx < 2 ? 'border-b xl:border-b-0' : ''} ${idx % 2 === 0 ? 'border-r' : 'xl:border-r xl:last:border-r-0'}`}>
              <p className="ui-section-label">{item.label}</p>
              <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]">{item.value}</p>
              <p className="mt-0.5 font-mono text-[10px] tabular-nums text-[var(--text-muted)]">{item.sub}</p>
            </div>
          ))}
        </div>
      </Surface>
      <Surface className="space-y-3" padding="md">
        <SectionHeader title="Six-month training rhythm" subtitle="Recorded sessions by month"/>
        <div className="overflow-x-auto">
          <div className="grid h-44 min-w-[300px] grid-cols-6 items-end gap-2 border-b border-[var(--border-subtle)] pb-2 sm:min-w-0 sm:gap-3">
            {recentMonths.map(m => <div key={m.key} className="flex h-full flex-col items-center justify-end gap-1.5"><span className="font-mono text-[10px] tabular-nums text-[var(--text-secondary)]">{m.count}</span><div className="surface-sunken flex h-28 w-full items-end overflow-hidden rounded-[6px] border border-[var(--border-subtle)]"><div className="w-full rounded-t-[4px] bg-[var(--text-primary)] transition-all duration-500" style={{ height: (m.count ? Math.max(6, m.count / maxMonthly * 100) : 2) + '%' }}/></div><span className="font-mono text-[10px] text-[var(--text-muted)]">{m.label}</span></div>)}
          </div>
        </div>
        <p className="text-[10px] text-[var(--text-muted)]">Counts are based only on saved Gym Session records. A month with no records is shown as zero.</p>
      </Surface>
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
        <Surface className="min-w-0 space-y-3" padding="md">
          <SectionHeader title="This month compared" subtitle={monthLabel(currentMonth + '-01') + ' vs ' + monthLabel(previousMonth + '-01')}/>
          <div className="space-y-2.5">{[{ label: 'Sessions logged', now: monthSessions.length, before: previousSessions.length }, { label: 'Unique training days', now: activeDays, before: previousActiveDays }].map(row => <div key={row.label}><div className="mb-1 flex justify-between text-xs"><span>{row.label}</span><span className="font-mono tabular-nums">{row.now} <span className="text-[var(--text-muted)]">/ {row.before}</span></span></div><div className="flex h-1.5 overflow-hidden rounded-[6px] bg-[var(--bg-sunken)]"><div className="rounded-[6px] bg-[var(--text-primary)] transition-all" style={{ width: Math.min(100, row.now / Math.max(1, row.now, row.before) * 100) + '%' }}/></div></div>)}</div>
        </Surface>
        <Surface className="min-w-0 space-y-3" padding="md">
          <SectionHeader title="Recent sessions" subtitle="Latest training records"/>
          {sessions.length === 0 ? <EmptyState title="No training history yet" description="Log your first gym session and your monthly overview will start building from real records."/> : sessions.slice(0, 6).map(s => <div key={s.id} className="flex items-start justify-between gap-2.5 border-b border-[var(--border-subtle)] pb-2 last:border-0 last:pb-0"><div className="min-w-0"><p className="truncate text-xs font-semibold">{s.title}</p>{s.body && <p className="mt-0.5 line-clamp-2 text-[10px] text-[var(--text-muted)]">{s.body}</p>}</div><span className="shrink-0 font-mono text-[10px] tabular-nums text-[var(--text-muted)]">{labelDate(s.createdDate)}</span></div>)}
        </Surface>
      </div>
    </div>}

    {editingPlan && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[var(--bg-backdrop)] p-3" role="dialog" aria-modal="true" aria-labelledby="gym-plan-title"><div className="surface-floating max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-[14px] border border-[var(--border-strong)] p-3.5 sm:p-5"><div className="mb-3 flex items-start justify-between gap-3"><div><p className="ui-section-label">Programme builder</p><h3 id="gym-plan-title" className="mt-0.5 font-display text-2xl font-normal">Build your seven-day split</h3><p className="mt-0.5 text-xs text-[var(--text-secondary)]">Workout days and rest days are both part of your schedule.</p></div><button type="button" onClick={() => setEditingPlan(false)} aria-label="Close programme editor" className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-[8px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]">×</button></div><div className="space-y-2.5">{draftPlan.days.map((day, i) => <section key={i} className="surface-sunken grid gap-2 rounded-[10px] border border-[var(--border-subtle)] p-3 sm:grid-cols-[110px_1fr_1fr]"><div><p className="font-mono text-xs font-semibold">{DAY_NAMES[i]}</p><label className="mt-2 flex items-center gap-2 text-[10px] text-[var(--text-muted)]"><input type="checkbox" className="accent-[var(--text-primary)]" checked={day.rest} onChange={e => updateDay(i, { rest: e.target.checked, title: e.target.checked ? 'Rest & recover' : (day.title === 'Rest & recover' || day.title === 'Rest day' ? 'Workout' : day.title), focus: e.target.checked ? 'Recovery' : (day.focus === 'Recovery' ? 'Strength' : day.focus) })}/> Rest day</label></div><div className="space-y-1.5"><label className="ui-section-label block">Session name</label><input disabled={day.rest} value={day.title} onChange={e => updateDay(i, { title: e.target.value })} placeholder="e.g. Upper body" className="ui-input w-full px-2.5 py-2 text-xs disabled:opacity-40"/><label className="ui-section-label block">Focus</label><input value={day.focus} onChange={e => updateDay(i, { focus: e.target.value })} placeholder="Strength, hypertrophy, recovery…" className="ui-input w-full px-2.5 py-2 text-xs"/></div><div className="space-y-1.5"><label className="ui-section-label block">Exercises · one per line</label><textarea disabled={day.rest} rows={3} value={day.exercises.join('\n')} onChange={e => updateDay(i, { exercises: e.target.value.split('\n').map(x => x.trim()).filter(Boolean) })} placeholder={'Bench press — 4 × 5\nRow — 3 × 8'} className="ui-input w-full px-2.5 py-2 text-xs disabled:opacity-40"/></div></section>)}</div><div className="mt-3.5 flex justify-end gap-2"><ActionButton size="sm" variant="secondary" onClick={() => setEditingPlan(false)}>Cancel</ActionButton><ActionButton size="sm" variant="primary" onClick={savePlan}><Save className="h-3.5 w-3.5"/> Save weekly split</ActionButton></div></div></div>}
  </div>;
};
