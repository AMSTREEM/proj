'use client'

import { useState } from 'react'
import { motion } from 'motion/react'
import { Check, Plus, Target, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useWorkspace } from '@/components/oryn/workspace-provider'
import type { ProjectOrGoal, ProjectQuarter, ProjectStatus } from '@/lib/oryn/types'
import { cn } from '@/lib/utils'
import { EmptyState, PageContainer, PageHeader, ProgressRing } from './shared'

const STATUS_LABEL: Record<ProjectStatus, string> = {
  not_started: 'Not started',
  in_progress: 'In progress',
  on_hold: 'On hold',
  completed: 'Completed',
}

function stepIds(p: ProjectOrGoal) {
  return p.actionSteps.map((_, i) => p.actionStepIds?.[i] ?? `step-${i}`)
}

export function GoalsView() {
  const { data, today, addProject, updateProject, removeProject } = useWorkspace()
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [quarter, setQuarter] = useState<ProjectQuarter>('Q1')
  const [steps, setSteps] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim() || busy) return
    const list = steps
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 15)
    setBusy(true)
    try {
      await addProject({
        kind: 'goal',
        title: title.trim(),
        domain: 'life',
        areaId: 'life',
        quarter,
        status: 'in_progress',
        actionSteps: list,
        actionStepIds: list.map(() => crypto.randomUUID()),
        completedActionStepIds: [],
        dueDate: today,
      })
      setTitle('')
      setSteps('')
      setOpen(false)
    } catch {
      // toast already shown by provider
    } finally {
      setBusy(false)
    }
  }

  const toggleStep = (p: ProjectOrGoal, id: string) => {
    const ids = stepIds(p)
    const done = new Set(p.completedActionStepIds ?? [])
    if (done.has(id)) done.delete(id)
    else done.add(id)
    const allDone = ids.length > 0 && ids.every((x) => done.has(x))
    updateProject({ ...p, actionStepIds: ids, completedActionStepIds: [...done], status: allDone ? 'completed' : p.status === 'completed' ? 'in_progress' : p.status })
  }

  return (
    <PageContainer>
      <PageHeader
        title="Goals"
        description="Break big outcomes into steps. Progress fills as you check them off."
        actions={
          <Button onClick={() => setOpen(true)} className="rounded-xl">
            <Plus className="size-4" /> New goal
          </Button>
        }
      />
      {data.projects.length === 0 ? (
        <EmptyState icon={Target} title="No goals yet" body="Set a quarterly goal and list the steps to get there." action={<Button onClick={() => setOpen(true)}>Add goal</Button>} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {data.projects.map((p, i) => {
            const ids = stepIds(p)
            const done = new Set(p.completedActionStepIds ?? [])
            const pct = ids.length ? ids.filter((x) => done.has(x)).length / ids.length : p.status === 'completed' ? 1 : 0
            return (
              <motion.article
                key={p.id}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.05 }}
                whileHover={{ y: -3 }}
                className="surface group flex flex-col gap-4 rounded-2xl p-5"
              >
                <div className="flex items-start gap-4">
                  <ProgressRing value={pct} size={72} stroke={7} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <Badge variant="secondary">{p.quarter}</Badge>
                      <Badge variant="outline" className="capitalize">
                        {p.kind}
                      </Badge>
                    </div>
                    <h3 className="font-display mt-2 text-balance font-semibold leading-snug">{p.title}</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeProject(p.id)}
                    className="rounded-md p-1.5 text-muted-foreground opacity-0 transition-opacity hover:text-destructive group-hover:opacity-100 focus:opacity-100"
                    aria-label={`Delete ${p.title}`}
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
                {p.actionSteps.length > 0 && (
                  <ul className="flex flex-col gap-1.5">
                    {p.actionSteps.map((s, si) => {
                      const id = ids[si]
                      const checked = done.has(id)
                      return (
                        <li key={id}>
                          <button
                            type="button"
                            onClick={() => toggleStep(p, id)}
                            aria-pressed={checked}
                            className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-secondary"
                          >
                            <span
                              className={cn(
                                'flex size-4 shrink-0 items-center justify-center rounded border transition-colors',
                                checked ? 'border-accent bg-accent text-accent-foreground' : 'border-muted-foreground/40',
                              )}
                            >
                              {checked && <Check className="size-3" />}
                            </span>
                            <span className={cn(checked && 'text-muted-foreground line-through')}>{s}</span>
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                )}
                <div className="mt-auto">
                  <Select value={p.status} onValueChange={(v) => updateProject({ ...p, status: v as ProjectStatus })}>
                    <SelectTrigger className="h-8 w-full text-xs" aria-label="Goal status">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(STATUS_LABEL).map(([k, v]) => (
                        <SelectItem key={k} value={k}>
                          {v}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </motion.article>
            )
          })}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <form onSubmit={submit} className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle className="font-display">New goal</DialogTitle>
            </DialogHeader>
            <div className="flex flex-col gap-2">
              <Label htmlFor="goal-title">Goal</Label>
              <Input id="goal-title" autoFocus maxLength={160} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Run a half marathon" />
            </div>
            <div className="flex flex-col gap-2">
              <Label>Quarter</Label>
              <Select value={quarter} onValueChange={(v) => setQuarter(v as ProjectQuarter)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(['Q1', 'Q2', 'Q3', 'Q4', '2027'] as ProjectQuarter[]).map((q) => (
                    <SelectItem key={q} value={q}>
                      {q}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="goal-steps">Action steps (one per line)</Label>
              <Textarea id="goal-steps" rows={4} value={steps} onChange={(e) => setSteps(e.target.value)} placeholder={'Buy shoes\nRun 3x a week\nSign up for race'} />
            </div>
            <DialogFooter>
              <Button type="submit" disabled={busy || !title.trim()}>
                {busy ? 'Adding...' : 'Add goal'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </PageContainer>
  )
}
