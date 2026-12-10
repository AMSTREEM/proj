import React, { useMemo, useState } from 'react';
import { ArrowUpRight, CalendarDays, ChevronRight, Crosshair } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { OptionalModuleId, WorkspaceData, WorkspaceView } from '../types/os';
import { addDaysIso, toLocalIsoDate } from '../utils/osLogic';
import { ActionButton, SectionHeader } from './DesignSystem';
import { LIFE_AREAS } from '../data/seedData';

type Scope = 'all' | 'life' | 'student' | 'agency';
type Range = 7 | 14 | 30 | 90;

interface PerformanceStudioProps {
  data: WorkspaceData;
  enabledModules: OptionalModuleId[];
  onNavigate: (view: WorkspaceView) => void;
}

const domainLabel: Record<Exclude<Scope, 'all'>, string> = {
  life: 'Personal',
  student: 'Academics',
  agency: 'Agency',
};

function compactDate(iso: string) {
  return new Date(iso + 'T12:00:00').toLocaleDateString('en', { month: 'short', day: 'numeric' });
}

function domainColor(domain: string) {
  if (domain === 'student') return 'var(--domain-student)';
  if (domain === 'agency') return 'var(--domain-agency)';
  return 'var(--domain-life)';
}

export const PerformanceStudio: React.FC<PerformanceStudioProps> = ({ data, enabledModules, onNavigate }) => {
  const [range, setRange] = useState<Range>(14);
  const [scope, setScope] = useState<Scope>('all');
  const [selectedAreaId, setSelectedAreaId] = useState<string | null>(null);
  const [selectedIso, setSelectedIso] = useState(toLocalIsoDate());
  const todayIso = toLocalIsoDate();

  const scopedTasks = useMemo(() => data.tasks.filter((task) => {
    if (scope !== 'all' && task.domain !== scope) return false;
    if (task.domain === 'student' && !enabledModules.includes('academics')) return false;
    if (task.domain === 'agency' && !enabledModules.includes('agency')) return false;
    return true;
  }), [data.tasks, scope, enabledModules]);

  const series = useMemo(() => Array.from({ length: range }, (_, index) => {
    const iso = addDaysIso(todayIso, index - (range - 1));
    const due = scopedTasks.filter((task) => task.dueDate === iso);
    const goodHabits = data.habits.filter((habit) => habit.polarity === 'good');
    const habitLogs = goodHabits.filter((habit) => habit.completedDates.includes(iso)).length;
    return {
      iso,
      label: compactDate(iso),
      tasksDue: due.length,
      tasksDone: due.filter((task) => task.status === 'done').length,
      habitsLogged: habitLogs,
    };
  }), [range, todayIso, scopedTasks, data.habits]);

  const totals = useMemo(() => {
    const datedTasks = scopedTasks.filter((task) => task.dueDate >= series[0].iso && task.dueDate <= todayIso);
    const completed = datedTasks.filter((task) => task.status === 'done').length;
    const open = scopedTasks.filter((task) => task.status !== 'done').length;
    const overdue = scopedTasks.filter((task) => task.status !== 'done' && task.dueDate < todayIso).length;
    const logs = data.habits.reduce((sum, habit) => sum + (habit.polarity === 'good' ? habit.completedDates.filter((iso) => iso >= series[0].iso && iso <= todayIso).length : 0), 0);
    return { completed, open, overdue, logs, datedCount: datedTasks.length };
  }, [scopedTasks, data.habits, series, todayIso]);

  const maxActivity = Math.max(1, ...series.flatMap((point) => [point.tasksDone, point.habitsLogged]));
  const chartWidth = 760;
  const chartHeight = 190;
  const left = 16;
  const right = chartWidth - 16;
  const top = 16;
  const bottom = chartHeight - 22;
  const xAt = (index: number) => left + (index / Math.max(1, series.length - 1)) * (right - left);
  const yAt = (value: number) => bottom - (value / maxActivity) * (bottom - top);
  const taskPoints = series.map((point, index) => `${xAt(index)},${yAt(point.tasksDone)}`).join(' ');
  const habitPoints = series.map((point, index) => `${xAt(index)},${yAt(point.habitsLogged)}`).join(' ');
  const selected = series.find((point) => point.iso === selectedIso) ?? series[series.length - 1];
  const selectedTasks = scopedTasks.filter((task) => task.dueDate === selected.iso);
  const selectedHabits = data.habits.filter((habit) => habit.polarity === 'good' && habit.completedDates.includes(selected.iso));
  const statusRows = [
    { label: 'Completed', count: scopedTasks.filter((task) => task.status === 'done').length, color: 'var(--semantic-success)' },
    { label: 'In progress', count: scopedTasks.filter((task) => task.status === 'doing').length, color: 'var(--accent-primary)' },
    { label: 'To do', count: scopedTasks.filter((task) => task.status === 'todo').length, color: 'var(--text-muted)' },
  ];
  const statusTotal = Math.max(1, statusRows.reduce((sum, row) => sum + row.count, 0));
  const domains = (['life', 'student', 'agency'] as const).filter((domain) =>
    domain === 'life' || (domain === 'student' && enabledModules.includes('academics')) || (domain === 'agency' && enabledModules.includes('agency')),
  );
  const workload = domains.map((domain) => ({
    domain,
    label: domainLabel[domain],
    count: scopedTasks.filter((task) => task.domain === domain && task.status !== 'done').length,
    color: domainColor(domain),
  }));
  const workloadTotal = Math.max(1, workload.reduce((sum, row) => sum + row.count, 0));
  const areaRows = LIFE_AREAS
    .filter((area) => scope === 'all' || area.domain === scope)
    .filter((area) => area.domain === 'life' || (area.domain === 'student' && enabledModules.includes('academics')) || (area.domain === 'agency' && enabledModules.includes('agency')))
    .map((area) => {
      const openTasks = scopedTasks.filter((task) => task.areaId === area.id && task.status !== 'done');
      const activeProjects = data.projects.filter((project) => project.areaId === area.id && project.status !== 'completed' && (scope === 'all' || project.domain === scope));
      return { id: area.id, name: area.name, domain: area.domain, openTasks, activeProjects, load: openTasks.length + activeProjects.length };
    })
    .sort((a, b) => b.load - a.load || a.name.localeCompare(b.name));
  const selectedArea = areaRows.find((area) => area.id === selectedAreaId) ?? null;
  const maxAreaLoad = Math.max(1, ...areaRows.map((area) => area.load));
  const activeProjects = data.projects.filter((project) => project.status !== 'completed');
  const completedProjects = data.projects.filter((project) => project.status === 'completed');

  return (
    <section className="overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-surface)]" aria-label="Performance intelligence">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-4 py-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center border border-[var(--accent-primary)]/35 bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]"><Crosshair className="h-4 w-4" /></span>
          <div>
            <p className="ui-section-label">Performance intelligence</p>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">Execution telemetry</h2>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex border border-[var(--border-default)] bg-[var(--bg-sunken)] p-0.5" aria-label="Analysis period">
            {([7, 14, 30, 90] as Range[]).map((days) => (
              <button key={days} type="button" onClick={() => { setRange(days); setSelectedIso(todayIso); }}
                aria-pressed={range === days}
                className={`px-2.5 py-1 text-[11px] font-mono transition-colors ${range === days ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-sm' : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'}`}>
                {days}D
              </button>
            ))}
          </div>
          <select value={scope} onChange={(event) => setScope(event.target.value as Scope)} aria-label="Filter task records by domain; habit logs remain workspace-wide because the current habit model has no domain link"
            className="ui-input border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[11px] text-[var(--text-primary)]">
            <option value="all">All domains</option>
            <option value="life">Personal</option>
            {enabledModules.includes('academics') && <option value="student">Academics</option>}
            {enabledModules.includes('agency') && <option value="agency">Agency</option>}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 divide-x divide-y divide-[var(--border-subtle)] sm:grid-cols-4 sm:divide-y-0">
        <div className="px-4 py-3">
          <p className="ui-section-label">Due in period · now done</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]">{totals.completed}</p>
          <p className="mt-1 text-[10px] text-[var(--text-muted)]">{totals.datedCount} scheduled records</p>
        </div>
        <div className="px-4 py-3">
          <p className="ui-section-label">Open workload</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]">{totals.open}</p>
          <p className="mt-1 text-[10px] text-[var(--text-muted)]">{totals.overdue} overdue</p>
        </div>
        <div className="px-4 py-3">
          <p className="ui-section-label">Habit check-offs</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]">{totals.logs}</p>
          <p className="mt-1 text-[10px] text-[var(--text-muted)]">Recorded events · {range} days</p>
        </div>
        <div className="px-4 py-3">
          <p className="ui-section-label">Project portfolio</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]">{activeProjects.length}</p>
          <p className="mt-1 text-[10px] text-[var(--text-muted)]">{completedProjects.length} marked complete</p>
        </div>
      </div>

      <div className="grid grid-cols-1 border-t border-[var(--border-subtle)] xl:grid-cols-[minmax(0,1.7fr)_minmax(260px,0.8fr)]">
        <div className="min-w-0 border-b border-[var(--border-subtle)] p-4 xl:border-b-0 xl:border-r">
          <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
            <div>
              <SectionHeader title="Scheduled workload · current status" subtitle="Tasks grouped by due date and current status; habit events grouped by log date" />
            </div>
            <div className="flex items-center gap-3 text-[10px] text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 bg-[var(--domain-student)]" /> Tasks due · done now</span>
              <span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 bg-[var(--accent-primary)]" /> Habit logs · all domains</span>
            </div>
          </div>
          <div className="relative h-[220px] w-full">
            <svg viewBox={`0 0 ${chartWidth} ${chartHeight}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible" role="img" aria-label="Tasks grouped by due date and current done status, and habit check-offs recorded on each date">
              {[0, 0.33, 0.66, 1].map((fraction) => {
                const y = top + (bottom - top) * fraction;
                return <g key={fraction}><line x1={left} x2={right} y1={y} y2={y} stroke="var(--border-subtle)" strokeDasharray="3 5" /><text x="0" y={y - 3} fill="var(--text-muted)" fontSize="9">{Math.round(maxActivity * (1 - fraction))}</text></g>;
              })}
              <polyline points={taskPoints} fill="none" stroke="var(--domain-student)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
              <polyline points={habitPoints} fill="none" stroke="var(--accent-primary)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
              {series.map((point, index) => <g key={point.iso} opacity={point.iso === selected.iso ? 1 : 0.65}>
                <circle cx={xAt(index)} cy={yAt(point.tasksDone)} r={point.iso === selected.iso ? 5 : 2.8} fill="var(--domain-student)" stroke="var(--bg-surface)" strokeWidth="1.5" />
                <circle cx={xAt(index)} cy={yAt(point.habitsLogged)} r={point.iso === selected.iso ? 5 : 2.8} fill="var(--accent-primary)" stroke="var(--bg-surface)" strokeWidth="1.5" />
              </g>)}
            </svg>
            <div className="absolute inset-0 flex">
              {series.map((point) => <button key={point.iso} type="button" onClick={() => setSelectedIso(point.iso)} aria-label={`Inspect ${point.iso}: ${point.tasksDone} tasks due and currently marked done, ${point.habitsLogged} habit check-offs`}
                title={`${point.iso} · ${point.tasksDone} tasks · ${point.habitsLogged} habit check-offs`}
                className={`h-full flex-1 border-x border-transparent transition-colors hover:bg-[var(--bg-hover)] focus-visible:outline focus-visible:outline-1 focus-visible:outline-[var(--accent-primary)] ${selected.iso === point.iso ? 'bg-[var(--accent-primary-soft)]/40' : ''}`} />)}
            </div>
          </div>
          <div className="mt-1 flex justify-between font-mono text-[9px] text-[var(--text-muted)]">
            <span>{series[0]?.label}</span><span>{series[Math.floor(series.length / 2)]?.label}</span><span>{series[series.length - 1]?.label}</span>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
            <div>
              <p className="text-xs font-semibold text-[var(--text-primary)]">{compactDate(selected.iso)} · Daily breakdown</p>
              <p className="mt-0.5 text-[10px] text-[var(--text-muted)]">{selected.tasksDone}/{selected.tasksDue} scheduled tasks currently marked done · {selected.habitsLogged} habit check-offs</p>
            </div>
            <ActionButton size="xs" variant="ghost" onClick={() => onNavigate('habits')}>Open habit matrix <ChevronRight className="h-3 w-3" /></ActionButton>
          </div>
          <AnimatePresence mode="wait">
            <motion.div key={selected.iso} initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -3 }} transition={{ duration: 0.16 }} className="mt-2 grid grid-cols-1 gap-1 sm:grid-cols-2">
              <div className="min-w-0 space-y-1">
                <p className="ui-section-label">Tasks due</p>
                {selectedTasks.length === 0 ? <p className="text-[11px] text-[var(--text-muted)]">No scheduled tasks.</p> : selectedTasks.slice(0, 4).map((task) => <p key={task.id} className="truncate text-[11px] text-[var(--text-secondary)]"><span className={task.status === 'done' ? 'text-[var(--semantic-success)]' : 'text-[var(--text-muted)]'}>● </span>{task.title}</p>)}
                {selectedTasks.length > 4 && <p className="text-[10px] text-[var(--text-muted)]">+{selectedTasks.length - 4} more</p>}
              </div>
              <div className="min-w-0 space-y-1">
                <p className="ui-section-label">Habit check-offs</p>
                {selectedHabits.length === 0 ? <p className="text-[11px] text-[var(--text-muted)]">No check-offs recorded. This does not indicate why.</p> : selectedHabits.slice(0, 4).map((habit) => <p key={habit.id} className="truncate text-[11px] text-[var(--text-secondary)]">✓ {habit.title}</p>)}
                {selectedHabits.length > 4 && <p className="text-[10px] text-[var(--text-muted)]">+{selectedHabits.length - 4} more</p>}
              </div>
            </motion.div>
          </AnimatePresence>
        </div>

        <div className="space-y-5 p-4">
          <div className="space-y-2.5">
            <SectionHeader title="Task state distribution" subtitle="Current records across this workspace" />
            <div className="flex h-2 w-full overflow-hidden bg-[var(--bg-sunken)]">
              {statusRows.map((row) => <motion.div key={row.label} initial={false} animate={{ width: `${(row.count / statusTotal) * 100}%` }} transition={{ duration: 0.35 }} style={{ backgroundColor: row.color }} title={`${row.label}: ${row.count}`} />)}
            </div>
            {statusRows.map((row) => <div key={row.label} className="flex items-center justify-between text-[11px]"><span className="flex items-center gap-2 text-[var(--text-secondary)]"><i className="h-2 w-2" style={{ backgroundColor: row.color }} />{row.label}</span><span className="font-mono tabular-nums text-[var(--text-primary)]">{row.count}</span></div>)}
          </div>
          <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-4">
            <SectionHeader title="Open workload by domain" subtitle="Unfinished tasks only" />
            {workload.map((row) => <div key={row.domain} className="space-y-1">
              <div className="flex justify-between text-[11px]"><span className="text-[var(--text-secondary)]">{row.label}</span><span className="font-mono text-[var(--text-primary)]">{row.count}</span></div>
              <div className="h-1 overflow-hidden bg-[var(--bg-sunken)]"><motion.div initial={false} animate={{ width: `${(row.count / workloadTotal) * 100}%` }} transition={{ duration: 0.35 }} className="h-full" style={{ backgroundColor: row.color }} /></div>
            </div>)}
            {workload.every((row) => row.count === 0) && <p className="text-[11px] text-[var(--text-muted)]">No open workload in the selected domains.</p>}
          </div>
          <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-4">
            <SectionHeader title="Active work by life area" subtitle="Open tasks + active projects · select an area to inspect its records" />
            <div className="space-y-2">
              {areaRows.map((area) => (
                <button key={area.id} type="button" onClick={() => setSelectedAreaId(selectedAreaId === area.id ? null : area.id)} aria-pressed={selectedAreaId === area.id}
                  className={`w-full space-y-1.5 border-b border-[var(--border-subtle)] pb-2 text-left last:border-0 ${selectedAreaId === area.id ? 'bg-[var(--accent-primary-soft)]/35 px-2 py-1.5' : 'hover:bg-[var(--bg-hover)]'}`}>
                  <span className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="truncate text-[var(--text-secondary)]">{area.name}</span>
                    <span className="shrink-0 font-mono tabular-nums text-[var(--text-primary)]">{area.load}</span>
                  </span>
                  <span className="block h-1 w-full overflow-hidden bg-[var(--bg-sunken)]">
                    <motion.span initial={false} animate={{ width: `${(area.load / maxAreaLoad) * 100}%` }} transition={{ duration: 0.32 }} className="block h-full" style={{ backgroundColor: domainColor(area.domain) }} />
                  </span>
                  <span className="flex justify-between text-[9px] text-[var(--text-muted)]"><span>{area.openTasks.length} open tasks</span><span>{area.activeProjects.length} active projects</span></span>
                </button>
              ))}
            </div>
            <AnimatePresence mode="wait">
              {selectedArea && (
                <motion.div key={selectedArea.id} initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -3 }} className="border border-[var(--border-default)] bg-[var(--bg-sunken)] p-2.5">
                  <div className="mb-2 flex items-center justify-between gap-2"><p className="truncate text-[11px] font-semibold text-[var(--text-primary)]">{selectedArea.name}</p><button type="button" onClick={() => setSelectedAreaId(null)} aria-label="Close area detail" className="text-[10px] text-[var(--text-muted)] hover:text-[var(--text-primary)]">Close</button></div>
                  {selectedArea.openTasks.slice(0, 4).map((task) => <p key={task.id} className="truncate py-0.5 text-[10px] text-[var(--text-secondary)]">○ {task.title}</p>)}
                  {selectedArea.activeProjects.slice(0, 3).map((project) => <p key={project.id} className="truncate py-0.5 text-[10px] text-[var(--text-secondary)]">◇ {project.title}</p>)}
                  {selectedArea.load === 0 && <p className="text-[10px] text-[var(--text-muted)]">No open tasks or active projects are linked to this area.</p>}
                  <button type="button" onClick={() => onNavigate('projects')} className="mt-2 inline-flex items-center gap-1 text-[10px] font-medium text-[var(--accent-primary)] hover:underline">Open project workspace <ArrowUpRight className="h-3 w-3" /></button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          <div className="border-t border-[var(--border-subtle)] pt-3">
            <div className="flex items-center justify-between gap-2"><span className="text-[11px] text-[var(--text-muted)]">Portfolio completion</span><span className="font-mono text-xs tabular-nums text-[var(--text-primary)]">{data.projects.length === 0 ? '—' : Math.round((completedProjects.length / data.projects.length) * 100) + '%'}</span></div>
            <div className="mt-1.5 h-1 overflow-hidden bg-[var(--bg-sunken)]"><motion.div initial={false} animate={{ width: `${data.projects.length ? (completedProjects.length / data.projects.length) * 100 : 0}%` }} transition={{ duration: 0.4 }} className="h-full bg-[var(--accent-primary)]" /></div>
            <button type="button" onClick={() => onNavigate('projects')} className="mt-2 inline-flex items-center gap-1 text-[10px] font-medium text-[var(--accent-primary)] hover:underline">Inspect projects <ArrowUpRight className="h-3 w-3" /></button>
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[var(--border-subtle)] bg-[var(--bg-sunken)]/45 px-4 py-2 text-[10px] text-[var(--text-muted)]">
        <span className="inline-flex items-center gap-1"><CalendarDays className="h-3 w-3" /> {range}-day observation window</span>
        <span>•</span><span>Task status is current, not a completion timestamp; task rows are grouped by due date. Habit counts use their recorded event dates.</span>
      </div>
    </section>
  );
};
