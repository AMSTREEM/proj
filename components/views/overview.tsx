'use client'

import Link from 'next/link'
import { useMemo } from 'react'
import { motion } from 'motion/react'
import { Area, AreaChart, CartesianGrid, XAxis } from 'recharts'
import { ArrowUpRight, Check, Flame, ListTodo, Mic, Target, Wallet } from 'lucide-react'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useWorkspace } from '@/components/oryn/workspace-provider'
import { useAuth } from '@/components/oryn/auth-provider'
import { formatMoney, formatShort, lastNDays, relativeDue } from '@/lib/oryn/dates'
import { cn } from '@/lib/utils'
import { PageContainer, Panel, ProgressRing, StatCard, ease } from './shared'

const chartConfig = {
  habits: { label: 'Check-ins', color: 'hsl(var(--primary))' },
} satisfies ChartConfig

function greeting() {
  const h = new Date().getHours()
  if (h < 12) return 'Good morning'
  if (h < 18) return 'Good afternoon'
  return 'Good evening'
}

export function OverviewView() {
  const { data, today, updateTask, toggleHabit } = useWorkspace()
  const { user } = useAuth()
  const name = (data.displayName || user?.displayName || '').split(' ')[0]
  const currency = data.currencyCode ?? 'USD'

  const stats = useMemo(() => {
    const dueToday = data.tasks.filter((t) => t.dueDate <= today)
    const doneToday = dueToday.filter((t) => t.status === 'done').length
    const goodHabits = data.habits.filter((h) => h.polarity === 'good')
    const habitsToday = goodHabits.filter((h) => h.completedDates.includes(today)).length
    const month = today.slice(0, 7)
    const tx = data.finance.filter((f) => f.entryType === 'transaction' && f.date.startsWith(month))
    const net = tx.reduce((s, f) => s + (f.txType === 'income' ? f.amount : f.txType === 'expense' ? -f.amount : 0), 0)
    const activeGoals = data.projects.filter((p) => p.status === 'in_progress').length
    const days = lastNDays(today, 30)
    const series = days.map((d) => ({ date: d, habits: data.habits.filter((h) => h.completedDates.includes(d)).length }))
    const longest = Math.max(0, ...goodHabits.map((h) => streak(h.completedDates, today)))
    return { dueToday, doneToday, goodHabits, habitsToday, net, activeGoals, series, longest }
  }, [data, today])

  const upNext = data.tasks
    .filter((t) => t.status !== 'done')
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .slice(0, 6)

  const completion = stats.dueToday.length ? stats.doneToday / stats.dueToday.length : 0

  return (
    <PageContainer>
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease }}
        className="surface relative flex flex-col gap-6 overflow-hidden rounded-2xl p-6 md:flex-row md:items-center"
      >
        <div className="grid-lines pointer-events-none absolute inset-0 opacity-40 [mask-image:linear-gradient(to_left,black,transparent)]" />
        <div className="relative flex-1">
          <p suppressHydrationWarning className="text-sm text-muted-foreground">
            {new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}
          </p>
          <h2 suppressHydrationWarning className="font-display mt-1 text-balance text-3xl font-semibold md:text-4xl">
            {greeting()}
            {name ? `, ${name}` : ''}.
          </h2>
          <p className="mt-2 max-w-lg text-pretty text-muted-foreground">
            {stats.dueToday.length - stats.doneToday > 0
              ? `${stats.dueToday.length - stats.doneToday} tasks left for today and ${stats.goodHabits.length - stats.habitsToday} habits to check in.`
              : 'You are clear for today. Plan ahead or ask your copilot what is next.'}
          </p>
          <Button asChild className="mt-5 rounded-xl">
            <Link href="/dashboard/assistant">
              <Mic className="size-4" />
              Brief me by voice
            </Link>
          </Button>
        </div>
        <div className="relative flex items-center gap-6">
          <ProgressRing value={completion} label="today" />
        </div>
      </motion.div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard index={0} label="Tasks done today" value={stats.doneToday} icon={ListTodo} hint={`of ${stats.dueToday.length} due`} />
        <StatCard index={1} label="Longest streak" value={stats.longest} icon={Flame} hint="days in a row" tone="accent" format={(n) => `${Math.round(n)}d`} />
        <StatCard index={2} label="Net this month" value={stats.net} icon={Wallet} hint="income minus expenses" format={(n) => formatMoney(n, currency)} />
        <StatCard index={3} label="Active goals" value={stats.activeGoals} icon={Target} hint={`${data.projects.length} total`} tone="accent" />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Panel title="Habit momentum" className="xl:col-span-2" delay={0.15} action={<Badge variant="secondary">30 days</Badge>}>
          <ChartContainer config={chartConfig} className="aspect-auto h-64 w-full">
            <AreaChart data={stats.series} margin={{ left: 0, right: 0, top: 8 }}>
              <defs>
                <linearGradient id="fillHabits" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--color-habits)" stopOpacity={0.5} />
                  <stop offset="95%" stopColor="var(--color-habits)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} strokeDasharray="3 3" />
              <XAxis dataKey="date" tickLine={false} axisLine={false} tickMargin={8} minTickGap={32} tickFormatter={formatShort} />
              <ChartTooltip cursor={false} content={<ChartTooltipContent labelFormatter={(v) => formatShort(String(v))} indicator="dot" />} />
              <Area dataKey="habits" type="monotone" fill="url(#fillHabits)" stroke="var(--color-habits)" strokeWidth={2} />
            </AreaChart>
          </ChartContainer>
        </Panel>

        <Panel
          title="Today's habits"
          delay={0.2}
          action={
            <Link href="/dashboard/habits" className="text-xs text-muted-foreground hover:text-primary">
              All habits
            </Link>
          }
        >
          {stats.goodHabits.length === 0 ? (
            <p className="text-sm text-muted-foreground">No habits yet.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {stats.goodHabits.slice(0, 6).map((h) => {
                const done = h.completedDates.includes(today)
                return (
                  <li key={h.id}>
                    <button
                      type="button"
                      onClick={() => toggleHabit(h)}
                      className={cn(
                        'flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left text-sm transition-all',
                        done ? 'border-primary/40 bg-primary/10' : 'hover:bg-secondary',
                      )}
                      aria-pressed={done}
                    >
                      <motion.span
                        animate={{ scale: done ? [1, 1.25, 1] : 1 }}
                        className={cn(
                          'flex size-5 items-center justify-center rounded-full border',
                          done ? 'border-primary bg-primary text-primary-foreground' : 'border-muted-foreground/40',
                        )}
                      >
                        {done && <Check className="size-3" />}
                      </motion.span>
                      <span className="flex-1 truncate">{h.title}</span>
                      <span className="text-xs text-muted-foreground">{streak(h.completedDates, today)}d</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </Panel>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Panel
          title="Up next"
          className="xl:col-span-2"
          delay={0.25}
          action={
            <Link href="/dashboard/tasks" className="flex items-center gap-1 text-xs text-muted-foreground hover:text-primary">
              Open board <ArrowUpRight className="size-3" />
            </Link>
          }
        >
          <ul className="divide-y">
            {upNext.length === 0 && <li className="py-6 text-center text-sm text-muted-foreground">Nothing pending.</li>}
            {upNext.map((t) => (
              <li key={t.id} className="flex items-center gap-3 py-3">
                <button
                  type="button"
                  aria-label={`Complete ${t.title}`}
                  onClick={() => updateTask({ ...t, status: 'done' })}
                  className="size-4 shrink-0 rounded-full border border-muted-foreground/50 transition-colors hover:border-primary hover:bg-primary/20"
                />
                <span className="flex-1 truncate text-sm">{t.title}</span>
                <Badge variant="outline" className="hidden capitalize sm:inline-flex">
                  {t.domain}
                </Badge>
                <span className={cn('w-24 text-right text-xs', t.dueDate < today ? 'text-destructive' : 'text-muted-foreground')}>
                  {relativeDue(t.dueDate, today)}
                </span>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="Goals in flight" delay={0.3}>
          <ul className="flex flex-col gap-4">
            {data.projects.filter((p) => p.status !== 'completed').slice(0, 4).map((p) => {
              const total = p.actionStepIds?.length || p.actionSteps.length
              const done = p.completedActionStepIds?.length ?? 0
              const pct = total ? done / total : 0
              return (
                <li key={p.id} className="flex flex-col gap-2">
                  <div className="flex items-center justify-between text-sm">
                    <span className="truncate">{p.title}</span>
                    <span className="text-xs text-muted-foreground">{p.quarter}</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.max(pct * 100, 4)}%` }}
                      transition={{ duration: 1, ease }}
                      className="h-full rounded-full bg-accent"
                    />
                  </div>
                </li>
              )
            })}
            {data.projects.length === 0 && <li className="text-sm text-muted-foreground">No goals yet.</li>}
          </ul>
        </Panel>
      </div>
    </PageContainer>
  )
}

export function streak(dates: string[], today: string) {
  const set = new Set(dates)
  let count = 0
  const d = new Date(today + 'T00:00:00')
  if (!set.has(today)) d.setDate(d.getDate() - 1)
  while (true) {
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    if (!set.has(iso)) break
    count++
    d.setDate(d.getDate() - 1)
  }
  return count
}
