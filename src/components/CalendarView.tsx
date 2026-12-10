import React, { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Calendar, CheckCircle2, Circle, Dumbbell, FolderKanban, GraduationCap, HeartPulse, Wallet, Users, BookOpen, ListTodo, Clock3 } from 'lucide-react';
import { AgencyClient, FinanceEntry, HabitItem, ProjectOrGoal, TaskItem, VaultEntry } from '../types/os';
import { toLocalIsoDate } from '../utils/osLogic';
import { ActionButton, EmptyState, SectionHeader, Surface } from './DesignSystem';

interface Props {
  tasks: TaskItem[];
  projects: ProjectOrGoal[];
  clients: AgencyClient[];
  finance: FinanceEntry[];
  habits: HabitItem[];
  entries: VaultEntry[];
  onUpdateTask: (id: string, patch: Partial<TaskItem>) => void;
}

type CalendarEvent = {
  id: string;
  date: string;
  title: string;
  detail: string;
  type: 'task' | 'exam' | 'project' | 'client' | 'finance' | 'habit' | 'gym' | 'knowledge' | 'followup';
  completed?: boolean;
  taskId?: string;
};

const keyOf = (date: Date) => [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
const parseDate = (iso: string) => new Date(iso + 'T12:00:00');
const shiftDate = (iso: string, amount: number) => { const d = parseDate(iso); d.setDate(d.getDate() + amount); return keyOf(d); };
const monthStart = (iso: string) => { const d = parseDate(iso); d.setDate(1); return keyOf(d); };
const monthEnd = (iso: string) => { const d = parseDate(iso); d.setMonth(d.getMonth() + 1, 0); return keyOf(d); };
const formatDate = (iso: string, options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }) => parseDate(iso).toLocaleDateString(undefined, options);
const validDate = (value?: string | null) => Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value));

const eventMeta: Record<CalendarEvent['type'], { label: string; color: string; icon: React.ReactNode }> = {
  task: { label: 'Task deadline', color: 'var(--accent-primary)', icon: <ListTodo className="h-3.5 w-3.5"/> },
  exam: { label: 'Exam / submission', color: 'var(--domain-student)', icon: <GraduationCap className="h-3.5 w-3.5"/> },
  project: { label: 'Project milestone', color: 'var(--domain-agency)', icon: <FolderKanban className="h-3.5 w-3.5"/> },
  client: { label: 'Client follow-up', color: 'var(--domain-agency)', icon: <Users className="h-3.5 w-3.5"/> },
  finance: { label: 'Financial record', color: 'var(--semantic-success)', icon: <Wallet className="h-3.5 w-3.5"/> },
  habit: { label: 'Habit logged', color: 'var(--semantic-success)', icon: <HeartPulse className="h-3.5 w-3.5"/> },
  gym: { label: 'Gym session', color: 'var(--accent-primary)', icon: <Dumbbell className="h-3.5 w-3.5"/> },
  knowledge: { label: 'Knowledge captured', color: 'var(--text-muted)', icon: <BookOpen className="h-3.5 w-3.5"/> },
  followup: { label: 'Personal follow-up', color: 'var(--accent-primary)', icon: <Clock3 className="h-3.5 w-3.5"/> },
};

export const CalendarView: React.FC<Props> = ({ tasks, projects, clients, finance, habits, entries, onUpdateTask }) => {
  const today = toLocalIsoDate();
  const [visibleMonth, setVisibleMonth] = useState(monthStart(today));
  const [selectedDate, setSelectedDate] = useState(today);
  const events = useMemo<CalendarEvent[]>(() => {
    const result: CalendarEvent[] = [];
    const gymPlanEntry = entries.find(entry => entry.kind === 'health' && entry.areaId === 'health_fitness' && entry.topic === 'Gym Programme' && entry.status !== 'archived');
    if (gymPlanEntry) {
      try {
        const parsed = JSON.parse(gymPlanEntry.body);
        if (Array.isArray(parsed.days)) {
          const first = parseDate(visibleMonth);
          const last = parseDate(monthEnd(visibleMonth));
          for (let cursor = new Date(first); cursor <= last; cursor.setDate(cursor.getDate() + 1)) {
            const iso = keyOf(cursor);
            const day = parsed.days[(cursor.getDay() + 6) % 7];
            if (day) result.push({ id: 'gym-plan-' + iso, date: iso, title: day.rest ? 'Gym · Rest & recovery' : 'Gym · ' + (day.title || 'Workout'), detail: day.focus || (day.rest ? 'Recovery' : 'Training plan'), type: 'gym' });
          }
        }
      } catch { /* Ignore invalid legacy programme payloads. */ }
    }
    tasks.forEach(task => {
      if (validDate(task.dueDate)) result.push({ id: 'task-' + task.id, taskId: task.id, date: task.dueDate, title: task.title, detail: task.domain === 'student' ? 'Academic deadline' : task.domain === 'agency' ? 'Agency task' : 'Life task', type: task.isExam ? 'exam' : 'task', completed: task.status === 'done' });
    });
    projects.forEach(project => {
      if (validDate(project.dueDate)) result.push({ id: 'project-' + project.id, date: project.dueDate, title: project.title, detail: project.kind === 'milestone' ? 'Milestone' : project.kind === 'goal' ? 'Goal target' : 'Project due date', type: 'project', completed: project.status === 'completed' });
    });
    clients.forEach(client => {
      if (validDate(client.nextActionDate) && client.stage !== 'completed') result.push({ id: 'client-' + client.id, date: client.nextActionDate, title: client.nextAction || 'Client follow-up', detail: client.company + ' · ' + client.name, type: 'client' });
    });
    finance.forEach(entry => {
      if (validDate(entry.date)) result.push({ id: 'finance-' + entry.id, date: entry.date, title: entry.title, detail: entry.txType + ' · ' + entry.category, type: 'finance' });
    });
    habits.forEach(habit => (habit.completedDates || []).forEach(date => {
      if (validDate(date)) result.push({ id: 'habit-' + habit.id + '-' + date, date, title: habit.title, detail: 'Habit check-in recorded', type: 'habit', completed: true });
    }));
    entries.forEach(entry => {
      if (entry.kind === 'health' && entry.topic === 'Gym Session' && validDate(entry.createdDate)) result.push({ id: 'gym-' + entry.id, date: entry.createdDate, title: entry.title || 'Workout', detail: 'Completed training session', type: 'gym', completed: true });
      if (entry.kind === 'contact' && validDate(entry.contactFollowUpDate)) result.push({ id: 'followup-' + entry.id, date: entry.contactFollowUpDate!, title: 'Follow up: ' + entry.title, detail: [entry.contactRole, entry.contactOrganization].filter(Boolean).join(' · ') || 'Personal CRM contact', type: 'followup' });
      if (entry.kind !== 'health' && entry.kind !== 'contact' && validDate(entry.createdDate)) result.push({ id: 'knowledge-' + entry.id, date: entry.createdDate, title: entry.title, detail: entry.kind.charAt(0).toUpperCase() + entry.kind.slice(1) + ' added to the Vault', type: 'knowledge' });
    });
    return result.sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
  }, [tasks, projects, clients, finance, habits, entries, visibleMonth]);

  const firstDay = parseDate(visibleMonth);
  const gridStart = shiftDate(visibleMonth, -((firstDay.getDay() + 6) % 7));
  const days = Array.from({ length: 42 }, (_, i) => shiftDate(gridStart, i));
  const selectedEvents = events.filter(event => event.date === selectedDate);
  const monthEvents = events.filter(event => event.date >= visibleMonth && event.date <= monthEnd(visibleMonth));
  const upcoming = events.filter(event => event.date >= today && event.date <= shiftDate(today, 30)).slice(0, 8);
  const counts = {
    deadlines: events.filter(e => (e.type === 'task' || e.type === 'exam') && e.date >= today && !e.completed).length,
    milestones: events.filter(e => e.type === 'project' && e.date >= today && !e.completed).length,
    followups: events.filter(e => (e.type === 'client' || e.type === 'followup') && e.date >= today).length,
    thisMonth: monthEvents.length,
  };
  const moveMonth = (amount: number) => {
    const d = parseDate(visibleMonth);
    d.setMonth(d.getMonth() + amount, 1);
    const next = keyOf(d);
    setVisibleMonth(next);
    setSelectedDate(next);
  };

  return <div className="space-y-5">
    <header className="relative overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-7">
      <div className="pointer-events-none absolute inset-y-0 right-0 w-2/3 bg-gradient-to-l from-[var(--accent-primary-soft)] via-[var(--accent-primary-soft)]/20 to-transparent"/>
      <div className="relative flex flex-wrap items-end justify-between gap-4">
        <div><div className="mb-2 flex items-center gap-2 text-[var(--accent-primary)]"><Calendar className="h-4 w-4"/><span className="font-mono text-[10px] uppercase tracking-[.2em]">All systems · one timeline</span></div><h2 className="text-3xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-4xl">Calendar</h2><p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)]">A unified timeline of dated commitments across ORYN: academic deadlines, tasks, project targets, client follow-ups, finance records, habit logs, gym sessions and Vault activity.</p></div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[{ label: 'Open deadlines', value: counts.deadlines }, { label: 'Project targets', value: counts.milestones }, { label: 'Follow-ups', value: counts.followups }, { label: 'This month', value: counts.thisMonth }].map(item => <div key={item.label} className="min-w-[105px] border border-[var(--border-subtle)] bg-[var(--bg-sunken)]/80 p-3"><p className="ui-section-label">{item.label}</p><p className="mt-1 font-mono text-2xl text-[var(--text-primary)]">{item.value}</p></div>)}
        </div>
      </div>
    </header>

    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(300px,.8fr)]">
      <Surface className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><p className="ui-section-label">All-system schedule</p><h3 className="mt-1 text-xl font-semibold">{formatDate(visibleMonth, { month: 'long', year: 'numeric' })}</h3></div>
          <div className="flex gap-1"><ActionButton size="xs" variant="secondary" onClick={() => moveMonth(-1)}><ArrowLeft className="h-3.5 w-3.5"/> Previous</ActionButton><ActionButton size="xs" variant="secondary" onClick={() => { setVisibleMonth(monthStart(today)); setSelectedDate(today); }}>Today</ActionButton><ActionButton size="xs" variant="secondary" onClick={() => moveMonth(1)}>Next <ArrowRight className="h-3.5 w-3.5"/></ActionButton></div>
        </div>
        <div className="grid grid-cols-7 border-l border-t border-[var(--border-subtle)]">
          {['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(day => <div key={day} className="border-b border-r border-[var(--border-subtle)] bg-[var(--bg-sunken)] px-1 py-2 text-center text-[9px] font-semibold uppercase tracking-wider text-[var(--text-muted)] sm:text-[10px]">{day}</div>)}
          {days.map(date => {
            const dateEvents = events.filter(event => event.date === date);
            const inMonth = date.slice(0, 7) === visibleMonth.slice(0, 7);
            const selected = date === selectedDate;
            return <button key={date} type="button" onClick={() => setSelectedDate(date)} aria-pressed={selected} className={'min-h-[82px] border-b border-r border-[var(--border-subtle)] p-1.5 text-left transition-colors sm:min-h-[112px] sm:p-2 ' + (selected ? 'bg-[var(--accent-primary-soft)] ring-1 ring-inset ring-[var(--accent-primary)]' : inMonth ? 'bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)]' : 'bg-[var(--bg-sunken)]/60 text-[var(--text-muted)]')}>
              <div className="flex justify-between"><span className={'font-mono text-[11px] ' + (date === today ? 'rounded-full bg-[var(--accent-primary)] px-1.5 text-white' : inMonth ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]')}>{parseDate(date).getDate()}</span>{dateEvents.length > 0 && <span className="font-mono text-[9px] text-[var(--text-muted)]">{dateEvents.length}</span>}</div>
              <div className="mt-1 space-y-1">
                {dateEvents.slice(0, 3).map(event => <div key={event.id} className="truncate border-l-2 pl-1 text-[8px] leading-4 sm:text-[9px]" style={{ borderColor: eventMeta[event.type].color, color: eventMeta[event.type].color }}>{event.title}</div>)}
                {dateEvents.length > 3 && <p className="text-[8px] text-[var(--text-muted)]">+{dateEvents.length - 3} more</p>}
              </div>
            </button>;
          })}
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-2 border-t border-[var(--border-subtle)] pt-3">
          {Object.entries(eventMeta).map(([type, meta]) => <span key={type} className="flex items-center gap-1.5 text-[9px] text-[var(--text-muted)]"><span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: meta.color }}/>{meta.label}</span>)}
        </div>
      </Surface>

      <div className="space-y-4">
        <Surface className="space-y-3">
          <div><p className="ui-section-label">{formatDate(selectedDate, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</p><h3 className="mt-1 text-lg font-semibold">Day agenda</h3><p className="mt-1 text-[10px] text-[var(--text-muted)]">{selectedEvents.length} dated records across your systems</p></div>
          {selectedEvents.length === 0 ? <EmptyState title="No dated items" description="Nothing in your current systems is scheduled or recorded for this day."/> : <div className="space-y-2">{selectedEvents.map(event => {
            const meta = eventMeta[event.type];
            return <div key={event.id} className="flex items-start gap-2.5 border-b border-[var(--border-subtle)] pb-2.5 last:border-0">
              <span className="mt-0.5" style={{ color: meta.color }}>{meta.icon}</span>
              <div className="min-w-0 flex-1"><p className={'text-xs font-medium ' + (event.completed ? 'text-[var(--text-muted)] line-through' : 'text-[var(--text-primary)]')}>{event.title}</p><p className="mt-0.5 text-[10px] text-[var(--text-muted)]">{meta.label} · {event.detail}</p></div>
              {event.taskId && <button type="button" onClick={() => onUpdateTask(event.taskId!, { status: event.completed ? 'todo' : 'done' })} aria-label={event.completed ? 'Reopen task' : 'Complete task'} className="text-[var(--accent-primary)]">{event.completed ? <CheckCircle2 className="h-4 w-4"/> : <Circle className="h-4 w-4"/>}</button>}
            </div>;
          })}</div>}
        </Surface>
        <Surface className="space-y-3">
          <SectionHeader title="Next 30 days" subtitle="Upcoming dated items from every connected workspace"/>
          {upcoming.length === 0 ? <EmptyState title="Clear horizon" description="No upcoming dated records were found."/> : upcoming.map(event => <div key={event.id} className="flex items-center gap-2 border-b border-[var(--border-subtle)] pb-2 last:border-0"><span style={{ color: eventMeta[event.type].color }}>{eventMeta[event.type].icon}</span><div className="min-w-0 flex-1"><p className="truncate text-xs font-medium">{event.title}</p><p className="text-[10px] text-[var(--text-muted)]">{eventMeta[event.type].label}</p></div><span className="shrink-0 font-mono text-[10px] text-[var(--text-muted)]">{formatDate(event.date)}</span></div>)}
        </Surface>
      </div>
    </div>
  </div>;
};
