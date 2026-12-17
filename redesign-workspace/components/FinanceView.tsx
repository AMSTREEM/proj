import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Pencil, Plus, Search, Trash2, Wallet, X } from 'lucide-react';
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
import { CollapsiblePanel, SegmentedControl } from './MotionPrimitives';
import { FinanceAreaChart, FinanceSparkFlowDiagram } from './VisualCharts';
import { CashflowEnergyStream } from './ConstellationVisuals';
import {
  ActionButton,
  DatePill,
  EmptyState,
  HeroMetricsRow,
  PillSelect,
  ViewHeader,
} from './DesignSystem';

interface FinanceViewProps {
  entries: FinanceEntry[];
  currencyCode: CurrencyCode;
  onChangeCurrency: (code: CurrencyCode) => void;
  onAddFinance: (entry: FinanceEntry) => void;
  onUpdateFinance: (entryId: string, patch: Partial<FinanceEntry>) => void;
  onDeleteFinance: (entryId: string) => void;
}

const EXPENSE_PALETTE = [
  'var(--chart-expense)',
  'var(--entity-finance)',
  'var(--entity-agency)',
  'var(--entity-student)',
  'var(--text-muted)',
];

const INCOME_PALETTE = [
  'var(--chart-income)',
  'var(--accent-primary)',
  'var(--entity-student)',
  'var(--entity-agency)',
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
  const segments = items.reduce<
    Array<{ item: (typeof items)[number]; dash: number; offset: number; nextAcc: number }>
  >((acc, item) => {
    const prevAcc = acc.length > 0 ? acc[acc.length - 1].nextAcc : 0;
    const dash = (item.percent / 100) * circumference;
    acc.push({ item, dash, offset: -prevAcc, nextAcc: prevAcc + dash });
    return acc;
  }, []);

  const hoveredItem = hoveredIdx !== null ? items[hoveredIdx] ?? null : null;

  return (
    <div className="flex h-full flex-col justify-between space-y-3">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-[13px] font-semibold text-[var(--text-primary)]">{title}</h3>
        <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
          {hoveredItem
            ? `${hoveredItem.category} · ${hoveredItem.percent}%`
            : `${items.length} ${items.length === 1 ? 'category' : 'categories'}`}
        </span>
      </div>
      <div className="flex flex-1 flex-col sm:flex-row items-center gap-5">
        <div
          className="relative h-24 w-24 shrink-0 flex items-center justify-center"
          onMouseLeave={() => setHoveredIdx(null)}
        >
          <svg className="h-24 w-24 -rotate-90" viewBox="0 0 100 100" aria-hidden="true">
            <circle
              cx="50"
              cy="50"
              r={radius}
              fill="none"
              stroke="var(--border-subtle)"
              strokeWidth="7"
            />
            {segments.map(({ item, dash, offset }, idx) => {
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
                  strokeWidth={isHovered ? 9.5 : 7}
                  strokeDasharray={`${dash} ${circumference}`}
                  strokeDashoffset={offset}
                  initial={{ strokeDasharray: `0 ${circumference}`, opacity: 0.55 }}
                  animate={{ strokeDasharray: `${dash} ${circumference}` }}
                  transition={{ duration: 0.82, delay: idx * 0.09, ease: EASE_SETTLE }}
                  onMouseEnter={() => setHoveredIdx(idx)}
                />
              );
            })}
          </svg>
          <span className="absolute font-mono text-[11px] font-semibold tabular-nums text-[var(--text-primary)] px-2 text-center pointer-events-none">
            {hoveredItem
              ? formatCurrency(hoveredItem.amount, currencyCode, { compact: true })
              : totalLabel}
          </span>
        </div>

        <div className="flex-1 w-full min-w-0" onMouseLeave={() => setHoveredIdx(null)}>
          {items.length === 0 ? (
            <p className="text-[12px] text-[var(--text-muted)]">No entries recorded this month</p>
          ) : (
            <div className="w-full">
              <div className="grid grid-cols-[10px_minmax(0,1fr)_3.25rem_minmax(4.5rem,auto)] items-center gap-x-2.5 border-b border-[var(--border-subtle)] px-2.5 pb-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.07em] text-[var(--text-faint)]">
                <span aria-hidden="true" />
                <span>Category</span>
                <span className="text-right">Share</span>
                <span className="text-right">Amount</span>
              </div>
              <ul className="mt-1 space-y-0.5 text-[12px]">
                {items.map((item, idx) => {
                  const isHovered = hoveredIdx === idx;
                  const color = palette[idx % palette.length];
                  return (
                    <motion.li
                      key={item.category}
                      onMouseEnter={() => setHoveredIdx(idx)}
                      initial={{ opacity: 0, x: 8 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ duration: 0.28, delay: idx * 0.055, ease: EASE_SETTLE }}
                      className={`grid min-h-9 grid-cols-[10px_minmax(0,1fr)_3.25rem_minmax(4.5rem,auto)] items-center gap-x-2.5 rounded-[4px] px-2.5 py-1.5 cursor-pointer transition-colors ${
                        isHovered ? 'bg-[var(--bg-hover)]' : ''
                      }`}
                    >
                      <span
                        className="h-2 w-2 rounded-[2px] shrink-0"
                        style={{ backgroundColor: color }}
                      />
                      <span
                        className={`truncate ${
                          isHovered
                            ? 'text-[var(--text-primary)] font-medium'
                            : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        {item.category}
                      </span>
                      <span
                        className={`text-right font-mono text-[11px] tabular-nums ${
                          isHovered
                            ? 'text-[var(--text-primary)] font-semibold'
                            : 'text-[var(--text-muted)]'
                        }`}
                      >
                        {item.percent}%
                      </span>
                      <span
                        className={`text-right font-mono text-[11px] font-medium tabular-nums ${
                          isHovered ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        {formatCurrency(item.amount, currencyCode)}
                      </span>
                    </motion.li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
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
  const financeTitleInputRef = useRef<HTMLInputElement | null>(null);
  useEffect(() => {
    if (showRecordForm) {
      financeTitleInputRef.current?.focus({ preventScroll: true });
    }
  }, [showRecordForm]);
  const [entryType, setEntryType] = useState<FinanceEntryType>('transaction');
  const [txType, setTxType] = useState<FinanceTxType>('expense');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('Operations');
  const [accountName, setAccountName] = useState(accounts[0]?.accountName ?? 'Main Checking');
  const [date, setDate] = useState(todayIso);
  const [err, setErr] = useState('');
  const [transactionSearch, setTransactionSearch] = useState('');
  const [transactionFilter, setTransactionFilter] = useState<'all' | 'income' | 'expense' | 'recurring'>('all');
  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(null);
  const [financeTab, setFinanceTab] = useState<'ledger' | 'visuals'>('ledger');

  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const editTitleInputRef = useRef<HTMLInputElement | null>(null);
  useEffect(() => {
    if (editingEntryId) {
      editTitleInputRef.current?.focus({ preventScroll: true });
    }
  }, [editingEntryId]);
  const [editTitle, setEditTitle] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editAmount, setEditAmount] = useState('');
  const [editDate, setEditDate] = useState(todayIso);
  const transactions = entries.filter((e) => e.entryType === 'transaction');
  const subscriptions = entries.filter((e) => e.entryType === 'subscription');
  const activityEntries = transactionFilter === 'recurring' ? subscriptions : transactions;
  const visibleTransactions = activityEntries.filter((tx) => {
    if (transactionFilter === 'income' && tx.txType !== 'income') return false;
    if (transactionFilter === 'expense' && tx.txType !== 'expense') return false;
    const q = transactionSearch.trim().toLowerCase();
    return !q || (tx.title + ' ' + tx.category + ' ' + tx.accountName).toLowerCase().includes(q);
  });
  const categorySpend = Object.entries(
    transactions.filter((entry) => entry.txType === 'expense' && entry.date.startsWith(monthPrefix))
      .reduce<Record<string, number>>((totals, entry) => {
        totals[entry.category || 'Uncategorised'] = (totals[entry.category || 'Uncategorised'] ?? 0) + entry.amount;
        return totals;
      }, {}),
  ).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const selectedEntry = entries.find((entry) => entry.id === selectedEntryId) ?? null;
  const monthlyExpenseTotal = categorySpend.reduce((sum, [, amount]) => sum + amount, 0);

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
      txType:
        entryType === 'account' ? 'balance' : entryType === 'subscription' ? 'expense' : txType,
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
    <div className="oryn-module oryn-module--finance oryn-doc-wide space-y-8 pb-14">
      <ViewHeader
        entity="finance"
        icon={<Wallet className="h-5 w-5" strokeWidth={1.6} />}
        title="Finance"
        subtitle="Balances, income, spending and recurring commitments."
        rightSlot={
          <>
            <label htmlFor="finance-currency-select" className="sr-only">
              Switch currency
            </label>
            <PillSelect
              id="finance-currency-select"
              aria-label="Finance currency selector"
              value={currencyCode}
              onChange={(e) => onChangeCurrency(e.target.value as CurrencyCode)}
              options={SUPPORTED_CURRENCIES.map((c) => ({
                value: c.code,
                label: `${c.code} (${c.symbol.trim()})`,
              }))}
            />
            <ActionButton
              variant={showRecordForm ? 'secondary' : 'primary'}
              size="sm"
              onClick={() => setShowRecordForm((v) => !v)}
              aria-expanded={showRecordForm}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{showRecordForm ? 'Close' : 'Log Entry'}</span>
            </ActionButton>
          </>
        }
      />

      <CollapsiblePanel open={showRecordForm}>
        <div className="oryn-surface rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
          <div>
            <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
              Record transaction, account, or subscription
            </h2>
            <p className="text-[12px] text-[var(--text-muted)]">
              Amounts entered in {currencyMeta.code} ({currencyMeta.symbol.trim()})
            </p>
          </div>
          <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-6 gap-2">
            <PillSelect
              aria-label="Finance entry type"
              value={entryType}
              onChange={(e) => setEntryType(e.target.value as FinanceEntryType)}
              containerClassName="h-8 w-full"
              options={[
                { value: 'transaction', label: 'Transaction' },
                { value: 'subscription', label: 'Subscription' },
                { value: 'account', label: 'Account' },
              ]}
            />
            {entryType === 'transaction' && (
              <PillSelect
                aria-label="Income or expense"
                value={txType}
                onChange={(e) => setTxType(e.target.value as FinanceTxType)}
                containerClassName="h-8 w-full"
                options={[
                  { value: 'expense', label: 'Expense' },
                  { value: 'income', label: 'Income' },
                ]}
              />
            )}
            <input
              ref={financeTitleInputRef}
              type="text"
              aria-label="Finance title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Description"
              className="ui-input h-8 px-2.5 text-[12px]"
            />
            <input
              type="number"
              step="0.01"
              aria-label="Finance amount"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder={`Amount (${currencyMeta.symbol.trim()})`}
              className="ui-input h-8 px-2.5 text-[12px] font-mono tabular-nums"
            />
            <input
              type="text"
              aria-label="Finance category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="Category"
              className="ui-input h-8 px-2.5 text-[12px]"
            />
            <input
              type="text"
              aria-label="Account or cash source"
              value={accountName}
              onChange={(e) => setAccountName(e.target.value)}
              placeholder="Account / source"
              className="ui-input h-8 px-2.5 text-[12px]"
            />
            <div className="flex items-center">
              <DatePill value={date} onChange={setDate} ariaLabel="Transaction date" />
            </div>
            <ActionButton type="submit" variant="primary" size="md">
              <Plus className="h-3.5 w-3.5" />
              <span>Save Entry</span>
            </ActionButton>
            {err && (
              <p role="alert" className="sm:col-span-6 text-[12px] text-[var(--semantic-danger)]">
                {err}
              </p>
            )}
          </form>
        </div>
      </CollapsiblePanel>

      <section aria-label="Finance Overview">
        <HeroMetricsRow
          items={[
            {
              label: 'Total net balance',
              value: formatCurrency(summary.totalBalance, currencyCode),
              testId: 'finance-total-balance',
            },
            {
              label: 'Monthly income',
              value: (
                <span className="text-[var(--chart-income)]">
                  {formatCurrency(summary.monthlyIncome, currencyCode, { signed: true })}
                </span>
              ),
              testId: 'finance-monthly-income',
            },
            {
              label: 'Monthly expenses',
              value: (
                <span className="text-[var(--chart-expense)]">
                  -{formatCurrency(summary.monthlyExpense, currencyCode)}
                </span>
              ),
              testId: 'finance-monthly-expense',
            },
            {
              label: 'Subscriptions / mo',
              value: formatCurrency(summary.monthlySubscriptions, currencyCode),
            },
          ]}
        />
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
        <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">Finance architecture</h2>
        <SegmentedControl<'ledger' | 'visuals'>
          layoutId="finance-mode-switch"
          ariaLabel="Finance view mode"
          controlsPanels
          panelIdPrefix="finance-view"
          value={financeTab}
          onChange={setFinanceTab}
          options={[
            { id: 'ledger', label: 'Ledger & Budgets' },
            { id: 'visuals', label: 'Cashflow Visuals' },
          ]}
        />
      </div>

      <div
        key={financeTab}
        id={`finance-view-panel-${financeTab}`}
        role="tabpanel"
        aria-labelledby={`finance-view-tab-${financeTab}`}
        className={`oryn-view-enter space-y-6 ${
          financeTab === 'visuals'
            ? 'py-1'
            : 'p-5 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[6px]'
        }`}
      >
        {financeTab === 'visuals' ? (
          <section className="space-y-6">
            <CashflowEnergyStream
              totalBalance={summary.totalBalance}
              monthlyIncome={summary.monthlyIncome}
              monthlyExpense={summary.monthlyExpense}
              expenseByCategory={summary.expenseByCategory}
              formatAmount={(val, opts) => formatCurrency(val, currencyCode, opts)}
            />
            <FinanceSparkFlowDiagram entries={entries} currencyCode={currencyCode} />
            <div className="rounded-[8px] border border-[var(--border-subtle)]/70 bg-[var(--bg-surface)]/55 p-5">
              <FinanceAreaChart
                currentBalance={summary.totalBalance}
                monthlyIncome={summary.monthlyIncome}
                monthlyExpense={summary.monthlyExpense}
                currencyCode={currencyCode}
                entries={entries}
              />
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="rounded-[8px] border border-[var(--border-subtle)]/70 bg-[var(--bg-surface)]/55 p-5">
                <DonutChart
                  title="Current expenses"
                  totalLabel={formatCurrency(summary.monthlyExpense, currencyCode, { compact: true })}
                  items={summary.expenseByCategory}
                  palette={EXPENSE_PALETTE}
                  currencyCode={currencyCode}
                />
              </div>
              <div className="rounded-[8px] border border-[var(--border-subtle)]/70 bg-[var(--bg-surface)]/55 p-5">
                <DonutChart
                  title="Current income"
                  totalLabel={formatCurrency(summary.monthlyIncome, currencyCode, { compact: true })}
                  items={summary.incomeByCategory}
                  palette={INCOME_PALETTE}
                  currencyCode={currencyCode}
                />
              </div>
            </div>
          </section>
        ) : (
          <div className="space-y-6">
            {/* Accounts Strip */}
            <section className="space-y-4">
              <div className="flex items-baseline justify-between gap-2">
                <div>
                  <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">Accounts</h2>
                  <p className="text-[12px] text-[var(--text-muted)]">Liquid balances &amp; reserve buckets</p>
                </div>
                <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                  {accounts.length} {accounts.length === 1 ? 'account' : 'accounts'}
                </span>
              </div>
              {accounts.length === 0 ? (
                <EmptyState
                  artwork="finance"
                  title="No accounts added yet"
                  description="Log an account entry above to track checking, savings, or reserve balances."
                />
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {accounts.map((acc) => (
                    <div
                      key={acc.id}
                      className="oryn-surface flex items-center justify-between gap-3 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-5 py-4 transition-colors hover:bg-[var(--bg-floating)]/75"
                    >
                      <div className="min-w-0">
                        <p className="text-[13px] font-medium text-[var(--text-primary)] truncate">
                          {acc.title}
                        </p>
                        <p className="text-[11px] text-[var(--text-muted)] truncate mt-0.5">
                          {acc.accountName} · {acc.category}
                        </p>
                      </div>
                      <span className="font-mono text-[14px] font-semibold tabular-nums text-[var(--text-primary)] shrink-0">
                        {formatCurrency(acc.amount, currencyCode)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="space-y-3 border-y border-[var(--border-subtle)] py-5">
              <div className="flex items-baseline justify-between gap-2"><div><h2 className="text-[15px] font-semibold text-[var(--text-primary)]">Expense allocation</h2><p className="text-[11px] text-[var(--text-muted)]">Share of recorded monthly spend · {monthPrefix}. Budget caps are not stored in the current finance model.</p></div><span className="font-mono text-[12px] tabular-nums text-[var(--text-primary)]">{formatCurrency(monthlyExpenseTotal, currencyCode)}</span></div>
              {categorySpend.length ? <div className="space-y-3">{categorySpend.map(([name, amount]) => {
                const pct = monthlyExpenseTotal > 0 ? (amount / monthlyExpenseTotal) * 100 : 0;
                return <div key={name} className="grid grid-cols-[minmax(90px,150px)_1fr_auto] items-center gap-3"><span className="truncate text-[12px] text-[var(--text-secondary)]">{name}</span><div className="relative h-2 overflow-hidden rounded-full bg-[var(--bg-sunken)]"><div className="h-full rounded-full bg-[var(--chart-expense)] transition-[width] duration-500" style={{ width: pct + '%' }} /><span className="absolute inset-y-0 left-[80%] border-l border-dashed border-[var(--semantic-danger)]/70" title="80% of recorded monthly expense share" /></div><span className="w-24 text-right font-mono text-[11px] tabular-nums text-[var(--text-muted)]">{formatCurrency(amount, currencyCode)} · {Math.round(pct)}%</span></div>;
              })}</div> : <p className="text-[12px] text-[var(--text-muted)]">Record expenses to see category allocation.</p>}
            </section>

      {/* Transactions & Subscriptions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-8 space-y-4 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                Transaction activity
              </h2>
              <p className="text-[12px] text-[var(--text-muted)]">
                Select a description to edit inline.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <label className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
                <input
                  type="search"
                  aria-label="Search transactions"
                  value={transactionSearch}
                  onChange={(e) => setTransactionSearch(e.target.value)}
                  placeholder="Search..."
                  className="ui-input h-7 w-40 sm:w-48 pl-8 pr-2.5 text-[12px]"
                />
              </label>
              <div className="inline-flex items-center gap-0.5 rounded border border-[var(--border-subtle)] p-0.5">
                {([{ id: 'all', label: 'All' }, { id: 'income', label: 'Income' }, { id: 'expense', label: 'Expenses' }, { id: 'recurring', label: 'Recurring' }] as const).map((item) => <button key={item.id} type="button" onClick={() => setTransactionFilter(item.id)} aria-pressed={transactionFilter === item.id} className={`rounded px-2 py-1 text-[10px] font-medium transition-colors ${transactionFilter === item.id ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]' : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'}`}>{item.label}</button>)}
              </div>
            </div>
          </div>

          {activityEntries.length === 0 ? (
            <EmptyState
              artwork="finance"
              title="No transactions recorded"
              description={transactionFilter === 'recurring' ? 'Add a subscription or recurring commitment to see it here.' : 'Use Log Entry above to capture income or expenses.'}
            />
          ) : visibleTransactions.length === 0 ? (
            <EmptyState
              artwork="finance"
              title="No matching transactions"
              description="Adjust the search or activity filter."
            />
          ) : (
            <div className="oryn-surface overflow-x-auto rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2">
              <table className="oryn-table w-full min-w-[540px]">
                <thead>
                  <tr>
                    <th className="sticky left-0 z-20 min-w-[96px] bg-[var(--bg-surface)]">Date</th>
                    <th>Description</th>
                    <th>Category</th>
                    <th className="text-right">Amount</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleTransactions.map((tx) => {
                    const isEditing = editingEntryId === tx.id;
                    return (
                      <tr key={tx.id} className="group">
                        <td className="sticky left-0 z-10 min-w-[96px] bg-[var(--bg-surface)] font-mono text-[11px] tabular-nums text-[var(--text-muted)] whitespace-nowrap">
                          {isEditing ? (
                            <DatePill
                              value={editDate}
                              onChange={setEditDate}
                              ariaLabel={`Edit date for ${tx.title}`}
                            />
                          ) : (
                            tx.date
                          )}
                        </td>
                        <td className="font-medium text-[var(--text-primary)]">
                          {isEditing ? (
                            <input
                              ref={editTitleInputRef}
                              type="text"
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
                              className="ui-input h-7 w-full px-2 text-[12px]"
                            />
                          ) : (
                            <button
                              type="button"
                              onClick={() => beginEditEntry(tx)}
                              title="Click to edit transaction"
                              className="text-left hover:underline cursor-pointer"
                            >
                              {tx.title}
                            </button>
                          )}
                        </td>
                        <td className="text-[var(--text-muted)]">
                          {isEditing ? (
                            <input
                              type="text"
                              aria-label={`Edit category for ${tx.title}`}
                              value={editCategory}
                              onChange={(e) => setEditCategory(e.target.value)}
                              className="ui-input h-7 w-28 px-2 text-[12px]"
                            />
                          ) : (
                            tx.category
                          )}
                        </td>
                        <td
                          className={`text-right font-mono font-medium tabular-nums whitespace-nowrap ${
                            tx.txType === 'income'
                              ? 'text-[var(--chart-income)]'
                              : 'text-[var(--chart-expense)]'
                          }`}
                        >
                          {isEditing ? (
                            <input
                              type="number"
                              step="0.01"
                              aria-label={`Edit amount for ${tx.title}`}
                              value={editAmount}
                              onChange={(e) => setEditAmount(e.target.value)}
                              className="ui-input h-7 w-24 px-2 text-right text-[12px] font-mono tabular-nums"
                            />
                          ) : tx.txType === 'income' ? (
                            formatCurrency(tx.amount, currencyCode, { signed: true })
                          ) : (
                            `-${formatCurrency(tx.amount, currencyCode)}`
                          )}
                        </td>
                        <td className="text-right whitespace-nowrap">
                          {isEditing ? (
                            <div className="inline-flex items-center gap-0.5">
                              <button
                                type="button"
                                onClick={() => saveEditEntry(tx.id)}
                                aria-label={`Save transaction ${tx.title}`}
                                className="inline-flex h-6 w-6 items-center justify-center rounded-[4px] text-[var(--accent-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                              >
                                <Check className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingEntryId(null)}
                                aria-label={`Cancel editing ${tx.title}`}
                                className="inline-flex h-6 w-6 items-center justify-center rounded-[4px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-0.5 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 [@media(hover:none)]:opacity-100">
                              <button
                                type="button"
                                onClick={() => beginEditEntry(tx)}
                                aria-label={`Edit transaction ${tx.title}`}
                                className="inline-flex h-6 w-6 items-center justify-center rounded-[4px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button type="button" onClick={() => setSelectedEntryId(selectedEntryId === tx.id ? null : tx.id)} aria-label={`Show details for ${tx.title}`} title="Details" className="inline-flex h-6 w-6 items-center justify-center rounded-[4px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"><Search className="h-3.5 w-3.5" /></button>
                              <button
                                type="button"
                                onClick={() => onDeleteFinance(tx.id)}
                                aria-label={`Delete transaction ${tx.title}`}
                                className="inline-flex h-6 w-6 items-center justify-center rounded-[4px] text-[var(--text-muted)] hover:text-[var(--semantic-danger)] hover:bg-[var(--bg-hover)] cursor-pointer"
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
          {selectedEntry && (
            <aside className="mt-3 space-y-2 border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3" aria-label="Transaction details">
              <div className="flex items-center justify-between gap-2"><h3 className="text-[12px] font-semibold text-[var(--text-primary)]">Entry details</h3><button type="button" onClick={() => setSelectedEntryId(null)} aria-label="Close entry details" className="text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)]">Close</button></div>
              <p className="text-[13px] font-medium text-[var(--text-primary)]">{selectedEntry.title}</p>
              <div className="grid grid-cols-2 gap-2 text-[11px] text-[var(--text-muted)]"><span>Category · {selectedEntry.category}</span><span>Account · {selectedEntry.accountName}</span><span>Date · {selectedEntry.date}</span><span>Type · {selectedEntry.entryType === 'subscription' ? 'Recurring' : selectedEntry.txType}</span></div>
              <p className="font-mono text-[15px] font-semibold tabular-nums text-[var(--text-primary)]">{formatCurrency(selectedEntry.amount, currencyCode)}</p>
            </aside>
          )}
        </section>

        <section className="lg:col-span-4 min-w-0">
          <div className="oryn-surface rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
            <div>
              <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                Recurring subscriptions
              </h2>
              <p className="text-[12px] text-[var(--text-muted)]">
                Fixed monthly software &amp; retainers
              </p>
            </div>
            {subscriptions.length === 0 ? (
              <EmptyState
                artwork="finance"
                title="No recurring subscriptions"
                description="Track tools or memberships to include them in monthly burn."
              />
            ) : (
              <ul className="space-y-1 text-[12px]">
                {subscriptions.map((sub) => {
                  const isEditing = editingEntryId === sub.id;
                  return (
                    <li
                      key={sub.id}
                      className="group min-h-11 rounded-[4px] px-3 py-2.5 -mx-3 transition-colors hover:bg-[var(--bg-hover)]/75"
                    >
                      {isEditing ? (
                        <div className="space-y-2">
                          <input
                            ref={editTitleInputRef}
                            type="text"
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
                            className="ui-input h-7 w-full px-2 text-[12px]"
                          />
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              aria-label={`Edit subscription category for ${sub.title}`}
                              value={editCategory}
                              onChange={(e) => setEditCategory(e.target.value)}
                              className="ui-input h-7 flex-1 min-w-0 px-2 text-[12px]"
                            />
                            <input
                              type="number"
                              step="0.01"
                              aria-label={`Edit subscription amount for ${sub.title}`}
                              value={editAmount}
                              onChange={(e) => setEditAmount(e.target.value)}
                              className="ui-input h-7 w-20 px-2 text-right text-[12px] font-mono tabular-nums"
                            />
                            <button
                              type="button"
                              onClick={() => saveEditEntry(sub.id)}
                              aria-label={`Save subscription ${sub.title}`}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-[4px] text-[var(--accent-primary)] hover:bg-[var(--bg-hover)] cursor-pointer shrink-0"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingEntryId(null)}
                              aria-label={`Cancel editing subscription ${sub.title}`}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-[4px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer shrink-0"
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
                            className="text-left min-w-0 cursor-pointer"
                          >
                            <p className="font-medium text-[var(--text-primary)] hover:underline truncate">
                              {sub.title}
                            </p>
                            <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                              {sub.category} · {sub.cadence || 'monthly'}
                            </p>
                          </button>
                          <div className="flex items-center gap-0.5 shrink-0">
                            <span className="font-mono font-medium tabular-nums text-[var(--text-primary)] mr-1">
                              {formatCurrency(sub.amount, currencyCode)}/mo
                            </span>
                            <div className="flex items-center gap-0.5 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 [@media(hover:none)]:opacity-100">
                              <button
                                type="button"
                                onClick={() => beginEditEntry(sub)}
                                aria-label={`Edit subscription ${sub.title}`}
                                className="inline-flex h-6 w-6 items-center justify-center rounded-[4px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-active)] cursor-pointer"
                              >
                                <Pencil className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteFinance(sub.id)}
                                aria-label={`Delete subscription ${sub.title}`}
                                className="inline-flex h-6 w-6 items-center justify-center rounded-[4px] text-[var(--text-muted)] hover:text-[var(--semantic-danger)] hover:bg-[var(--bg-active)] cursor-pointer"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          </div>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>
      </div>
          </div>
        )}
      </div>
    </div>
  );
};
