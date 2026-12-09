import React, { useMemo, useState } from 'react';
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import { motion } from 'motion/react';
import { HabitItem, HabitPolarity } from '../types/os';
import {
  calculateHabitStats,
  computeHabitStreak,
  computeStreakSegments,
  getMonthDaysIso,
  makeSafeId,
  toLocalIsoDate,
} from '../utils/osLogic';
import { BAR_TRANSITION, SPRING_SNAPPY } from '../utils/motionConfig';
import { CollapsiblePanel, MotionProgressBar } from './MotionPrimitives';
import { ActionButton, SectionHeader, Surface } from './DesignSystem';

interface HabitMatrixViewProps {
  habits: HabitItem[];
  onToggleHabitDate: (habitId: string, dateIso: string) => void;
  onAddHabit: (habit: HabitItem) => void;
  onUpdateHabit: (habitId: string, patch: Partial<HabitItem>) => void;
  onDeleteHabit: (habitId: string) => void;
}

export const HabitMatrixView: React.FC<HabitMatrixViewProps> = ({
  habits,
  onToggleHabitDate,
  onAddHabit,
  onUpdateHabit,
  onDeleteHabit,
}) => {
  const now = new Date();
  const todayIso = toLocalIsoDate(now);
  const monthDays = useMemo(
    () => getMonthDaysIso(now.getFullYear(), now.getMonth()),
    [now.getFullYear(), now.getMonth()],
  );
  const stats = useMemo(
    () => calculateHabitStats(habits, monthDays, todayIso),
    [habits, monthDays, todayIso],
  );

  const [showAddHabit, setShowAddHabit] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Productivity');
  const [polarity, setPolarity] = useState<HabitPolarity>('good');
  const [errorMsg, setErrorMsg] = useState('');
  const [editingHabitId, setEditingHabitId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editCategory, setEditCategory] = useState('Productivity');
  const [hoveredDayIso, setHoveredDayIso] = useState<string | null>(null);

  const beginEditHabit = (habit: HabitItem) => {
    setEditingHabitId(habit.id);
    setEditTitle(habit.title);
    setEditCategory(habit.category);
  };

  const saveEditHabit = (habitId: string) => {
    const clean = editTitle.trim();
    if (!clean) {
      setEditingHabitId(null);
      return;
    }
    onUpdateHabit(habitId, { title: clean, category: editCategory });
    setEditingHabitId(null);
  };

  const [showFullMonth, setShowFullMonth] = useState(false);
  const visibleDays = useMemo(() => {
    if (showFullMonth) return monthDays;
    const todayIdx = monthDays.indexOf(todayIso);
    const end = todayIdx >= 0 ? Math.min(monthDays.length, todayIdx + 1) : 14;
    const start = Math.max(0, end - 14);
    return monthDays.slice(start, end);
  }, [monthDays, showFullMonth, todayIso]);

  const handleAddHabit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setErrorMsg('Enter a habit name.');
      return;
    }
    setErrorMsg('');
    onAddHabit({
      id: makeSafeId('habit'),
      title: title.trim(),
      category,
      polarity,
      targetDaysPerMonth: polarity === 'good' ? 25 : 5,
      completedDates: [],
    });
    setTitle('');
    setShowAddHabit(false);
  };

  const monthLabel = now.toLocaleString('en-US', { month: 'long', year: 'numeric' });
  const goodHabits = habits.filter((h) => h.polarity === 'good');
  const badHabits = habits.filter((h) => h.polarity === 'bad');
  const hoveredDay = hoveredDayIso
    ? stats.dailyCounts.find((d) => d.iso === hoveredDayIso) ?? null
    : null;

  return (
    <div className="space-y-4">
      {/* Flush 1px Hairline Analytics Split */}
      <div className="border border-[var(--border-subtle)] rounded-md bg-[var(--bg-surface)] grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[var(--border-subtle)] overflow-hidden">
        <div className="lg:col-span-7 p-4 space-y-3.5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-display text-[13px] font-semibold text-[var(--text-primary)]">
                {monthLabel} Consistency
              </h2>
              <p className="text-[11px] text-[var(--text-muted)] mt-0.5 min-h-[18px]">
                {hoveredDay ? (
                  <span className="font-mono text-[var(--text-primary)] tabular-nums">
                    {hoveredDay.iso.slice(5)} ·{' '}
                    <span className="text-[var(--accent-primary)] font-semibold">
                      {hoveredDay.percent}%
                    </span>{' '}
                    ({hoveredDay.count} completed)
                  </span>
                ) : (
                  `Daily adherence across ${goodHabits.length} tracked habits`
                )}
              </p>
            </div>
            <div className="text-right">
              <span
                data-testid="habit-overall-percent"
                className="font-mono text-xl font-semibold tabular-nums text-[var(--text-primary)]"
              >
                {stats.overallPercent}%
              </span>
              <p className="font-mono text-[11px] font-medium tabular-nums text-[var(--accent-primary)]">
                {stats.bestStreak}d best streak
              </p>
            </div>
          </div>

          <div className="relative h-28 pt-2">
            <div className="pointer-events-none absolute inset-x-0 top-2 bottom-4 flex flex-col justify-between">
              <div className="border-t border-dashed border-[var(--border-subtle)]" />
              <div className="border-t border-dashed border-[var(--border-subtle)]" />
              <div className="border-t border-[var(--border-subtle)]" />
            </div>

            <div
              className="relative z-10 h-full flex items-end gap-1"
              role="img"
              aria-label="Daily habit completion bar chart"
              onMouseLeave={() => setHoveredDayIso(null)}
            >
              {stats.dailyCounts.map((d) => {
                const isToday = d.iso === todayIso;
                const isHovered = d.iso === hoveredDayIso;
                return (
                  <div
                    key={d.iso}
                    onMouseEnter={() => setHoveredDayIso(d.iso)}
                    className="flex-1 flex flex-col items-center gap-1 h-full justify-end cursor-crosshair"
                  >
                    <div className="w-full flex-1 flex items-end">
                      <motion.div
                        title={`${d.iso}: ${d.count} habits (${d.percent}%)`}
                        initial={{ scaleY: 0 }}
                        animate={{ scaleY: 1 }}
                        transition={BAR_TRANSITION}
                        style={{
                          height: `${Math.max(6, d.percent)}%`,
                          transformOrigin: 'bottom center',
                          backgroundColor:
                            isHovered || isToday
                              ? 'var(--accent-primary)'
                              : d.percent >= 70
                                ? 'var(--text-primary)'
                                : d.percent > 0
                                  ? 'var(--text-muted)'
                                  : 'var(--border-subtle)',
                        }}
                        className="w-full rounded-t-[2px] transition-colors"
                      />
                    </div>
                    {(d.day === 1 || d.day % 5 === 0 || isToday) && (
                      <span
                        className={`font-mono text-[9px] tabular-nums ${
                          isToday || isHovered
                            ? 'text-[var(--accent-primary)] font-semibold'
                            : 'text-[var(--text-muted)]'
                        }`}
                      >
                        {d.day}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 p-4 space-y-3">
          <SectionHeader title="Category Breakdown" subtitle="Adherence by habit pillar" />
          <div className="space-y-2.5">
            {stats.byCategory.map((cat) => (
              <div key={cat.category} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[var(--text-secondary)]">{cat.category}</span>
                  <span className="font-mono text-[11px] tabular-nums text-[var(--text-primary)]">
                    {cat.percent}%
                  </span>
                </div>
                <MotionProgressBar
                  percent={cat.percent}
                  accent={cat.percent >= 75 ? 'crimson' : 'neutral'}
                />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Interactive Monthly Habit Matrix */}
      <Surface className="space-y-3.5">
        <SectionHeader
          title="Habit Streak Matrix"
          subtitle="Consecutive completions form connected streak links"
          rightSlot={
            <div className="flex items-center gap-2">
              <ActionButton
                variant="secondary"
                size="sm"
                onClick={() => setShowFullMonth((s) => !s)}
              >
                {showFullMonth ? '14-Day Window' : 'Full Month'}
              </ActionButton>
              <ActionButton
                variant="primary"
                size="sm"
                onClick={() => setShowAddHabit((v) => !v)}
                aria-expanded={showAddHabit}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{showAddHabit ? 'Close' : 'New Habit'}</span>
              </ActionButton>
            </div>
          }
        />

        <CollapsiblePanel open={showAddHabit}>
          <form
            onSubmit={handleAddHabit}
            className="flex flex-wrap items-center gap-2 p-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-sunken)]"
          >
            <input
              type="text"
              autoFocus
              aria-label="New habit title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Add a daily habit..."
              className="ui-input flex-1 min-w-[200px] px-2.5 py-1.5 text-xs"
            />
            <select
              aria-label="Habit category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="ui-input px-2.5 py-1.5 text-xs"
            >
              <option value="Productivity">Productivity</option>
              <option value="Sleep">Sleep</option>
              <option value="Fitness">Fitness</option>
              <option value="Health">Health</option>
              <option value="Career">Career</option>
              <option value="Study">Study</option>
            </select>
            <select
              aria-label="Habit polarity"
              value={polarity}
              onChange={(e) => setPolarity(e.target.value as HabitPolarity)}
              className="ui-input px-2.5 py-1.5 text-xs"
            >
              <option value="good">Build Good</option>
              <option value="bad">Eliminate Bad</option>
            </select>
            <ActionButton type="submit" variant="primary" size="sm">
              <Plus className="h-3.5 w-3.5" />
              <span>Save</span>
            </ActionButton>
            {errorMsg && (
              <p role="alert" className="w-full text-xs text-[var(--semantic-danger)]">
                {errorMsg}
              </p>
            )}
          </form>
        </CollapsiblePanel>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-[11px] font-medium text-[var(--text-muted)]">
                <th className="py-2 pr-4 font-medium min-w-[200px]">Habit</th>
                <th className="py-2 px-2 font-medium whitespace-nowrap">Category</th>
                <th className="py-2 px-2 font-medium text-right whitespace-nowrap">Streak</th>
                {visibleDays.map((iso) => {
                  const dayNum = iso.slice(8);
                  const isToday = iso === todayIso;
                  return (
                    <th
                      key={iso}
                      className={`py-2 px-0 text-center font-mono text-[11px] font-medium min-w-[30px] ${
                        isToday ? 'text-[var(--accent-primary)] font-bold' : ''
                      }`}
                    >
                      {dayNum}
                    </th>
                  );
                })}
                <th className="py-2 pl-2 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {goodHabits.map((habit) => {
                const streak = computeHabitStreak(habit.completedDates, todayIso);
                const segments = computeStreakSegments(habit.completedDates, visibleDays);
                const isEditing = editingHabitId === habit.id;
                return (
                  <tr key={habit.id} className="group hover:bg-[var(--bg-hover)] transition-colors">
                    <td className="py-2 pr-4 text-xs font-medium text-[var(--text-primary)]">
                      {isEditing ? (
                        <input
                          type="text"
                          autoFocus
                          aria-label={`Edit habit title for ${habit.title}`}
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              saveEditHabit(habit.id);
                            } else if (e.key === 'Escape') {
                              setEditingHabitId(null);
                            }
                          }}
                          className="ui-input w-full px-2 py-1 text-xs"
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() => beginEditHabit(habit)}
                          title="Click to edit habit"
                          className="text-left hover:text-[var(--accent-primary)] transition-colors"
                        >
                          {habit.title}
                        </button>
                      )}
                    </td>
                    <td className="py-2 px-2 text-xs text-[var(--text-muted)] whitespace-nowrap">
                      {isEditing ? (
                        <select
                          aria-label={`Edit category for ${habit.title}`}
                          value={editCategory}
                          onChange={(e) => setEditCategory(e.target.value)}
                          className="ui-input px-1.5 py-1 text-xs"
                        >
                          <option value="Productivity">Productivity</option>
                          <option value="Sleep">Sleep</option>
                          <option value="Fitness">Fitness</option>
                          <option value="Health">Health</option>
                          <option value="Career">Career</option>
                          <option value="Study">Study</option>
                        </select>
                      ) : (
                        habit.category
                      )}
                    </td>
                    <td className="py-2 px-2 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                      <span
                        className={
                          streak > 0
                            ? 'text-[var(--accent-primary)] font-semibold'
                            : 'text-[var(--text-muted)]'
                        }
                      >
                        {streak}d
                      </span>
                    </td>
                    {segments.map((cell) => (
                      <td key={cell.iso} className="relative py-2 px-0 text-center">
                        {cell.linkLeft && (
                          <span
                            aria-hidden="true"
                            className="absolute left-0 right-1/2 top-1/2 -translate-y-1/2 h-[2px] bg-[var(--accent-primary)]/50 pointer-events-none"
                          />
                        )}
                        {cell.linkRight && (
                          <span
                            aria-hidden="true"
                            className="absolute left-1/2 right-0 top-1/2 -translate-y-1/2 h-[2px] bg-[var(--accent-primary)]/50 pointer-events-none"
                          />
                        )}
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.85 }}
                          transition={SPRING_SNAPPY}
                          onClick={() => onToggleHabitDate(habit.id, cell.iso)}
                          aria-label={`Toggle ${habit.title} on ${cell.iso}`}
                          aria-pressed={cell.done}
                          className={`relative z-10 inline-flex h-5 w-5 items-center justify-center rounded border transition-colors ${
                            cell.done
                              ? 'bg-[var(--accent-primary)] border-[var(--accent-primary)] text-[var(--text-on-accent)]'
                              : 'border-[var(--border-default)] bg-[var(--bg-sunken)] hover:border-[var(--accent-primary)]'
                          }`}
                        >
                          {cell.done && (
                            <motion.span
                              initial={{ scale: 0 }}
                              animate={{ scale: 1 }}
                              transition={SPRING_SNAPPY}
                              className="h-1.5 w-1.5 rounded-xs bg-[var(--text-on-accent)]"
                            />
                          )}
                        </motion.button>
                      </td>
                    ))}
                    <td className="py-2 pl-2 text-right whitespace-nowrap">
                      {isEditing ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => saveEditHabit(habit.id)}
                            aria-label={`Save habit ${habit.title}`}
                            className="p-1 text-[var(--semantic-success)] hover:bg-[var(--bg-hover)] rounded"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingHabitId(null)}
                            aria-label={`Cancel editing ${habit.title}`}
                            className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] rounded"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => beginEditHabit(habit)}
                            aria-label={`Edit habit ${habit.title}`}
                            className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteHabit(habit.id)}
                            aria-label={`Delete habit ${habit.title}`}
                            className="p-1 text-[var(--text-muted)] hover:text-[var(--semantic-danger)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {badHabits.length > 0 && (
          <div className="pt-3.5 border-t border-[var(--border-subtle)] space-y-2">
            <h4 className="ui-section-label">
              Behaviors to Eliminate · Monthly Cap
            </h4>
            <div className="divide-y divide-[var(--border-subtle)]">
              {badHabits.map((bh) => {
                const slippedToday = bh.completedDates.includes(todayIso);
                return (
                  <div key={bh.id} className="flex items-center justify-between py-2">
                    <div>
                      <p className="text-xs font-medium text-[var(--text-primary)]">{bh.title}</p>
                      <p className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                        {bh.completedDates.length} / {bh.targetDaysPerMonth} monthly limit
                      </p>
                    </div>
                    <ActionButton
                      variant={slippedToday ? 'danger' : 'secondary'}
                      size="xs"
                      onClick={() => onToggleHabitDate(bh.id, todayIso)}
                    >
                      {slippedToday ? 'Logged Today' : 'Log Slip'}
                    </ActionButton>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </Surface>
    </div>
  );
};
