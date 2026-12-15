import {
  PlannerItem,
  PlannerPeriod,
  ScheduleCategory,
} from './weeklyPlanner';

export const TIMELINE_START_HOUR = 6;
export const TIMELINE_END_HOUR = 23;
export const TIMELINE_START_MINUTES = TIMELINE_START_HOUR * 60;
export const TIMELINE_END_MINUTES = TIMELINE_END_HOUR * 60;
export const TIMELINE_TOTAL_HOURS = TIMELINE_END_HOUR - TIMELINE_START_HOUR;
export const HOUR_HEIGHT_PX = 56;

export interface PositionedScheduleItem {
  item: PlannerItem;
  startMinutes: number;
  endMinutes: number;
  hasExplicitTime: boolean;
  colIndex: number;
  colCount: number;
  topPx: number;
  heightPx: number;
  leftPct: number;
  widthPct: number;
}

export interface FreeWindowBand {
  startMinutes: number;
  endMinutes: number;
  durationMin: number;
  topPx: number;
  heightPx: number;
}

export interface DayTimelineLayout {
  allDayItems: PlannerItem[];
  timedItems: PositionedScheduleItem[];
  freeWindows: FreeWindowBand[];
}

export interface CurrentTimeLinePosition {
  visible: boolean;
  minutes: number;
  topPx: number;
}

export function periodFromStartMinutes(
  startMinutes: number,
): Exclude<PlannerPeriod, 'all-day'> {
  if (startMinutes < 12 * 60) return 'morning';
  if (startMinutes < 17 * 60 + 30) return 'afternoon';
  return 'evening';
}

export function snapMinutesToGrid(
  minutes: number,
  stepMinutes = 15,
  minBound = TIMELINE_START_MINUTES,
  maxBound = TIMELINE_END_MINUTES - 15,
): number {
  const safeStep = Math.max(5, stepMinutes);
  const rounded = Math.round(minutes / safeStep) * safeStep;
  return Math.max(minBound, Math.min(maxBound, rounded));
}

export function minutesToTimeLabel(
  minutes: number,
  timeFormat: '12h' | '24h' = '12h',
): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(minutes)));
  const h24 = Math.floor(clamped / 60);
  const mins = clamped % 60;
  const minStr = String(mins).padStart(2, '0');
  if (timeFormat === '24h') {
    return `${String(h24).padStart(2, '0')}:${minStr}`;
  }
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${minStr} ${suffix}`;
}

export function formatHourAxisLabel(
  hour: number,
  timeFormat: '12h' | '24h' = '12h',
): string {
  if (timeFormat === '24h') {
    return `${String(hour).padStart(2, '0')}:00`;
  }
  const suffix = hour >= 12 ? 'PM' : 'AM';
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12} ${suffix}`;
}

export function formatTimeRangeCompact(
  startMinutes: number,
  durationMin: number,
  timeFormat: '12h' | '24h' = '12h',
): string {
  const startLabel = minutesToTimeLabel(startMinutes, timeFormat);
  const endLabel = minutesToTimeLabel(startMinutes + Math.max(15, durationMin), timeFormat);
  return `${startLabel} – ${endLabel}`;
}

export function defaultStartMinutesForPeriod(
  period: Exclude<PlannerPeriod, 'all-day'>,
  slotOffsetIndex = 0,
): number {
  const step = Math.max(0, slotOffsetIndex) * 45;
  switch (period) {
    case 'morning':
      return Math.min(11 * 60 + 15, 9 * 60 + step);
    case 'afternoon':
      return Math.min(16 * 60 + 45, 13 * 60 + 30 + step);
    case 'evening':
      return Math.min(21 * 60 + 45, 18 * 60 + step);
  }
}

export function computeMinutesFromPointerY(
  offsetY: number,
  hourHeightPx = HOUR_HEIGHT_PX,
  stepMinutes = 15,
): number {
  const hoursFromStart = offsetY / Math.max(20, hourHeightPx);
  const rawMinutes = TIMELINE_START_MINUTES + hoursFromStart * 60;
  return snapMinutesToGrid(rawMinutes, stepMinutes);
}

export function getCurrentTimeLinePosition(
  now: Date,
  hourHeightPx = HOUR_HEIGHT_PX,
): CurrentTimeLinePosition {
  const minutes = now.getHours() * 60 + now.getMinutes();
  const visible = minutes >= TIMELINE_START_MINUTES && minutes <= TIMELINE_END_MINUTES;
  const clamped = Math.max(TIMELINE_START_MINUTES, Math.min(TIMELINE_END_MINUTES, minutes));
  const topPx = ((clamped - TIMELINE_START_MINUTES) / 60) * hourHeightPx;
  return { visible, minutes, topPx };
}

export function getScheduleCategoryLabel(category: ScheduleCategory): string {
  switch (category) {
    case 'event':
      return 'Event';
    case 'task':
      return 'Task';
    case 'appointment':
      return 'Appointment';
    case 'focus':
      return 'Focus block';
  }
}

export function layoutDaySchedule(
  dayItems: PlannerItem[],
  hourHeightPx = HOUR_HEIGHT_PX,
): DayTimelineLayout {
  const allDayItems: PlannerItem[] = [];
  const rawTimed: PlannerItem[] = [];

  for (const item of dayItems) {
    if (item.period === 'all-day' || item.durationMin <= 0) {
      allDayItems.push(item);
    } else {
      rawTimed.push(item);
    }
  }

  const periodOffsets: Record<Exclude<PlannerPeriod, 'all-day'>, number> = {
    morning: 0,
    afternoon: 0,
    evening: 0,
  };

  interface WorkingInterval {
    item: PlannerItem;
    startMinutes: number;
    endMinutes: number;
    visualEndMinutes: number;
    hasExplicitTime: boolean;
  }

  const working: WorkingInterval[] = rawTimed.map((item) => {
    const timedPeriod = item.period === 'all-day' ? 'morning' : item.period;
    const hasExplicitTime =
      typeof item.startMinutes === 'number' && Number.isFinite(item.startMinutes);
    const baseStart = hasExplicitTime
      ? (item.startMinutes as number)
      : defaultStartMinutesForPeriod(timedPeriod, periodOffsets[timedPeriod]++);

    const startMinutes = Math.max(
      TIMELINE_START_MINUTES,
      Math.min(TIMELINE_END_MINUTES - 15, Math.round(baseStart)),
    );
    const duration = Math.max(15, item.durationMin);
    const endMinutes = Math.min(TIMELINE_END_MINUTES, startMinutes + duration);
    const minVisualMinutes = Math.max(25, duration);
    const visualEndMinutes = Math.min(TIMELINE_END_MINUTES, startMinutes + minVisualMinutes);

    return {
      item,
      startMinutes,
      endMinutes,
      visualEndMinutes,
      hasExplicitTime,
    };
  });

  working.sort((a, b) => {
    if (a.startMinutes !== b.startMinutes) return a.startMinutes - b.startMinutes;
    if (a.visualEndMinutes !== b.visualEndMinutes) {
      return b.visualEndMinutes - a.visualEndMinutes;
    }
    return a.item.title.localeCompare(b.item.title);
  });

  // Partition into overlap clusters using visualEndMinutes so short adjacent cards never collide
  const clusters: WorkingInterval[][] = [];
  let currentCluster: WorkingInterval[] = [];
  let clusterMaxEnd = -1;

  for (const entry of working) {
    if (currentCluster.length === 0 || entry.startMinutes < clusterMaxEnd) {
      currentCluster.push(entry);
      clusterMaxEnd = Math.max(clusterMaxEnd, entry.visualEndMinutes);
    } else {
      clusters.push(currentCluster);
      currentCluster = [entry];
      clusterMaxEnd = entry.visualEndMinutes;
    }
  }
  if (currentCluster.length > 0) {
    clusters.push(currentCluster);
  }

  const positioned: PositionedScheduleItem[] = [];

  for (const cluster of clusters) {
    const columnEnds: number[] = [];
    const assignedCols: number[] = [];

    for (const entry of cluster) {
      let col = columnEnds.findIndex((endMin) => endMin <= entry.startMinutes);
      if (col === -1) {
        col = columnEnds.length;
        columnEnds.push(entry.visualEndMinutes);
      } else {
        columnEnds[col] = entry.visualEndMinutes;
      }
      assignedCols.push(col);
    }

    const colCount = Math.max(1, columnEnds.length);
    for (let idx = 0; idx < cluster.length; idx++) {
      const entry = cluster[idx];
      const colIndex = assignedCols[idx];
      const topPx = ((entry.startMinutes - TIMELINE_START_MINUTES) / 60) * hourHeightPx;
      const rawHeightPx = ((entry.endMinutes - entry.startMinutes) / 60) * hourHeightPx;
      const heightPx = Math.max(26, rawHeightPx);

      positioned.push({
        item: entry.item,
        startMinutes: entry.startMinutes,
        endMinutes: entry.endMinutes,
        hasExplicitTime: entry.hasExplicitTime,
        colIndex,
        colCount,
        topPx,
        heightPx,
        leftPct: (colIndex / colCount) * 100,
        widthPct: 100 / colCount,
      });
    }
  }

  // Compute quiet open-window bands >= 90m within core day (08:00–21:00)
  const coreStart = 8 * 60;
  const coreEnd = 21 * 60;
  const occupied = working
    .map((w) => ({
      start: Math.max(coreStart, w.startMinutes),
      end: Math.min(coreEnd, w.endMinutes),
    }))
    .filter((w) => w.end > w.start)
    .sort((a, b) => a.start - b.start);

  const mergedOccupied: { start: number; end: number }[] = [];
  for (const iv of occupied) {
    const last = mergedOccupied[mergedOccupied.length - 1];
    if (!last || iv.start > last.end) {
      mergedOccupied.push({ ...iv });
    } else {
      last.end = Math.max(last.end, iv.end);
    }
  }

  const freeWindows: FreeWindowBand[] = [];
  let cursor = coreStart;
  for (const block of mergedOccupied) {
    if (block.start - cursor >= 120) {
      const durationMin = block.start - cursor;
      freeWindows.push({
        startMinutes: cursor,
        endMinutes: block.start,
        durationMin,
        topPx: ((cursor - TIMELINE_START_MINUTES) / 60) * hourHeightPx,
        heightPx: (durationMin / 60) * hourHeightPx,
      });
    }
    cursor = Math.max(cursor, block.end);
  }
  if (coreEnd - cursor >= 120) {
    const durationMin = coreEnd - cursor;
    freeWindows.push({
      startMinutes: cursor,
      endMinutes: coreEnd,
      durationMin,
      topPx: ((cursor - TIMELINE_START_MINUTES) / 60) * hourHeightPx,
      heightPx: (durationMin / 60) * hourHeightPx,
    });
  }

  return {
    allDayItems,
    timedItems: positioned,
    freeWindows,
  };
}
