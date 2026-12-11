import React, { useMemo, useState } from 'react';
import { Check, Globe2, Pencil, Plus, Receipt, Search, Trash2, Wallet, X } from 'lucide-react';
import { motion } from 'motion/react';
import { CurrencyCode, FinanceEntry, FinanceEntryType, FinanceTxType } from '../types/os';
import {
  calculateFinanceSummary,
  formatCurrency,
  getCurrencyMeta,
  makeSafeId,
  SUPPORTED_CURRENCIES,
  toLocalIsoDate,
} from '../utils/osLogic';
import { EASE_SETTLE } from '../utils/motionConfig';
import { CollapsiblePanel } from './MotionPrimitives';
import { FinanceAreaChart } from './VisualCharts';
import { ActionButton, EmptyState, SectionHeader, Surface } from './DesignSystem';

interface FinanceViewProps {
  entries: FinanceEntry[];
  currencyCode: CurrencyCode;
  onChangeCurrency: (code: CurrencyCode) => void;
  onAddFinance: (entry: FinanceEntry) => void;
  onUpdateFinance: (entryId: string, patch: Partial<FinanceEntry>) => void;
  onDeleteFinance: (entryId: string) => void;
}

const EXPENSE_PALETTE = [
  'var(--text-primary)',
  'var(--domain-finance)',
  'var(--domain-agency)',
  'var(--domain-student)',
  'var(--text-muted)',
];

const INCOME_PALETTE = [
  'var(--domain-finance)',
  'var(--domain-agency)',
  'var(--domain-life)',
  'var(--domain-student)',
  'var(--text-secondary)',
];

const DonutChart: React.FC<{
  title: string;
  totalLabel: string;
  items: { category: string; amount: number; percent: number }[];
  palette: string[];
  currencyCode: CurrencyCode;
}> = ({ title, totalLabel, items, palette, currencyCode }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  let accumulated = 0;

  const hoveredItem = hoveredIdx !== null ? items[hoveredIdx] ?? null : null;

  return (
    <div className="p-3.5 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-display text-base font-normal text-[var(--text-primary)]">{title}</h3>
        {hoveredItem && (
          <span className="font-mono text-[11px] font-medium text-[var(--text-primary)] tabular-nums">
            {hoveredItem.category} · {hoveredItem.percent}%
          </span>
        )}
      </div>
      <div className="flex flex-col sm:flex-row items-center gap-3.5">
        <div
          className="relative h-28 w-28 shrink-0 flex items-center justify-center"
          onMouseLeave={() => setHoveredIdx(null)}
        >
          <svg className="h-28 w-28 -rotate-90" viewBox="0 0 100 100" aria-hidden="true">
            <circle
              cx="50"
              cy="50"
              r={radius}
              fill="none"
              stroke="var(--border-subtle)"
              strokeWidth="8"
            />
            {items.map((item, idx) => {
              const dash = (item.percent / 100) * circumference;
              const offset = -accumulated;
              accumulated += dash;
              const isHovered = hoveredIdx === idx;
              const dimmed = hoveredIdx !== null && !isHovered;
              const color = palette[idx % palette.length];
              return (
                <motion.circle
                  key={item.category}
                  cx="50"
                  cy="50"
                  r={radius}
                  fill="none"
                  stroke={color}
                  className="cursor-pointer transition-opacity"
                  style={{ opacity: dimmed ? 0.3 : 1 }}
                  strokeWidth={isHovered ? 10.5 : 8}
                  strokeDasharray={`${dash} ${circumference}`}
                  strokeDashoffset={offset}
                  initial={{ strokeDasharray: `0 ${circumference}` }}
                  animate={{ strokeDasharray: `${dash} ${circumference}` }}
                  transition={{ duration: 0.45, ease: EASE_SETTLE }}
                  onMouseEnter={() => setHoveredIdx(idx)}
                />
              );
            })}
          </svg>
          <span className="absolute font-mono text-[11px] font-semibold tabular-nums text-[var(--text-primary)] px-2 text-center pointer-events-none">
            {hoveredItem ? formatCurrency(hoveredItem.amount, currencyCode, { compact: true }) : totalLabel}
          </span>
        </div>

        <ul className="flex-1 w-full space-y-1 text-xs min-w-0" onMouseLeave={() => setHoveredIdx(null)}>
          {items.length === 0 ? (
            <li className="text-xs text-[var(--text-muted)]">No entries recorded this month</li>
          ) : (
            items.map((item, idx) => {
              const isHovered = hoveredIdx === idx;
              const color = palette[idx % palette.length];
              return (
                <li
                  key={item.category}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  className={`flex items-center justify-between gap-2 px-2 py-1 rounded-[8px] cursor-pointer transition-colors ${
                    isHovered ? 'bg-[var(--bg-hover)]' : ''
                  }`}
                >
                  <span
                    className={`flex items-center gap-2 min-w-0 ${
                      isHovered ? 'text-[var(--text-primary)] font-medium' : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    <span
                      className="h-2 w-2 rounded-[2px] shrink-0"
                      style={{ backgroundColor: color }}
                    />
                    <span className="truncate">{item.category}</span>
                  </span>
                  <span
                    className={`font-mono text-[11px] tabular-nums shrink-0 ${
                      isHovered
                        ? 'text-[var(--text-primary)] font-semibold'
                        : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {formatCurrency(item.amount, currencyCode)} ({item.percent}%)
                  </span>
                </li>
              );
            })
          )}
        </ul>
      </div>
    </div>
  );
};

export const FinanceView: React.FC<FinanceViewProps> = ({
  entries,
  currencyCode,
  onChangeCurrency,
  onAddFinance,
  onUpdateFinance,
  onDeleteFinance,
}) => {
  const todayIso = toLocalIsoDate();
  const monthPrefix = todayIso.slice(0, 7);
  const currencyMeta = getCurrencyMeta(currencyCode);
  const summary = useMemo(
    () => calculateFinanceSummary(entries, monthPrefix),
    [entries, monthPrefix],
  );

  const accounts = entries.filter((e) => e.entryType === 'account');
  const [showRecordForm, setShowRecordForm] = useState(false);
  const [entryType, setEntryType] = useState<FinanceEntryType>('transaction');
  const [txType, setTxType] = useState<FinanceTxType>('expense');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('Operations');
  const [accountName, setAccountName] = useState(accounts[0]?.accountName ?? 'Main Checking');
  const [date, setDate] = useState(todayIso);
  const [err, setErr] = useState('');
  const [transactionSearch, setTransactionSearch] = useState('');
  const [transactionFilter, setTransactionFilter] = useState<'all' | 'income' | 'expense'>('all');

  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editAmount, setEditAmount] = useState('');
  const [editDate, setEditDate] = useState(todayIso);
  const transactions = entries.filter((e) => e.entryType === 'transaction');
  const subscriptions = entries.filter((e) => e.entryType === 'subscription');
  const visibleTransactions = transactions.filter((tx) => {
    if (transactionFilter !== 'all' && tx.txType !== transactionFilter) return false;
    const q = transactionSearch.trim().toLowerCase();
    return !q || (tx.title + ' ' + tx.category + ' ' + tx.accountName).toLowerCase().includes(q);
  });


  const beginEditEntry = (entry: FinanceEntry) => {
    setEditingEntryId(entry.id);
    setEditTitle(entry.title);
    setEditCategory(entry.category);
    setEditAmount(String(entry.amount));
    setEditDate(entry.date || todayIso);
  };

  const saveEditEntry = (entryId: string) => {
    const cleanTitle = editTitle.trim();
    const num = Number(editAmount);
    if (!cleanTitle || !Number.isFinite(num) || num <= 0) {
      setEditingEntryId(null);
      return;
    }
    onUpdateFinance(entryId, {
      title: cleanTitle,
      category: editCategory.trim() || 'General',
      amount: num,
      date: editDate || todayIso,
    });
    setEditingEntryId(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(amount);
    if (!title.trim() || !Number.isFinite(num) || num <= 0) {
      setErr('Enter a valid description and positive amount.');
      return;
    }
    setErr('');
    onAddFinance({
      id: makeSafeId('fin'),
      entryType,
      title: title.trim(),
      amount: num,
      txType: entryType === 'account' ? 'balance' : entryType === 'subscription' ? 'expense' : txType,
      category: category.trim() || 'General',
      accountName: accountName.trim() || 'Main Checking',
      date: date || todayIso,
      cadence: entryType === 'subscription' ? 'monthly' : undefined,
    });
    setTitle('');
    setAmount('');
    setDate(todayIso);
    setShowRecordForm(false);
  };

  return (
    <div className="oryn-module oryn-module--finance space-y-3">
      <header className="oryn-module-heading">
        <div><p className="ui-section-label">FINANCE / CASHFLOW &amp; LEDGER</p><h1>Finance</h1><p>Balances, income, spending and recurring commitments.</p></div>
        <span>05 / RESOURCES</span>
      </header>
      {/* Currency Control & Record Trigger */}
      <Surface padding="none" className="overflow-hidden divide-y divide-[var(--border-subtle)]">
        <div className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 bg-[var(--bg-elevated)]/40">
          <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
            <div className="flex h-7 w-7 items-center justify-center rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-sunken)]">
              <Globe2 className="h-3.5 w-3.5 text-[var(--domain-finance)]" />
            </div>
            <div>
              <p className="ui-section-label">Workspace Display Currency</p>
              <p className="font-mono text-xs font-semibold tabular-nums text-[var(--text-primary)] mt-0.5">
                {currencyMeta.code} ({currencyMeta.symbol.trim()}) · {currencyMeta.name}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="finance-currency-select" className="sr-only">
              Switch currency
            </label>
            <select
              id="finance-currency-select"
              aria-label="Finance currency selector"
              value={currencyCode}
              onChange={(e) => onChangeCurrency(e.target.value as CurrencyCode)}
              className="ui-input px-2.5 py-1.5 font-mono text-xs font-medium"
            >
              {SUPPORTED_CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} ({c.symbol.trim()}) — {c.name}
                </option>
              ))}
            </select>
            <ActionButton
              variant={showRecordForm ? 'secondary' : 'primary'}
              size="sm"
              onClick={() => setShowRecordForm((v) => !v)}
              aria-expanded={showRecordForm}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{showRecordForm ? 'Close' : 'Log Entry'}</span>
            </ActionButton>
          </div>
        </div>

        <CollapsiblePanel open={showRecordForm}>
          <div className="p-4 bg-[var(--bg-sunken)] space-y-3">
            <SectionHeader
              title="Record Transaction, Account, or Subscription"
              subtitle={`Amounts entered in ${currencyMeta.code} (${currencyMeta.symbol.trim()})`}
            />
            <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-6 gap-2">
              <select
                aria-label="Finance entry type"
                value={entryType}
                onChange={(e) => setEntryType(e.target.value as FinanceEntryType)}
                className="ui-input px-2.5 py-1.5 text-xs"
              >
                <option value="transaction">Transaction</option>
                <option value="subscription">Subscription</option>
                <option value="account">Account</option>
              </select>
              {entryType === 'transaction' && (
                <select
                  aria-label="Income or expense"
                  value={txType}
                  onChange={(e) => setTxType(e.target.value as FinanceTxType)}
                  className="ui-input px-2.5 py-1.5 text-xs"
                >
                  <option value="expense">Expense</option>
                  <option value="income">Income</option>
                </select>
              )}
              <input
                type="text"
                autoFocus
                aria-label="Finance title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Description"
                className="ui-input px-2.5 py-1.5 text-xs"
              />
              <input
                type="number"
                step="0.01"
                aria-label="Finance amount"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder={`Amount (${currencyMeta.symbol.trim()})`}
                className="ui-input px-2.5 py-1.5 text-xs font-mono tabular-nums"
              />
              <input
                type="text"
                aria-label="Finance category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Category"
                className="ui-input px-2.5 py-1.5 text-xs"
              />
              <input type="text" aria-label="Account or cash source" value={accountName} onChange={(e) => setAccountName(e.target.value)} placeholder="Account / cash source" className="ui-input px-2.5 py-1.5 text-xs" />
              <input type="date" aria-label="Transaction date" value={date} onChange={(e) => setDate(e.target.value)} className="ui-input px-2.5 py-1.5 text-xs font-mono" />
              <ActionButton type="submit" variant="primary" size="sm">
                <Plus className="h-3.5 w-3.5" />
                <span>Save Entry</span>
              </ActionButton>
              {err && (
                <p role="alert" className="sm:col-span-6 text-xs text-[var(--semantic-danger)]">
                  {err}
                </p>
              )}
            </form>
          </div>
        </CollapsiblePanel>

        {/* Flush 1px Hairline KPI Strip */}
        <section
          aria-label="Finance Overview"
          className="grid grid-cols-2 lg:grid-cols-4"
        >
          <div className="px-3.5 py-2.5 border-b border-r lg:border-b-0 border-[var(--border-subtle)]">
            <p className="ui-section-label">Total Net Balance</p>
            <p
              data-testid="finance-total-balance"
              className="font-mono text-xl font-semibold tabular-nums text-[var(--text-primary)] mt-1"
            >
              {formatCurrency(summary.totalBalance, currencyCode)}
            </p>
          </div>
          <div className="px-3.5 py-2.5 border-b lg:border-b-0 lg:border-r border-[var(--border-subtle)]">
            <p className="ui-section-label">Monthly Income</p>
            <p
              data-testid="finance-monthly-income"
              className="font-mono text-xl font-semibold tabular-nums text-[var(--semantic-success)] mt-1"
            >
              {formatCurrency(summary.monthlyIncome, currencyCode, { signed: true })}
            </p>
          </div>
          <div className="px-3.5 py-2.5 border-r border-[var(--border-subtle)]">
            <p className="ui-section-label">Monthly Expenses</p>
            <p
              data-testid="finance-monthly-expense"
              className="font-mono text-xl font-semibold tabular-nums text-[var(--semantic-danger)] mt-1"
            >
              -{formatCurrency(summary.monthlyExpense, currencyCode)}
            </p>
          </div>
          <div className="px-3.5 py-2.5">
            <p className="ui-section-label">Subscriptions / mo</p>
            <p className="font-mono text-xl font-semibold tabular-nums text-[var(--text-primary)] mt-1">
              {formatCurrency(summary.monthlySubscriptions, currencyCode)}
            </p>
          </div>
        </section>
      </Surface>

      {/* Net Worth Trajectory + Category Donuts in Flush Structural Panel */}
      <Surface padding="none" className="overflow-hidden divide-y divide-[var(--border-subtle)]">
        <div className="p-3.5">
          <FinanceAreaChart
            currentBalance={summary.totalBalance}
            monthlyIncome={summary.monthlyIncome}
            monthlyExpense={summary.monthlyExpense}
            currencyCode={currencyCode}
          />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-[var(--border-subtle)]">
          <DonutChart
            title="Current Expenses"
            totalLabel={formatCurrency(summary.monthlyExpense, currencyCode, { compact: true })}
            items={summary.expenseByCategory}
            palette={EXPENSE_PALETTE}
            currencyCode={currencyCode}
          />
          <DonutChart
            title="Current Income"
            totalLabel={formatCurrency(summary.monthlyIncome, currencyCode, { compact: true })}
            items={summary.incomeByCategory}
            palette={INCOME_PALETTE}
            currencyCode={currencyCode}
          />
        </div>
      </Surface>

      {/* Accounts Strip */}
      <Surface padding="none" className="overflow-hidden">
        <div className="px-3.5 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
          <SectionHeader
            title="Accounts"
            subtitle="Liquid balances & reserve buckets"
            icon={<Wallet className="h-4 w-4 text-[var(--domain-finance)]" />}
          />
        </div>
        {accounts.length === 0 ? (
          <div className="p-3.5">
            <EmptyState
              title="No accounts added yet"
              description="Log an account entry above to track checking, savings, or reserve balances."
            />
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row sm:flex-wrap divide-y sm:divide-y-0 sm:divide-x divide-[var(--border-subtle)]">
            {accounts.map((acc) => (
              <div key={acc.id} className="sm:flex-1 sm:min-w-[200px] p-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[var(--text-primary)] truncate">{acc.title}</p>
                  <p className="font-mono text-[11px] tabular-nums text-[var(--text-muted)] truncate mt-0.5">
                    {acc.accountName} · {acc.category}
                  </p>
                </div>
                <span className="font-mono text-sm font-semibold tabular-nums text-[var(--text-primary)] shrink-0">
                  {formatCurrency(acc.amount, currencyCode)}
                </span>
              </div>
            ))}
          </div>
        )}
      </Surface>

      {/* Flush 1px Hairline Split: Transactions & Subscriptions */}
      <Surface padding="none" className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[var(--border-subtle)] overflow-hidden">
        <div className="lg:col-span-8 p-3.5 space-y-2.5 min-w-0">
          <div className="flex flex-col gap-2">
            <SectionHeader title="Transaction Activity" subtitle="Search and inspect recorded cash movement. Select a row description to edit." icon={<Receipt className="h-4 w-4 text-[var(--domain-finance)]" />} />
            <div className="flex flex-wrap gap-2">
              <label className="relative min-w-[160px] flex-1"><Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" /><input type="search" aria-label="Search transactions" value={transactionSearch} onChange={(e) => setTransactionSearch(e.target.value)} placeholder="Search transactions…" className="ui-input w-full pl-8 pr-2.5 py-1.5 text-xs" /></label>
              <select aria-label="Filter transaction type" value={transactionFilter} onChange={(e) => setTransactionFilter(e.target.value as 'all' | 'income' | 'expense')} className="ui-input px-2.5 py-1.5 text-xs"><option value="all">All activity</option><option value="income">Income only</option><option value="expense">Expenses only</option></select>
            </div>
          </div>
          {transactions.length === 0 ? (
            <EmptyState
              title="No transactions recorded"
              description="Use Log Entry above to capture income or expenses."
            />
          ) : visibleTransactions.length === 0 ? (
            <EmptyState icon={<Search className="h-4 w-4" />} title="No matching transactions" description="Adjust the search or activity filter." />
          ) : (
            <div className="overflow-x-auto rounded-[10px] border border-[var(--border-subtle)]">
              <table className="w-full min-w-[540px] text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 text-[11px] font-medium text-[var(--text-muted)]">
                    <th className="sticky left-0 z-20 min-w-[96px] bg-[var(--bg-elevated)] py-2 pl-3 pr-2.5 font-medium border-r border-[var(--border-subtle)]">Date</th>
                    <th className="py-2 px-3 font-medium">Description</th>
                    <th className="py-2 px-3 font-medium">Category</th>
                    <th className="py-2 px-3 font-medium text-right">Amount</th>
                    <th className="py-2 pl-2 pr-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {visibleTransactions.map((tx) => {
                    const isEditing = editingEntryId === tx.id;
                    return (
                      <tr key={tx.id} className="group hover:bg-[var(--bg-hover)]/60 transition-colors">
                        <td className="sticky left-0 z-10 min-w-[96px] bg-[var(--bg-surface)] group-hover:bg-[var(--bg-hover)] py-2 pl-3 pr-2.5 font-mono text-[11px] tabular-nums text-[var(--text-muted)] whitespace-nowrap border-r border-[var(--border-subtle)] transition-colors">
                          {isEditing ? (
                            <input
                              type="date"
                              aria-label={`Edit date for ${tx.title}`}
                              value={editDate}
                              onChange={(e) => setEditDate(e.target.value)}
                              className="ui-input px-1.5 py-1 text-xs font-mono"
                            />
                          ) : (
                            tx.date
                          )}
                        </td>
                        <td className="py-2 px-3 font-medium text-[var(--text-primary)]">
                          {isEditing ? (
                            <input
                              type="text"
                              autoFocus
                              aria-label={`Edit description for ${tx.title}`}
                              value={editTitle}
                              onChange={(e) => setEditTitle(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  saveEditEntry(tx.id);
                                } else if (e.key === 'Escape') {
                                  setEditingEntryId(null);
                                }
                              }}
                              className="ui-input w-full px-2 py-1 text-xs"
                            />
                          ) : (
                            <button
                              type="button"
                              onClick={() => beginEditEntry(tx)}
                              title="Click to edit transaction"
                              className="text-left hover:underline transition-colors"
                            >
                              {tx.title}
                            </button>
                          )}
                        </td>
                        <td className="py-2 px-3 text-[11px] text-[var(--text-secondary)]">
                          {isEditing ? (
                            <input
                              type="text"
                              aria-label={`Edit category for ${tx.title}`}
                              value={editCategory}
                              onChange={(e) => setEditCategory(e.target.value)}
                              className="ui-input w-28 px-2 py-1 text-xs"
                            />
                          ) : (
                            tx.category
                          )}
                        </td>
                        <td
                          className={`py-2 px-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                            tx.txType === 'income'
                              ? 'text-[var(--semantic-success)]'
                              : 'text-[var(--semantic-danger)]'
                          }`}
                        >
                          {isEditing ? (
                            <input
                              type="number"
                              step="0.01"
                              aria-label={`Edit amount for ${tx.title}`}
                              value={editAmount}
                              onChange={(e) => setEditAmount(e.target.value)}
                              className="ui-input w-24 px-2 py-1 text-right text-xs font-mono tabular-nums"
                            />
                          ) : tx.txType === 'income' ? (
                            formatCurrency(tx.amount, currencyCode, { signed: true })
                          ) : (
                            `-${formatCurrency(tx.amount, currencyCode)}`
                          )}
                        </td>
                        <td className="py-2 pl-2 pr-3 text-right whitespace-nowrap">
                          {isEditing ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => saveEditEntry(tx.id)}
                                aria-label={`Save transaction ${tx.title}`}
                                className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded-[8px] text-[var(--semantic-success)] hover:bg-[var(--bg-hover)] transition-colors"
                              >
                                <Check className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingEntryId(null)}
                                aria-label={`Cancel editing ${tx.title}`}
                                className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded-[8px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => beginEditEntry(tx)}
                                aria-label={`Edit transaction ${tx.title}`}
                                className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded-[8px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] sm:opacity-0 sm:group-hover:opacity-100 transition-all"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteFinance(tx.id)}
                                aria-label={`Delete transaction ${tx.title}`}
                                className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded-[8px] text-[var(--text-muted)] hover:text-[var(--semantic-danger)] hover:bg-[var(--semantic-danger-soft)] transition-colors"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="lg:col-span-4 p-3.5 space-y-2.5 min-w-0">
          <SectionHeader
            title="Recurring Subscriptions"
            subtitle="Fixed monthly software & retainers"
          />
          {subscriptions.length === 0 ? (
            <EmptyState
              title="No recurring subscriptions"
              description="Track tools or memberships to include them in monthly burn."
            />
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)] text-xs">
              {subscriptions.map((sub) => {
                const isEditing = editingEntryId === sub.id;
                return (
                  <li key={sub.id} className="group py-2">
                    {isEditing ? (
                      <div className="space-y-2">
                        <input
                          type="text"
                          autoFocus
                          aria-label={`Edit subscription title for ${sub.title}`}
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              saveEditEntry(sub.id);
                            } else if (e.key === 'Escape') {
                              setEditingEntryId(null);
                            }
                          }}
                          className="ui-input w-full px-2 py-1 text-xs"
                        />
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            aria-label={`Edit subscription category for ${sub.title}`}
                            value={editCategory}
                            onChange={(e) => setEditCategory(e.target.value)}
                            className="ui-input flex-1 min-w-0 px-2 py-1 text-xs"
                          />
                          <input
                            type="number"
                            step="0.01"
                            aria-label={`Edit subscription amount for ${sub.title}`}
                            value={editAmount}
                            onChange={(e) => setEditAmount(e.target.value)}
                            className="ui-input w-24 px-2 py-1 text-right text-xs font-mono tabular-nums"
                          />
                          <button
                            type="button"
                            onClick={() => saveEditEntry(sub.id)}
                            aria-label={`Save subscription ${sub.title}`}
                            className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded-[8px] text-[var(--semantic-success)] hover:bg-[var(--bg-hover)] transition-colors shrink-0"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingEntryId(null)}
                            aria-label={`Cancel editing subscription ${sub.title}`}
                            className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded-[8px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors shrink-0"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => beginEditEntry(sub)}
                          title="Click to edit subscription"
                          className="text-left min-w-0 group/btn"
                        >
                          <p className="font-medium text-[var(--text-primary)] group-hover/btn:underline transition-colors truncate">
                            {sub.title}
                          </p>
                          <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                            {sub.category} · {sub.cadence || 'monthly'}
                          </p>
                        </button>
                        <div className="flex items-center gap-1 shrink-0">
                          <span className="font-mono font-semibold tabular-nums text-[var(--text-primary)] mr-1">
                            {formatCurrency(sub.amount, currencyCode)}/mo
                          </span>
                          <button
                            type="button"
                            onClick={() => beginEditEntry(sub)}
                            aria-label={`Edit subscription ${sub.title}`}
                            className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded-[8px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] sm:opacity-0 sm:group-hover:opacity-100 transition-all"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteFinance(sub.id)}
                            aria-label={`Delete subscription ${sub.title}`}
                            className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded-[8px] text-[var(--text-muted)] hover:text-[var(--semantic-danger)] hover:bg-[var(--semantic-danger-soft)] transition-colors"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </Surface>
    </div>
  );
};
