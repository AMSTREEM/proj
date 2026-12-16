import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  Plus,
  Save,
  Settings2,
  X,
} from 'lucide-react';
import { HabitItem, ProjectOrGoal, TaskItem, VaultEntry } from '../types/os';
import { makeSafeId, toLocalIsoDate } from '../utils/osLogic';
import { SegmentedControl } from './MotionPrimitives';
import { GymVolumeBalanceDiagram } from './VisualCharts';
import {
  ActionButton,
  EmptyState,
  HeroMetricsRow,
  Toggle,
  ViewHeader,
} from './DesignSystem';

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
const labelDate = (
  iso: string,
  options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' },
) => parseDate(iso).toLocaleDateString(undefined, options);
const monthKey = (iso: string) => iso.slice(0, 7);
const monthLabel = (iso: string) =>
  parseDate(iso.slice(0, 7) + '-01').toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  });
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

export const HealthFitnessView: React.FC<Props> = ({
  projects,
  entries,
  onAddHealthEntry,
  onUpdateHealthEntry,
  onNavigate,
}) => {
  const today = toLocalIsoDate();
  const todayDayIndex = (parseDate(today).getDay() + 6) % 7;
  const [view, setView] = useState<'programme' | 'progress'>('programme');
  const [selectedDayIndex, setSelectedDayIndex] = useState<number>(todayDayIndex);
  const [monthOffset, setMonthOffset] = useState(0);
  const [editingPlan, setEditingPlan] = useState(false);
  const [draftPlan, setDraftPlan] = useState<GymPlan>(DEFAULT_PLAN);
  const [sessionTitle, setSessionTitle] = useState('');
  const [sessionNotes, setSessionNotes] = useState('');
  const [sessionSavedFlash, setSessionSavedFlash] = useState(false);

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
  const activeGoals = projects.filter((p) => p.areaId === AREA_ID && p.status !== 'completed');
  const monthDate = new Date(
    parseDate(today).getFullYear(),
    parseDate(today).getMonth() + monthOffset,
    1,
    12,
  );
  const currentMonth =
    monthDate.getFullYear() + '-' + String(monthDate.getMonth() + 1).padStart(2, '0');
  const monthSessions = sessions.filter((s) => monthKey(s.createdDate) === currentMonth);
  const previousMonthDate = new Date(monthDate.getFullYear(), monthDate.getMonth() - 1, 1, 12);
  const previousMonth =
    previousMonthDate.getFullYear() +
    '-' +
    String(previousMonthDate.getMonth() + 1).padStart(2, '0');
  const previousSessions = sessions.filter((s) => monthKey(s.createdDate) === previousMonth);
  const activeDays = new Set(monthSessions.map((s) => s.createdDate)).size;
  const previousActiveDays = new Set(previousSessions.map((s) => s.createdDate)).size;
  const monthPlanned =
    (plan.days.filter((d) => !d.rest).length *
      new Date(monthDate.getFullYear(), monthDate.getMonth() + 1, 0).getDate()) /
    7;
  const completion = monthPlanned > 0 ? Math.min(100, Math.round((activeDays / monthPlanned) * 100)) : 0;
  const recentMonths = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(monthDate.getFullYear(), monthDate.getMonth() - 5 + i, 1, 12);
    const key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
    const records = sessions.filter((s) => monthKey(s.createdDate) === key);
    return {
      key,
      label: d.toLocaleDateString(undefined, { month: 'short' }),
      count: records.length,
    };
  });
  const maxMonthly = Math.max(1, ...recentMonths.map((m) => m.count));
  const sessionDelta = monthSessions.length - previousSessions.length;
  const selectedDay = plan.days[selectedDayIndex] ?? plan.days[0];
  const trainingDaysCount = plan.days.filter((d) => !d.rest).length;
  const restDaysCount = 7 - trainingDaysCount;

  const [quickExercise, setQuickExercise] = useState('');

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

  const savePlan = () => {
    const next = { ...draftPlan, updatedAt: today };
    persistPlan(next);
    setEditingPlan(false);
  };

  const handleQuickAddExercise = (e: React.FormEvent) => {
    e.preventDefault();
    const label = quickExercise.trim();
    if (!label) return;
    const next: GymPlan = {
      updatedAt: today,
      days: plan.days.map((d, i) =>
        i === selectedDayIndex
          ? {
              ...d,
              rest: false,
              title: d.rest && (d.title === 'Rest & recover' || d.title === 'Rest day') ? 'Workout' : d.title,
              focus: d.rest && d.focus === 'Recovery' ? 'Strength' : d.focus,
              exercises: [...d.exercises, label],
            }
          : d,
      ),
    };
    persistPlan(next);
    setQuickExercise('');
  };

  const handleQuickRemoveExercise = (exerciseIndex: number) => {
    const next: GymPlan = {
      updatedAt: today,
      days: plan.days.map((d, i) =>
        i === selectedDayIndex
          ? { ...d, exercises: d.exercises.filter((_, idx) => idx !== exerciseIndex) }
          : d,
      ),
    };
    persistPlan(next);
  };

  const handleLogSession = (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedTitle =
      sessionTitle.trim() ||
      (selectedDay.rest ? 'Active recovery session' : `${selectedDay.title} session`);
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
    setSessionSavedFlash(true);
    window.setTimeout(() => setSessionSavedFlash(false), 1800);
  };

  const startEditing = () => {
    setDraftPlan({
      days: plan.days.map((d) => ({ ...d, exercises: [...d.exercises] })),
      updatedAt: plan.updatedAt,
    });
    setEditingPlan(true);
  };

  const updateDay = (index: number, patch: Partial<GymDay>) =>
    setDraftPlan((prev) => ({
      ...prev,
      days: prev.days.map((d, i) =>
        i === index ? { ...d, ...patch, rest: patch.rest ?? d.rest } : d,
      ),
    }));

  return (
    <div className="oryn-module oryn-module--gym oryn-doc-wide space-y-6 pb-12">
      <ViewHeader
        entity="health"
        icon={<Dumbbell className="h-5 w-5" strokeWidth={1.6} />}
        title="Gym"
        subtitle="Your weekly split, training sessions, and recorded session volume across months."
        rightSlot={
          <>
            <ActionButton size="sm" variant="secondary" onClick={() => onNavigate('habits')}>
              Training habits <ArrowRight className="h-3.5 w-3.5" />
            </ActionButton>
            <ActionButton size="sm" variant="primary" onClick={startEditing}>
              <Settings2 className="h-3.5 w-3.5" /> Edit split
            </ActionButton>
          </>
        }
      />

      <HeroMetricsRow
        items={[
          { label: 'Sessions logged', value: sessions.length },
          { label: 'This month', value: monthSessions.length },
          { label: 'Active days', value: activeDays },
          { label: 'Active goals', value: activeGoals.length },
        ]}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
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
        <span className="text-[11px] uppercase tracking-[0.12em] text-[var(--text-muted)] font-mono tabular-nums">
          {trainingDaysCount} training · {restDaysCount} recovery
        </span>
      </div>

      {view === 'programme' && (
        <div className="space-y-6">
          <GymVolumeBalanceDiagram
            planDays={plan.days}
            sessions={sessions}
            selectedDayIndex={selectedDayIndex}
            onSelectDay={setSelectedDayIndex}
          />
          <section className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-[var(--border-subtle)]">
              <div>
                <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
                  Weekly training split
                </h2>
                <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                  Select a day to inspect exercises, add movements inline, or log a completed session.
                </p>
              </div>
              <ActionButton size="xs" variant="secondary" onClick={startEditing}>
                <Settings2 className="h-3.5 w-3.5" /> Edit programme
              </ActionButton>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7">
              {plan.days.map((day, i) => {
                const isToday = i === todayDayIndex;
                const isSelected = i === selectedDayIndex;
                const borderClasses = [
                  i < 6 ? 'border-b lg:border-b-0' : '',
                  i % 2 === 0 && i < 6 ? 'sm:border-r' : '',
                  i < 6 ? 'lg:border-r' : '',
                  i === 6 ? 'sm:col-span-2 lg:col-span-1' : '',
                ]
                  .filter(Boolean)
                  .join(' ');

                return (
                  <button
                    key={day.day}
                    type="button"
                    onClick={() => setSelectedDayIndex(i)}
                    aria-pressed={isSelected}
                    className={`flex flex-col justify-between text-left p-3.5 transition-colors cursor-pointer min-h-[168px] border-[var(--border-subtle)] ${borderClasses} ${
                      isSelected
                        ? 'bg-[var(--bg-active)]/75 shadow-[inset_0_2px_0_0_var(--accent-primary)]'
                        : isToday
                          ? 'bg-[var(--bg-hover)]/45 hover:bg-[var(--bg-hover)]'
                          : 'bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)]/60'
                    }`}
                  >
                    <div className="space-y-1.5 w-full min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`font-mono text-[10px] font-semibold uppercase tracking-[0.12em] ${
                            isSelected ? 'text-[var(--accent-primary)]' : 'text-[var(--text-muted)]'
                          }`}
                        >
                          {SHORT_DAY_NAMES[i]}
                        </span>
                        {isToday ? (
                          <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--accent-primary)]">
                            Today
                          </span>
                        ) : (
                          <span className="font-mono text-[10px] tabular-nums text-[var(--text-faint)]">
                            {day.rest ? 'Rest' : `${day.exercises.length} ex`}
                          </span>
                        )}
                      </div>
                      <h3 className="text-[13px] font-semibold text-[var(--text-primary)] leading-snug line-clamp-2">
                        {day.rest ? 'Rest & recovery' : day.title}
                      </h3>
                      <p className="text-[11px] text-[var(--text-muted)] truncate">{day.focus}</p>
                    </div>

                    <div className="mt-3 pt-2.5 border-t border-[var(--border-subtle)] w-full min-w-0">
                      {day.exercises.length > 0 ? (
                        <ul className="space-y-1">
                          {day.exercises.slice(0, 3).map((ex, j) => (
                            <li
                              key={j}
                              className="truncate text-[11px] text-[var(--text-secondary)]"
                            >
                              {ex}
                            </li>
                          ))}
                          {day.exercises.length > 3 && (
                            <li className="font-mono text-[10px] tabular-nums text-[var(--text-faint)]">
                              +{day.exercises.length - 3} more
                            </li>
                          )}
                        </ul>
                      ) : (
                        <p className="text-[11px] text-[var(--text-faint)]">
                          {day.rest ? 'Mobility & recovery' : 'No exercises listed'}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="grid grid-cols-1 lg:grid-cols-12 border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y lg:divide-y-0 lg:divide-x divide-[var(--border-subtle)]">
            <div className="lg:col-span-7 p-4 sm:p-5 space-y-4 min-w-0">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                    {DAY_NAMES[selectedDayIndex]}
                    {selectedDayIndex === todayDayIndex ? ' · Today' : ''}
                  </p>
                  <h3 className="mt-0.5 text-[16px] font-semibold text-[var(--text-primary)]">
                    {selectedDay.rest ? 'Rest & recovery' : selectedDay.title}
                  </h3>
                  <p className="text-[12px] text-[var(--text-secondary)] mt-0.5">
                    Focus: {selectedDay.focus}
                  </p>
                </div>
                <ActionButton size="xs" variant="secondary" onClick={startEditing}>
                  <Settings2 className="h-3.5 w-3.5" /> Edit day
                </ActionButton>
              </div>

              {selectedDay.exercises.length === 0 ? (
                <div className="border border-[var(--border-subtle)] bg-[var(--bg-sunken)]/40 px-4 py-3.5">
                  <p className="text-[12px] text-[var(--text-secondary)]">
                    {selectedDay.rest
                      ? 'Scheduled recovery day. Keep mobility, hydration, and light steps steady.'
                      : 'No exercises recorded for this training day yet. Add one inline below.'}
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-[var(--border-subtle)] border-t border-b border-[var(--border-subtle)]">
                  {selectedDay.exercises.map((ex, idx) => (
                    <li
                      key={idx}
                      className="grid grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-2 py-2.5 text-[13px] group"
                    >
                      <span className="font-mono text-[11px] tabular-nums text-[var(--text-faint)]">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className="text-[var(--text-primary)] font-medium truncate">{ex}</span>
                      <button
                        type="button"
                        onClick={() => handleQuickRemoveExercise(idx)}
                        aria-label={`Remove ${ex}`}
                        className="p-1 text-[var(--text-faint)] hover:text-[var(--semantic-danger)] sm:opacity-0 sm:group-hover:opacity-100 transition-opacity cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              <form onSubmit={handleQuickAddExercise} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                <input
                  type="text"
                  aria-label="Quick add exercise"
                  value={quickExercise}
                  onChange={(e) => setQuickExercise(e.target.value)}
                  placeholder={`Add exercise to ${SHORT_DAY_NAMES[selectedDayIndex]} (e.g. Incline DB Press — 3 × 8)`}
                  className="ui-input h-8 w-full px-2.5 text-[12px]"
                />
                <ActionButton type="submit" size="xs" variant="secondary">
                  <Plus className="h-3.5 w-3.5" /> Add
                </ActionButton>
              </form>

              {activeGoals.length > 0 && (
                <div className="pt-2 space-y-2 border-t border-[var(--border-subtle)]">
                  <div className="flex items-center justify-between">
                    <h4 className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)]">
                      Active health goals
                    </h4>
                    <button
                      type="button"
                      onClick={() => onNavigate('projects')}
                      className="text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      Open goals
                    </button>
                  </div>
                  <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
                    {activeGoals.slice(0, 3).map((goal) => (
                      <div key={goal.id} className="flex items-center justify-between py-2 text-[12px]">
                        <span className="text-[var(--text-primary)] truncate">{goal.title}</span>
                        <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)] shrink-0 ml-2">
                          Due {goal.dueDate}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="lg:col-span-5 p-4 sm:p-5 space-y-5 min-w-0">
              <form onSubmit={handleLogSession} className="space-y-3">
                <div>
                  <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
                    Log training session
                  </h3>
                  <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                    Saves a timestamped Gym Session record for {labelDate(today)}.
                  </p>
                </div>
                <input
                  type="text"
                  aria-label="Session title"
                  value={sessionTitle}
                  onChange={(e) => setSessionTitle(e.target.value)}
                  placeholder={
                    selectedDay.rest ? 'Active recovery / mobility' : `${selectedDay.title} session`
                  }
                  className="ui-input h-8 w-full px-2.5 text-[13px]"
                />
                <textarea
                  rows={2}
                  aria-label="Session notes"
                  value={sessionNotes}
                  onChange={(e) => setSessionNotes(e.target.value)}
                  placeholder="Top sets, PRs, RPE, or energy notes..."
                  className="ui-input w-full px-2.5 py-1.5 text-[12px]"
                />
                <div className="flex items-center justify-between gap-2">
                  <ActionButton type="submit" variant="primary" size="sm">
                    {sessionSavedFlash ? (
                      <>
                        <Check className="h-3.5 w-3.5" /> Logged today
                      </>
                    ) : (
                      <>
                        <Plus className="h-3.5 w-3.5" /> Log session
                      </>
                    )}
                  </ActionButton>
                  <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                    {sessions.length} total logged
                  </span>
                </div>
              </form>

              <div className="border-t border-[var(--border-subtle)] pt-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)]">
                    Recent sessions
                  </h4>
                  <button
                    type="button"
                    onClick={() => onNavigate('vault')}
                    className="text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    View in Vault
                  </button>
                </div>
                {sessions.length === 0 ? (
                  <p className="text-[12px] text-[var(--text-muted)] py-2">
                    No gym sessions recorded yet. Log your first workout above.
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
                    {sessions.slice(0, 4).map((s) => (
                      <div key={s.id} className="flex items-start justify-between gap-2.5 py-2">
                        <div className="min-w-0">
                          <p className="truncate text-[12px] font-medium text-[var(--text-primary)]">
                            {s.title}
                          </p>
                          {s.body && (
                            <p className="mt-0.5 line-clamp-1 text-[11px] text-[var(--text-muted)]">
                              {s.body}
                            </p>
                          )}
                        </div>
                        <span className="shrink-0 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                          {labelDate(s.createdDate)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>
        </div>
      )}

      {view === 'progress' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                Monthly performance
              </h2>
              <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
                Recorded sessions only. No estimated strength scores or inferred history.
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <ActionButton
                size="xs"
                variant="secondary"
                onClick={() => setMonthOffset((v) => v - 1)}
              >
                <ChevronLeft className="h-3.5 w-3.5" /> Previous
              </ActionButton>
              <span className="min-w-32 text-center text-[12px] font-medium text-[var(--text-primary)]">
                {monthLabel(currentMonth + '-01')}
              </span>
              <ActionButton
                size="xs"
                variant="secondary"
                onClick={() => setMonthOffset((v) => v + 1)}
                disabled={monthOffset >= 0}
              >
                Next <ChevronRight className="h-3.5 w-3.5" />
              </ActionButton>
            </div>
          </div>

          <HeroMetricsRow
            items={[
              { label: 'Sessions', value: monthSessions.length, subtext: 'Logged this month' },
              { label: 'Training days', value: activeDays, subtext: 'Distinct dates trained' },
              {
                label: 'vs previous month',
                value: `${sessionDelta > 0 ? '+' : ''}${sessionDelta}`,
                deltaTone: sessionDelta > 0 ? 'positive' : sessionDelta < 0 ? 'negative' : 'neutral',
                subtext: `${previousSessions.length} previously`,
              },
              {
                label: 'Days active',
                value: `${completion}%`,
                subtext: 'Of estimated planned days',
              },
            ]}
          />

          <section className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-3">
            <div>
              <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
                Six-month training rhythm
              </h3>
              <p className="text-[11px] text-[var(--text-muted)]">Recorded sessions by month</p>
            </div>
            <div className="overflow-x-auto">
              <div className="grid h-44 min-w-[300px] grid-cols-6 items-end gap-3 border-b border-[var(--border-subtle)] pb-2 sm:min-w-0">
                {recentMonths.map((m) => (
                  <div key={m.key} className="flex h-full flex-col items-center justify-end gap-1.5">
                    <span className="font-mono text-[11px] tabular-nums text-[var(--text-secondary)]">
                      {m.count}
                    </span>
                    <div className="flex h-28 w-full items-end overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-sunken)]">
                      <div
                        className="w-full bg-[var(--entity-health)] transition-all duration-300"
                        style={{
                          height: `${m.count ? Math.max(6, (m.count / maxMonthly) * 100) : 2}%`,
                          opacity: m.count ? 0.85 : 0.25,
                        }}
                      />
                    </div>
                    <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
                      {m.label}
                    </span>
                  </div>
                ))}
              </div>
            </div>
            <p className="text-[11px] text-[var(--text-faint)]">
              Counts are based only on saved Gym Session records. A month with no records is shown as zero.
            </p>
          </section>

          <div className="grid grid-cols-1 md:grid-cols-2 border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y md:divide-y-0 md:divide-x divide-[var(--border-subtle)]">
            <section className="p-4 sm:p-5 space-y-3">
              <div>
                <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
                  This month compared
                </h3>
                <p className="text-[11px] text-[var(--text-muted)]">
                  {monthLabel(currentMonth + '-01')} vs {monthLabel(previousMonth + '-01')}
                </p>
              </div>
              <div className="space-y-3 pt-1">
                {[
                  {
                    label: 'Sessions logged',
                    now: monthSessions.length,
                    before: previousSessions.length,
                  },
                  {
                    label: 'Unique training days',
                    now: activeDays,
                    before: previousActiveDays,
                  },
                ].map((row) => (
                  <div key={row.label}>
                    <div className="mb-1 flex justify-between text-[12px]">
                      <span className="text-[var(--text-secondary)]">{row.label}</span>
                      <span className="font-mono tabular-nums text-[var(--text-primary)]">
                        {row.now} <span className="text-[var(--text-muted)]">/ {row.before}</span>
                      </span>
                    </div>
                    <div className="flex h-1.5 overflow-hidden bg-[var(--bg-sunken)]">
                      <div
                        className="bg-[var(--entity-health)] transition-all"
                        style={{
                          width: `${Math.min(100, (row.now / Math.max(1, row.now, row.before)) * 100)}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="p-4 sm:p-5 space-y-3">
              <div>
                <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
                  Recent sessions
                </h3>
                <p className="text-[11px] text-[var(--text-muted)]">Latest training records</p>
              </div>
              {sessions.length === 0 ? (
                <EmptyState
                  artwork="health"
                  title="No training history yet"
                  description="Log your first gym session and your monthly overview will start building from real records."
                />
              ) : (
                <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
                  {sessions.slice(0, 6).map((s) => (
                    <div key={s.id} className="flex items-start justify-between gap-2.5 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-medium text-[var(--text-primary)]">
                          {s.title}
                        </p>
                        {s.body && (
                          <p className="mt-0.5 line-clamp-2 text-[12px] text-[var(--text-muted)]">
                            {s.body}
                          </p>
                        )}
                      </div>
                      <span className="shrink-0 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                        {labelDate(s.createdDate)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {editingPlan && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--bg-backdrop)] p-3"
          role="dialog"
          aria-modal="true"
          aria-labelledby="gym-plan-title"
        >
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-xl border border-[var(--border-strong)] bg-[var(--bg-floating)] p-4 sm:p-6">
            <div className="mb-4 flex items-start justify-between gap-3 pb-3 border-b border-[var(--border-subtle)]">
              <div>
                <h3
                  id="gym-plan-title"
                  className="text-[18px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]"
                >
                  Build your seven-day split
                </h3>
                <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
                  Workout days and rest days are both part of your schedule.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingPlan(false)}
                aria-label="Close programme editor"
                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="divide-y divide-[var(--border-subtle)]">
              {draftPlan.days.map((day, i) => (
                <section
                  key={i}
                  className="grid gap-3 py-3.5 sm:grid-cols-[120px_1fr_1fr]"
                >
                  <div className="space-y-2">
                    <p className="text-[13px] font-semibold text-[var(--text-primary)]">
                      {DAY_NAMES[i]}
                    </p>
                    <div className="flex items-center gap-2">
                      <Toggle
                        checked={day.rest}
                        ariaLabel={`${DAY_NAMES[i]} rest day`}
                        onChange={(checked) =>
                          updateDay(i, {
                            rest: checked,
                            title: checked
                              ? 'Rest & recover'
                              : day.title === 'Rest & recover' || day.title === 'Rest day'
                                ? 'Workout'
                                : day.title,
                            focus: checked
                              ? 'Recovery'
                              : day.focus === 'Recovery'
                                ? 'Strength'
                                : day.focus,
                          })
                        }
                      />
                      <span className="text-[12px] text-[var(--text-muted)]">Rest</span>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <label className="block text-[11px] font-medium text-[var(--text-muted)]">
                      Session name
                      <input
                        disabled={day.rest}
                        value={day.title}
                        onChange={(e) => updateDay(i, { title: e.target.value })}
                        placeholder="e.g. Upper body"
                        className="ui-input mt-1 h-8 w-full px-2.5 text-[12px] disabled:opacity-40"
                      />
                    </label>
                    <label className="block text-[11px] font-medium text-[var(--text-muted)]">
                      Focus
                      <input
                        value={day.focus}
                        onChange={(e) => updateDay(i, { focus: e.target.value })}
                        placeholder="Strength, hypertrophy, recovery..."
                        className="ui-input mt-1 h-8 w-full px-2.5 text-[12px]"
                      />
                    </label>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[var(--text-muted)]">
                      Exercises (one per line)
                      <textarea
                        disabled={day.rest}
                        rows={3}
                        value={day.exercises.join('\n')}
                        onChange={(e) =>
                          updateDay(i, {
                            exercises: e.target.value
                              .split('\n')
                              .map((x) => x.trim())
                              .filter(Boolean),
                          })
                        }
                        placeholder={'Bench press — 4 × 5\nRow — 3 × 8'}
                        className="ui-input mt-1 w-full px-2.5 py-1.5 text-[12px] disabled:opacity-40"
                      />
                    </label>
                  </div>
                </section>
              ))}
            </div>
            <div className="mt-4 pt-3 border-t border-[var(--border-subtle)] flex justify-end gap-2">
              <ActionButton size="sm" variant="secondary" onClick={() => setEditingPlan(false)}>
                Cancel
              </ActionButton>
              <ActionButton size="sm" variant="primary" onClick={savePlan}>
                <Save className="h-3.5 w-3.5" /> Save weekly split
              </ActionButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
