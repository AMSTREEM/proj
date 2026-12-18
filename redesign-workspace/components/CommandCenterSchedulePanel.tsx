'use client';

import React, { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Plus } from 'lucide-react';
import {
  DomainType,
  OptionalModuleId,
  TaskItem,
  WorkspaceData,
  WorkspaceView,
} from '../types/os';
import { getWeekDaysIso, makeSafeId, toLocalIsoDate } from '../utils/osLogic';
import {
  buildWeeklyPlannerItems,
  formatWeekRangeLabel,
  PlannerItem,
  readPlannerOverrides,
  shiftWeekAnchor,
} from '../utils/weeklyPlanner';
import { dispatchCanvasRipple } from './AmbientConstellationCanvas';

export interface CommandCenterSchedulePanelProps {
  data: WorkspaceData;
  enabledModules: OptionalModuleId[];
  storageScope?: string | null;
  timeFormat?: '12h' | '24h';
  weekStartsOn?: 'mon' | 'sun';
  selectedDate?: string;
  onSelectDate?: (iso: string) => void;
  onNavigate?: (view: WorkspaceView) => void;
  onToggleTask: (taskId: string) => void;
  onRescheduleTask: (taskId: string, nextDueDate: string) => void;
  onAddTask: (task: TaskItem) => void;
}

const AREA_BY_DOMAIN: Record<DomainType, string> = {
  life: 'personal_dev',
  student: 'studies',
  agency: 'business_agency',
};

function domainCapsuleAccent(domain: DomainType): string {
  if (domain === 'agency') return '#6B9E7E';
  if (domain === 'student') return '#6E85A3';
  return '#C89B6E';
}

function formatCapsuleClock(item: PlannerItem, timeFormat: '12h' | '24h'): string {
  if (item.period === 'all-day') return 'ALL DAY';
  if (typeof item.startMinutes !== 'number') {
    return item.period === 'morning' ? 'AM' : item.period === 'afternoon' ? 'PM' : 'EVE';
  }
  const h = Math.floor(item.startMinutes / 60);
  const m = item.startMinutes % 60;
  if (timeFormat === '24h') {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }
  const suffix = h >= 12 ? 'PM' : 'AM';
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export const CommandCenterSchedulePanel: React.FC<CommandCenterSchedulePanelProps> = ({
  data,
  enabledModules,
  storageScope = null,
  timeFormat = '24h',
  weekStartsOn = 'mon',
  onSelectDate,
  onNavigate,
  onToggleTask,
  onRescheduleTask,
  onAddTask,
}) => {
  const todayIso = useMemo(() => toLocalIsoDate(), []);
  const [weekAnchor, setWeekAnchor] = useState(todayIso);
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dragOverIso, setDragOverIso] = useState<string | null>(null);
  const [addingDayIso, setAddingDayIso] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');

  const overrides = useMemo(() => readPlannerOverrides(storageScope), [storageScope]);
  const weekDays = useMemo(
    () => getWeekDaysIso(weekAnchor, weekStartsOn),
    [weekAnchor, weekStartsOn],
  );
  const items = useMemo(
    () => buildWeeklyPlannerItems({ data, weekDays, enabledModules, overrides }),
    [data, weekDays, enabledModules, overrides],
  );
  const rangeLabel = useMemo(() => formatWeekRangeLabel(weekDays), [weekDays]);

  const now = new Date();
  const currentHourFraction = Math.max(
    0.08,
    Math.min(0.92, (now.getHours() + now.getMinutes() / 60 - 6) / 17),
  );

  const handleQuickAdd = (dayIso: string, e: React.FormEvent) => {
    e.preventDefault();
    const clean = draftTitle.trim();
    if (!clean) return;
    onAddTask({
      id: makeSafeId('task'),
      title: clean,
      domain: 'life',
      status: 'todo',
      priority: 'normal',
      dueDate: dayIso,
      areaId: AREA_BY_DOMAIN.life,
      isExam: false,
    });
    setDraftTitle('');
    setAddingDayIso(null);
  };

  return (
    <section
      aria-label="7-Day Horizon Stream"
      className="w-full max-w-[1220px] mx-auto pt-4 pb-6 px-4 sm:px-6"
    >
      {/* Whisper Stream Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-3">
          <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent-primary)] oryn-plasma-pulse" />
          <span className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
            7-Day Horizon Stream · {rangeLabel}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-label="Previous week"
            onClick={() => setWeekAnchor((prev) => shiftWeekAnchor(prev, -7))}
            className="h-7 w-7 rounded-[5px] inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] oryn-dock-glass cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setWeekAnchor(todayIso)}
            className="h-7 px-2.5 rounded-[5px] font-mono text-[10.5px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] oryn-dock-glass cursor-pointer"
          >
            Today
          </button>
          <button
            type="button"
            aria-label="Next week"
            onClick={() => setWeekAnchor((prev) => shiftWeekAnchor(prev, 7))}
            className="h-7 w-7 rounded-[5px] inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] oryn-dock-glass cursor-pointer"
          >
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('calendar')}
              className="h-7 px-2.5 rounded-[5px] font-mono text-[10.5px] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              Ledger →
            </button>
          )}
        </div>
      </div>

      {/* Borderless 7-Day Horizon Columns */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3">
        {weekDays.map((dayObj) => {
          const dayIso = dayObj.iso;
          const isToday = dayIso === todayIso;
          const isDropTarget = dragOverIso === dayIso;
          const weekdayLabel = dayObj.label.toUpperCase();
          const dayNum = dayObj.dayNum;
          const dayItems = items.filter((item) => item.date === dayIso);

          return (
            <div
              key={dayIso}
              data-horizon-day={dayIso}
              onDragOver={(e) => {
                if (!draggedTaskId) return;
                e.preventDefault();
                setDragOverIso(dayIso);
              }}
              onDragLeave={() => {
                setDragOverIso((cur) => (cur === dayIso ? null : cur));
              }}
              onDrop={(e) => {
                e.preventDefault();
                const droppedId = draggedTaskId || e.dataTransfer.getData('text/plain');
                if (droppedId) {
                  onRescheduleTask(droppedId, dayIso);
                  dispatchCanvasRipple({
                    x: e.clientX,
                    y: e.clientY,
                    tone: 'amber',
                    burst: true,
                  });
                }
                setDraggedTaskId(null);
                setDragOverIso(null);
              }}
              onClick={() => onSelectDate?.(dayIso)}
              className={`relative min-h-[146px] rounded-[8px] px-2.5 py-2.5 transition-all ${
                isDropTarget
                  ? 'bg-[var(--accent-primary)]/14 ring-1 ring-[var(--accent-primary)]/60'
                  : isToday
                    ? 'bg-white/[0.025]'
                    : 'bg-transparent hover:bg-white/[0.015]'
              }`}
            >
              {/* Pulsing Live Current-Time Laser Beam on Today */}
              {isToday && (
                <div
                  aria-hidden="true"
                  style={{ top: `${Math.round(currentHourFraction * 100)}%` }}
                  className="pointer-events-none absolute inset-x-1 z-10 flex items-center"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent-primary)] shadow-[0_0_8px_#C89B6E]" />
                  <span className="h-[1px] flex-1 bg-gradient-to-r from-[var(--accent-primary)] via-[var(--accent-primary)]/40 to-transparent oryn-beam-laser" />
                </div>
              )}

              {/* Day Whisper Header */}
              <div className="flex items-center justify-between mb-2.5">
                <div className="flex items-baseline gap-1.5">
                  <span
                    className={`font-mono text-[10px] tracking-[0.12em] ${
                      isToday
                        ? 'text-[var(--accent-primary)] font-semibold'
                        : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {weekdayLabel}
                  </span>
                  <span
                    className={`font-mono text-[11px] tabular-nums ${
                      isToday ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]/75'
                    }`}
                  >
                    {dayNum}
                  </span>
                </div>

                <button
                  type="button"
                  aria-label={`Schedule task for ${dayIso}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setAddingDayIso((cur) => (cur === dayIso ? null : dayIso));
                    setDraftTitle('');
                  }}
                  className="h-5 w-5 rounded-full inline-flex items-center justify-center text-[var(--text-muted)]/60 hover:text-[var(--accent-primary)] cursor-pointer"
                >
                  <Plus className="h-3 w-3" />
                </button>
              </div>

              {addingDayIso === dayIso && (
                <form
                  onSubmit={(e) => handleQuickAdd(dayIso, e)}
                  className="mb-2"
                  onClick={(e) => e.stopPropagation()}
                >
                  <input
                    type="text"
                    value={draftTitle}
                    onChange={(e) => setDraftTitle(e.target.value)}
                    placeholder="Drop capsule..."
                    autoFocus
                    className="ui-input w-full h-7 px-2 text-[11px]"
                  />
                </form>
              )}

              {/* Floating Glowing Time Capsules */}
              <div className="space-y-1.5 relative z-20">
                {dayItems.slice(0, 5).map((item) => {
                  const accent = domainCapsuleAccent(item.domain);
                  const canDrag = item.kind === 'task' && item.canReschedule && Boolean(item.sourceId);
                  return (
                    <div
                      key={item.id}
                      draggable={canDrag}
                      onDragStart={(e) => {
                        if (!item.sourceId) return;
                        setDraggedTaskId(item.sourceId);
                        e.dataTransfer.setData('text/plain', item.sourceId);
                      }}
                      onDragEnd={() => {
                        setDraggedTaskId(null);
                        setDragOverIso(null);
                      }}
                      className={`group flex items-center gap-1.5 rounded-[5px] px-2 py-1 text-[11px] oryn-dock-glass transition-transform ${
                        canDrag ? 'cursor-grab active:cursor-grabbing hover:-translate-y-0.5' : ''
                      } ${item.completed ? 'opacity-50' : ''}`}
                    >
                      {item.kind === 'task' && item.canToggle && item.sourceId ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleTask(item.sourceId!);
                            dispatchCanvasRipple({
                              x: e.clientX,
                              y: e.clientY,
                              tone: item.completed ? 'ivory' : 'sage',
                              burst: !item.completed,
                            });
                          }}
                          aria-label={`Toggle ${item.title}`}
                          style={{
                            borderColor: item.completed ? '#6B9E7E' : `${accent}88`,
                            backgroundColor: item.completed ? '#6B9E7E' : 'transparent',
                          }}
                          className="h-3 w-3 rounded-full border shrink-0 flex items-center justify-center cursor-pointer"
                        >
                          {item.completed && <Check className="h-2 w-2 text-[#11100E]" />}
                        </button>
                      ) : (
                        <span
                          style={{ backgroundColor: accent }}
                          className="h-1.5 w-1.5 rounded-full shrink-0"
                        />
                      )}

                      <span
                        className={`truncate flex-1 ${
                          item.completed
                            ? 'line-through text-[var(--text-muted)]'
                            : 'text-[var(--text-primary)]'
                        }`}
                      >
                        {item.title}
                      </span>

                      <span className="font-mono text-[9.5px] text-[var(--text-muted)] shrink-0 tabular-nums">
                        {formatCapsuleClock(item, timeFormat)}
                      </span>
                    </div>
                  );
                })}
                {dayItems.length > 5 && (
                  <span className="block pl-1 font-mono text-[10px] text-[var(--text-muted)]">
                    +{dayItems.length - 5} more
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
