'use client';

import { useState } from 'react';
import {
  CheckCircle2,
  Circle,
  LayoutDashboard,
  ListTodo,
  Mic,
  Repeat,
  Target,
  Wallet,
} from 'lucide-react';
import { cn } from '@/lib/utils';

type PreviewTab = 'Overview' | 'Tasks' | 'Habits' | 'Goals' | 'Finance';

const nav: { icon: typeof LayoutDashboard; label: PreviewTab }[] = [
  { icon: LayoutDashboard, label: 'Overview' },
  { icon: ListTodo, label: 'Tasks' },
  { icon: Repeat, label: 'Habits' },
  { icon: Target, label: 'Goals' },
  { icon: Wallet, label: 'Finance' },
];

const bars = [38, 52, 44, 70, 58, 82, 66, 90, 74, 96, 84, 100];

const initialChecklist = [
  { id: 'proposal', title: 'Ship client proposal', done: true },
  { id: 'reading', title: 'Read 20 pages', done: true },
  { id: 'budget', title: 'Review monthly budget', done: false },
  { id: 'run', title: 'Evening strength session', done: false },
];

export function ProductPreview() {
  const [activeTab, setActiveTab] = useState<PreviewTab>('Overview');
  const [items, setItems] = useState(initialChecklist);

  const toggleItem = (id: string) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, done: !it.done } : it)));
  };

  const doneCount = items.filter((it) => it.done).length;
  const pct = Math.round((doneCount / items.length) * 100);

  return (
    <div className="relative mx-auto max-w-5xl">
      <div className="pointer-events-none absolute -inset-x-10 -bottom-8 top-1/3 bg-[radial-gradient(ellipse_at_center,hsl(var(--primary)/0.14),transparent_70%)]" />
      <div className="surface relative overflow-hidden rounded-2xl p-2 text-left">
        <div className="flex items-center justify-between gap-2 px-3 py-2">
          <div className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-muted" />
            <span className="size-2.5 rounded-full bg-muted" />
            <span className="size-2.5 rounded-full bg-muted" />
            <span className="ml-3 text-xs text-muted-foreground">oryn.app/dashboard</span>
          </div>
          <span className="text-[11px] text-muted-foreground">Interactive preview</span>
        </div>
        <div className="flex overflow-hidden rounded-xl border bg-background">
          <aside className="hidden w-48 shrink-0 flex-col gap-1 border-r bg-sidebar p-3 sm:flex">
            {nav.map((n) => {
              const isActive = activeTab === n.label;
              return (
                <button
                  key={n.label}
                  type="button"
                  onClick={() => setActiveTab(n.label)}
                  className={cn(
                    'flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors cursor-pointer whitespace-nowrap',
                    isActive
                      ? 'bg-sidebar-accent font-medium text-foreground'
                      : 'text-muted-foreground hover:bg-sidebar-accent/50 hover:text-foreground',
                  )}
                >
                  <n.icon className={cn('size-3.5 shrink-0', isActive && 'text-primary')} />
                  {n.label}
                </button>
              );
            })}
          </aside>
          <div className="flex flex-1 flex-col gap-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs text-muted-foreground">Friday, Dec 12 · {activeTab}</p>
                <p className="font-display text-base font-semibold">Good evening, Alex</p>
              </div>
              <div className="flex items-center gap-2 rounded-lg border bg-card px-3 py-1.5 text-xs text-muted-foreground whitespace-nowrap">
                <Mic className="size-3 text-primary" />
                {'"What\u2019s left today?"'}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {[
                ['Today', `${pct}%`],
                ['Habit streak', '14 days'],
                ['Monthly net', '+$2,480'],
                ['Active goals', '5'],
              ].map(([k, v]) => (
                <div key={k} className="rounded-xl border bg-card p-3">
                  <p className="text-[11px] text-muted-foreground">{k}</p>
                  <p className="font-display mt-1 text-lg font-semibold tabular-nums">{v}</p>
                </div>
              ))}
            </div>

            {activeTab === 'Habits' ? (
              <div className="rounded-xl border bg-card p-3.5">
                <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                  <span>14-day consistency grid</span>
                  <span className="font-mono tabular-nums text-foreground">82% adherence</span>
                </div>
                <div className="mt-3 space-y-2.5">
                  {[
                    { name: 'Read 20 pages', streak: '14d', fills: [1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1] },
                    { name: 'Strength training', streak: '9d', fills: [1, 0, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 1, 1] },
                    { name: 'Deep work before noon', streak: '11d', fills: [1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1] },
                  ].map((habit) => (
                    <div key={habit.name} className="flex items-center justify-between gap-3 text-xs">
                      <span className="truncate font-medium text-foreground">{habit.name}</span>
                      <div className="flex items-center gap-2 shrink-0">
                        <div className="flex items-center gap-1">
                          {habit.fills.map((filled, idx) => (
                            <span
                              key={idx}
                              className={cn(
                                'size-2.5 rounded-[2px]',
                                filled ? 'bg-primary' : 'bg-muted',
                              )}
                            />
                          ))}
                        </div>
                        <span className="w-7 text-right font-mono text-[11px] tabular-nums text-muted-foreground">
                          {habit.streak}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : activeTab === 'Goals' ? (
              <div className="rounded-xl border bg-card p-3.5 space-y-3">
                <p className="text-[11px] text-muted-foreground">Quarterly milestones</p>
                {[
                  { label: 'Ship client portal v2', pct: 84 },
                  { label: 'Maintain 5h/wk strength baseline', pct: 72 },
                  { label: 'Build 6-month operating reserve', pct: 92 },
                ].map((goal) => (
                  <div key={goal.label} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-foreground">{goal.label}</span>
                      <span className="font-mono tabular-nums text-muted-foreground">{goal.pct}%</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                      <div className="h-full rounded-full bg-primary" style={{ width: `${goal.pct}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            ) : activeTab === 'Finance' ? (
              <div className="grid gap-3 md:grid-cols-3">
                {[
                  { label: 'Cashflow in', value: '$8,450', note: '3 active retainers' },
                  { label: 'Monthly spend', value: '$5,970', note: '11% under ceiling' },
                  { label: 'Runway reserve', value: '9.4 mo', note: 'Liquid accounts' },
                ].map((m) => (
                  <div key={m.label} className="rounded-xl border bg-card p-3.5">
                    <p className="text-[11px] text-muted-foreground">{m.label}</p>
                    <p className="font-display mt-1 text-lg font-semibold tabular-nums">{m.value}</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">{m.note}</p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid gap-3 md:grid-cols-5">
                <div className="rounded-xl border bg-card p-3 md:col-span-3">
                  <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                    <span>Focus momentum</span>
                    <span className="font-mono tabular-nums">12-day cadence</span>
                  </div>
                  <div className="mt-3 flex h-28 items-end gap-1.5">
                    {bars.map((h, i) => (
                      <div
                        key={i}
                        className="flex-1 rounded-t-sm bg-gradient-to-t from-primary/20 to-primary transition-opacity hover:opacity-85"
                        style={{ height: `${h}%` }}
                      />
                    ))}
                  </div>
                </div>
                <div className="flex flex-col gap-2 rounded-xl border bg-card p-3 md:col-span-2">
                  <p className="text-[11px] text-muted-foreground">Up next (click to toggle)</p>
                  {items.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => toggleItem(item.id)}
                      className="flex items-center gap-2 rounded-md py-0.5 text-left text-xs transition-colors hover:text-foreground cursor-pointer"
                    >
                      {item.done ? (
                        <CheckCircle2 className="size-3.5 shrink-0 text-primary" />
                      ) : (
                        <Circle className="size-3.5 shrink-0 text-muted-foreground" />
                      )}
                      <span className={cn('truncate', item.done && 'text-muted-foreground line-through')}>
                        {item.title}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
