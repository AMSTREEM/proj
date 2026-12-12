'use client'

import { useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { CalendarDays, ListTodo, MoreHorizontal, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { useWorkspace } from '@/components/oryn/workspace-provider'
import { DOMAIN_LABEL, PRIORITY_LABEL, TaskDialog } from '@/components/oryn/task-dialog'
import { relativeDue } from '@/lib/oryn/dates'
import type { DomainType, TaskItem, TaskStatus } from '@/lib/oryn/types'
import { cn } from '@/lib/utils'
import { EmptyState, PageContainer, PageHeader } from './shared'

const columns: { id: TaskStatus; label: string; dot: string }[] = [
  { id: 'todo', label: 'To do', dot: 'bg-muted-foreground' },
  { id: 'doing', label: 'In progress', dot: 'bg-accent' },
  { id: 'done', label: 'Done', dot: 'bg-primary' },
]

const priorityTone: Record<TaskItem['priority'], string> = {
  now: 'border-destructive/50 text-destructive',
  high: 'border-primary/50 text-primary',
  normal: 'border-border text-muted-foreground',
  quick: 'border-accent/50 text-accent',
}

export function TasksView() {
  const { data, today, updateTask, removeTask } = useWorkspace()
  const [query, setQuery] = useState('')
  const [domain, setDomain] = useState<'all' | DomainType>('all')
  const [dialog, setDialog] = useState<{ open: boolean; task: TaskItem | null }>({ open: false, task: null })
  const [dragId, setDragId] = useState<string | null>(null)
  const [overCol, setOverCol] = useState<TaskStatus | null>(null)

  const filtered = useMemo(
    () =>
      data.tasks
        .filter((t) => (domain === 'all' ? true : t.domain === domain))
        .filter((t) => t.title.toLowerCase().includes(query.toLowerCase()))
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
    [data.tasks, domain, query],
  )

  const drop = (status: TaskStatus) => {
    const task = data.tasks.find((t) => t.id === dragId)
    if (task && task.status !== status) updateTask({ ...task, status })
    setDragId(null)
    setOverCol(null)
  }

  return (
    <PageContainer className="max-w-none">
      <PageHeader
        title="Tasks"
        description="Drag cards between columns to update their status."
        actions={
          <Button onClick={() => setDialog({ open: true, task: null })} className="rounded-xl">
            <Plus className="size-4" /> New task
          </Button>
        }
      />
      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <div className="relative md:w-72">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filter tasks" className="rounded-xl pl-9" aria-label="Filter tasks" />
        </div>
        <ToggleGroup
          type="single"
          value={domain}
          onValueChange={(v) => v && setDomain(v as typeof domain)}
          variant="outline"
          className="justify-start"
        >
          <ToggleGroupItem value="all">All</ToggleGroupItem>
          {Object.entries(DOMAIN_LABEL).map(([k, v]) => (
            <ToggleGroupItem key={k} value={k}>
              {v}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>

      {data.tasks.length === 0 ? (
        <EmptyState
          icon={ListTodo}
          title="No tasks yet"
          body="Add your first task or ask the copilot to create one for you."
          action={<Button onClick={() => setDialog({ open: true, task: null })}>Add task</Button>}
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          {columns.map((col, ci) => {
            const items = filtered.filter((t) => t.status === col.id)
            return (
              <motion.div
                key={col.id}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: ci * 0.08 }}
                onDragOver={(e) => {
                  e.preventDefault()
                  setOverCol(col.id)
                }}
                onDragLeave={() => setOverCol(null)}
                onDrop={() => drop(col.id)}
                className={cn(
                  'flex min-h-96 flex-col gap-3 rounded-2xl border bg-card/40 p-3 transition-colors',
                  overCol === col.id && 'border-primary/60 bg-primary/5',
                )}
              >
                <div className="flex items-center gap-2 px-1 pt-1">
                  <span className={cn('size-2 rounded-full', col.dot)} />
                  <h3 className="text-sm font-medium">{col.label}</h3>
                  <span className="ml-auto rounded-md bg-secondary px-1.5 text-xs tabular-nums text-muted-foreground">{items.length}</span>
                </div>
                <AnimatePresence mode="popLayout">
                  {items.map((t) => (
                    <motion.article
                      key={t.id}
                      layout
                      initial={{ opacity: 0, scale: 0.96 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.96 }}
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className={cn(
                        'group cursor-grab rounded-xl border bg-card p-3.5 shadow-sm transition-shadow hover:shadow-lg hover:shadow-background active:cursor-grabbing',
                        dragId === t.id && 'opacity-50',
                      )}
                    >
                      <div
                        draggable
                        onDragStart={() => setDragId(t.id)}
                        onDragEnd={() => {
                          setDragId(null)
                          setOverCol(null)
                        }}
                        className="flex flex-col gap-3"
                      >
                        <div className="flex items-start gap-2">
                          <p className={cn('flex-1 text-sm leading-snug', t.status === 'done' && 'text-muted-foreground line-through')}>{t.title}</p>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <button type="button" className="rounded-md p-1 text-muted-foreground opacity-0 transition-opacity hover:bg-secondary group-hover:opacity-100 focus:opacity-100" aria-label="Task actions">
                                <MoreHorizontal className="size-4" />
                              </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onClick={() => setDialog({ open: true, task: t })}>
                                <Pencil className="size-4" /> Edit
                              </DropdownMenuItem>
                              {columns
                                .filter((c) => c.id !== t.status)
                                .map((c) => (
                                  <DropdownMenuItem key={c.id} onClick={() => updateTask({ ...t, status: c.id })}>
                                    <span className={cn('size-2 rounded-full', c.dot)} /> Move to {c.label}
                                  </DropdownMenuItem>
                                ))}
                              <DropdownMenuItem variant="destructive" onClick={() => removeTask(t.id)}>
                                <Trash2 className="size-4" /> Delete
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant="outline" className={cn('text-[11px]', priorityTone[t.priority])}>
                            {PRIORITY_LABEL[t.priority]}
                          </Badge>
                          <Badge variant="secondary" className="text-[11px] capitalize">
                            {t.domain}
                          </Badge>
                          <span className={cn('ml-auto flex items-center gap-1 text-[11px]', t.dueDate < today && t.status !== 'done' ? 'text-destructive' : 'text-muted-foreground')}>
                            <CalendarDays className="size-3" />
                            {relativeDue(t.dueDate, today)}
                          </span>
                        </div>
                      </div>
                    </motion.article>
                  ))}
                </AnimatePresence>
                {items.length === 0 && <p className="flex flex-1 items-center justify-center text-xs text-muted-foreground">Drop tasks here</p>}
              </motion.div>
            )
          })}
        </div>
      )}
      <TaskDialog open={dialog.open} task={dialog.task} onOpenChange={(open) => setDialog((d) => ({ ...d, open }))} />
    </PageContainer>
  )
}
