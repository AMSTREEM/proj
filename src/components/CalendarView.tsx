import React, { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, CalendarDays, CheckCircle2, Circle, Dumbbell, ListTodo } from 'lucide-react';
import { TaskItem, VaultEntry } from '../types/os';
import { toLocalIsoDate } from '../utils/osLogic';
import { ActionButton, EmptyState, SectionHeader, Surface } from './DesignSystem';

interface Props {
  tasks: TaskItem[];
  entries: VaultEntry[];
  onUpdateTask: (id: string, patch: Partial<TaskItem>) => void;
}

const dateKey = (date: Date) => [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
const parseDate = (iso: string) => new Date(iso + 'T12:00:00');
const shiftDate = (iso: string, amount: number) => { const d = parseDate(iso); d.setDate(d.getDate() + amount); return dateKey(d); };
const mondayOf = (iso: string) => { const d = parseDate(iso); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return dateKey(d); };
const dayNames = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const formatDate = (iso: string, options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }) => parseDate(iso).toLocaleDateString(undefined, options);

type GymDay = { title: string; focus: string; rest: boolean; exercises: string[] };

export const CalendarView: React.FC<Props> = ({ tasks, entries, onUpdateTask }) => {
  const today = toLocalIsoDate();
  const [weekStart, setWeekStart] = useState(mondayOf(today));
  const [selectedDate, setSelectedDate] = useState(today);
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => shiftDate(weekStart, i)), [weekStart]);
  const planEntry = entries.find(entry => entry.kind === 'health' && entry.areaId === 'health_fitness' && entry.topic === 'Gym Programme' && entry.status !== 'archived');
  const plan = useMemo(() => {
    try { const value = planEntry ? JSON.parse(planEntry.body) : null; return Array.isArray(value?.days) ? value.days as GymDay[] : []; }
    catch { return []; }
  }, [planEntry]);
  const workouts = entries.filter(entry => entry.kind === 'health' && entry.areaId === 'health_fitness' && entry.topic === 'Gym Session' && entry.status !== 'archived');
  const dayTasks = tasks.filter(task => task.dueDate === selectedDate).sort((a, b) => a.status === 'done' ? 1 : b.status === 'done' ? -1 : a.title.localeCompare(b.title));
  const dayWorkouts = workouts.filter(entry => entry.createdDate === selectedDate);
  const planned = plan[(parseDate(selectedDate).getDay() + 6) % 7];
  const weekLabel = formatDate(weekStart) + ' – ' + formatDate(shiftDate(weekStart, 6), { month: 'short', day: 'numeric', year: 'numeric' });
  const totalWeekTasks = tasks.filter(task => days.includes(task.dueDate)).length;
  const completedWeekTasks = tasks.filter(task => days.includes(task.dueDate) && task.status === 'done').length;
  const weekSessions = workouts.filter(entry => days.includes(entry.createdDate)).length;

  return <div className="space-y-5">
    <header className="relative overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-7">
      <div className="pointer-events-none absolute inset-y-0 right-0 w-2/3 bg-gradient-to-l from-[var(--accent-primary-soft)] via-[var(--accent-primary-soft)]/20 to-transparent"/>
      <div className="relative flex flex-wrap items-end justify-between gap-4">
        <div><div className="mb-2 flex items-center gap-2 text-[var(--accent-primary)]"><CalendarDays className="h-4 w-4"/><span className="font-mono text-[10px] uppercase tracking-[.2em]">Time · commitments · rhythm</span></div><h2 className="text-3xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-4xl">Calendar</h2><p className="mt-2 max-w-xl text-sm leading-relaxed text-[var(--text-secondary)]">One view of your week. Gym sessions, tasks and deadlines live together here, while each system keeps its own dedicated workspace.</p></div>
        <div className="grid grid-cols-3 gap-2 sm:min-w-[330px]">
          {[{ label: 'Tasks this week', value: totalWeekTasks }, { label: 'Completed', value: completedWeekTasks }, { label: 'Gym sessions', value: weekSessions }].map(item => <div key={item.label} className="border border-[var(--border-subtle)] bg-[var(--bg-sunken)]/80 p-3"><p className="ui-section-label">{item.label}</p><p className="mt-1 font-mono text-2xl text-[var(--text-primary)]">{item.value}</p></div>)}
        </div>
      </div>
    </header>

    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><p className="ui-section-label">Weekly overview</p><h3 className="mt-1 text-xl font-semibold">{weekLabel}</h3></div>
      <div className="flex gap-1">
        <ActionButton size="xs" variant="secondary" onClick={() => { const next = shiftDate(weekStart, -7); setWeekStart(next); setSelectedDate(next); }}><ArrowLeft className="h-3.5 w-3.5"/> Previous</ActionButton>
        <ActionButton size="xs" variant="secondary" onClick={() => { const next = mondayOf(today); setWeekStart(next); setSelectedDate(today); }}>Today</ActionButton>
        <ActionButton size="xs" variant="secondary" onClick={() => { const next = shiftDate(weekStart, 7); setWeekStart(next); setSelectedDate(next); }}>Next <ArrowRight className="h-3.5 w-3.5"/></ActionButton>
      </div>
    </div>

    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-7">
      {days.map((date, index) => {
        const dateTasks = tasks.filter(task => task.dueDate === date);
        const dateWorkouts = workouts.filter(entry => entry.createdDate === date);
        const gymDay = plan[(parseDate(date).getDay() + 6) % 7];
        const selected = selectedDate === date;
        return <button key={date} type="button" onClick={() => setSelectedDate(date)} aria-pressed={selected} className={'group min-h-36 border p-3 text-left transition-all ' + (selected ? 'border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] shadow-[inset_0_0_0_1px_var(--accent-primary)]' : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]')}>
          <div className="flex items-center justify-between"><span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">{dayNames[index].slice(0, 3)}</span>{date === today && <span className="rounded bg-[var(--accent-primary)] px-1.5 py-0.5 text-[8px] font-bold text-white">TODAY</span>}</div>
          <p className="mt-1 font-mono text-xl">{parseDate(date).getDate()}</p>
          <div className="mt-3 space-y-1">
            {gymDay && <p className="truncate text-[10px] font-semibold text-[var(--accent-primary)]">{gymDay.rest ? 'Gym · Rest' : 'Gym · ' + gymDay.title}</p>}
            {dateTasks.slice(0, 2).map(task => <p key={task.id} className="truncate text-[10px] text-[var(--text-secondary)]">· {task.title}</p>)}
            {dateWorkouts.length > 0 && <p className="text-[9px] text-[var(--semantic-success)]">{dateWorkouts.length} workout logged</p>}
            {dateTasks.length > 2 && <p className="text-[9px] text-[var(--text-muted)]">+{dateTasks.length - 2} more</p>}
          </div>
        </button>;
      })}
    </div>

    <Surface className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="ui-section-label">{formatDate(selectedDate, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</p><h3 className="mt-1 text-lg font-semibold">Your day</h3></div><span className="text-[10px] text-[var(--text-muted)]">{dayTasks.length} tasks · {dayWorkouts.length} logged workouts</span></div>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="space-y-3">
          <SectionHeader title="Gym plan" subtitle="Pulled from your Gym programme" icon={<Dumbbell className="h-4 w-4 text-[var(--accent-primary)]"/>}/>
          {planned ? <div className="border border-[var(--border-subtle)] bg-[var(--bg-sunken)] p-3"><p className="text-sm font-semibold">{planned.rest ? 'Rest & recovery' : planned.title}</p><p className="mt-1 text-xs text-[var(--text-secondary)]">{planned.focus}</p>{planned.exercises?.length > 0 && <ul className="mt-2 space-y-1">{planned.exercises.map((exercise, i) => <li key={i} className="text-xs text-[var(--text-muted)]">· {exercise}</li>)}</ul>}</div> : <p className="text-xs text-[var(--text-muted)]">No weekly gym split set yet. Build one in Gym and it will appear here.</p>}
          {dayWorkouts.map(workout => <div key={workout.id} className="border-l-2 border-[var(--semantic-success)] pl-3"><p className="text-xs font-semibold">{workout.title}</p><p className="text-[10px] text-[var(--text-muted)]">Completed workout</p></div>)}
        </section>
        <section className="space-y-3">
          <SectionHeader title="Tasks & commitments" subtitle="Tasks scheduled for this date" icon={<ListTodo className="h-4 w-4 text-[var(--accent-primary)]"/>}/>
          {dayTasks.length === 0 ? <EmptyState title="Nothing scheduled" description="Tasks with this due date will appear here."/> : dayTasks.map(task => <div key={task.id} className="flex items-center gap-3 border-b border-[var(--border-subtle)] pb-2 last:border-0"><button type="button" onClick={() => onUpdateTask(task.id, { status: task.status === 'done' ? 'todo' : 'done' })} aria-label={task.status === 'done' ? 'Reopen task' : 'Complete task'} className="text-[var(--accent-primary)]">{task.status === 'done' ? <CheckCircle2 className="h-4 w-4"/> : <Circle className="h-4 w-4"/>}</button><div className="min-w-0 flex-1"><p className={'truncate text-xs font-medium ' + (task.status === 'done' ? 'text-[var(--text-muted)] line-through' : 'text-[var(--text-primary)]')}>{task.title}</p><p className="text-[10px] text-[var(--text-muted)]">{task.priority} priority · {task.status}</p></div></div>)}
        </section>
      </div>
    </Surface>
  </div>;
};
