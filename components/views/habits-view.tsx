'use client'

import { useState } from 'react'
import { motion } from 'motion/react'
import { Flame, Plus, Repeat, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useWorkspace } from '@/components/oryn/workspace-provider'
import { formatShort, lastNDays, parseIso } from '@/lib/oryn/dates'
import type { HabitPolarity } from '@/lib/oryn/types'
import { cn } from '@/lib/utils'
import { EmptyState, PageContainer, PageHeader } from './shared'
import { streak } from './overview'

export function HabitsView() {
  const { data, today, toggleHabit, addHabit, removeHabit } = useWorkspace()
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState('Health')
  const [polarity, setPolarity] = useState<HabitPolarity>('good')
  const [busy, setBusy] = useState(false)
  const days = lastNDays(today, 14)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim() || busy) return
    setBusy(true)
    try {
      await addHabit({ title: title.trim(), category: category.trim() || 'General', polarity, targetDaysPerMonth: 20 })
      setTitle('')
      setOpen(false)
    } catch {
      // toast already shown by provider
    } finally {
      setBusy(false)
    }
  }

  return (
    <PageContainer>
      <PageHeader
        title="Habits"
        description="Tap any day to log or undo a check-in. Streaks update instantly."
        actions={
          <Button onClick={() => setOpen(true)} className="rounded-xl">
            <Plus className="size-4" /> New habit
          </Button>
        }
      />

      {data.habits.length === 0 ? (
        <EmptyState icon={Repeat} title="No habits yet" body="Build good ones, break bad ones." action={<Button onClick={() => setOpen(true)}>Add habit</Button>} />
      ) : (
        <div className="surface overflow-x-auto rounded-2xl">
          <table className="w-full min-w-[760px] text-sm">
            <thead>
              <tr className="border-b text-xs text-muted-foreground">
                <th className="px-5 py-3 text-left font-medium">Habit</th>
                {days.map((d) => (
                  <th key={d} className={cn('w-9 py-3 text-center font-medium', d === today && 'text-primary')}>
                    <span className="block text-[10px] uppercase">{parseIso(d).toLocaleDateString(undefined, { weekday: 'narrow' })}</span>
                    {parseIso(d).getDate()}
                  </th>
                ))}
                <th className="px-4 py-3 text-right font-medium">Streak</th>
                <th className="w-10" />
              </tr>
            </thead>
            <tbody>
              {data.habits.map((h, i) => {
                const s = streak(h.completedDates, today)
                const isBad = h.polarity === 'bad'
                return (
                  <motion.tr
                    key={h.id}
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.04 }}
                    className="group border-b last:border-0 hover:bg-secondary/40"
                  >
                    <td className="px-5 py-3">
                      <p className="font-medium">{h.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {h.category}
                        {isBad && ' · break'}
                      </p>
                    </td>
                    {days.map((d) => {
                      const done = h.completedDates.includes(d)
                      return (
                        <td key={d} className="py-3 text-center">
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <motion.button
                                type="button"
                                whileTap={{ scale: 0.8 }}
                                onClick={() => toggleHabit(h, d)}
                                aria-label={`${h.title} on ${formatShort(d)}: ${done ? 'done' : 'not done'}`}
                                aria-pressed={done}
                                className={cn(
                                  'mx-auto block size-6 rounded-md border transition-colors',
                                  done
                                    ? isBad
                                      ? 'border-destructive/60 bg-destructive/70'
                                      : 'border-primary bg-primary shadow-[0_0_12px_-2px_hsl(var(--primary)/0.7)]'
                                    : 'border-border bg-muted/40 hover:border-primary/60',
                                  d === today && !done && 'border-primary/50',
                                )}
                              />
                            </TooltipTrigger>
                            <TooltipContent>{formatShort(d)}</TooltipContent>
                          </Tooltip>
                        </td>
                      )
                    })}
                    <td className="px-4 py-3 text-right">
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Flame className={cn('size-3.5', s > 0 ? 'text-primary' : 'text-muted-foreground')} />
                        {s}
                      </span>
                    </td>
                    <td className="pr-3">
                      <button
                        type="button"
                        onClick={() => removeHabit(h.id)}
                        className="rounded-md p-1.5 text-muted-foreground opacity-0 transition-opacity hover:text-destructive group-hover:opacity-100 focus:opacity-100"
                        aria-label={`Delete ${h.title}`}
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </td>
                  </motion.tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <form onSubmit={submit} className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle className="font-display">New habit</DialogTitle>
            </DialogHeader>
            <div className="flex flex-col gap-2">
              <Label htmlFor="habit-title">Habit</Label>
              <Input id="habit-title" autoFocus maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Read 20 pages" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-2">
                <Label htmlFor="habit-cat">Category</Label>
                <Input id="habit-cat" maxLength={40} value={category} onChange={(e) => setCategory(e.target.value)} />
              </div>
              <div className="flex flex-col gap-2">
                <Label>Type</Label>
                <Select value={polarity} onValueChange={(v) => setPolarity(v as HabitPolarity)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="good">Build</SelectItem>
                    <SelectItem value="bad">Break</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter>
              <Button type="submit" disabled={busy || !title.trim()}>
                {busy ? 'Adding...' : 'Add habit'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </PageContainer>
  )
}
