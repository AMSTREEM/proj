'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useWorkspace } from './workspace-provider'
import type { DomainType, TaskItem, TaskPriority } from '@/lib/oryn/types'

export const PRIORITY_LABEL: Record<TaskPriority, string> = { now: 'Now', high: 'High', normal: 'Normal', quick: 'Quick win' }
export const DOMAIN_LABEL: Record<DomainType, string> = { life: 'Life', student: 'Student', agency: 'Agency' }

export function TaskDialog({
  open,
  onOpenChange,
  task,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  task?: TaskItem | null
}) {
  const { addTask, updateTask, today } = useWorkspace()

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        {open && (
          <TaskDialogForm
            key={`${task?.id ?? 'new'}-${today}`}
            task={task}
            today={today}
            addTask={addTask}
            updateTask={updateTask}
            onClose={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function TaskDialogForm({
  task,
  today,
  addTask,
  updateTask,
  onClose,
}: {
  task?: TaskItem | null
  today: string
  addTask: (input: Omit<TaskItem, 'id'>) => Promise<TaskItem>
  updateTask: (task: TaskItem) => Promise<void>
  onClose: () => void
}) {
  const [title, setTitle] = useState(task?.title ?? '')
  const [priority, setPriority] = useState<TaskPriority>(task?.priority ?? 'normal')
  const [domain, setDomain] = useState<DomainType>(task?.domain ?? 'life')
  const [dueDate, setDueDate] = useState(task?.dueDate ?? today)
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return
    setBusy(true)
    try {
      if (task) await updateTask({ ...task, title: title.trim(), priority, domain, dueDate })
      else
        await addTask({ title: title.trim(), priority, domain, dueDate, status: 'todo', areaId: domain, isExam: false })
      toast.success(task ? 'Task updated' : 'Task added')
      onClose()
    } catch {
      // toast already shown by provider
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      <DialogHeader>
        <DialogTitle className="font-display">{task ? 'Edit task' : 'New task'}</DialogTitle>
        <DialogDescription>Capture it now, sort it later.</DialogDescription>
      </DialogHeader>
      <div className="flex flex-col gap-2">
        <Label htmlFor="task-title">Title</Label>
        <Input id="task-title" autoFocus value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} placeholder="Send the proposal" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-2">
          <Label>Priority</Label>
          <Select value={priority} onValueChange={(v) => setPriority(v as TaskPriority)}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(PRIORITY_LABEL).map(([k, v]) => (
                <SelectItem key={k} value={k}>
                  {v}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-2">
          <Label>Area</Label>
          <Select value={domain} onValueChange={(v) => setDomain(v as DomainType)}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(DOMAIN_LABEL).map(([k, v]) => (
                <SelectItem key={k} value={k}>
                  {v}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="task-due">Due date</Label>
        <Input id="task-due" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
      </div>
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={busy || !title.trim()}>
          {task ? 'Save' : 'Add task'}
        </Button>
      </DialogFooter>
    </form>
  )
}
