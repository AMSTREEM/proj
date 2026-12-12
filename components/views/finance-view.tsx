'use client'

import { useMemo, useState } from 'react'
import { motion } from 'motion/react'
import { Bar, BarChart, CartesianGrid, XAxis } from 'recharts'
import { ArrowDownRight, ArrowUpRight, Plus, Repeat, Trash2, Wallet } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { useWorkspace } from '@/components/oryn/workspace-provider'
import { addDays, formatMoney, formatShort } from '@/lib/oryn/dates'
import type { FinanceEntryType, FinanceTxType } from '@/lib/oryn/types'
import { cn } from '@/lib/utils'
import { EmptyState, PageContainer, PageHeader, Panel, StatCard } from './shared'

const chartConfig = {
  income: { label: 'Income', color: 'hsl(var(--accent))' },
  expense: { label: 'Expense', color: 'hsl(var(--primary))' },
} satisfies ChartConfig

export function FinanceView() {
  const { data, today, addFinance, removeFinance } = useWorkspace()
  const currency = data.currencyCode ?? 'USD'
  const [tab, setTab] = useState<FinanceEntryType>('transaction')
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({ title: '', amount: '', txType: 'expense' as FinanceTxType, category: '', entryType: 'transaction' as FinanceEntryType })
  const [busy, setBusy] = useState(false)

  const summary = useMemo(() => {
    const month = today.slice(0, 7)
    const tx = data.finance.filter((f) => f.entryType === 'transaction')
    const monthTx = tx.filter((f) => f.date.startsWith(month))
    const income = monthTx.filter((f) => f.txType === 'income').reduce((s, f) => s + f.amount, 0)
    const expense = monthTx.filter((f) => f.txType === 'expense').reduce((s, f) => s + f.amount, 0)
    const balance = data.finance.filter((f) => f.entryType === 'account').reduce((s, f) => s + f.amount, 0)
    const subs = data.finance.filter((f) => f.entryType === 'subscription').reduce((s, f) => s + f.amount, 0)
    const weeks = Array.from({ length: 8 }, (_, i) => {
      const end = addDays(today, -7 * (7 - i))
      const start = addDays(end, -6)
      const inRange = tx.filter((f) => f.date >= start && f.date <= end)
      return {
        week: end,
        income: inRange.filter((f) => f.txType === 'income').reduce((s, f) => s + f.amount, 0),
        expense: inRange.filter((f) => f.txType === 'expense').reduce((s, f) => s + f.amount, 0),
      }
    })
    return { income, expense, balance, subs, weeks }
  }, [data.finance, today])

  const list = data.finance.filter((f) => f.entryType === tab).sort((a, b) => b.date.localeCompare(a.date))

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const amount = Math.abs(Number(form.amount))
    if (!form.title.trim() || !Number.isFinite(amount) || amount <= 0 || amount > 1e9 || busy) return
    setBusy(true)
    try {
      await addFinance({
        entryType: form.entryType,
        title: form.title.trim(),
        amount,
        txType: form.entryType === 'transaction' ? form.txType : form.entryType === 'account' ? 'balance' : 'expense',
        category: form.category.trim() || 'General',
        accountName: '',
        date: today,
        cadence: form.entryType === 'subscription' ? 'monthly' : undefined,
      })
      setForm({ ...form, title: '', amount: '', category: '' })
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
        title="Finance"
        description="Accounts, cash flow, and subscriptions in one view."
        actions={
          <Button
            onClick={() => {
              setForm((f) => ({ ...f, entryType: tab }))
              setOpen(true)
            }}
            className="rounded-xl"
          >
            <Plus className="size-4" /> Add entry
          </Button>
        }
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total balance" value={summary.balance} format={(n) => formatMoney(n, currency)} icon={Wallet} />
        <StatCard index={1} label="Income this month" value={summary.income} format={(n) => formatMoney(n, currency)} icon={ArrowUpRight} tone="accent" />
        <StatCard index={2} label="Spent this month" value={summary.expense} format={(n) => formatMoney(n, currency)} icon={ArrowDownRight} />
        <StatCard index={3} label="Subscriptions" value={summary.subs} format={(n) => `${formatMoney(n, currency)}/mo`} icon={Repeat} tone="accent" />
      </div>

      <Panel title="Cash flow" delay={0.1}>
        <ChartContainer config={chartConfig} className="aspect-auto h-60 w-full">
          <BarChart data={summary.weeks}>
            <CartesianGrid vertical={false} strokeDasharray="3 3" />
            <XAxis dataKey="week" tickLine={false} axisLine={false} tickFormatter={formatShort} tickMargin={8} />
            <ChartTooltip content={<ChartTooltipContent labelFormatter={(v) => `Week of ${formatShort(String(v))}`} />} />
            <Bar dataKey="income" fill="var(--color-income)" radius={[6, 6, 0, 0]} />
            <Bar dataKey="expense" fill="var(--color-expense)" radius={[6, 6, 0, 0]} />
          </BarChart>
        </ChartContainer>
      </Panel>

      <Panel delay={0.15}>
        <Tabs value={tab} onValueChange={(v) => setTab(v as FinanceEntryType)}>
          <TabsList>
            <TabsTrigger value="transaction">Transactions</TabsTrigger>
            <TabsTrigger value="account">Accounts</TabsTrigger>
            <TabsTrigger value="subscription">Subscriptions</TabsTrigger>
          </TabsList>
        </Tabs>
        {list.length === 0 ? (
          <div className="mt-4">
            <EmptyState icon={Wallet} title="Nothing here yet" body="Add an entry to start tracking." />
          </div>
        ) : (
          <ul className="mt-4 divide-y">
            {list.map((f, i) => (
              <motion.li
                key={f.id}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: i * 0.02 }}
                className="group flex items-center gap-3 py-3"
              >
                <span
                  className={cn(
                    'flex size-9 items-center justify-center rounded-xl',
                    f.txType === 'income' ? 'bg-accent/15 text-accent' : 'bg-primary/15 text-primary',
                  )}
                >
                  {f.txType === 'income' ? <ArrowUpRight className="size-4" /> : f.entryType === 'account' ? <Wallet className="size-4" /> : <ArrowDownRight className="size-4" />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{f.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {f.category} · {formatShort(f.date)}
                  </p>
                </div>
                <span className={cn('text-sm font-semibold tabular-nums', f.txType === 'income' && 'text-accent')}>
                  {f.txType === 'income' ? '+' : f.txType === 'expense' ? '-' : ''}
                  {formatMoney(f.amount, currency)}
                </span>
                <button
                  type="button"
                  onClick={() => removeFinance(f.id)}
                  className="rounded-md p-1.5 text-muted-foreground opacity-0 hover:text-destructive group-hover:opacity-100 focus:opacity-100"
                  aria-label={`Delete ${f.title}`}
                >
                  <Trash2 className="size-4" />
                </button>
              </motion.li>
            ))}
          </ul>
        )}
      </Panel>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <form onSubmit={submit} className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle className="font-display">Add entry</DialogTitle>
            </DialogHeader>
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-2">
                <Label>Kind</Label>
                <Select value={form.entryType} onValueChange={(v) => setForm({ ...form, entryType: v as FinanceEntryType })}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="transaction">Transaction</SelectItem>
                    <SelectItem value="account">Account</SelectItem>
                    <SelectItem value="subscription">Subscription</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {form.entryType === 'transaction' && (
                <div className="flex flex-col gap-2">
                  <Label>Type</Label>
                  <Select value={form.txType} onValueChange={(v) => setForm({ ...form, txType: v as FinanceTxType })}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="expense">Expense</SelectItem>
                      <SelectItem value="income">Income</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="f-title">Title</Label>
              <Input id="f-title" autoFocus maxLength={120} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-2">
                <Label htmlFor="f-amount">Amount</Label>
                <Input id="f-amount" type="number" min={0} step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="f-cat">Category</Label>
                <Input id="f-cat" maxLength={40} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
              </div>
            </div>
            <DialogFooter>
              <Button type="submit" disabled={busy || !form.title.trim() || !form.amount}>
                {busy ? 'Adding...' : 'Add'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </PageContainer>
  )
}
