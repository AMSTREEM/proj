import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  Save,
  Settings2,
  X,
} from 'lucide-react';
import { HabitItem, ProjectOrGoal, TaskItem, VaultEntry } from '../types/os';
import { makeSafeId, toLocalIsoDate } from '../utils/osLogic';
import { SegmentedControl } from './MotionPrimitives';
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
  const [view, setView] = useState<'programme' | 'progress'>('programme');
  const [monthOffset, setMonthOffset] = useState(0);
  const [editingPlan, setEditingPlan] = useState(false);
  const [draftPlan, setDraftPlan] = useState<GymPlan>(DEFAULT_PLAN);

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

  const savePlan = () => {
    const next = { ...draftPlan, updatedAt: today };
    const payload: VaultEntry = {
      id: planEntry?.id || makeSafeId('gym-plan'),
      kind: 'health',
      title: 'Weekly gym split',
      body: JSON.stringify(next),
      topic: PLAN_TOPIC,
      areaId: AREA_ID,
      favorite: true,
      status: 'active',
      createdDate: planEntry?.createdDate || today,
    };
    if (planEntry) onUpdateHealthEntry(planEntry.id, payload);
    else onAddHealthEntry(payload);
    setEditingPlan(false);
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
    <div className="oryn-module oryn-module--gym oryn-doc space-y-8 pb-12">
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

      <div>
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

      {view === 'programme' && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                Your weekly split
              </h2>
              <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
                Set a focus for every day, including rest days, and list planned exercises.
              </p>
            </div>
            <ActionButton size="xs" variant="secondary" onClick={startEditing}>
              <Settings2 className="h-3.5 w-3.5" /> Edit programme
            </ActionButton>
          </div>

          <div className="border-t border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)]">
            {plan.days.map((day, i) => (
              <article key={day.day} className="py-3.5 space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-2">
                      <span className="text-[12px] font-medium text-[var(--text-muted)] w-24 shrink-0">
                        {DAY_NAMES[i]}
                      </span>
                      <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
                        {day.rest ? 'Rest & recovery' : day.title}
                      </h3>
                    </div>
                    <p className="mt-0.5 sm:pl-[104px] text-[12px] text-[var(--text-secondary)]">
                      {day.focus}
                    </p>
                  </div>
                  {day.rest ? (
                    <span className="shrink-0 text-[11px] text-[var(--text-faint)]">Rest</span>
                  ) : (
                    <span className="shrink-0 text-[11px] text-[var(--text-muted)]">
                      <span className="font-mono tabular-nums text-[var(--text-secondary)]">
                        {day.exercises.length}
                      </span>{' '}
                      {day.exercises.length === 1 ? 'exercise' : 'exercises'}
                    </span>
                  )}
                </div>
                {day.exercises.length > 0 ? (
                  <ul className="sm:pl-[104px] space-y-1 pt-1">
                    {day.exercises.map((ex, j) => (
                      <li
                        key={j}
                        className="flex gap-2.5 text-[12px] text-[var(--text-secondary)]"
                      >
                        <span className="font-mono text-[11px] tabular-nums text-[var(--text-faint)]">
                          {String(j + 1).padStart(2, '0')}
                        </span>
                        <span>{ex}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="sm:pl-[104px] text-[12px] text-[var(--text-faint)]">
                    {day.rest ? 'Mobility, easy movement and recovery.' : 'No exercise list recorded.'}
                  </p>
                )}
              </article>
            ))}
          </div>
        </section>
      )}

      {view === 'progress' && (
        <div className="space-y-8">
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

          <section className="space-y-3">
            <div>
              <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
                Six-month training rhythm
              </h3>
              <p className="text-[12px] text-[var(--text-muted)]">Recorded sessions by month</p>
            </div>
            <div className="overflow-x-auto">
              <div className="grid h-44 min-w-[300px] grid-cols-6 items-end gap-3 border-b border-[var(--border-subtle)] pb-2 sm:min-w-0">
                {recentMonths.map((m) => (
                  <div key={m.key} className="flex h-full flex-col items-center justify-end gap-1.5">
                    <span className="font-mono text-[11px] tabular-nums text-[var(--text-secondary)]">
                      {m.count}
                    </span>
                    <div className="flex h-28 w-full items-end overflow-hidden rounded-md border border-[var(--border-subtle)] bg-[var(--bg-sunken)]">
                      <div
                        className="w-full bg-[var(--entity-health)] transition-all duration-300"
                        style={{
                          height: `${m.count ? Math.max(6, (m.count / maxMonthly) * 100) : 2}%`,
                          opacity: m.count ? 0.85 : 0.25,
                        }}
                      />
                    </div>
                    <span className="text-[11px] text-[var(--text-muted)]">{m.label}</span>
                  </div>
                ))}
              </div>
            </div>
            <p className="text-[11px] text-[var(--text-faint)]">
              Counts are based only on saved Gym Session records. A month with no records is shown as zero.
            </p>
          </section>

          <div className="grid grid-cols-1 gap-8 md:grid-cols-2 border-t border-[var(--border-subtle)] pt-6">
            <section className="space-y-3">
              <div>
                <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
                  This month compared
                </h3>
                <p className="text-[12px] text-[var(--text-muted)]">
                  {monthLabel(currentMonth + '-01')} vs {monthLabel(previousMonth + '-01')}
                </p>
              </div>
              <div className="space-y-3">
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
                    <div className="flex h-1.5 overflow-hidden rounded-full bg-[var(--bg-sunken)]">
                      <div
                        className="rounded-full bg-[var(--entity-health)] transition-all"
                        style={{
                          width: `${Math.min(100, (row.now / Math.max(1, row.now, row.before)) * 100)}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="space-y-3">
              <div>
                <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
                  Recent sessions
                </h3>
                <p className="text-[12px] text-[var(--text-muted)]">Latest training records</p>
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
