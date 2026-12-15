import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Briefcase,
  Calendar,
  CalendarDays,
  Check,
  Dumbbell,
  FolderKanban,
  GraduationCap,
  ListTodo,
  MapPin,
  Plus,
  Timer,
  Trash2,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  DomainType,
  OptionalModuleId,
  TaskItem,
  TaskPriority,
  WorkspaceData,
  WorkspaceView,
} from '../types/os';
import { addDaysIso, isModuleEnabled, makeSafeId, toLocalIsoDate } from '../utils/osLogic';
import {
  buildWeekGridForAnchor,
  buildWeeklyPlannerItems,
  createFocusBlock,
  formatWeekRangeLabel,
  PlannerItem,
  PlannerOverrides,
  PlannerPeriod,
  readPlannerOverrides,
  ScheduleCategory,
  ScheduledBlockKind,
  shiftWeekAnchor,
  summarizeWeekLoad,
  writePlannerOverrides,
} from '../utils/weeklyPlanner';
import {
  computeMinutesFromPointerY,
  formatHourAxisLabel,
  formatTimeRangeCompact,
  getCurrentTimeLinePosition,
  getScheduleCategoryLabel,
  HOUR_HEIGHT_PX,
  layoutDaySchedule,
  minutesToTimeLabel,
  periodFromStartMinutes,
  PositionedScheduleItem,
  TIMELINE_END_MINUTES,
  TIMELINE_START_HOUR,
  TIMELINE_START_MINUTES,
  TIMELINE_TOTAL_HOURS,
} from '../utils/weeklyScheduleGrid';
import { ActionButton, IconButton, PillSelect, StatusGlyph } from './DesignSystem';

interface WeeklyPlannerProps {
  data: WorkspaceData;
  enabledModules: OptionalModuleId[];
  storageScope?: string | null;
  timeFormat?: '12h' | '24h';
  onToggleTask: (taskId: string) => void;
  onUpdateTask: (taskId: string, patch: Partial<TaskItem>) => void;
  onRescheduleTask: (taskId: string, nextDueDate: string) => void;
  onAddTask: (task: TaskItem) => void;
  onDeleteTask: (taskId: string) => void;
  onNavigate: (view: WorkspaceView) => void;
  onOpenFocusTimer?: () => void;
}

type CategoryFilter = 'all' | ScheduleCategory;
type ComposerKind = 'event' | 'task' | 'appointment' | 'focus';

const AREA_BY_DOMAIN: Record<DomainType, string> = {
  life: 'personal_dev',
  student: 'studies',
  agency: 'business_agency',
};

const DURATION_OPTIONS = [
  { value: '15', label: '15m' },
  { value: '30', label: '30m' },
  { value: '45', label: '45m' },
  { value: '60', label: '1h' },
  { value: '90', label: '1h 30m' },
  { value: '120', label: '2h' },
  { value: '180', label: '3h' },
  { value: '240', label: '4h' },
];

const HOURS_AXIS = Array.from(
  { length: TIMELINE_TOTAL_HOURS },
  (_, index) => TIMELINE_START_HOUR + index,
);

const TOTAL_GRID_HEIGHT_PX = TIMELINE_TOTAL_HOURS * HOUR_HEIGHT_PX;

function buildTimeStepOptions(timeFormat: '12h' | '24h') {
  const options: { value: string; label: string }[] = [];
  for (let m = TIMELINE_START_MINUTES; m <= TIMELINE_END_MINUTES - 15; m += 15) {
    options.push({
      value: String(m),
      label: minutesToTimeLabel(m, timeFormat),
    });
  }
  return options;
}

function renderItemIcon(item: PlannerItem, className = 'h-3.5 w-3.5 shrink-0') {
  switch (item.kind) {
    case 'exam':
      return <GraduationCap className={className} strokeWidth={1.75} />;
    case 'project':
      return <FolderKanban className={className} strokeWidth={1.75} />;
    case 'client':
      return <Briefcase className={className} strokeWidth={1.75} />;
    case 'followup':
      return <Users className={className} strokeWidth={1.75} />;
    case 'finance':
      return <Wallet className={className} strokeWidth={1.75} />;
    case 'gym':
      return <Dumbbell className={className} strokeWidth={1.75} />;
    case 'focus':
      if (item.scheduleCategory === 'event') {
        return <Calendar className={className} strokeWidth={1.75} />;
      }
      if (item.scheduleCategory === 'appointment') {
        return <Users className={className} strokeWidth={1.75} />;
      }
      return <Timer className={className} strokeWidth={1.75} />;
    default:
      return <ListTodo className={className} strokeWidth={1.75} />;
  }
}

function itemDisplayTag(item: PlannerItem): string {
  switch (item.kind) {
    case 'exam':
      return 'Exam';
    case 'project':
      return 'Milestone';
    case 'client':
      return 'Client';
    case 'followup':
      return 'Follow-up';
    case 'finance':
      return 'Finance';
    case 'gym':
      return 'Training';
    case 'focus':
      return getScheduleCategoryLabel(item.scheduleCategory);
    default:
      return 'Task';
  }
}

function formatMinutesCompact(minutes: number): string {
  if (minutes <= 0) return '0m';
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hrs === 0) return `${mins}m`;
  if (mins === 0) return `${hrs}h`;
  return `${hrs}h ${mins}m`;
}

function getCategorySurfaceStyles(category: ScheduleCategory, completed: boolean, selected: boolean): {
  containerClass: string;
  accentColor: string;
  tagColor: string;
} {
  if (completed) {
    return {
      containerClass:
        'border-[var(--border-subtle)] bg-[var(--bg-sunken)]/70 text-[var(--text-muted)] opacity-60 hover:opacity-85',
      accentColor: 'var(--text-faint)',
      tagColor: 'var(--text-muted)',
    };
  }

  switch (category) {
    case 'event':
      return {
        containerClass: selected
          ? 'border-[var(--entity-student)] bg-[var(--entity-student)]/16 shadow-[0_0_0_1px_var(--entity-student)]'
          : 'border-[var(--entity-student)]/35 bg-[var(--entity-student)]/10 hover:border-[var(--entity-student)]/70 hover:bg-[var(--entity-student)]/14',
        accentColor: 'var(--entity-student)',
        tagColor: 'var(--entity-student)',
      };
    case 'appointment':
      return {
        containerClass: selected
          ? 'border-[var(--entity-agency)] bg-[var(--entity-agency)]/16 shadow-[0_0_0_1px_var(--entity-agency)]'
          : 'border-[var(--entity-agency)]/35 bg-[var(--entity-agency)]/10 hover:border-[var(--entity-agency)]/70 hover:bg-[var(--entity-agency)]/14',
        accentColor: 'var(--entity-agency)',
        tagColor: 'var(--entity-agency)',
      };
    case 'focus':
      return {
        containerClass: selected
          ? 'border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] shadow-[0_0_0_1px_var(--accent-primary)]'
          : 'border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)]/80 hover:border-[var(--accent-primary)]',
        accentColor: 'var(--accent-primary)',
        tagColor: 'var(--accent-primary)',
      };
    case 'task':
    default:
      return {
        containerClass: selected
          ? 'border-[var(--text-primary)] bg-[var(--bg-active)] shadow-[0_0_0_1px_var(--border-strong)]'
          : 'border-[var(--border-default)] bg-[var(--bg-elevated)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-active)]/70',
        accentColor: 'var(--text-secondary)',
        tagColor: 'var(--text-muted)',
      };
  }
}

export const WeeklyPlanner: React.FC<WeeklyPlannerProps> = ({
  data,
  enabledModules,
  storageScope = null,
  timeFormat = '12h',
  onToggleTask,
  onUpdateTask,
  onRescheduleTask,
  onAddTask,
  onDeleteTask,
  onNavigate,
  onOpenFocusTimer,
}) => {
  const todayIso = toLocalIsoDate();
  const [anchorIso, setAnchorIso] = useState<string>(todayIso);
  const [selectedDayIso, setSelectedDayIso] = useState<string>(todayIso);
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [showTasks, setShowTasks] = useState<boolean>(true);
  const scopeKey = storageScope || 'local';
  const [overridesByScope, setOverridesByScope] = useState<Record<string, PlannerOverrides>>(() => ({
    [scopeKey]: readPlannerOverrides(storageScope),
  }));
  const overrides = useMemo(
    () => overridesByScope[scopeKey] ?? readPlannerOverrides(storageScope),
    [overridesByScope, scopeKey, storageScope],
  );
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [nowClock, setNowClock] = useState<Date>(() => new Date());

  // Composer state
  const [composerState, setComposerState] = useState<{
    date: string;
    startMinutes: number;
    isAllDay: boolean;
  } | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftKind, setDraftKind] = useState<ComposerKind>('event');
  const [draftDomain, setDraftDomain] = useState<DomainType>('life');
  const [draftPriority, setDraftPriority] = useState<TaskPriority>('normal');
  const [draftMinutes, setDraftMinutes] = useState(60);
  const [draftLocation, setDraftLocation] = useState('');
  const [draftNotes, setDraftNotes] = useState('');
  const composerTitleRef = useRef<HTMLInputElement | null>(null);

  // Inspector edit buffers keyed by itemId
  const [inspectorDraft, setInspectorDraft] = useState<{
    itemId: string;
    title?: string;
    notes?: string;
    location?: string;
  } | null>(null);

  // Hover slot preview + Drag-and-drop state
  const [hoverSlot, setHoverSlot] = useState<{ date: string; startMinutes: number } | null>(null);
  const [dragItemId, setDragItemId] = useState<string | null>(null);
  const [dropPreview, setDropPreview] = useState<{
    date: string;
    startMinutes: number;
    isAllDay?: boolean;
  } | null>(null);

  const timelineScrollRef = useRef<HTMLDivElement | null>(null);
  const hasAutoScrolledRef = useRef(false);

  // Keep live current-time line synced every 30s
  useEffect(() => {
    const interval = window.setInterval(() => {
      setNowClock(new Date());
    }, 30_000);
    return () => window.clearInterval(interval);
  }, []);

  // Scroll schedule viewport on mount to 07:30 so core working hours are immediately centered
  useEffect(() => {
    if (hasAutoScrolledRef.current) return;
    const el = timelineScrollRef.current;
    if (!el) return;
    el.scrollTop = Math.max(0, 1.5 * HOUR_HEIGHT_PX);
    hasAutoScrolledRef.current = true;
  }, []);

  // Focus composer title cleanly without scroll jump
  useEffect(() => {
    if (!composerState) return;
    const raf = window.requestAnimationFrame(() => {
      composerTitleRef.current?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [composerState]);

  // Escape key closes active modal/drawer
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (composerState) {
        setComposerState(null);
      } else if (selectedItemId) {
        setSelectedItemId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [composerState, selectedItemId]);

  const commitOverrides = (updater: (prev: PlannerOverrides) => PlannerOverrides) => {
    setOverridesByScope((prevMap) => {
      const current = prevMap[scopeKey] ?? readPlannerOverrides(storageScope);
      const next = updater(current);
      writePlannerOverrides(storageScope, next);
      return { ...prevMap, [scopeKey]: next };
    });
  };

  const academicsEnabled = isModuleEnabled(enabledModules, 'academics');
  const agencyEnabled = isModuleEnabled(enabledModules, 'agency');

  const weekDays = useMemo(() => buildWeekGridForAnchor(anchorIso), [anchorIso]);
  const weekRangeLabel = useMemo(() => formatWeekRangeLabel(weekDays), [weekDays]);
  const isViewingCurrentWeek = useMemo(
    () => weekDays.some((day) => day.iso === todayIso),
    [weekDays, todayIso],
  );

  const effectiveSelectedDayIso = useMemo(
    () =>
      weekDays.some((d) => d.iso === selectedDayIso)
        ? selectedDayIso
        : isViewingCurrentWeek
          ? todayIso
          : weekDays[0].iso,
    [weekDays, selectedDayIso, isViewingCurrentWeek, todayIso],
  );

  const allWeekItems = useMemo(
    () =>
      buildWeeklyPlannerItems({
        data,
        weekDays,
        enabledModules,
        overrides,
      }),
    [data, weekDays, enabledModules, overrides],
  );

  const visibleItems = useMemo(() => {
    return allWeekItems.filter((item) => {
      if (!showTasks && item.kind === 'task') return false;
      if (categoryFilter === 'all') return true;
      return item.scheduleCategory === categoryFilter;
    });
  }, [allWeekItems, showTasks, categoryFilter]);

  const daySummaries = useMemo(
    () => summarizeWeekLoad(weekDays, visibleItems),
    [weekDays, visibleItems],
  );

  const dayLayouts = useMemo(() => {
    const map = new Map<string, ReturnType<typeof layoutDaySchedule>>();
    for (const day of weekDays) {
      const itemsForDay = visibleItems.filter((item) => item.date === day.iso);
      map.set(day.iso, layoutDaySchedule(itemsForDay, HOUR_HEIGHT_PX));
    }
    return map;
  }, [weekDays, visibleItems]);

  const weekTotals = useMemo(() => {
    const total = visibleItems.length;
    const completed = visibleItems.filter((i) => i.completed).length;
    const totalMinutes = visibleItems.reduce((sum, i) => sum + i.durationMin, 0);
    const taskCount = allWeekItems.filter((i) => i.kind === 'task').length;
    return { total, completed, totalMinutes, taskCount };
  }, [visibleItems, allWeekItems]);

  const selectedItem = useMemo(
    () => allWeekItems.find((item) => item.id === selectedItemId) ?? null,
    [allWeekItems, selectedItemId],
  );

  const selectedItemPositioned = useMemo(() => {
    if (!selectedItem) return null;
    const layout = dayLayouts.get(selectedItem.date);
    return layout?.timedItems.find((p) => p.item.id === selectedItem.id) ?? null;
  }, [selectedItem, dayLayouts]);

  const selectedTask = useMemo(() => {
    if (!selectedItem || (selectedItem.kind !== 'task' && selectedItem.kind !== 'exam')) return null;
    return data.tasks.find((t) => t.id === selectedItem.sourceId) ?? null;
  }, [selectedItem, data.tasks]);

  const selectedFocusBlock = useMemo(() => {
    if (!selectedItem || selectedItem.kind !== 'focus' || !selectedItem.sourceId) return null;
    return overrides.focusBlocks.find((b) => b.id === selectedItem.sourceId) ?? null;
  }, [selectedItem, overrides.focusBlocks]);

  const activeInspectorTitle =
    inspectorDraft?.itemId === selectedItem?.id && inspectorDraft.title !== undefined
      ? inspectorDraft.title
      : (selectedItem?.title ?? '');
  const activeInspectorNotes =
    inspectorDraft?.itemId === selectedItem?.id && inspectorDraft.notes !== undefined
      ? inspectorDraft.notes
      : (selectedItem?.notes ?? '');
  const activeInspectorLocation =
    inspectorDraft?.itemId === selectedItem?.id && inspectorDraft.location !== undefined
      ? inspectorDraft.location
      : (selectedItem?.location ?? '');

  const domainOptions = useMemo(
    () => [
      { value: 'life', label: 'Personal' },
      ...(academicsEnabled ? [{ value: 'student', label: 'Academics' }] : []),
      ...(agencyEnabled ? [{ value: 'agency', label: 'Agency' }] : []),
    ],
    [academicsEnabled, agencyEnabled],
  );

  const timeStepOptions = useMemo(() => buildTimeStepOptions(timeFormat), [timeFormat]);

  const currentTimeLine = useMemo(
    () => getCurrentTimeLinePosition(nowClock, HOUR_HEIGHT_PX),
    [nowClock],
  );

  // Tablet 3-day slice centered on effectiveSelectedDayIso
  const tabletDays = useMemo(() => {
    const idx = weekDays.findIndex((d) => d.iso === effectiveSelectedDayIso);
    const startIdx = Math.max(0, Math.min(weekDays.length - 3, idx <= 0 ? 0 : idx - 1));
    return weekDays.slice(startIdx, startIdx + 3);
  }, [weekDays, effectiveSelectedDayIso]);

  const selectedDayMeta = weekDays.find((d) => d.iso === effectiveSelectedDayIso) ?? weekDays[0];

  const handleToggleItem = (item: PlannerItem) => {
    if (item.kind === 'task' || item.kind === 'exam') {
      if (item.sourceId) onToggleTask(item.sourceId);
      return;
    }
    if (item.kind === 'focus' && item.sourceId) {
      commitOverrides((prev) => ({
        ...prev,
        focusBlocks: prev.focusBlocks.map((b) =>
          b.id === item.sourceId ? { ...b, done: !b.done } : b,
        ),
      }));
    }
  };

  const handleRescheduleTime = (
    item: PlannerItem,
    nextDate: string,
    options: {
      startMinutes?: number;
      isAllDay?: boolean;
      durationMin?: number;
      period?: PlannerPeriod;
    },
  ) => {
    const nextPeriod: PlannerPeriod = options.isAllDay
      ? 'all-day'
      : options.period ??
        (typeof options.startMinutes === 'number'
          ? periodFromStartMinutes(options.startMinutes)
          : item.period === 'all-day'
            ? 'morning'
            : item.period);

    const nextDuration =
      typeof options.durationMin === 'number'
        ? options.durationMin
        : options.isAllDay
          ? 0
          : item.durationMin > 0
            ? item.durationMin
            : 45;

    if (item.kind === 'focus' && item.sourceId) {
      const timedPeriod: Exclude<PlannerPeriod, 'all-day'> =
        nextPeriod === 'all-day' ? 'morning' : nextPeriod;
      commitOverrides((prev) => ({
        ...prev,
        focusBlocks: prev.focusBlocks.map((b) =>
          b.id === item.sourceId
            ? {
                ...b,
                date: nextDate,
                period: timedPeriod,
                isAllDay: Boolean(options.isAllDay),
                startMinutes: options.isAllDay ? undefined : options.startMinutes ?? b.startMinutes,
                durationMin: Math.max(15, nextDuration || b.durationMin || 45),
              }
            : b,
        ),
      }));
      return;
    }

    if ((item.kind === 'task' || item.kind === 'exam') && item.sourceId && nextDate !== item.date) {
      onRescheduleTask(item.sourceId, nextDate);
    }

    commitOverrides((prev) => {
      const existing = prev.slots[item.id];
      return {
        ...prev,
        slots: {
          ...prev.slots,
          [item.id]: {
            ...existing,
            period: nextPeriod,
            durationMin: nextDuration,
            startMinutes: options.isAllDay
              ? undefined
              : typeof options.startMinutes === 'number'
                ? options.startMinutes
                : existing?.startMinutes,
          },
        },
      };
    });
  };

  const handleUpdateBlockMeta = (
    item: PlannerItem,
    patch: {
      title?: string;
      notes?: string;
      location?: string;
      domain?: DomainType;
      blockKind?: ScheduledBlockKind;
    },
  ) => {
    if (item.kind === 'focus' && item.sourceId) {
      commitOverrides((prev) => ({
        ...prev,
        focusBlocks: prev.focusBlocks.map((b) =>
          b.id === item.sourceId
            ? {
                ...b,
                ...(patch.title !== undefined ? { title: patch.title.trim() || b.title } : {}),
                ...(patch.notes !== undefined ? { notes: patch.notes.trim() || undefined } : {}),
                ...(patch.location !== undefined
                  ? { location: patch.location.trim() || undefined }
                  : {}),
                ...(patch.domain !== undefined ? { domain: patch.domain } : {}),
                ...(patch.blockKind !== undefined ? { blockKind: patch.blockKind } : {}),
              }
            : b,
        ),
      }));
      return;
    }

    if ((item.kind === 'task' || item.kind === 'exam') && item.sourceId) {
      const taskPatch: Partial<TaskItem> = {};
      if (patch.title !== undefined && patch.title.trim()) taskPatch.title = patch.title.trim();
      if (patch.domain !== undefined) taskPatch.domain = patch.domain;
      if (Object.keys(taskPatch).length > 0) {
        onUpdateTask(item.sourceId, taskPatch);
      }
    }

    if (patch.notes !== undefined) {
      commitOverrides((prev) => {
        const existing = prev.slots[item.id];
        return {
          ...prev,
          slots: {
            ...prev.slots,
            [item.id]: {
              period: existing?.period ?? item.period,
              durationMin: existing?.durationMin ?? item.durationMin,
              startMinutes: existing?.startMinutes ?? item.startMinutes,
              notes: patch.notes?.trim() || undefined,
            },
          },
        };
      });
    }
  };

  const handleDeleteFocusBlock = (blockId: string) => {
    commitOverrides((prev) => ({
      ...prev,
      focusBlocks: prev.focusBlocks.filter((b) => b.id !== blockId),
    }));
    setSelectedItemId(null);
  };

  const openComposer = (
    date: string,
    startMinutes = 9 * 60,
    opts?: { isAllDay?: boolean; kind?: ComposerKind },
  ) => {
    setSelectedItemId(null);
    setComposerState({
      date,
      startMinutes,
      isAllDay: Boolean(opts?.isAllDay),
    });
    if (opts?.kind) setDraftKind(opts.kind);
    setDraftTitle('');
    setDraftLocation('');
    setDraftNotes('');
  };

  const handleSubmitQuickCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!composerState) return;
    const clean = draftTitle.trim();
    if (!clean) return;

    const targetPeriod: PlannerPeriod = composerState.isAllDay
      ? 'all-day'
      : periodFromStartMinutes(composerState.startMinutes);

    if (draftKind === 'task') {
      const taskId = makeSafeId('task');
      onAddTask({
        id: taskId,
        title: clean,
        domain: draftDomain,
        status: 'todo',
        priority: draftPriority,
        dueDate: composerState.date,
        areaId: AREA_BY_DOMAIN[draftDomain],
        isExam: false,
      });
      commitOverrides((prev) => ({
        ...prev,
        slots: {
          ...prev.slots,
          [`task:${taskId}`]: {
            period: targetPeriod,
            durationMin: composerState.isAllDay ? 0 : draftMinutes,
            startMinutes: composerState.isAllDay ? undefined : composerState.startMinutes,
            notes: draftNotes.trim() || undefined,
          },
        },
      }));
    } else {
      const block = createFocusBlock({
        date: composerState.date,
        period: targetPeriod === 'all-day' ? 'morning' : targetPeriod,
        startMinutes: composerState.isAllDay ? undefined : composerState.startMinutes,
        title: clean,
        durationMin: draftMinutes,
        domain: draftDomain,
        blockKind: draftKind,
        location: draftLocation,
        notes: draftNotes,
        isAllDay: composerState.isAllDay,
      });
      commitOverrides((prev) => ({
        ...prev,
        focusBlocks: [...prev.focusBlocks, block],
      }));
    }

    setDraftTitle('');
    setDraftLocation('');
    setDraftNotes('');
    setComposerState(null);
  };

  const categoryTabs: { id: CategoryFilter; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'event', label: 'Events' },
    { id: 'task', label: 'Tasks' },
    { id: 'appointment', label: 'Appointments' },
    { id: 'focus', label: 'Focus' },
  ];

  // Shared vertical day-column renderer for Desktop (7-lane), Tablet (3-lane), and Mobile (1-lane)
  const renderDayColumn = (day: { iso: string; label: string; dayNum: string }) => {
    const layout = dayLayouts.get(day.iso) ?? {
      allDayItems: [],
      timedItems: [],
      freeWindows: [],
    };
    const isToday = day.iso === todayIso;
    const isHoveredDay = hoverSlot?.date === day.iso;
    const isDropDay = dropPreview?.date === day.iso && !dropPreview.isAllDay;

    return (
      <div
        key={`lane:${day.iso}`}
        data-week-lane={day.iso}
        onMouseMove={(e) => {
          if (dragItemId) return;
          const target = e.target as HTMLElement;
          if (target.closest('[data-schedule-block="true"]')) {
            if (hoverSlot) setHoverSlot(null);
            return;
          }
          const rect = e.currentTarget.getBoundingClientRect();
          const snapped = computeMinutesFromPointerY(e.clientY - rect.top, HOUR_HEIGHT_PX, 30);
          if (!hoverSlot || hoverSlot.date !== day.iso || hoverSlot.startMinutes !== snapped) {
            setHoverSlot({ date: day.iso, startMinutes: snapped });
          }
        }}
        onMouseLeave={() => {
          if (hoverSlot?.date === day.iso) setHoverSlot(null);
        }}
        onClick={(e) => {
          const target = e.target as HTMLElement;
          if (target.closest('[data-schedule-block="true"]')) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const snapped = computeMinutesFromPointerY(e.clientY - rect.top, HOUR_HEIGHT_PX, 30);
          setSelectedDayIso(day.iso);
          openComposer(day.iso, snapped, { isAllDay: false });
        }}
        onDragOver={(e) => {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
          const rect = e.currentTarget.getBoundingClientRect();
          const snapped = computeMinutesFromPointerY(e.clientY - rect.top, HOUR_HEIGHT_PX, 15);
          if (
            !dropPreview ||
            dropPreview.date !== day.iso ||
            dropPreview.startMinutes !== snapped ||
            dropPreview.isAllDay
          ) {
            setDropPreview({ date: day.iso, startMinutes: snapped, isAllDay: false });
          }
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) {
            if (dropPreview?.date === day.iso) setDropPreview(null);
          }
        }}
        onDrop={(e) => {
          e.preventDefault();
          const droppedId = e.dataTransfer.getData('text/plain') || dragItemId;
          const rect = e.currentTarget.getBoundingClientRect();
          const snapped = computeMinutesFromPointerY(e.clientY - rect.top, HOUR_HEIGHT_PX, 15);
          setDragItemId(null);
          setDropPreview(null);
          const moved = allWeekItems.find((it) => it.id === droppedId);
          if (moved) {
            handleRescheduleTime(moved, day.iso, {
              startMinutes: snapped,
              isAllDay: false,
            });
          }
        }}
        style={{ height: `${TOTAL_GRID_HEIGHT_PX}px` }}
        className={`relative border-r last:border-r-0 border-[var(--border-subtle)] select-none cursor-crosshair ${
          isToday ? 'bg-[var(--accent-primary-soft)]/[0.18]' : 'bg-transparent'
        }`}
      >
        {/* Architectural hour + half-hour lines */}
        {HOURS_AXIS.map((hour, idx) => (
          <div
            key={hour}
            style={{ top: `${idx * HOUR_HEIGHT_PX}px`, height: `${HOUR_HEIGHT_PX}px` }}
            className="pointer-events-none absolute inset-x-0 border-t first:border-t-0 border-[var(--border-subtle)]"
          >
            <div
              style={{ top: `${HOUR_HEIGHT_PX / 2}px` }}
              className="absolute inset-x-0 border-t border-dashed border-[var(--border-subtle)]/40"
            />
          </div>
        ))}

        {/* Quiet open-window labels for large (>=2h) open periods */}
        {layout.freeWindows.map((win) => (
          <div
            key={`free:${day.iso}:${win.startMinutes}`}
            style={{ top: `${win.topPx + 5}px` }}
            className="pointer-events-none absolute right-2 text-[10px] font-mono tabular-nums text-[var(--text-faint)]/65"
          >
            {formatMinutesCompact(win.durationMin)} open
          </div>
        ))}

        {/* Hover empty-slot quick-create cue */}
        {isHoveredDay && !dragItemId && hoverSlot && (
          <div
            style={{
              top: `${((hoverSlot.startMinutes - TIMELINE_START_MINUTES) / 60) * HOUR_HEIGHT_PX}px`,
              height: `${HOUR_HEIGHT_PX / 2}px`,
            }}
            className="pointer-events-none absolute inset-x-1 z-10 flex items-center justify-between rounded-[5px] border border-dashed border-[var(--accent-primary)]/45 bg-[var(--accent-primary-soft)]/50 px-2 text-[10.5px] font-mono tabular-nums text-[var(--accent-primary)]"
          >
            <span>+ {minutesToTimeLabel(hoverSlot.startMinutes, timeFormat)}</span>
            <span className="font-sans text-[10px] opacity-80">Schedule</span>
          </div>
        )}

        {/* Active Drag-and-Drop Ghost Target */}
        {isDropDay && dropPreview && (
          <div
            style={{
              top: `${((dropPreview.startMinutes - TIMELINE_START_MINUTES) / 60) * HOUR_HEIGHT_PX}px`,
              height: `${HOUR_HEIGHT_PX}px`,
            }}
            className="pointer-events-none absolute inset-x-1 z-20 flex items-start justify-between rounded-[6px] border border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] px-2 py-1 text-[11px] font-mono tabular-nums text-[var(--accent-primary)]"
          >
            <span>Move to {minutesToTimeLabel(dropPreview.startMinutes, timeFormat)}</span>
          </div>
        )}

        {/* Live Current-Time Line (Today only) */}
        {isToday && currentTimeLine.visible && (
          <div
            data-now-indicator="true"
            style={{ top: `${currentTimeLine.topPx}px` }}
            className="pointer-events-none absolute inset-x-0 z-30 flex items-center"
          >
            <span className="-ml-1 h-2 w-2 rounded-full bg-[var(--accent-primary)] ring-2 ring-[var(--bg-canvas)]" />
            <div className="h-[1.5px] flex-1 bg-[var(--accent-primary)]" />
          </div>
        )}

        {/* Timed Scheduled Blocks */}
        {layout.timedItems.map((pos: PositionedScheduleItem) => {
          const { item } = pos;
          const isSelected = selectedItemId === item.id;
          const styles = getCategorySurfaceStyles(item.scheduleCategory, item.completed, isSelected);
          const isCompact = pos.heightPx < 42;
          const isTall = pos.heightPx >= 72;
          const timeText = pos.hasExplicitTime
            ? minutesToTimeLabel(pos.startMinutes, timeFormat)
            : `~${minutesToTimeLabel(pos.startMinutes, timeFormat)}`;

          return (
            <div
              key={item.id}
              data-schedule-block="true"
              data-schedule-category={item.scheduleCategory}
              draggable={item.canChangePeriod || item.canReschedule}
              onDragStart={(e) => {
                e.stopPropagation();
                e.dataTransfer.setData('text/plain', item.id);
                e.dataTransfer.effectAllowed = 'move';
                setDragItemId(item.id);
                setHoverSlot(null);
              }}
              onDragEnd={() => {
                setDragItemId(null);
                setDropPreview(null);
              }}
              onClick={(e) => {
                e.stopPropagation();
                setSelectedDayIso(day.iso);
                setSelectedItemId((cur) => (cur === item.id ? null : item.id));
              }}
              style={{
                top: `${pos.topPx + 1}px`,
                height: `${Math.max(24, pos.heightPx - 2)}px`,
                left: `calc(${pos.leftPct}% + 3px)`,
                width: `calc(${pos.widthPct}% - 6px)`,
              }}
              className={`group absolute z-20 flex flex-col overflow-hidden rounded-[6px] border px-2 py-1 text-left transition-colors cursor-pointer ${styles.containerClass}`}
            >
              {/* Refined left accent hairline inside border */}
              <span
                aria-hidden="true"
                style={{ backgroundColor: styles.accentColor }}
                className="absolute inset-y-1 left-0.5 w-[2px] rounded-full opacity-85"
              />

              <div className="pl-1.5 flex flex-col min-h-0 flex-1 justify-between">
                {isCompact ? (
                  <div className="flex items-center gap-1.5 min-w-0">
                    {item.canToggle ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleItem(item);
                        }}
                        aria-label={`Toggle ${item.title}`}
                        className="shrink-0 cursor-pointer"
                      >
                        <StatusGlyph status={item.completed ? 'done' : 'todo'} className="h-3 w-3" />
                      </button>
                    ) : (
                      <span style={{ color: styles.accentColor }}>
                        {renderItemIcon(item, 'h-3 w-3 shrink-0')}
                      </span>
                    )}
                    <span className="shrink-0 font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
                      {timeText}
                    </span>
                    <span
                      className={`truncate text-[11.5px] font-medium ${
                        item.completed
                          ? 'line-through text-[var(--text-muted)]'
                          : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {item.title}
                    </span>
                  </div>
                ) : (
                  <>
                    <div className="flex items-start gap-1.5 min-w-0">
                      {item.canToggle ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleItem(item);
                          }}
                          aria-label={`Toggle ${item.title}`}
                          className="mt-0.5 shrink-0 cursor-pointer"
                        >
                          <StatusGlyph status={item.completed ? 'done' : 'todo'} className="h-3.5 w-3.5" />
                        </button>
                      ) : (
                        <span className="mt-0.5 shrink-0" style={{ color: styles.accentColor }}>
                          {renderItemIcon(item, 'h-3.5 w-3.5 shrink-0')}
                        </span>
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1 text-[10px] font-mono tabular-nums">
                          <span className="truncate text-[var(--text-muted)]">
                            {pos.hasExplicitTime
                              ? formatTimeRangeCompact(pos.startMinutes, item.durationMin, timeFormat)
                              : `${timeText} · ${item.durationMin}m`}
                          </span>
                          <span
                            className="shrink-0 font-sans font-medium uppercase tracking-[0.04em] text-[9.5px]"
                            style={{ color: styles.tagColor }}
                          >
                            {itemDisplayTag(item)}
                          </span>
                        </div>
                        <p
                          className={`mt-0.5 text-[12px] font-medium leading-tight ${
                            isTall ? 'line-clamp-2' : 'truncate'
                          } ${
                            item.completed
                              ? 'line-through text-[var(--text-muted)]'
                              : 'text-[var(--text-primary)]'
                          }`}
                        >
                          {item.title}
                        </p>
                      </div>
                    </div>

                    {isTall && (
                      <p className="truncate pl-5 text-[10.5px] text-[var(--text-muted)]">
                        {item.location || item.subtitle}
                      </p>
                    )}
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  // Shared All-Day cell renderer
  const renderAllDayCell = (day: { iso: string; label: string; dayNum: string }) => {
    const layout = dayLayouts.get(day.iso);
    const allDayItems = layout?.allDayItems ?? [];
    const isToday = day.iso === todayIso;
    const isDropTarget = dropPreview?.date === day.iso && dropPreview.isAllDay;

    return (
      <div
        key={`allday:${day.iso}`}
        onDragOver={(e) => {
          e.preventDefault();
          if (!dropPreview || dropPreview.date !== day.iso || !dropPreview.isAllDay) {
            setDropPreview({ date: day.iso, startMinutes: 9 * 60, isAllDay: true });
          }
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) {
            if (dropPreview?.date === day.iso && dropPreview.isAllDay) setDropPreview(null);
          }
        }}
        onDrop={(e) => {
          e.preventDefault();
          const droppedId = e.dataTransfer.getData('text/plain') || dragItemId;
          setDragItemId(null);
          setDropPreview(null);
          const moved = allWeekItems.find((it) => it.id === droppedId);
          if (moved) {
            handleRescheduleTime(moved, day.iso, { isAllDay: true });
          }
        }}
        className={`group min-h-[44px] border-r last:border-r-0 border-[var(--border-subtle)] px-1.5 py-1.5 flex flex-col gap-1 transition-colors ${
          isDropTarget
            ? 'bg-[var(--accent-primary-soft)]'
            : isToday
              ? 'bg-[var(--accent-primary-soft)]/[0.18]'
              : ''
        }`}
      >
        {allDayItems.map((item) => {
          const isSelected = selectedItemId === item.id;
          const styles = getCategorySurfaceStyles(item.scheduleCategory, item.completed, isSelected);
          return (
            <button
              key={item.id}
              type="button"
              draggable={item.canChangePeriod || item.canReschedule}
              onDragStart={(e) => {
                e.dataTransfer.setData('text/plain', item.id);
                e.dataTransfer.effectAllowed = 'move';
                setDragItemId(item.id);
              }}
              onDragEnd={() => {
                setDragItemId(null);
                setDropPreview(null);
              }}
              onClick={() => setSelectedItemId((cur) => (cur === item.id ? null : item.id))}
              className={`flex w-full items-center gap-1.5 rounded-[5px] border px-1.5 py-0.5 text-left text-[11px] font-medium transition-colors cursor-pointer ${styles.containerClass}`}
            >
              <span style={{ color: styles.accentColor }}>
                {renderItemIcon(item, 'h-3 w-3 shrink-0')}
              </span>
              <span
                className={`truncate ${
                  item.completed ? 'line-through text-[var(--text-muted)]' : 'text-[var(--text-primary)]'
                }`}
              >
                {item.title}
              </span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => openComposer(day.iso, 9 * 60, { isAllDay: true, kind: 'event' })}
          aria-label={`Add all-day item on ${day.iso}`}
          className="mt-auto inline-flex items-center gap-1 rounded px-1 py-0.5 text-[10.5px] text-[var(--text-faint)] opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-opacity cursor-pointer"
        >
          <Plus className="h-2.5 w-2.5" />
          <span>All-day</span>
        </button>
      </div>
    );
  };

  // Shared Day Column Header renderer
  const renderDayHeader = (day: { iso: string; label: string; dayNum: string }) => {
    const summary = daySummaries.find((d) => d.iso === day.iso);
    const isToday = day.iso === todayIso;
    const isSelected = day.iso === effectiveSelectedDayIso;
    const total = summary?.totalItems ?? 0;
    const committed = summary?.committedMinutes ?? 0;

    return (
      <div
        key={`hdr:${day.iso}`}
        data-week-day={day.iso}
        className={`relative flex flex-col gap-1 border-r last:border-r-0 border-[var(--border-subtle)] px-3 py-2.5 transition-colors ${
          isToday
            ? 'bg-[var(--accent-primary-soft)]/55'
            : isSelected
              ? 'bg-[var(--bg-active)]/40'
              : 'bg-[var(--bg-surface)]'
        }`}
      >
        {isToday && (
          <span
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-[2px] bg-[var(--accent-primary)]"
          />
        )}
        <div className="flex items-center justify-between gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedDayIso(day.iso)}
            className="flex items-center gap-2 min-w-0 text-left cursor-pointer"
          >
            <span
              className={`text-[12px] font-semibold uppercase tracking-[0.04em] ${
                isToday ? 'text-[var(--accent-primary)]' : 'text-[var(--text-muted)]'
              }`}
            >
              {day.label}
            </span>
            <span
              data-num=""
              className={`inline-flex h-6 min-w-6 items-center justify-center rounded-md px-1 font-mono text-[13px] font-semibold tabular-nums ${
                isToday
                  ? 'bg-[var(--accent-primary)] text-[var(--text-on-accent)]'
                  : 'text-[var(--text-primary)]'
              }`}
            >
              {day.dayNum}
            </span>
          </button>

          <button
            type="button"
            onClick={() => openComposer(day.iso, 9 * 60)}
            aria-label={`Schedule item on ${day.label} ${day.dayNum}`}
            className="inline-flex h-6 w-6 items-center justify-center rounded text-[var(--text-faint)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
          <span>{total === 0 ? 'Open day' : `${total} ${total === 1 ? 'block' : 'blocks'}`}</span>
          <span>{committed > 0 ? formatMinutesCompact(committed) : ''}</span>
        </div>
      </div>
    );
  };

  // Shared Left Time Axis gutter
  const renderTimeGutter = () => (
    <div
      style={{ height: `${TOTAL_GRID_HEIGHT_PX}px` }}
      className="relative border-r border-[var(--border-subtle)] bg-[var(--bg-sunken)]/45 select-none"
    >
      {HOURS_AXIS.map((hour, idx) => (
        <div
          key={`axis:${hour}`}
          style={{ top: `${idx * HOUR_HEIGHT_PX}px` }}
          className="absolute inset-x-0 pr-2 text-right"
        >
          <span
            data-num=""
            className={`inline-block font-mono text-[10.5px] tabular-nums text-[var(--text-faint)] ${
              idx === 0 ? 'translate-y-1' : '-translate-y-2'
            }`}
          >
            {formatHourAxisLabel(hour, timeFormat)}
          </span>
        </div>
      ))}

      {isViewingCurrentWeek && currentTimeLine.visible && (
        <div
          style={{ top: `${currentTimeLine.topPx}px` }}
          className="pointer-events-none absolute right-1.5 z-30 -translate-y-1/2 rounded bg-[var(--accent-primary)] px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-[var(--text-on-accent)]"
        >
          {minutesToTimeLabel(currentTimeLine.minutes, timeFormat)}
        </div>
      )}
    </div>
  );

  return (
    <div className="flex flex-col gap-3 pb-4">
      {/* Editorial Week Toolbar */}
      <header className="flex flex-col gap-3 border-b border-[var(--border-subtle)] pb-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 min-w-0">
            <div className="flex items-center gap-2.5">
              <CalendarDays className="h-5 w-5 text-[var(--accent-primary)] shrink-0" strokeWidth={1.75} />
              <h2 className="text-[22px] sm:text-[26px] font-semibold tracking-[-0.025em] text-[var(--text-primary)]">
                This week
              </h2>
            </div>
            <span
              data-num=""
              className="font-mono text-[13px] font-medium tabular-nums text-[var(--text-secondary)]"
            >
              {weekRangeLabel}
            </span>
            <span className="text-[12px] text-[var(--text-muted)] font-mono tabular-nums">
              {weekTotals.total} scheduled · {formatMinutesCompact(weekTotals.totalMinutes)} committed ·{' '}
              {weekTotals.completed} done
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Week Step Controls */}
            <div className="inline-flex items-center rounded-[var(--radius-control)] border border-[var(--border-default)] bg-[var(--bg-surface)] p-0.5">
              <IconButton
                size="xs"
                aria-label="Previous week"
                onClick={() => setAnchorIso((cur) => shiftWeekAnchor(cur, -1))}
              >
                <ArrowLeft className="h-3.5 w-3.5" />
              </IconButton>
              <button
                type="button"
                onClick={() => {
                  setAnchorIso(todayIso);
                  setSelectedDayIso(todayIso);
                }}
                className={`px-2.5 py-1 text-[12px] font-medium rounded-[5px] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isViewingCurrentWeek
                    ? 'text-[var(--text-primary)] bg-[var(--bg-active)]'
                    : 'text-[var(--accent-primary)] bg-[var(--accent-primary-soft)] hover:bg-[var(--accent-primary)] hover:text-[var(--text-on-accent)]'
                }`}
              >
                Today
              </button>
              <IconButton
                size="xs"
                aria-label="Next week"
                onClick={() => setAnchorIso((cur) => shiftWeekAnchor(cur, 1))}
              >
                <ArrowRight className="h-3.5 w-3.5" />
              </IconButton>
            </div>

            {/* Toggle visibility of Scheduled Tasks */}
            <button
              type="button"
              role="switch"
              aria-checked={showTasks}
              onClick={() => setShowTasks((cur) => !cur)}
              className={`inline-flex h-8 items-center gap-2 rounded-[var(--radius-control)] border px-2.5 text-[12px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                showTasks
                  ? 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
                  : 'border-[var(--border-subtle)] bg-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <span
                aria-hidden="true"
                className={`inline-flex h-3.5 w-3.5 items-center justify-center rounded-[3px] border transition-colors ${
                  showTasks
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--text-on-accent)]'
                    : 'border-[var(--border-default)] bg-transparent'
                }`}
              >
                {showTasks && <Check className="h-2.5 w-2.5" strokeWidth={2.5} />}
              </span>
              <span>Show tasks</span>
              {weekTotals.taskCount > 0 && (
                <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                  {weekTotals.taskCount}
                </span>
              )}
            </button>

            <ActionButton
              size="sm"
              variant="primary"
              icon={<Plus className="h-3.5 w-3.5" />}
              onClick={() => openComposer(effectiveSelectedDayIso, 9 * 60)}
            >
              New block
            </ActionButton>
          </div>
        </div>

        {/* Category Filter Tabs + Architectural Visual Legend */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1" role="tablist" aria-label="Schedule category filter">
            {categoryTabs.map((tab) => {
              const active = categoryFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setCategoryFilter(tab.id)}
                  className={`rounded-md px-2.5 py-1 text-[12px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--bg-active)] text-[var(--text-primary)] border border-[var(--border-strong)]'
                      : 'border border-transparent text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="hidden sm:flex items-center gap-4 text-[11.5px] text-[var(--text-muted)]">
            <span className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="h-2.5 w-1 rounded-full bg-[var(--entity-student)]"
              />
              Events
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="h-2.5 w-1 rounded-full bg-[var(--text-secondary)]"
              />
              Tasks
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="h-2.5 w-1 rounded-full bg-[var(--entity-agency)]"
              />
              Appointments
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="h-2.5 w-1 rounded-full bg-[var(--accent-primary)]"
              />
              Focus
            </span>
          </div>
        </div>
      </header>

      {/* Mobile & Tablet Day-Strip Selector (<1024px) */}
      <div className="lg:hidden grid grid-cols-7 gap-1 rounded-[var(--radius-surface)] border border-[var(--border-default)] bg-[var(--bg-surface)] p-1.5">
        {daySummaries.map((day) => {
          const isSelected = day.iso === effectiveSelectedDayIso;
          const isToday = day.iso === todayIso;
          return (
            <button
              key={day.iso}
              type="button"
              onClick={() => setSelectedDayIso(day.iso)}
              className={`flex flex-col items-center gap-0.5 rounded-md py-1.5 text-center transition-colors cursor-pointer ${
                isSelected
                  ? 'bg-[var(--accent-primary)] text-[var(--text-on-accent)]'
                  : isToday
                    ? 'bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              <span className="text-[10.5px] font-medium uppercase">{day.label.slice(0, 2)}</span>
              <span data-num="" className="font-mono text-[13px] font-semibold tabular-nums">
                {day.dayNum}
              </span>
              <span className="font-mono text-[10px] tabular-nums opacity-75">
                {day.totalItems > 0 ? day.totalItems : '–'}
              </span>
            </button>
          );
        })}
      </div>

      {/* Main Workspace: Vertical Time Grid + Optional Side Inspector */}
      <div className="flex flex-col xl:flex-row gap-4 items-start">
        <div className="w-full min-w-0 flex-1 overflow-hidden rounded-[var(--radius-panel)] border border-[var(--border-default)] bg-[var(--bg-surface)]">
          {/* Desktop 7-Lane Schedule (>=1024px) */}
          <div className="hidden lg:block">
            <div
              ref={timelineScrollRef}
              className="max-h-[calc(100vh-230px)] min-h-[540px] overflow-y-auto overflow-x-auto"
            >
              <div className="min-w-[920px]">
                {/* Sticky Header + All-day Band */}
                <div className="sticky top-0 z-30 bg-[var(--bg-surface)] border-b border-[var(--border-default)]">
                  <div className="grid grid-cols-[64px_repeat(7,minmax(0,1fr))] border-b border-[var(--border-subtle)]">
                    <div className="flex flex-col justify-end border-r border-[var(--border-subtle)] bg-[var(--bg-sunken)]/60 px-2 py-2 text-right">
                      <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--text-faint)]">
                        GMT{nowClock.getTimezoneOffset() <= 0 ? '+' : '-'}
                        {Math.abs(Math.round(nowClock.getTimezoneOffset() / 60))}
                      </span>
                    </div>
                    {weekDays.map((day) => renderDayHeader(day))}
                  </div>

                  {/* All-Day Strip */}
                  <div className="grid grid-cols-[64px_repeat(7,minmax(0,1fr))] bg-[var(--bg-sunken)]/35">
                    <div className="flex items-center justify-end border-r border-[var(--border-subtle)] px-2 py-2">
                      <span className="text-[10.5px] font-medium text-[var(--text-muted)]">
                        All-day
                      </span>
                    </div>
                    {weekDays.map((day) => renderAllDayCell(day))}
                  </div>
                </div>

                {/* 7-Lane Vertical Hourly Grid */}
                <div className="grid grid-cols-[64px_repeat(7,minmax(0,1fr))]">
                  {renderTimeGutter()}
                  {weekDays.map((day) => renderDayColumn(day))}
                </div>
              </div>
            </div>
          </div>

          {/* Tablet 3-Lane Vertical Schedule (768px..1023px) */}
          <div className="hidden md:block lg:hidden">
            <div className="max-h-[70vh] min-h-[480px] overflow-y-auto">
              <div className="sticky top-0 z-30 bg-[var(--bg-surface)] border-b border-[var(--border-default)]">
                <div className="grid grid-cols-[60px_repeat(3,minmax(0,1fr))] border-b border-[var(--border-subtle)]">
                  <div className="border-r border-[var(--border-subtle)] bg-[var(--bg-sunken)]/60 px-2 py-2" />
                  {tabletDays.map((day) => renderDayHeader(day))}
                </div>
                <div className="grid grid-cols-[60px_repeat(3,minmax(0,1fr))] bg-[var(--bg-sunken)]/35">
                  <div className="flex items-center justify-end border-r border-[var(--border-subtle)] px-2 py-2">
                    <span className="text-[10px] font-medium text-[var(--text-muted)]">All-day</span>
                  </div>
                  {tabletDays.map((day) => renderAllDayCell(day))}
                </div>
              </div>
              <div className="grid grid-cols-[60px_repeat(3,minmax(0,1fr))]">
                {renderTimeGutter()}
                {tabletDays.map((day) => renderDayColumn(day))}
              </div>
            </div>
          </div>

          {/* Mobile Single-Day Vertical Schedule (<768px) */}
          <div className="md:hidden">
            <div className="max-h-[70vh] min-h-[440px] overflow-y-auto">
              <div className="sticky top-0 z-30 bg-[var(--bg-surface)] border-b border-[var(--border-default)]">
                <div className="grid grid-cols-[56px_minmax(0,1fr)] border-b border-[var(--border-subtle)]">
                  <div className="border-r border-[var(--border-subtle)] bg-[var(--bg-sunken)]/60 px-1.5 py-2" />
                  {renderDayHeader(selectedDayMeta)}
                </div>
                <div className="grid grid-cols-[56px_minmax(0,1fr)] bg-[var(--bg-sunken)]/35">
                  <div className="flex items-center justify-end border-r border-[var(--border-subtle)] px-1.5 py-2">
                    <span className="text-[10px] font-medium text-[var(--text-muted)]">All-day</span>
                  </div>
                  {renderAllDayCell(selectedDayMeta)}
                </div>
              </div>
              <div className="grid grid-cols-[56px_minmax(0,1fr)]">
                {renderTimeGutter()}
                {renderDayColumn(selectedDayMeta)}
              </div>
            </div>
          </div>
        </div>

        {/* Selected Item Inspector Panel (Right Rail on xl+, Stacked below on smaller) */}
        {selectedItem && (
          <aside
            aria-label="Scheduled item details"
            className="w-full xl:w-[340px] shrink-0 rounded-[var(--radius-panel)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-4 space-y-4"
          >
            <div className="flex items-start justify-between gap-2.5">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)]"
                  style={{ color: `var(--entity-${selectedItem.entityTone})` }}
                >
                  {renderItemIcon(selectedItem)}
                </span>
                <div className="min-w-0">
                  <span className="block text-[10.5px] font-semibold uppercase tracking-[0.05em] text-[var(--text-muted)]">
                    {itemDisplayTag(selectedItem)}
                  </span>
                  <span className="block font-mono text-[11.5px] tabular-nums text-[var(--text-secondary)]">
                    {selectedItem.date}
                    {selectedItem.period !== 'all-day' && selectedItemPositioned
                      ? ` · ${formatTimeRangeCompact(
                          selectedItemPositioned.startMinutes,
                          selectedItem.durationMin,
                          timeFormat,
                        )}`
                      : ' · All-day'}
                  </span>
                </div>
              </div>
              <IconButton
                size="xs"
                aria-label="Close item inspector"
                onClick={() => setSelectedItemId(null)}
              >
                <X className="h-3.5 w-3.5" />
              </IconButton>
            </div>

            {/* Editable Title for Tasks & Custom Blocks */}
            {selectedTask || selectedFocusBlock ? (
              <div className="space-y-1">
                <label className="text-[11px] font-medium text-[var(--text-muted)]">Title</label>
                <input
                  type="text"
                  value={activeInspectorTitle}
                  onChange={(e) =>
                    setInspectorDraft((cur) => ({
                      ...(cur?.itemId === selectedItem.id ? cur : { itemId: selectedItem.id }),
                      title: e.target.value,
                    }))
                  }
                  onBlur={() => {
                    handleUpdateBlockMeta(selectedItem, { title: activeInspectorTitle });
                    setInspectorDraft((cur) =>
                      cur?.itemId === selectedItem.id ? { ...cur, title: undefined } : cur,
                    );
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.currentTarget.blur();
                    }
                  }}
                  className="ui-input h-8 w-full px-2.5 text-[13px] font-medium"
                />
              </div>
            ) : (
              <div>
                <h3 className="text-[15px] font-semibold text-[var(--text-primary)]">
                  {selectedItem.title}
                </h3>
                <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
                  {selectedItem.subtitle}
                </p>
              </div>
            )}

            {/* Quick Completion + Focus Timer */}
            <div className="flex flex-wrap items-center gap-2">
              {selectedItem.canToggle && (
                <ActionButton
                  size="xs"
                  variant={selectedItem.completed ? 'secondary' : 'primary'}
                  onClick={() => handleToggleItem(selectedItem)}
                >
                  {selectedItem.completed ? 'Mark open' : 'Complete'}
                </ActionButton>
              )}
              {onOpenFocusTimer && (
                <ActionButton size="xs" variant="secondary" onClick={onOpenFocusTimer}>
                  Start focus timer
                </ActionButton>
              )}
              <ActionButton
                size="xs"
                variant="ghost"
                icon={<ArrowUpRight className="h-3 w-3" />}
                onClick={() => onNavigate(selectedItem.targetView)}
              >
                Open module
              </ActionButton>
            </div>

            {/* Time & Duration Controls */}
            <div className="space-y-3 border-t border-[var(--border-subtle)] pt-3">
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-[var(--text-muted)]">
                    Start time
                  </label>
                  <PillSelect
                    aria-label="Scheduled start time"
                    value={
                      selectedItem.period === 'all-day'
                        ? 'all-day'
                        : String(
                            selectedItem.startMinutes ??
                              selectedItemPositioned?.startMinutes ??
                              9 * 60,
                          )
                    }
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === 'all-day') {
                        handleRescheduleTime(selectedItem, selectedItem.date, { isAllDay: true });
                      } else {
                        handleRescheduleTime(selectedItem, selectedItem.date, {
                          startMinutes: Number(val),
                          isAllDay: false,
                        });
                      }
                    }}
                    options={[
                      { value: 'all-day', label: 'All-day' },
                      ...timeStepOptions,
                    ]}
                    className="w-full"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-[var(--text-muted)]">
                    Duration
                  </label>
                  <PillSelect
                    aria-label="Scheduled duration"
                    disabled={selectedItem.period === 'all-day'}
                    value={String(selectedItem.durationMin > 0 ? selectedItem.durationMin : 45)}
                    onChange={(e) =>
                      handleRescheduleTime(selectedItem, selectedItem.date, {
                        startMinutes:
                          selectedItem.startMinutes ??
                          selectedItemPositioned?.startMinutes ??
                          9 * 60,
                        durationMin: Number(e.target.value),
                        isAllDay: false,
                      })
                    }
                    options={DURATION_OPTIONS}
                    className="w-full"
                  />
                </div>
              </div>

              {/* Quick Time Shift Buttons */}
              {selectedItem.period !== 'all-day' && selectedItemPositioned && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-[var(--text-muted)] mr-1">Shift:</span>
                  {[
                    { label: '-30m', delta: -30 },
                    { label: '+30m', delta: 30 },
                    { label: '+1h', delta: 60 },
                  ].map((shift) => {
                    const nextMin = Math.max(
                      TIMELINE_START_MINUTES,
                      Math.min(
                        TIMELINE_END_MINUTES - 15,
                        selectedItemPositioned.startMinutes + shift.delta,
                      ),
                    );
                    return (
                      <button
                        key={shift.label}
                        type="button"
                        onClick={() =>
                          handleRescheduleTime(selectedItem, selectedItem.date, {
                            startMinutes: nextMin,
                            isAllDay: false,
                          })
                        }
                        className="rounded border border-[var(--border-subtle)] px-2 py-0.5 font-mono text-[11px] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                      >
                        {shift.label}
                      </button>
                    );
                  })}
                  {selectedItem.canReschedule && (
                    <button
                      type="button"
                      onClick={() =>
                        handleRescheduleTime(selectedItem, addDaysIso(selectedItem.date, 1), {
                          startMinutes: selectedItemPositioned.startMinutes,
                          isAllDay: false,
                        })
                      }
                      className="rounded border border-[var(--border-subtle)] px-2 py-0.5 font-mono text-[11px] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                    >
                      +1 day
                    </button>
                  )}
                </div>
              )}

              {/* Day Reschedule Selector */}
              {selectedItem.canReschedule && (
                <div className="space-y-1.5">
                  <label className="text-[11px] font-medium text-[var(--text-muted)]">
                    Move to day
                  </label>
                  <div className="grid grid-cols-7 gap-1">
                    {weekDays.map((d) => {
                      const active = selectedItem.date === d.iso;
                      return (
                        <button
                          key={d.iso}
                          type="button"
                          onClick={() =>
                            handleRescheduleTime(selectedItem, d.iso, {
                              startMinutes:
                                selectedItem.period === 'all-day'
                                  ? undefined
                                  : selectedItem.startMinutes ??
                                    selectedItemPositioned?.startMinutes,
                              isAllDay: selectedItem.period === 'all-day',
                            })
                          }
                          className={`rounded py-1 font-mono text-[10.5px] border text-center transition-colors cursor-pointer ${
                            active
                              ? 'border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)] font-semibold'
                              : 'border-[var(--border-subtle)] text-[var(--text-muted)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {d.label.slice(0, 2)}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Category/Priority/Domain controls */}
              {selectedTask && (
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-[var(--text-muted)]">
                      Priority
                    </label>
                    <PillSelect
                      aria-label="Selected task priority"
                      value={selectedTask.priority}
                      onChange={(e) =>
                        onUpdateTask(selectedTask.id, { priority: e.target.value as TaskPriority })
                      }
                      options={[
                        { value: 'now', label: 'Now' },
                        { value: 'high', label: 'High' },
                        { value: 'normal', label: 'Standard' },
                        { value: 'quick', label: 'Quick' },
                      ]}
                      className="w-full"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-[var(--text-muted)]">
                      Domain
                    </label>
                    <PillSelect
                      aria-label="Selected task domain"
                      value={selectedTask.domain}
                      onChange={(e) =>
                        onUpdateTask(selectedTask.id, { domain: e.target.value as DomainType })
                      }
                      options={domainOptions}
                      className="w-full"
                    />
                  </div>
                </div>
              )}

              {selectedFocusBlock && (
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-[var(--text-muted)]">
                      Type
                    </label>
                    <PillSelect
                      aria-label="Block type"
                      value={selectedFocusBlock.blockKind ?? 'focus'}
                      onChange={(e) =>
                        handleUpdateBlockMeta(selectedItem, {
                          blockKind: e.target.value as ScheduledBlockKind,
                        })
                      }
                      options={[
                        { value: 'event', label: 'Event' },
                        { value: 'appointment', label: 'Appointment' },
                        { value: 'focus', label: 'Focus block' },
                      ]}
                      className="w-full"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-[var(--text-muted)]">
                      Domain
                    </label>
                    <PillSelect
                      aria-label="Block domain"
                      value={selectedFocusBlock.domain}
                      onChange={(e) =>
                        handleUpdateBlockMeta(selectedItem, {
                          domain: e.target.value as DomainType,
                        })
                      }
                      options={domainOptions}
                      className="w-full"
                    />
                  </div>
                </div>
              )}

              {selectedFocusBlock && (
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-[var(--text-muted)] flex items-center gap-1">
                    <MapPin className="h-3 w-3" />
                    Location / Context
                  </label>
                  <input
                    type="text"
                    value={activeInspectorLocation}
                    onChange={(e) =>
                      setInspectorDraft((cur) => ({
                        ...(cur?.itemId === selectedItem.id ? cur : { itemId: selectedItem.id }),
                        location: e.target.value,
                      }))
                    }
                    onBlur={() => {
                      handleUpdateBlockMeta(selectedItem, { location: activeInspectorLocation });
                      setInspectorDraft((cur) =>
                        cur?.itemId === selectedItem.id ? { ...cur, location: undefined } : cur,
                      );
                    }}
                    placeholder="Room, link, or context"
                    className="ui-input h-8 w-full px-2.5 text-[12px]"
                  />
                </div>
              )}

              <div className="space-y-1">
                <label className="text-[11px] font-medium text-[var(--text-muted)]">Notes</label>
                <textarea
                  rows={2}
                  value={activeInspectorNotes}
                  onChange={(e) =>
                    setInspectorDraft((cur) => ({
                      ...(cur?.itemId === selectedItem.id ? cur : { itemId: selectedItem.id }),
                      notes: e.target.value,
                    }))
                  }
                  onBlur={() => {
                    handleUpdateBlockMeta(selectedItem, { notes: activeInspectorNotes });
                    setInspectorDraft((cur) =>
                      cur?.itemId === selectedItem.id ? { ...cur, notes: undefined } : cur,
                    );
                  }}
                  placeholder="Add agenda or block notes..."
                  className="ui-input w-full px-2.5 py-1.5 text-[12px] resize-none"
                />
              </div>
            </div>

            {/* Delete Control */}
            {(selectedFocusBlock || selectedTask) && (
              <div className="flex justify-end border-t border-[var(--border-subtle)] pt-3">
                <ActionButton
                  size="xs"
                  variant="danger"
                  icon={<Trash2 className="h-3.5 w-3.5" />}
                  onClick={() => {
                    if (selectedFocusBlock) {
                      handleDeleteFocusBlock(selectedFocusBlock.id);
                    } else if (selectedTask) {
                      onDeleteTask(selectedTask.id);
                      setSelectedItemId(null);
                    }
                  }}
                >
                  Remove from schedule
                </ActionButton>
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Contextual Creation Modal */}
      {composerState && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Schedule new item"
          onClick={(e) => {
            if (e.target === e.currentTarget) setComposerState(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--bg-backdrop)] p-4 backdrop-blur-[2px]"
        >
          <form
            onSubmit={handleSubmitQuickCreate}
            className="w-full max-w-[460px] rounded-[var(--radius-panel)] border border-[var(--border-strong)] bg-[var(--bg-floating)] p-5 shadow-[var(--shadow-lg)] space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-[16px] font-semibold text-[var(--text-primary)]">
                  Schedule block
                </h3>
                <p className="text-[12px] font-mono tabular-nums text-[var(--text-muted)] mt-0.5">
                  {composerState.date} ·{' '}
                  {composerState.isAllDay
                    ? 'All-day'
                    : formatTimeRangeCompact(composerState.startMinutes, draftMinutes, timeFormat)}
                </p>
              </div>
              <IconButton
                size="xs"
                aria-label="Close schedule modal"
                onClick={() => setComposerState(null)}
              >
                <X className="h-4 w-4" />
              </IconButton>
            </div>

            {/* Type Switcher */}
            <div
              role="radiogroup"
              aria-label="Block type"
              className="grid grid-cols-4 gap-1 rounded-[var(--radius-control)] border border-[var(--border-default)] bg-[var(--bg-sunken)] p-1"
            >
              {(
                [
                  { id: 'event', label: 'Event' },
                  { id: 'task', label: 'Task' },
                  { id: 'appointment', label: 'Appt' },
                  { id: 'focus', label: 'Focus' },
                ] as { id: ComposerKind; label: string }[]
              ).map((opt) => {
                const active = draftKind === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setDraftKind(opt.id)}
                    className={`rounded-[5px] py-1.5 text-[12px] font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-default)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-[11.5px] font-medium text-[var(--text-secondary)]">
                  Title
                </label>
                <input
                  ref={composerTitleRef}
                  type="text"
                  aria-label="Scheduled item title"
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  placeholder={
                    draftKind === 'event'
                      ? 'e.g. Design review or Exam prep'
                      : draftKind === 'appointment'
                        ? 'e.g. Client sync with Maya'
                        : draftKind === 'focus'
                          ? 'e.g. Deep architecture sprint'
                          : 'e.g. Finalize sprint deliverables'
                  }
                  className="ui-input h-9 w-full px-3 text-[13px]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label className="text-[11.5px] font-medium text-[var(--text-secondary)]">
                    Date
                  </label>
                  <input
                    type="date"
                    aria-label="Scheduled date"
                    value={composerState.date}
                    onChange={(e) =>
                      setComposerState((cur) => (cur ? { ...cur, date: e.target.value } : cur))
                    }
                    className="ui-input h-8 w-full px-2.5 font-mono text-[12px]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11.5px] font-medium text-[var(--text-secondary)]">
                    Domain
                  </label>
                  <PillSelect
                    aria-label="Domain"
                    value={draftDomain}
                    onChange={(e) => setDraftDomain(e.target.value as DomainType)}
                    options={domainOptions}
                    className="w-full"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label className="text-[11.5px] font-medium text-[var(--text-secondary)]">
                    Start time
                  </label>
                  <PillSelect
                    aria-label="Start time"
                    value={composerState.isAllDay ? 'all-day' : String(composerState.startMinutes)}
                    onChange={(e) => {
                      const val = e.target.value;
                      setComposerState((cur) =>
                        cur
                          ? {
                              ...cur,
                              isAllDay: val === 'all-day',
                              startMinutes: val === 'all-day' ? cur.startMinutes : Number(val),
                            }
                          : cur,
                      );
                    }}
                    options={[
                      { value: 'all-day', label: 'All-day' },
                      ...timeStepOptions,
                    ]}
                    className="w-full"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11.5px] font-medium text-[var(--text-secondary)]">
                    Duration
                  </label>
                  <PillSelect
                    aria-label="Duration"
                    disabled={composerState.isAllDay}
                    value={String(draftMinutes)}
                    onChange={(e) => setDraftMinutes(Number(e.target.value))}
                    options={DURATION_OPTIONS}
                    className="w-full"
                  />
                </div>
              </div>

              {draftKind === 'task' && (
                <div className="space-y-1">
                  <label className="text-[11.5px] font-medium text-[var(--text-secondary)]">
                    Priority
                  </label>
                  <PillSelect
                    aria-label="Priority"
                    value={draftPriority}
                    onChange={(e) => setDraftPriority(e.target.value as TaskPriority)}
                    options={[
                      { value: 'now', label: 'Now' },
                      { value: 'high', label: 'High' },
                      { value: 'normal', label: 'Standard' },
                      { value: 'quick', label: 'Quick' },
                    ]}
                    className="w-full"
                  />
                </div>
              )}

              {(draftKind === 'event' || draftKind === 'appointment') && (
                <div className="space-y-1">
                  <label className="text-[11.5px] font-medium text-[var(--text-secondary)]">
                    Location / Meeting link (optional)
                  </label>
                  <input
                    type="text"
                    value={draftLocation}
                    onChange={(e) => setDraftLocation(e.target.value)}
                    placeholder="Studio, Zoom, or campus room"
                    className="ui-input h-8 w-full px-2.5 text-[12px]"
                  />
                </div>
              )}

              <div className="space-y-1">
                <label className="text-[11.5px] font-medium text-[var(--text-secondary)]">
                  Notes (optional)
                </label>
                <textarea
                  rows={2}
                  value={draftNotes}
                  onChange={(e) => setDraftNotes(e.target.value)}
                  placeholder="Context, agenda, or checklist..."
                  className="ui-input w-full px-2.5 py-1.5 text-[12px] resize-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-[var(--border-subtle)] pt-3">
              <ActionButton size="sm" variant="ghost" onClick={() => setComposerState(null)}>
                Cancel
              </ActionButton>
              <ActionButton type="submit" size="sm" variant="primary" disabled={!draftTitle.trim()}>
                Schedule
              </ActionButton>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
