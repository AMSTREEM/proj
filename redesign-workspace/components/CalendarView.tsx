import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Dumbbell,
  FolderKanban,
  GraduationCap,
  HeartPulse,
  ListTodo,
  Users,
  Wallet,
} from 'lucide-react';
import {
  AgencyClient,
  FinanceEntry,
  HabitItem,
  ProjectOrGoal,
  TaskItem,
  VaultEntry,
} from '../types/os';
import { toLocalIsoDate } from '../utils/osLogic';
import { EntityTone } from '../utils/workspaceUiHelpers';
import {
  ActionButton,
  EmptyState,
  HeroMetricsRow,
  IconTile,
  StatusGlyph,
  ViewHeader,
} from './DesignSystem';

interface Props {
  tasks: TaskItem[];
  projects: ProjectOrGoal[];
  clients: AgencyClient[];
  finance: FinanceEntry[];
  habits: HabitItem[];
  entries: VaultEntry[];
  onUpdateTask: (id: string, patch: Partial<TaskItem>) => void;
}

type EventType =
  | 'task'
  | 'exam'
  | 'project'
  | 'client'
  | 'finance'
  | 'habit'
  | 'gym'
  | 'knowledge'
  | 'followup';
type CalendarEvent = {
  id: string;
  date: string;
  title: string;
  detail: string;
  type: EventType;
  completed?: boolean;
  taskId?: string;
};

const keyOf = (date: Date) =>
  [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
const parseDate = (iso: string) => new Date(iso + 'T12:00:00');
const shiftDate = (iso: string, amount: number) => {
  const d = parseDate(iso);
  d.setDate(d.getDate() + amount);
  return keyOf(d);
};
const monthStart = (iso: string) => {
  const d = parseDate(iso);
  d.setDate(1);
  return keyOf(d);
};
const monthEnd = (iso: string) => {
  const d = parseDate(iso);
  d.setMonth(d.getMonth() + 1, 0);
  return keyOf(d);
};
const formatDate = (
  iso: string,
  options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' },
) => parseDate(iso).toLocaleDateString(undefined, options);
const validDate = (value?: string | null) => Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value));

const meta: Record<
  EventType,
  { label: string; short: string; color: string; entity: EntityTone; icon: React.ReactNode }
> = {
  task: {
    label: 'Tasks',
    short: 'Task',
    color: 'var(--entity-accent)',
    entity: 'accent',
    icon: <ListTodo className="h-3.5 w-3.5" />,
  },
  exam: {
    label: 'Academics',
    short: 'Academic',
    color: 'var(--entity-student)',
    entity: 'student',
    icon: <GraduationCap className="h-3.5 w-3.5" />,
  },
  project: {
    label: 'Projects & goals',
    short: 'Project',
    color: 'var(--entity-life)',
    entity: 'life',
    icon: <FolderKanban className="h-3.5 w-3.5" />,
  },
  client: {
    label: 'Agency follow-ups',
    short: 'Client',
    color: 'var(--entity-agency)',
    entity: 'agency',
    icon: <Users className="h-3.5 w-3.5" />,
  },
  finance: {
    label: 'Finance',
    short: 'Finance',
    color: 'var(--entity-finance)',
    entity: 'finance',
    icon: <Wallet className="h-3.5 w-3.5" />,
  },
  habit: {
    label: 'Habits',
    short: 'Habit',
    color: 'var(--entity-life)',
    entity: 'life',
    icon: <HeartPulse className="h-3.5 w-3.5" />,
  },
  gym: {
    label: 'Gym',
    short: 'Gym',
    color: 'var(--entity-health)',
    entity: 'health',
    icon: <Dumbbell className="h-3.5 w-3.5" />,
  },
  knowledge: {
    label: 'Vault activity',
    short: 'Vault',
    color: 'var(--entity-vault)',
    entity: 'vault',
    icon: <BookOpen className="h-3.5 w-3.5" />,
  },
  followup: {
    label: 'Personal follow-ups',
    short: 'Follow-up',
    color: 'var(--entity-life)',
    entity: 'life',
    icon: <Clock3 className="h-3.5 w-3.5" />,
  },
};
const allTypes = Object.keys(meta) as EventType[];

export const CalendarView: React.FC<Props> = ({
  tasks,
  projects,
  clients,
  finance,
  habits,
  entries,
  onUpdateTask,
}) => {
  const today = toLocalIsoDate();
  const [visibleMonth, setVisibleMonth] = useState(monthStart(today));
  const [selectedDate, setSelectedDate] = useState(today);
  const [enabledTypes, setEnabledTypes] = useState<EventType[]>(allTypes);
  const [showUpcoming, setShowUpcoming] = useState(true);

  const events = useMemo<CalendarEvent[]>(() => {
    const result: CalendarEvent[] = [];
    const gymPlan = entries.find(
      (entry) =>
        entry.kind === 'health' &&
        entry.areaId === 'health_fitness' &&
        entry.topic === 'Gym Programme' &&
        entry.status !== 'archived',
    );
    if (gymPlan) {
      try {
        const parsed = JSON.parse(gymPlan.body);
        if (Array.isArray(parsed.days)) {
          const first = parseDate(visibleMonth);
          const last = parseDate(monthEnd(visibleMonth));
          for (let cursor = new Date(first); cursor <= last; cursor.setDate(cursor.getDate() + 1)) {
            const iso = keyOf(cursor);
            const day = parsed.days[(cursor.getDay() + 6) % 7];
            if (day) {
              result.push({
                id: 'gym-plan-' + iso,
                date: iso,
                title: day.rest ? 'Rest & recovery' : day.title || 'Training session',
                detail: day.focus || (day.rest ? 'Recovery day' : 'Planned workout'),
                type: 'gym',
              });
            }
          }
        }
      } catch {
        /* Ignore invalid legacy programme data. */
      }
    }
    tasks.forEach((task) => {
      if (validDate(task.dueDate)) {
        result.push({
          id: 'task-' + task.id,
          taskId: task.id,
          date: task.dueDate,
          title: task.title,
          detail:
            task.domain === 'student'
              ? 'Academic deadline'
              : task.domain === 'agency'
                ? 'Agency task'
                : 'Life task',
          type: task.isExam ? 'exam' : 'task',
          completed: task.status === 'done',
        });
      }
    });
    projects.forEach((project) => {
      if (validDate(project.dueDate)) {
        result.push({
          id: 'project-' + project.id,
          date: project.dueDate,
          title: project.title,
          detail:
            project.kind === 'milestone'
              ? 'Milestone'
              : project.kind === 'goal'
                ? 'Goal target'
                : 'Project due date',
          type: 'project',
          completed: project.status === 'completed',
        });
      }
    });
    clients.forEach((client) => {
      if (validDate(client.nextActionDate) && client.stage !== 'completed') {
        result.push({
          id: 'client-' + client.id,
          date: client.nextActionDate,
          title: client.nextAction || 'Client follow-up',
          detail: [client.company, client.name].filter(Boolean).join(' · '),
          type: 'client',
        });
      }
    });
    finance.forEach((entry) => {
      if (validDate(entry.date)) {
        result.push({
          id: 'finance-' + entry.id,
          date: entry.date,
          title: entry.title,
          detail: [entry.txType, entry.category].filter(Boolean).join(' · '),
          type: 'finance',
        });
      }
    });
    habits.forEach((habit) =>
      (habit.completedDates || []).forEach((date) => {
        if (validDate(date)) {
          result.push({
            id: 'habit-' + habit.id + '-' + date,
            date,
            title: habit.title,
            detail: 'Habit check-in recorded',
            type: 'habit',
            completed: true,
          });
        }
      }),
    );
    entries.forEach((entry) => {
      if (entry.kind === 'health' && entry.topic === 'Gym Session' && validDate(entry.createdDate)) {
        result.push({
          id: 'gym-' + entry.id,
          date: entry.createdDate,
          title: entry.title || 'Workout completed',
          detail: 'Completed training session',
          type: 'gym',
          completed: true,
        });
      }
      if (entry.kind === 'contact' && validDate(entry.contactFollowUpDate)) {
        result.push({
          id: 'followup-' + entry.id,
          date: entry.contactFollowUpDate!,
          title: 'Follow up: ' + entry.title,
          detail:
            [entry.contactRole, entry.contactOrganization].filter(Boolean).join(' · ') ||
            'Personal CRM contact',
          type: 'followup',
        });
      }
      if (entry.kind !== 'health' && entry.kind !== 'contact' && validDate(entry.createdDate)) {
        result.push({
          id: 'vault-' + entry.id,
          date: entry.createdDate,
          title: entry.title,
          detail:
            entry.kind.charAt(0).toUpperCase() + entry.kind.slice(1) + ' · Added to Vault',
          type: 'knowledge',
        });
      }
    });
    return result.sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
  }, [tasks, projects, clients, finance, habits, entries, visibleMonth]);

  const visibleEvents = events.filter((event) => enabledTypes.includes(event.type));
  const firstDay = parseDate(visibleMonth);
  const gridStart = shiftDate(visibleMonth, -((firstDay.getDay() + 6) % 7));
  const days = Array.from({ length: 42 }, (_, i) => shiftDate(gridStart, i));
  const selectedEvents = visibleEvents.filter((event) => event.date === selectedDate);
  const monthEvents = visibleEvents.filter(
    (event) => event.date >= visibleMonth && event.date <= monthEnd(visibleMonth),
  );
  const upcoming = visibleEvents
    .filter((event) => event.date >= today && event.date <= shiftDate(today, 30))
    .slice(0, 8);
  const openDeadlines = visibleEvents.filter(
    (e) => (e.type === 'task' || e.type === 'exam') && e.date >= today && !e.completed,
  ).length;

  const moveMonth = (amount: number) => {
    const d = parseDate(visibleMonth);
    d.setMonth(d.getMonth() + amount, 1);
    const next = keyOf(d);
    setVisibleMonth(next);
    setSelectedDate(next);
  };
  const toggleType = (type: EventType) =>
    setEnabledTypes((current) =>
      current.includes(type) ? current.filter((item) => item !== type) : [...current, type],
    );
  const jumpToToday = () => {
    setVisibleMonth(monthStart(today));
    setSelectedDate(today);
  };

  return (
    <div className="oryn-module oryn-module--calendar oryn-doc-wide space-y-8 pb-12">
      <ViewHeader
        entity="student"
        icon={<Calendar className="h-5 w-5" strokeWidth={1.6} />}
        title="Calendar"
        subtitle="Every dated commitment and record in one chronological view."
      />

      <HeroMetricsRow
        items={[
          { label: 'This month', value: monthEvents.length },
          { label: 'Open deadlines', value: openDeadlines },
          { label: 'Selected day', value: selectedEvents.length },
        ]}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-8 xl:col-span-9 min-w-0 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="min-w-[164px] text-[16px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
                {formatDate(visibleMonth, { month: 'long', year: 'numeric' })}
              </h2>
              <div className="flex items-center gap-1">
                <ActionButton
                  size="xs"
                  variant="secondary"
                  onClick={() => moveMonth(-1)}
                  aria-label="Previous month"
                  className="w-7 px-0"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </ActionButton>
                <ActionButton size="xs" variant="secondary" onClick={jumpToToday}>
                  Today
                </ActionButton>
                <ActionButton
                  size="xs"
                  variant="secondary"
                  onClick={() => moveMonth(1)}
                  aria-label="Next month"
                  className="w-7 px-0"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </ActionButton>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setEnabledTypes(enabledTypes.length === allTypes.length ? [] : allTypes)}
              className="h-6 rounded-md px-2 text-[11px] font-medium text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer whitespace-nowrap shrink-0"
            >
              {enabledTypes.length === allTypes.length ? 'Clear filters' : 'Show all'}
            </button>
          </div>

          <div className="flex flex-nowrap overflow-x-auto no-scrollbar sm:flex-wrap gap-1.5 border-y border-[var(--border-subtle)] py-2">
            {allTypes.map((type) => {
              const active = enabledTypes.includes(type);
              const count = events.filter((event) => event.type === type).length;
              return (
                <button
                  key={type}
                  type="button"
                  onClick={() => toggleType(type)}
                  aria-pressed={active}
                  className={`inline-flex h-6 shrink-0 items-center gap-1.5 rounded-md border px-2 text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'border-[var(--border-default)] bg-[var(--bg-active)]/60 text-[var(--text-primary)]'
                      : 'border-transparent text-[var(--text-muted)] opacity-55 hover:opacity-85'
                  }`}
                >
                  <span
                    className="h-2 w-2 rounded-[2px] shrink-0"
                    style={{ backgroundColor: meta[type].color }}
                  />
                  <span>{meta[type].label}</span>
                  <span className="font-mono tabular-nums text-[var(--text-muted)]">{count}</span>
                </button>
              );
            })}
          </div>

          <div className="overflow-x-auto rounded-[var(--radius-surface)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            <div className="grid min-w-[560px] grid-cols-7 sm:min-w-0">
              {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day, idx) => (
                <div
                  key={day}
                  className={`border-b border-[var(--border-subtle)] bg-[var(--bg-sunken)] py-2 text-center text-[11px] font-medium text-[var(--text-muted)] ${
                    idx > 0 ? 'border-l border-[var(--border-subtle)]' : ''
                  }`}
                >
                  {day}
                </div>
              ))}
              {days.map((date, idx) => {
                const dateEvents = visibleEvents.filter((event) => event.date === date);
                const inMonth = date.slice(0, 7) === visibleMonth.slice(0, 7);
                const selected = date === selectedDate;
                const isToday = date === today;
                const types = Array.from(new Set(dateEvents.map((event) => event.type)));
                const col = idx % 7;
                const row = Math.floor(idx / 7);
                return (
                  <button
                    key={date}
                    type="button"
                    onClick={() => setSelectedDate(date)}
                    aria-pressed={selected}
                    className={`group relative min-h-[82px] p-1.5 text-left align-top transition-colors cursor-pointer sm:min-h-[96px] xl:min-h-[106px] sm:p-2 ${
                      col > 0 ? 'border-l border-[var(--border-subtle)]' : ''
                    } ${row < 5 ? 'border-b border-[var(--border-subtle)]' : ''} ${
                      selected
                        ? 'bg-[var(--bg-active)]'
                        : inMonth
                          ? 'hover:bg-[var(--bg-hover)]/50'
                          : 'bg-[var(--bg-sunken)]/40 opacity-45'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={`inline-flex h-5 min-w-5 px-1 items-center justify-center rounded font-mono text-[11px] tabular-nums ${
                          isToday
                            ? 'bg-[var(--accent-primary)] text-[var(--text-on-accent)] font-semibold'
                            : selected
                              ? 'font-semibold text-[var(--text-primary)]'
                              : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        {parseDate(date).getDate()}
                      </span>
                      {dateEvents.length > 0 && (
                        <span className="font-mono text-[11px] tabular-nums text-[var(--text-faint)]">
                          {dateEvents.length}
                        </span>
                      )}
                    </div>
                    {types.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {types.slice(0, 5).map((type) => (
                          <span
                            key={type}
                            className="h-1.5 w-2.5 rounded-[1px]"
                            style={{ backgroundColor: meta[type].color }}
                          />
                        ))}
                      </div>
                    )}
                    <div className="mt-1 space-y-0.5">
                      {dateEvents.slice(0, 3).map((event) => (
                        <p
                          key={event.id}
                          className={`truncate text-[11px] leading-4 ${
                            event.completed
                              ? 'line-through text-[var(--text-faint)]'
                              : 'text-[var(--text-secondary)]'
                          }`}
                        >
                          {event.title}
                        </p>
                      ))}
                      {dateEvents.length > 3 && (
                        <p className="font-mono text-[10px] tabular-nums text-[var(--text-faint)]">
                          +{dateEvents.length - 3} more
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        <aside className="lg:col-span-4 xl:col-span-3 lg:sticky lg:top-6 min-w-0 space-y-6 rounded-[var(--radius-surface)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <section className="min-w-0 space-y-3">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                {formatDate(selectedDate, { weekday: 'short', month: 'short', day: 'numeric' })}
              </h2>
              <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                {selectedEvents.length} items
              </span>
            </div>
            {selectedEvents.length === 0 ? (
              <EmptyState
                artwork="calendar"
                title="Nothing on this date"
                description="No visible dated records for this day."
              />
            ) : (
              <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)] max-h-[340px] overflow-y-auto">
                {selectedEvents.map((event) => {
                  const item = meta[event.type];
                  return (
                    <div key={event.id} className="flex items-center gap-2.5 py-2.5">
                      <IconTile entity={item.entity} icon={item.icon} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p
                          className={`truncate text-[13px] font-medium ${
                            event.completed
                              ? 'text-[var(--text-muted)] line-through'
                              : 'text-[var(--text-primary)]'
                          }`}
                        >
                          {event.title}
                        </p>
                        <p className="mt-0.5 truncate text-[11px] text-[var(--text-muted)]">
                          {item.short} · {event.detail}
                        </p>
                      </div>
                      {event.taskId && (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateTask(event.taskId!, {
                              status: event.completed ? 'todo' : 'done',
                            })
                          }
                          aria-label={event.completed ? 'Reopen task' : 'Complete task'}
                          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md hover:bg-[var(--bg-hover)] cursor-pointer"
                        >
                          <StatusGlyph status={event.completed ? 'done' : 'todo'} />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="min-w-0 space-y-3 border-t border-[var(--border-subtle)] pt-4">
            <button
              type="button"
              onClick={() => setShowUpcoming((value) => !value)}
              aria-expanded={showUpcoming}
              className="flex w-full items-center justify-between text-left cursor-pointer"
            >
              <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">Next 30 days</h2>
              <ChevronRight
                className={`h-4 w-4 text-[var(--text-muted)] transition-transform ${
                  showUpcoming ? 'rotate-90' : ''
                }`}
              />
            </button>
            {showUpcoming &&
              (upcoming.length === 0 ? (
                <p className="text-[12px] text-[var(--text-muted)]">
                  No upcoming dated items in the selected categories.
                </p>
              ) : (
                <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
                  {upcoming.map((event) => {
                    const item = meta[event.type];
                    return (
                      <button
                        key={event.id}
                        type="button"
                        onClick={() => {
                          setSelectedDate(event.date);
                          setVisibleMonth(monthStart(event.date));
                        }}
                        className="flex w-full items-center gap-2.5 px-1.5 -mx-1.5 py-2 rounded-md text-left transition-colors hover:bg-[var(--bg-hover)]/50 cursor-pointer"
                      >
                        <IconTile entity={item.entity} icon={item.icon} size="xs" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[12px] font-medium text-[var(--text-primary)]">
                            {event.title}
                          </span>
                          <span className="block text-[11px] text-[var(--text-muted)]">
                            {item.short}
                          </span>
                        </span>
                        <span className="shrink-0 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                          {formatDate(event.date)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ))}
          </section>
        </aside>
      </div>
    </div>
  );
};
