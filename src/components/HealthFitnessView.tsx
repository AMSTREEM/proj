import React, { useMemo, useState } from 'react';
import { Activity, ArrowRight, Dumbbell, HeartPulse, Plus } from 'lucide-react';
import { HabitItem, ProjectOrGoal, TaskItem, VaultEntry } from '../types/os';
import { makeSafeId, toLocalIsoDate } from '../utils/osLogic';
import { ActionButton, EmptyState, SectionHeader, Surface } from './DesignSystem';

const AREA_ID = 'health_fitness';
interface Props {
  tasks: TaskItem[];
  habits: HabitItem[];
  projects: ProjectOrGoal[];
  entries: VaultEntry[];
  onAddTask: (task: TaskItem) => void;
  onUpdateTask: (id: string, patch: Partial<TaskItem>) => void;
  onToggleHabitDate: (id: string, date: string) => void;
  onAddHealthEntry: (entry: VaultEntry) => void;
  onNavigate: (view: 'habits' | 'projects' | 'vault') => void;
}
const isHealthHabit = (habit: HabitItem) => /health|fitness|training|strength|workout|mobility|nutrition|sleep|recovery|conditioning/i.test(habit.category + ' ' + habit.title);
const dateLabel = (iso: string) => iso ? new Date(iso + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : 'No date';

export const HealthFitnessView: React.FC<Props> = ({ tasks, habits, projects, entries, onAddTask, onUpdateTask, onToggleHabitDate, onAddHealthEntry, onNavigate }) => {
  const today = toLocalIsoDate();
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDate, setTaskDate] = useState(today);
  const [taskPriority, setTaskPriority] = useState<TaskItem['priority']>('normal');
  const [logTitle, setLogTitle] = useState('');
  const [logBody, setLogBody] = useState('');
  const [logTopic, setLogTopic] = useState('Training Log');
  const [logDate, setLogDate] = useState(today);
  const healthTasks = useMemo(() => tasks.filter(t => t.areaId === AREA_ID).sort((a,b) => a.dueDate.localeCompare(b.dueDate)), [tasks]);
  const openTasks = healthTasks.filter(t => t.status !== 'done');
  const overdue = openTasks.filter(t => t.dueDate < today);
  const healthHabits = habits.filter(isHealthHabit);
  const activeGoals = projects.filter(p => p.areaId === AREA_ID && p.status !== 'completed');
  const records = entries.filter(e => e.kind === 'health' && e.areaId === AREA_ID && e.status !== 'archived').sort((a,b) => b.createdDate.localeCompare(a.createdDate));
  const workouts = records.filter(e => /training|workout|strength|conditioning/i.test(e.topic + ' ' + e.title));
  const nutrition = records.filter(e => /nutrition|meal|food|hydration/i.test(e.topic + ' ' + e.title));
  const days = Array.from({length:14},(_,i) => { const d=new Date(today+'T12:00:00'); d.setDate(d.getDate()-(13-i)); return d.toISOString().slice(0,10); });
  const activity = days.map(date => ({date, count: healthHabits.filter(h => h.polarity === 'good' && h.completedDates.includes(date)).length + records.filter(e => e.createdDate === date).length}));
  const maxActivity = Math.max(1,...activity.map(x=>x.count));
  const dueSoon = openTasks.filter(t => t.dueDate >= today && t.dueDate <= new Date(new Date(today+'T12:00:00').getTime()+7*86400000).toISOString().slice(0,10));

  const addTask = (event: React.FormEvent) => {
    event.preventDefault(); const title=taskTitle.trim(); if(!title) return;
    onAddTask({id:makeSafeId('task'),title,domain:'life',status:'todo',priority:taskPriority,dueDate:taskDate,areaId:AREA_ID,isExam:false});
    setTaskTitle(''); setTaskDate(today); setTaskPriority('normal');
  };
  const addRecord = (event: React.FormEvent) => {
    event.preventDefault(); const title=logTitle.trim(); if(!title) return;
    onAddHealthEntry({id:makeSafeId('health'),kind:'health',title,body:logBody.trim(),topic:logTopic,areaId:AREA_ID,favorite:false,status:'active',createdDate:logDate});
    setLogTitle(''); setLogBody(''); setLogDate(today);
  };

  return <div className="space-y-5">
    <div className="relative overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6">
      <div className="absolute inset-y-0 right-0 w-1/2 bg-gradient-to-l from-[var(--accent-primary-soft)] to-transparent pointer-events-none"/>
      <div className="relative flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl"><div className="mb-2 flex items-center gap-2 text-[var(--accent-primary)]"><HeartPulse className="h-4 w-4"/><span className="font-mono text-[10px] uppercase tracking-[0.2em]">Physical capacity · health system</span></div><h2 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-3xl">Health & Fitness</h2><p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">Train with intent. Record what happened. Build strength and recovery through consistent evidence, not guessed scores.</p></div>
        <ActionButton variant="secondary" size="sm" onClick={()=>onNavigate('habits')}>Manage habits <ArrowRight className="h-3.5 w-3.5"/></ActionButton>
      </div>
    </div>
    <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
      {[['Open commitments',openTasks.length,'Health-area tasks'],['Overdue',overdue.length,'Still unfinished'],['Sessions recorded',workouts.length,'Saved training logs'],['Nutrition records',nutrition.length,'Saved nutrition notes']].map(([label,value,sub])=><div key={String(label)} className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5"><p className="ui-section-label">{label}</p><p className="mt-1 font-mono text-2xl tabular-nums text-[var(--text-primary)]">{value}</p><p className="text-[10px] text-[var(--text-muted)]">{sub}</p></div>)}
    </div>
    <Surface className="space-y-3">
      <SectionHeader title="Record a health session" subtitle="Training, nutrition, recovery, sleep or general health notes are saved to your existing Knowledge Vault." icon={<Dumbbell className="h-4 w-4 text-[var(--accent-primary)]"/>}/>
      <form onSubmit={addRecord} className="grid grid-cols-1 gap-2 sm:grid-cols-6">
        <input aria-label="Record title" required value={logTitle} onChange={e=>setLogTitle(e.target.value)} placeholder="Session title (e.g. Upper body strength)" className="ui-input px-3 py-2 text-xs sm:col-span-3"/>
        <select aria-label="Record category" value={logTopic} onChange={e=>setLogTopic(e.target.value)} className="ui-input px-3 py-2 text-xs sm:col-span-2"><option>Training Log</option><option>Nutrition</option><option>Recovery</option><option>Sleep</option><option>Health Note</option></select>
        <input aria-label="Record date" type="date" value={logDate} onChange={e=>setLogDate(e.target.value)} className="ui-input px-3 py-2 text-xs font-mono"/>
        <textarea aria-label="Session details" value={logBody} onChange={e=>setLogBody(e.target.value)} placeholder="Exercises, sets, reps, loads, meals, sleep, soreness or observations…" rows={3} className="ui-input px-3 py-2 text-xs sm:col-span-5"/>
        <div className="flex items-end"><ActionButton type="submit" variant="primary" size="sm"><Plus className="h-3.5 w-3.5"/> Save record</ActionButton></div>
      </form>
    </Surface>
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(300px,0.85fr)]">
      <Surface className="space-y-3">
        <SectionHeader title="Training consistency" subtitle="Health-habit check-offs and saved health records · last 14 days" icon={<Activity className="h-4 w-4 text-[var(--accent-primary)]"/>}/>
        <div className="flex h-32 items-end gap-1.5 border-b border-[var(--border-subtle)] pb-2">{activity.map(day=><div key={day.date} title={dateLabel(day.date)+': '+day.count+' recorded events'} className="flex h-full min-w-0 flex-1 flex-col justify-end gap-1"><div className="flex h-full items-end"><div className="w-full bg-[var(--accent-primary)]/80 transition-all duration-300" style={{height:(day.count===0?3:Math.max(8,day.count/maxActivity*100))+'%'}}/></div><span className="text-center font-mono text-[8px] text-[var(--text-muted)]">{new Date(day.date+'T12:00:00').getDate()}</span></div>)}</div>
        <p className="text-[10px] text-[var(--text-muted)]">Activity events only; this is not a measure of training quality, strength or recovery.</p>
        <div className="border-t border-[var(--border-subtle)] pt-3"><div className="mb-2 flex items-center justify-between"><h3 className="text-xs font-semibold text-[var(--text-primary)]">Health habits</h3><ActionButton size="xs" variant="ghost" onClick={()=>onNavigate('habits')}>Habit matrix <ArrowRight className="h-3 w-3"/></ActionButton></div>
          {healthHabits.length===0?<p className="rounded border border-dashed border-[var(--border-subtle)] p-3 text-xs text-[var(--text-muted)]">No health-related habits found. Add habits for training, mobility, sleep or meal preparation in Habit Matrix.</p>:<div className="grid grid-cols-1 gap-2 sm:grid-cols-2">{healthHabits.slice(0,8).map(h=>{const done=h.completedDates.includes(today);return <button key={h.id} type="button" onClick={()=>onToggleHabitDate(h.id,today)} aria-pressed={done} className={'flex items-center justify-between gap-3 border px-3 py-2 text-left transition-colors '+(done?'border-[var(--semantic-success)]/40 bg-[var(--semantic-success-soft)]':'border-[var(--border-subtle)] bg-[var(--bg-sunken)] hover:border-[var(--accent-primary)]')}><span className="min-w-0"><span className="block truncate text-xs font-medium text-[var(--text-primary)]">{h.title}</span><span className="text-[10px] text-[var(--text-muted)]">{h.category}</span></span><span className="shrink-0 text-[9px] font-semibold text-[var(--text-muted)]">{done?'Logged':'Check in'}</span></button>})}</div>}
        </div>
      </Surface>
      <Surface className="space-y-3">
        <SectionHeader title="Training focus" subtitle="Active goals connected to Health & Fitness"/>
        {activeGoals.length===0?<EmptyState title="No active health goals" description="Create a strength, conditioning, mobility or recovery goal to give training a clear direction."/>:<div className="space-y-2">{activeGoals.map(p=><div key={p.id} className="border border-[var(--border-subtle)] bg-[var(--bg-sunken)] p-3"><p className="text-xs font-semibold text-[var(--text-primary)]">{p.title}</p>{p.purpose&&<p className="mt-1 text-[11px] text-[var(--text-secondary)]">{p.purpose}</p>}<p className="mt-2 text-[10px] text-[var(--text-muted)]">Target · {dateLabel(p.dueDate)}</p></div>)}</div>}
        <div className="border-t border-[var(--border-subtle)] pt-3"><div className="mb-2 flex items-center justify-between"><h3 className="text-xs font-semibold text-[var(--text-primary)]">Upcoming actions</h3><span className="font-mono text-[10px] text-[var(--text-muted)]">{dueSoon.length} due · 7D</span></div>{openTasks.length===0?<p className="text-xs text-[var(--text-muted)]">No health tasks are currently open.</p>:<ul className="space-y-2">{openTasks.slice(0,6).map(t=><li key={t.id} className="flex items-center gap-2"><button type="button" onClick={()=>onUpdateTask(t.id,{status:'done'})} aria-label={'Complete '+t.title} className="h-4 w-4 shrink-0 rounded-full border border-[var(--border-strong)] hover:border-[var(--semantic-success)] hover:bg-[var(--semantic-success-soft)]"/><span className="min-w-0 flex-1 truncate text-xs text-[var(--text-secondary)]">{t.title}</span><span className={'shrink-0 font-mono text-[9px] '+(t.dueDate<today?'text-[var(--semantic-danger)]':'text-[var(--text-muted)]')}>{dateLabel(t.dueDate)}</span></li>)}</ul>}</div>
      </Surface>
    </div>
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <Surface className="space-y-3"><SectionHeader title="Plan the next session" subtitle="Add a workout, appointment or recovery action to your existing task system"/><form onSubmit={addTask} className="flex flex-wrap gap-2"><input aria-label="Health task title" required value={taskTitle} onChange={e=>setTaskTitle(e.target.value)} placeholder="Add a workout or health action…" className="ui-input min-w-[180px] flex-1 px-3 py-2 text-xs"/><input aria-label="Health task due date" type="date" value={taskDate} onChange={e=>setTaskDate(e.target.value)} className="ui-input px-2 py-2 text-xs font-mono"/><select aria-label="Health task priority" value={taskPriority} onChange={e=>setTaskPriority(e.target.value as TaskItem['priority'])} className="ui-input px-2 py-2 text-xs"><option value="now">Now</option><option value="high">High</option><option value="normal">Normal</option><option value="quick">Quick</option></select><ActionButton type="submit" variant="primary" size="sm"><Plus className="h-3.5 w-3.5"/> Add</ActionButton></form><p className="text-[10px] text-[var(--text-muted)]">Saved under Life → Health & Fitness and synced using existing workspace persistence. {overdue.length>0&&<span className="text-[var(--semantic-danger)]">{overdue.length} overdue commitment{overdue.length===1?'':'s'}.</span>}</p></Surface>
      <Surface className="space-y-3"><SectionHeader title="Recent health records" subtitle="Training, nutrition, sleep and recovery notes" rightSlot={<ActionButton size="xs" variant="ghost" onClick={()=>onNavigate('vault')}>Open vault <ArrowRight className="h-3 w-3"/></ActionButton>}/>{records.length===0?<EmptyState title="No health records yet" description="Log a training session or nutrition, sleep or recovery note above."/>:<div className="space-y-2">{records.slice(0,5).map(e=><article key={e.id} className="border-b border-[var(--border-subtle)] pb-2 last:border-0"><div className="flex items-start justify-between gap-2"><p className="text-xs font-medium text-[var(--text-primary)]">{e.title}</p><span className="shrink-0 font-mono text-[9px] text-[var(--text-muted)]">{dateLabel(e.createdDate)}</span></div><p className="mt-0.5 text-[10px] text-[var(--accent-primary)]">{e.topic}</p>{e.body&&<p className="mt-1 line-clamp-2 whitespace-pre-wrap text-[11px] leading-relaxed text-[var(--text-secondary)]">{e.body}</p>}</article>)}</div>}</Surface>
    </div>
  </div>;
};
