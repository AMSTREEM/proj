import assert from 'node:assert/strict';
import test from 'node:test';
import { PlannerItem } from './weeklyPlanner';
import {
  computeMinutesFromPointerY,
  formatHourAxisLabel,
  formatTimeRangeCompact,
  getCurrentTimeLinePosition,
  HOUR_HEIGHT_PX,
  layoutDaySchedule,
  minutesToTimeLabel,
  periodFromStartMinutes,
  snapMinutesToGrid,
  TIMELINE_START_MINUTES,
} from './weeklyScheduleGrid';

function makePlannerItem(overrides: Partial<PlannerItem>): PlannerItem {
  return {
    id: overrides.id ?? 'item-1',
    sourceId: overrides.sourceId ?? 'src-1',
    kind: overrides.kind ?? 'task',
    scheduleCategory: overrides.scheduleCategory ?? 'task',
    date: overrides.date ?? '2026-04-13',
    period: overrides.period ?? 'morning',
    startMinutes: overrides.startMinutes,
    durationMin: overrides.durationMin ?? 60,
    title: overrides.title ?? 'Sample block',
    subtitle: overrides.subtitle ?? 'Personal task',
    domain: overrides.domain ?? 'life',
    completed: overrides.completed ?? false,
    entityTone: overrides.entityTone ?? 'life',
    canToggle: overrides.canToggle ?? true,
    canReschedule: overrides.canReschedule ?? true,
    canChangePeriod: overrides.canChangePeriod ?? true,
    targetView: overrides.targetView ?? 'command',
  };
}

test('weeklyScheduleGrid: snaps minutes, formats 12h/24h labels, and derives periods', () => {
  assert.equal(snapMinutesToGrid(547, 15), 540);
  assert.equal(snapMinutesToGrid(551, 15), 555);
  assert.equal(snapMinutesToGrid(200, 15), TIMELINE_START_MINUTES);
  assert.equal(snapMinutesToGrid(1500, 15), 23 * 60 - 15);

  assert.equal(minutesToTimeLabel(540, '12h'), '9:00 AM');
  assert.equal(minutesToTimeLabel(720, '12h'), '12:00 PM');
  assert.equal(minutesToTimeLabel(810, '12h'), '1:30 PM');
  assert.equal(minutesToTimeLabel(810, '24h'), '13:30');
  assert.equal(formatHourAxisLabel(9, '12h'), '9 AM');
  assert.equal(formatHourAxisLabel(9, '24h'), '09:00');
  assert.equal(formatTimeRangeCompact(540, 90, '24h'), '09:00 – 10:30');

  assert.equal(periodFromStartMinutes(540), 'morning');
  assert.equal(periodFromStartMinutes(720), 'afternoon');
  assert.equal(periodFromStartMinutes(1050), 'evening');
});

test('weeklyScheduleGrid: separates all-day items and assigns side-by-side overlap columns', () => {
  const items: PlannerItem[] = [
    makePlannerItem({
      id: 'all-day-1',
      kind: 'project',
      scheduleCategory: 'event',
      period: 'all-day',
      durationMin: 0,
      title: 'Milestone review',
    }),
    makePlannerItem({
      id: 'ev-1',
      kind: 'focus',
      scheduleCategory: 'focus',
      period: 'morning',
      startMinutes: 9 * 60,
      durationMin: 90,
      title: 'Architecture sprint',
    }),
    makePlannerItem({
      id: 'ev-2',
      kind: 'client',
      scheduleCategory: 'appointment',
      period: 'morning',
      startMinutes: 9 * 60 + 30,
      durationMin: 60,
      title: 'Client sync',
    }),
    makePlannerItem({
      id: 'ev-3',
      kind: 'task',
      scheduleCategory: 'task',
      period: 'afternoon',
      startMinutes: 14 * 60,
      durationMin: 60,
      title: 'Afternoon shipping',
    }),
  ];

  const layout = layoutDaySchedule(items, HOUR_HEIGHT_PX);
  assert.equal(layout.allDayItems.length, 1);
  assert.equal(layout.allDayItems[0].id, 'all-day-1');
  assert.equal(layout.timedItems.length, 3);

  const arch = layout.timedItems.find((p) => p.item.id === 'ev-1');
  const sync = layout.timedItems.find((p) => p.item.id === 'ev-2');
  const ship = layout.timedItems.find((p) => p.item.id === 'ev-3');
  assert.ok(arch && sync && ship);

  assert.equal(arch.colCount, 2);
  assert.equal(sync.colCount, 2);
  assert.notEqual(arch.colIndex, sync.colIndex);
  assert.equal(arch.widthPct, 50);
  assert.equal(ship.colCount, 1);
  assert.equal(ship.colIndex, 0);
  assert.equal(ship.topPx, 8 * HOUR_HEIGHT_PX);
  assert.equal(ship.heightPx, HOUR_HEIGHT_PX);
});

test('weeklyScheduleGrid: computes pointer Y drops, free windows, and current-time line', () => {
  // 3.5 hours below 06:00 => 09:30 (570 minutes)
  assert.equal(computeMinutesFromPointerY(3.5 * HOUR_HEIGHT_PX, HOUR_HEIGHT_PX, 15), 570);

  const inside = getCurrentTimeLinePosition(new Date('2026-04-13T10:30:00'), HOUR_HEIGHT_PX);
  assert.equal(inside.visible, true);
  assert.equal(inside.minutes, 630);
  assert.equal(inside.topPx, 4.5 * HOUR_HEIGHT_PX);

  const outside = getCurrentTimeLinePosition(new Date('2026-04-13T04:00:00'), HOUR_HEIGHT_PX);
  assert.equal(outside.visible, false);

  const layout = layoutDaySchedule(
    [
      makePlannerItem({
        id: 'noon',
        period: 'afternoon',
        startMinutes: 12 * 60,
        durationMin: 60,
      }),
    ],
    HOUR_HEIGHT_PX,
  );
  // Core day 08:00-12:00 (240m) and 13:00-21:00 (480m) should register as free windows
  assert.equal(layout.freeWindows.length, 2);
  assert.equal(layout.freeWindows[0].durationMin, 240);
  assert.equal(layout.freeWindows[1].durationMin, 480);
});
