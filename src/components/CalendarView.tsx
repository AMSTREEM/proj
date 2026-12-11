import React, { useMemo, useState } from 'react';
import {
  ArrowLeft, ArrowRight, Calendar, Check, CheckCircle2, Circle, Clock3,
  Dumbbell, FolderKanban, GraduationCap, HeartPulse, Wallet, Users,
  BookOpen, ListTodo, ChevronRight, CalendarCheck2
} from 'lucide-react';
import { AgencyClient, FinanceEntry, HabitItem, ProjectOrGoal, TaskItem, VaultEntry } from '../types/os';
import { toLocalIsoDate } from '../utils/osLogic';
import { ActionButton, EmptyState, Surface } from './DesignSystem';

interface Props {
  tasks: TaskItem[];
  projects: ProjectOrGoal[];
  clients: AgencyClient[];
  finance: FinanceEntry[];
  habits: HabitItem[];
  entries: VaultEntry[];
  onUpdateTask: (id: string, patch: Partial<TaskItem>) => void;
}

type EventType = 'task' | 'exam' | 'project' | 'client' | 'finance' | 'habit' | 'gym' | 'knowledge' | 'followup';
type CalendarEvent = {
  id: string; date: string; title: string; detail: string; type: EventType;
  completed?: boolean; taskId?: string;
};
const keyOf = (date: Date) => [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
const parseDate = (iso: string) => new Date(iso + 'T12:00:00');
const shiftDate = (iso: string, amount: number) => { const d = parseDate(iso); d.setDate(d.getDate() + amount); return keyOf(d); };
const monthStart = (iso: string) => { const d = parseDate(iso); d.setDate(1); return keyOf(d); };
const monthEnd = (iso: string) => { const d = parseDate(iso); d.setMonth(d.getMonth() + 1, 0); return keyOf(d); };
const formatDate = (iso: string, options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }) => parseDate(iso).toLocaleDateString(undefined, options);
const validDate = (value?: string | null) => Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value));

const meta: Record<EventType, { label: string; short: string; color: string; icon: React.ReactNode }> = {
  task: { label: 'Tasks', short: 'Task', color: 'var(--text-primary)', icon: <ListTodo className="h-4 w-4"/> },
  exam: { label: 'Academics', short: 'Academic', color: 'var(--domain-student)', icon: <GraduationCap className="h-4 w-4"/> },
  project: { label: 'Projects & goals', short: 'Project', color: 'var(--domain-agency)', icon: <FolderKanban className="h-4 w-4"/> },
  client: { label: 'Agency follow-ups', short: 'Client', color: 'var(--domain-agency)', icon: <Users className="h-4 w-4"/> },
  finance: { label: 'Finance', short: 'Finance', color: 'var(--semantic-success)', icon: <Wallet className="h-4 w-4"/> },
  habit: { label: 'Habits', short: 'Habit', color: 'var(--semantic-success)', icon: <HeartPulse className="h-4 w-4"/> },
  gym: { label: 'Gym', short: 'Gym', color: 'var(--text-secondary)', icon: <Dumbbell className="h-4 w-4"/> },
  knowledge: { label: 'Vault activity', short: 'Vault', color: 'var(--text-muted)', icon: <BookOpen className="h-4 w-4"/> },
  followup: { label: 'Personal follow-ups', short: 'Follow-up', color: 'var(--text-primary)', icon: <Clock3 className="h-4 w-4"/> },
};
const allTypes = Object.keys(meta) as EventType[];

export const CalendarView: React.FC<Props> = ({ tasks, projects, clients, finance, habits, entries, onUpdateTask }) => {
  const today = toLocalIsoDate();
  const [visibleMonth, setVisibleMonth] = useState(monthStart(today));
  const [selectedDate, setSelectedDate] = useState(today);
  const [enabledTypes, setEnabledTypes] = useState<EventType[]>(allTypes);
  const [showUpcoming, setShowUpcoming] = useState(true);

  const events = useMemo<CalendarEvent[]>(() => {
    const result: CalendarEvent[] = [];
    const gymPlan = entries.find(entry => entry.kind === 'health' && entry.areaId === 'health_fitness' && entry.topic === 'Gym Programme' && entry.status !== 'archived');
    if (gymPlan) {
      try {
        const parsed = JSON.parse(gymPlan.body);
        if (Array.isArray(parsed.days)) {
          const first = parseDate(visibleMonth);
          const last = parseDate(monthEnd(visibleMonth));
          for (let cursor = new Date(first); cursor <= last; cursor.setDate(cursor.getDate() + 1)) {
            const iso = keyOf(cursor);
            const day = parsed.days[(cursor.getDay() + 6) % 7];
            if (day) result.push({ id: 'gym-plan-' + iso, date: iso, title: day.rest ? 'Rest & recovery' : (day.title || 'Training session'), detail: day.focus || (day.rest ? 'Recovery day' : 'Planned workout'), type: 'gym' });
          }
        }
      } catch { /* Ignore invalid legacy programme data. */ }
    }
    tasks.forEach(task => {
      if (validDate(task.dueDate)) result.push({ id: 'task-' + task.id, taskId: task.id, date: task.dueDate, title: task.title, detail: task.domain === 'student' ? 'Academic deadline' : task.domain === 'agency' ? 'Agency task' : 'Life task', type: task.isExam ? 'exam' : 'task', completed: task.status === 'done' });
    });
    projects.forEach(project => {
      if (validDate(project.dueDate)) result.push({ id: 'project-' + project.id, date: project.dueDate, title: project.title, detail: project.kind === 'milestone' ? 'Milestone' : project.kind === 'goal' ? 'Goal target' : 'Project due date', type: 'project', completed: project.status === 'completed' });
    });
    clients.forEach(client => {
      if (validDate(client.nextActionDate) && client.stage !== 'completed') result.push({ id: 'client-' + client.id, date: client.nextActionDate, title: client.nextAction || 'Client follow-up', detail: [client.company, client.name].filter(Boolean).join(' · '), type: 'client' });
    });
    finance.forEach(entry => {
      if (validDate(entry.date)) result.push({ id: 'finance-' + entry.id, date: entry.date, title: entry.title, detail: [entry.txType, entry.category].filter(Boolean).join(' · '), type: 'finance' });
    });
    habits.forEach(habit => (habit.completedDates || []).forEach(date => {
      if (validDate(date)) result.push({ id: 'habit-' + habit.id + '-' + date, date, title: habit.title, detail: 'Habit check-in recorded', type: 'habit', completed: true });
    }));
    entries.forEach(entry => {
      if (entry.kind === 'health' && entry.topic === 'Gym Session' && validDate(entry.createdDate)) result.push({ id: 'gym-' + entry.id, date: entry.createdDate, title: entry.title || 'Workout completed', detail: 'Completed training session', type: 'gym', completed: true });
      if (entry.kind === 'contact' && validDate(entry.contactFollowUpDate)) result.push({ id: 'followup-' + entry.id, date: entry.contactFollowUpDate!, title: 'Follow up: ' + entry.title, detail: [entry.contactRole, entry.contactOrganization].filter(Boolean).join(' · ') || 'Personal CRM contact', type: 'followup' });
      if (entry.kind !== 'health' && entry.kind !== 'contact' && validDate(entry.createdDate)) result.push({ id: 'vault-' + entry.id, date: entry.createdDate, title: entry.title, detail: entry.kind.charAt(0).toUpperCase() + entry.kind.slice(1) + ' · Added to Vault', type: 'knowledge' });
    });
    return result.sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
  }, [tasks, projects, clients, finance, habits, entries, visibleMonth]);

  const visibleEvents = events.filter(event => enabledTypes.includes(event.type));
  const firstDay = parseDate(visibleMonth);
  const gridStart = shiftDate(visibleMonth, -((firstDay.getDay() + 6) % 7));
  const days = Array.from({ length: 42 }, (_, i) => shiftDate(gridStart, i));
  const selectedEvents = visibleEvents.filter(event => event.date === selectedDate);
  const monthEvents = visibleEvents.filter(event => event.date >= visibleMonth && event.date <= monthEnd(visibleMonth));
  const upcoming = visibleEvents.filter(event => event.date >= today && event.date <= shiftDate(today, 30)).slice(0, 7);
  const openDeadlines = visibleEvents.filter(e => (e.type === 'task' || e.type === 'exam') && e.date >= today && !e.completed).length;
  const moveMonth = (amount: number) => {
    const d = parseDate(visibleMonth); d.setMonth(d.getMonth() + amount, 1);
    const next = keyOf(d); setVisibleMonth(next); setSelectedDate(next);
  };
  const toggleType = (type: EventType) => setEnabledTypes(current => current.includes(type) ? current.filter(item => item !== type) : [...current, type]);
  const jumpToToday = () => { setVisibleMonth(monthStart(today)); setSelectedDate(today); };

  return <div className="oryn-module oryn-module--calendar space-y-3">
    <header className="oryn-module-heading">
      <div>
        <div className="mb-1 flex items-center gap-1.5 text-[var(--text-muted)]"><Calendar className="h-3.5 w-3.5"/><span className="ui-section-label">ORYN · Unified schedule</span></div>
        <h1>Calendar</h1>
        <p>Every dated commitment and record in one chronological view.</p>
      </div>
      <Surface padding="none" className="overflow-hidden">
        <div className="flex items-center divide-x divide-[var(--border-subtle)]">
          <div className="px-3.5 py-2"><p className="ui-section-label">This month</p><p className="font-mono text-xl font-semibold tabular-nums text-[var(--text-primary)]">{monthEvents.length}</p></div>
          <div className="px-3.5 py-2"><p className="ui-section-label">Open deadlines</p><p className="font-mono text-xl font-semibold tabular-nums text-[var(--text-primary)]">{openDeadlines}</p></div>
        </div>
      </Surface>
    </header>

    <Surface className="space-y-3" padding="md">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="min-w-[160px] font-display text-xl font-normal tracking-tight text-[var(--text-primary)]">{formatDate(visibleMonth, { month: 'long', year: 'numeric' })}</h2>
          <div className="flex items-center gap-1.5">
            <button type="button" onClick={() => moveMonth(-1)} aria-label="Previous month" className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-[8px] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]"><ArrowLeft className="h-4 w-4"/></button>
            <button type="button" onClick={jumpToToday} className="inline-flex min-h-[34px] items-center rounded-[8px] border border-[var(--border-subtle)] px-3 font-mono text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]">Today</button>
            <button type="button" onClick={() => moveMonth(1)} aria-label="Next month" className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-[8px] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]"><ArrowRight className="h-4 w-4"/></button>
          </div>
        </div>
        <div className="font-mono text-xs tabular-nums text-[var(--text-muted)]">{monthEvents.length} items scheduled or recorded</div>
      </div>

      <div className="flex flex-wrap gap-1.5 border-y border-[var(--border-subtle)] py-2.5">
        {allTypes.map(type => {
          const active = enabledTypes.includes(type);
          const count = events.filter(event => event.type === type).length;
          return <button key={type} type="button" onClick={() => toggleType(type)} aria-pressed={active} className={'inline-flex min-h-[30px] items-center gap-1.5 rounded-[8px] border px-2.5 py-1 font-mono text-[10px] tabular-nums transition-colors ' + (active ? 'border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)]' : 'border-transparent text-[var(--text-muted)] opacity-55 hover:opacity-80')}>
            <span className="h-2 w-2 rounded-[2px]" style={{ backgroundColor: meta[type].color }}/>{meta[type].label}<span className="opacity-60">{count}</span>
          </button>;
        })}
        <button type="button" onClick={() => setEnabledTypes(enabledTypes.length === allTypes.length ? [] : allTypes)} className="ml-auto min-h-[30px] rounded-[8px] px-2.5 py-1 font-mono text-[10px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]">{enabledTypes.length === allTypes.length ? 'Clear filters' : 'Show all'}</button>
      </div>

      <div className="overflow-x-auto rounded-[10px] border border-[var(--border-subtle)]">
        <div className="grid min-w-[560px] grid-cols-7 sm:min-w-0">
          {['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map((day, idx) => <div key={day} className={`border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-2 text-center font-mono text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)] ${idx > 0 ? 'border-l border-[var(--border-subtle)]' : ''}`}>{day}</div>)}
          {days.map((date, idx) => {
            const dateEvents = visibleEvents.filter(event => event.date === date);
            const inMonth = date.slice(0, 7) === visibleMonth.slice(0, 7);
            const selected = date === selectedDate;
            const types = Array.from(new Set(dateEvents.map(event => event.type)));
            const col = idx % 7;
            const row = Math.floor(idx / 7);
            return <button key={date} type="button" onClick={() => setSelectedDate(date)} aria-pressed={selected} className={`group relative min-h-[76px] p-1.5 text-left transition-colors sm:min-h-[92px] sm:p-2 ${col > 0 ? 'border-l border-[var(--border-subtle)]' : ''} ${row < 5 ? 'border-b border-[var(--border-subtle)]' : ''} ${selected ? 'bg-[var(--bg-elevated)] ring-1 ring-inset ring-[var(--border-strong)]' : inMonth ? 'hover:bg-[var(--bg-hover)]' : 'bg-[var(--bg-sunken)]/40 opacity-45'}`}>
              <div className="flex items-center justify-between gap-1">
                <span className={'inline-flex h-6 min-w-6 items-center justify-center rounded-[6px] font-mono text-[11px] tabular-nums ' + (date === today ? 'bg-[var(--text-primary)] text-[var(--bg-surface)] font-semibold' : selected ? 'font-bold text-[var(--text-primary)]' : 'text-[var(--text-secondary)]')}>{parseDate(date).getDate()}</span>
                {dateEvents.length > 0 && <span className="font-mono text-[9px] tabular-nums text-[var(--text-muted)]">{dateEvents.length}</span>}
              </div>
              <div className="mt-1.5 flex min-h-2 flex-wrap gap-1">
                {types.slice(0, 5).map(type => <span key={type} className="h-1.5 w-1.5 rounded-[2px] sm:h-2 sm:w-2" style={{ backgroundColor: meta[type].color }}/>)}
                {types.length > 5 && <span className="font-mono text-[8px] tabular-nums text-[var(--text-muted)]">+{types.length - 5}</span>}
              </div>
              <div className="mt-1 space-y-0.5">
                {dateEvents.slice(0, 2).map(event => <p key={event.id} className="truncate text-[9px] leading-4 text-[var(--text-secondary)]">{event.title}</p>)}
                {dateEvents.length > 2 && <p className="font-mono text-[8px] tabular-nums text-[var(--text-muted)]">+{dateEvents.length - 2} more</p>}
              </div>
            </button>;
          })}
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <div className="flex items-center gap-3 font-mono text-[10px] text-[var(--text-muted)]"><span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-[2px] bg-[var(--text-primary)]"/>Today</span><span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-elevated)]"/>Selected day</span></div>
        <span className="text-[10px] text-[var(--text-muted)]">Select a date to inspect its agenda</span>
      </div>
    </Surface>

    <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1.25fr)_minmax(280px,.75fr)]">
      <Surface className="min-w-0 space-y-3" padding="md">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div><p className="ui-section-label">Selected date</p><h3 className="mt-0.5 font-display text-lg font-normal">{formatDate(selectedDate, { weekday: 'long', month: 'long', day: 'numeric' })}</h3></div>
          <span className="surface-sunken rounded-[8px] border border-[var(--border-subtle)] px-2.5 py-1 font-mono text-[10px] tabular-nums text-[var(--text-muted)]">{selectedEvents.length} {selectedEvents.length === 1 ? 'item' : 'items'}</span>
        </div>
        {selectedEvents.length === 0 ? <EmptyState title="Nothing on this date" description="There are no visible dated records for this day. Try another date or enable more categories."/> : <div className="divide-y divide-[var(--border-subtle)]">
          {selectedEvents.map(event => {
            const item = meta[event.type];
            return <div key={event.id} className="flex items-center gap-2.5 py-2.5 first:pt-1">
              <span className="surface-sunken flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-[var(--border-subtle)]" style={{ color: item.color }}>{item.icon}</span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2"><p className={'truncate text-sm font-medium ' + (event.completed ? 'text-[var(--text-muted)] line-through' : 'text-[var(--text-primary)]')}>{event.title}</p>{event.completed && <span className="font-mono text-[9px] text-[var(--semantic-success)]">Completed</span>}</div>
                <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">{item.short} · {event.detail}</p>
              </div>
              {event.taskId && <button type="button" onClick={() => onUpdateTask(event.taskId!, { status: event.completed ? 'todo' : 'done' })} aria-label={event.completed ? 'Reopen task' : 'Complete task'} className="inline-flex min-h-[34px] min-w-[34px] shrink-0 items-center justify-center rounded-[8px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]">{event.completed ? <CheckCircle2 className="h-5 w-5"/> : <Circle className="h-5 w-5"/>}</button>}
            </div>;
          })}
        </div>}
      </Surface>

      <Surface className="min-w-0 space-y-3" padding="md">
        <button type="button" onClick={() => setShowUpcoming(value => !value)} className="flex w-full items-center justify-between text-left">
          <div><p className="ui-section-label">Looking ahead</p><h3 className="mt-0.5 font-display text-lg font-normal">Next 30 days</h3></div>
          <ChevronRight className={'h-4 w-4 text-[var(--text-muted)] transition-transform ' + (showUpcoming ? 'rotate-90' : '')}/>
        </button>
        {showUpcoming && (upcoming.length === 0 ? <EmptyState title="Clear horizon" description="No upcoming dated items in the selected categories."/> : <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
          {upcoming.map(event => <button key={event.id} type="button" onClick={() => { setSelectedDate(event.date); setVisibleMonth(monthStart(event.date)); }} className="flex w-full items-center gap-2.5 rounded-[8px] px-1 py-2 text-left transition-colors hover:bg-[var(--bg-hover)]">
            <span className="surface-sunken flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] border border-[var(--border-subtle)]" style={{ color: meta[event.type].color }}>{meta[event.type].icon}</span>
            <span className="min-w-0 flex-1"><span className="block truncate text-xs font-medium text-[var(--text-primary)]">{event.title}</span><span className="block text-[10px] text-[var(--text-muted)]">{meta[event.type].short}</span></span>
            <span className="shrink-0 text-right"><span className="block font-mono text-[10px] tabular-nums text-[var(--text-secondary)]">{formatDate(event.date)}</span><span className="block font-mono text-[9px] text-[var(--text-muted)]">{event.date < today ? 'Past' : event.date === today ? 'Today' : 'Upcoming'}</span></span>
          </button>)}
        </div>)}
        <div className="flex items-center gap-2 border-t border-[var(--border-subtle)] pt-2.5 text-[10px] text-[var(--text-muted)]"><CalendarCheck2 className="h-3.5 w-3.5 shrink-0"/>Items are drawn from records already saved in ORYN.</div>
      </Surface>
    </div>
  </div>;
};
