'use client'

import { useState } from 'react'
import { motion } from 'motion/react'
import { Briefcase, ChevronRight, DollarSign, Plus, Trash2, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { useWorkspace } from '@/components/oryn/workspace-provider'
import { formatMoney, relativeDue } from '@/lib/oryn/dates'
import type { ClientStage } from '@/lib/oryn/types'
import { EmptyState, PageContainer, PageHeader, StatCard } from './shared'

const STAGES: { id: ClientStage; label: string }[] = [
  { id: 'lead', label: 'Lead' },
  { id: 'discovery', label: 'Discovery' },
  { id: 'proposal', label: 'Proposal' },
  { id: 'active', label: 'Active' },
  { id: 'completed', label: 'Completed' },
]

export function ClientsView() {
  const { data, today, addClient, updateClient, removeClient } = useWorkspace()
  const currency = data.currencyCode ?? 'USD'
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({ name: '', company: '', serviceType: '', monthlyValue: '', nextAction: '' })
  const [busy, setBusy] = useState(false)

  const mrr = data.clients.filter((c) => c.stage === 'active').reduce((s, c) => s + c.monthlyValue, 0)
  const pipeline = data.clients.filter((c) => ['lead', 'discovery', 'proposal'].includes(c.stage)).reduce((s, c) => s + c.monthlyValue, 0)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.name.trim() || busy) return
    const value = Math.max(0, Math.min(10_000_000, Number(form.monthlyValue) || 0))
    setBusy(true)
    try {
      await addClient({
        name: form.name.trim(),
        company: form.company.trim(),
        serviceType: form.serviceType.trim(),
        stage: 'lead',
        monthlyValue: value,
        nextAction: form.nextAction.trim(),
        nextActionDate: today,
      })
      setForm({ name: '', company: '', serviceType: '', monthlyValue: '', nextAction: '' })
      setOpen(false)
    } catch {
      // toast already shown by provider
    } finally {
      setBusy(false)
    }
  }

  const advance = (id: string) => {
    const c = data.clients.find((x) => x.id === id)
    if (!c) return
    const idx = STAGES.findIndex((s) => s.id === c.stage)
    if (idx < STAGES.length - 1) updateClient({ ...c, stage: STAGES[idx + 1].id })
  }

  return (
    <PageContainer className="max-w-none">
      <PageHeader
        title="Clients"
        description="Move clients through your pipeline and watch recurring revenue grow."
        actions={
          <Button onClick={() => setOpen(true)} className="rounded-xl">
            <Plus className="size-4" /> New client
          </Button>
        }
      />
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Monthly recurring" value={mrr} format={(n) => formatMoney(n, currency)} icon={DollarSign} />
        <StatCard index={1} label="Open pipeline" value={pipeline} format={(n) => formatMoney(n, currency)} icon={Briefcase} tone="accent" />
        <StatCard index={2} label="Total clients" value={data.clients.length} icon={Users} />
      </div>

      {data.clients.length === 0 ? (
        <EmptyState icon={Briefcase} title="No clients yet" body="Add a lead to start your pipeline." action={<Button onClick={() => setOpen(true)}>Add client</Button>} />
      ) : (
        <div className="flex gap-4 overflow-x-auto pb-2">
          {STAGES.map((stage, si) => {
            const items = data.clients.filter((c) => c.stage === stage.id)
            return (
              <motion.div
                key={stage.id}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: si * 0.06 }}
                className="flex w-72 shrink-0 flex-col gap-3 rounded-2xl border bg-card/40 p-3"
              >
                <div className="flex items-center justify-between px-1 pt-1">
                  <h3 className="text-sm font-medium">{stage.label}</h3>
                  <span className="text-xs tabular-nums text-muted-foreground">
                    {formatMoney(items.reduce((s, c) => s + c.monthlyValue, 0), currency)}
                  </span>
                </div>
                {items.map((c) => (
                  <motion.article layout key={c.id} className="group flex flex-col gap-3 rounded-xl border bg-card p-3.5">
                    <div className="flex items-center gap-3">
                      <Avatar className="size-8">
                        <AvatarFallback className="bg-primary/15 text-xs text-primary">{c.name.slice(0, 2).toUpperCase()}</AvatarFallback>
                      </Avatar>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{c.name}</p>
                        <p className="truncate text-xs text-muted-foreground">{c.company || c.serviceType}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeClient(c.id)}
                        className="rounded-md p-1 text-muted-foreground opacity-0 hover:text-destructive group-hover:opacity-100 focus:opacity-100"
                        aria-label={`Delete ${c.name}`}
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                    {c.nextAction && (
                      <p className="rounded-lg bg-secondary/60 px-2.5 py-1.5 text-xs">
                        {c.nextAction}
                        <span className="text-muted-foreground"> · {relativeDue(c.nextActionDate, today)}</span>
                      </p>
                    )}
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold tabular-nums">
                        {formatMoney(c.monthlyValue, currency)}
                        <span className="text-xs font-normal text-muted-foreground">/mo</span>
                      </span>
                      {stage.id !== 'completed' && (
                        <Button size="sm" variant="ghost" className="h-7 gap-1 text-xs" onClick={() => advance(c.id)}>
                          Advance <ChevronRight className="size-3" />
                        </Button>
                      )}
                    </div>
                  </motion.article>
                ))}
                {items.length === 0 && <p className="py-8 text-center text-xs text-muted-foreground">Empty</p>}
              </motion.div>
            )
          })}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <form onSubmit={submit} className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle className="font-display">New client</DialogTitle>
            </DialogHeader>
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-2">
                <Label htmlFor="c-name">Name</Label>
                <Input id="c-name" autoFocus maxLength={80} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="c-company">Company</Label>
                <Input id="c-company" maxLength={80} value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="c-service">Service</Label>
                <Input id="c-service" maxLength={80} value={form.serviceType} onChange={(e) => setForm({ ...form, serviceType: e.target.value })} placeholder="Web design" />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="c-value">Monthly value</Label>
                <Input id="c-value" type="number" min={0} value={form.monthlyValue} onChange={(e) => setForm({ ...form, monthlyValue: e.target.value })} />
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="c-next">Next action</Label>
              <Input id="c-next" maxLength={160} value={form.nextAction} onChange={(e) => setForm({ ...form, nextAction: e.target.value })} placeholder="Send intro deck" />
            </div>
            <DialogFooter>
              <Button type="submit" disabled={busy || !form.name.trim()}>
                {busy ? 'Adding...' : 'Add client'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </PageContainer>
  )
}
