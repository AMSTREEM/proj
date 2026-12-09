import React, { useMemo, useState } from 'react';
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import { HabitItem, HabitPolarity } from '../types/os';
import {
  calculateHabitStats,
  computeHabitStreak,
  computeStreakSegments,
  getMonthDaysIso,
  makeSafeId,
  toLocalIsoDate,
} from '../utils/osLogic';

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

  return (
    <div className="border border-zinc-200 dark:border-[#141416] bg-white dark:bg-[#000000]">
      {/* Analytics Hairline Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 border-b border-zinc-200 dark:border-[#141416] divide-y lg:divide-y-0 lg:divide-x divide-zinc-200 dark:divide-[#141416]">
        <section className="lg:col-span-7 p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-xs font-semibold uppercase tracking-[0.06em] text-zinc-900 dark:text-[#FAFAFA]">
                {monthLabel} Consistency
              </h2>
              <p className="text-[11px] font-mono text-zinc-500 dark:text-[#71717A] mt-0.5">
                Daily completion across {goodHabits.length} tracked habits
              </p>
            </div>
            <div className="text-right">
              <span
                data-testid="habit-overall-percent"
                className="font-mono text-2xl font-semibold tabular-nums text-zinc-950 dark:text-[#FAFAFA]"
              >
                {stats.overallPercent}%
              </span>
              <p className="text-[10px] font-mono uppercase tracking-[0.06em] tabular-nums text-[#EF4444]">
                {stats.bestStreak}D MAX STREAK
              </p>
            </div>
          </div>

          <div className="h-28 flex items-end gap-1 pt-2" role="img" aria-label="Daily habit completion bar chart">
            {stats.dailyCounts.map((d) => {
              const isToday = d.iso === todayIso;
              return (
                <div key={d.iso} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                  <div className="w-full flex-1 flex items-end">
                    <div
                      title={`${d.iso}: ${d.count} habits (${d.percent}%)`}
                      className={`w-full transition-all duration-200 ${
                        isToday
                          ? 'bg-[#EF4444] shadow-[0_0_8px_rgba(239,68,68,0.28)]'
                          : d.percent >= 70
                            ? 'bg-zinc-900 dark:bg-[#FAFAFA]'
                            : d.percent > 0
                              ? 'bg-zinc-400 dark:bg-[#52525B]'
                              : 'bg-zinc-100 dark:bg-[#141416]'
                      }`}
                      style={{ height: `${Math.max(6, d.percent)}%` }}
                    />
                  </div>
                  {(d.day === 1 || d.day % 5 === 0 || isToday) && (
                    <span className="font-mono text-[9px] tabular-nums text-zinc-400 dark:text-[#52525B]">
                      {d.day}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Category Completion Breakdown */}
        <section className="lg:col-span-5 p-4 sm:p-5 space-y-3.5">
          <h2 className="text-xs font-semibold uppercase tracking-[0.06em] text-zinc-900 dark:text-[#FAFAFA]">
            Category Breakdown
          </h2>
          <div className="space-y-3">
            {stats.byCategory.map((cat) => (
              <div key={cat.category} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-700 dark:text-[#A1A1AA]">
                    {cat.category}
                  </span>
                  <span className="font-mono text-[11px] tabular-nums text-zinc-900 dark:text-[#FAFAFA]">
                    {cat.percent}%
                  </span>
                </div>
                <div className="h-1 w-full bg-zinc-100 dark:bg-[#141416] overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      cat.percent >= 75 ? 'bg-[#EF4444]' : 'bg-zinc-900 dark:bg-[#FAFAFA]'
                    }`}
                    style={{ width: `${cat.percent}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Interactive Monthly Habit Matrix with Magnetic Streak Filaments */}
      <section className="p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-[0.06em] text-zinc-900 dark:text-[#FAFAFA]">
              Magnetic Streak Matrix
            </h3>
            <p className="text-[11px] font-mono text-zinc-500 dark:text-[#71717A] mt-0.5">
              Adjacent completions lock crimson conduit filaments
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowFullMonth((s) => !s)}
              className="px-2.5 py-1.5 rounded-[3px] font-mono text-[10px] uppercase tracking-[0.06em] border border-zinc-200 dark:border-[#27272A] bg-white dark:bg-[#09090B] text-zinc-700 dark:text-[#A1A1AA] hover:text-zinc-950 dark:hover:text-[#FAFAFA]"
            >
              {showFullMonth ? '14D Window' : 'Full Month'}
            </button>
            <button
              type="button"
              onClick={() => setShowAddHabit((v) => !v)}
              aria-expanded={showAddHabit}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[3px] font-mono text-[10px] uppercase tracking-[0.06em] border border-zinc-300 dark:border-[#27272A] bg-zinc-900 text-white dark:bg-[#09090B] dark:text-[#FAFAFA] hover:border-[#EF4444] whitespace-nowrap"
            >
              <Plus className="h-3 w-3 text-[#EF4444]" />
              <span>{showAddHabit ? 'Close' : 'New Habit'}</span>
            </button>
          </div>
        </div>

        {showAddHabit && (
          <form
            onSubmit={handleAddHabit}
            className="flex flex-wrap items-center gap-2.5 p-3 rounded-[2px] border border-zinc-200 dark:border-[#1F1F23] bg-zinc-50 dark:bg-[#09090B]"
          >
            <input
              type="text"
              autoFocus
              aria-label="New habit title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Add a daily habit..."
              className="flex-1 min-w-[200px] rounded-[2px] border border-zinc-200 dark:border-[#1F1F23] bg-white dark:bg-[#000000] px-3 py-1.5 text-xs text-zinc-900 dark:text-[#FAFAFA] focus:outline-none focus:border-[#EF4444]"
            />
            <select
              aria-label="Habit category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="rounded-[2px] border border-zinc-200 dark:border-[#1F1F23] bg-white dark:bg-[#000000] px-2.5 py-1.5 font-mono text-[11px] text-zinc-900 dark:text-[#FAFAFA]"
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
              className="rounded-[2px] border border-zinc-200 dark:border-[#1F1F23] bg-white dark:bg-[#000000] px-2.5 py-1.5 font-mono text-[11px] text-zinc-900 dark:text-[#FAFAFA]"
            >
              <option value="good">Build Good</option>
              <option value="bad">Eliminate Bad</option>
            </select>
            <button
              type="submit"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-[3px] font-mono text-[10px] uppercase tracking-[0.06em] border border-[#EF4444] bg-[#09090B] text-[#FAFAFA] whitespace-nowrap"
            >
              <Plus className="h-3 w-3 text-[#EF4444]" />
              <span>Save</span>
            </button>
            {errorMsg && (
              <p role="alert" className="w-full text-xs text-[#EF4444]">
                {errorMsg}
              </p>
            )}
          </form>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-zinc-200 dark:border-[#141416] text-[10px] font-mono uppercase tracking-[0.06em] text-zinc-500 dark:text-[#71717A]">
                <th className="py-2 pr-4 font-medium min-w-[200px]">Habit</th>
                <th className="py-2 px-2 font-medium whitespace-nowrap">Domain</th>
                <th className="py-2 px-2 font-medium text-right whitespace-nowrap">Streak</th>
                {visibleDays.map((iso) => {
                  const dayNum = iso.slice(8);
                  const isToday = iso === todayIso;
                  return (
                    <th
                      key={iso}
                      className={`py-2 px-0 text-center font-medium min-w-[28px] ${
                        isToday ? 'text-[#EF4444] font-bold' : ''
                      }`}
                    >
                      {dayNum}
                    </th>
                  );
                })}
                <th className="py-2 pl-2 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-[#141416]">
              {goodHabits.map((habit) => {
                const streak = computeHabitStreak(habit.completedDates, todayIso);
                const segments = computeStreakSegments(habit.completedDates, visibleDays);
                const isEditing = editingHabitId === habit.id;
                return (
                  <tr key={habit.id} className="group hover:bg-zinc-50/70 dark:hover:bg-[#050505]">
                    <td className="py-2.5 pr-4 text-xs font-medium text-zinc-900 dark:text-[#FAFAFA]">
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
                          className="w-full rounded-[2px] border border-zinc-300 dark:border-[#27272A] bg-white dark:bg-[#09090B] px-2 py-1 text-xs text-zinc-900 dark:text-[#FAFAFA]"
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() => beginEditHabit(habit)}
                          title="Click to edit habit"
                          className="text-left hover:text-[#EF4444] transition-colors"
                        >
                          {habit.title}
                        </button>
                      )}
                    </td>
                    <td className="py-2.5 px-2 font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-500 dark:text-[#71717A] whitespace-nowrap">
                      {isEditing ? (
                        <select
                          aria-label={`Edit category for ${habit.title}`}
                          value={editCategory}
                          onChange={(e) => setEditCategory(e.target.value)}
                          className="rounded-[2px] border border-zinc-300 dark:border-[#27272A] bg-white dark:bg-[#09090B] px-1.5 py-1 text-xs text-zinc-900 dark:text-[#FAFAFA]"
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
                    <td className="py-2.5 px-2 text-right font-mono text-[11px] tabular-nums text-zinc-700 dark:text-[#FAFAFA] whitespace-nowrap">
                      <span className={streak > 0 ? 'text-[#EF4444] font-semibold' : ''}>{streak}D</span>
                    </td>
                    {segments.map((cell) => (
                      <td key={cell.iso} className="relative py-2 px-0 text-center">
                        {/* Magnetic Streak Conduit Filaments */}
                        {cell.linkLeft && (
                          <span
                            aria-hidden="true"
                            className="absolute left-0 right-1/2 top-1/2 -translate-y-1/2 h-[1.5px] bg-[#EF4444]/75 pointer-events-none"
                          />
                        )}
                        {cell.linkRight && (
                          <span
                            aria-hidden="true"
                            className="absolute left-1/2 right-0 top-1/2 -translate-y-1/2 h-[1.5px] bg-[#EF4444]/75 pointer-events-none"
                          />
                        )}
                        <button
                          type="button"
                          onClick={() => onToggleHabitDate(habit.id, cell.iso)}
                          aria-label={`Toggle ${habit.title} on ${cell.iso}`}
                          aria-pressed={cell.done}
                          className={`relative z-10 inline-flex h-5 w-5 items-center justify-center rounded-[2px] border transition-all ${
                            cell.done
                              ? 'bg-[#09090B] border-[#EF4444] text-[#EF4444] shadow-[0_0_8px_rgba(239,68,68,0.28)]'
                              : 'border-zinc-200 dark:border-[#1F1F23] bg-zinc-50 dark:bg-[#09090B] hover:border-zinc-400 dark:hover:border-[#3F3F46]'
                          }`}
                        >
                          {cell.done && <span className="h-1.5 w-1.5 rounded-[1px] bg-[#EF4444]" />}
                        </button>
                      </td>
                    ))}
                    <td className="py-2.5 pl-2 text-right whitespace-nowrap">
                      {isEditing ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => saveEditHabit(habit.id)}
                            aria-label={`Save habit ${habit.title}`}
                            className="p-1 text-[#FAFAFA]"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingHabitId(null)}
                            aria-label={`Cancel editing ${habit.title}`}
                            className="p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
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
                            className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-[#FAFAFA] sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteHabit(habit.id)}
                            aria-label={`Delete habit ${habit.title}`}
                            className="p-1 text-zinc-400 hover:text-[#EF4444]"
                          >
                            <Trash2 className="h-3 w-3" />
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
          <div className="pt-4 border-t border-zinc-200 dark:border-[#141416] space-y-2">
            <h4 className="font-mono text-[10px] uppercase tracking-[0.08em] text-zinc-500 dark:text-[#71717A]">
              Behaviors to Eliminate · Monthly Cap
            </h4>
            <div className="divide-y divide-zinc-100 dark:divide-[#141416]">
              {badHabits.map((bh) => {
                const slippedToday = bh.completedDates.includes(todayIso);
                return (
                  <div key={bh.id} className="flex items-center justify-between py-2.5">
                    <div>
                      <p className="text-xs font-medium text-zinc-900 dark:text-[#FAFAFA]">{bh.title}</p>
                      <p className="font-mono text-[10.5px] tabular-nums text-zinc-500 dark:text-[#71717A]">
                        {bh.completedDates.length} / {bh.targetDaysPerMonth} MONTHLY LIMIT
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onToggleHabitDate(bh.id, todayIso)}
                      className={`px-2.5 py-1 rounded-[2px] font-mono text-[10px] uppercase tracking-[0.06em] border ${
                        slippedToday
                          ? 'border-[#EF4444] bg-[#EF4444]/15 text-[#EF4444]'
                          : 'border-zinc-200 dark:border-[#27272A] bg-white dark:bg-[#09090B] text-zinc-700 dark:text-[#A1A1AA]'
                      }`}
                    >
                      {slippedToday ? 'Logged Today' : 'Log Slip'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
