import React, { useMemo, useState } from 'react';
import { Check, Globe2, Pencil, Plus, Trash2, X } from 'lucide-react';
import { CurrencyCode, FinanceEntry, FinanceEntryType, FinanceTxType } from '../types/os';
import {
  calculateFinanceSummary,
  formatCurrency,
  getCurrencyMeta,
  makeSafeId,
  SUPPORTED_CURRENCIES,
  toLocalIsoDate,
} from '../utils/osLogic';
import { FinanceAreaChart } from './VisualCharts';

interface FinanceViewProps {
  entries: FinanceEntry[];
  currencyCode: CurrencyCode;
  onChangeCurrency: (code: CurrencyCode) => void;
  onAddFinance: (entry: FinanceEntry) => void;
  onUpdateFinance: (entryId: string, patch: Partial<FinanceEntry>) => void;
  onDeleteFinance: (entryId: string) => void;
}

const DONUT_STROKE_CLASSES = [
  'stroke-[#EF4444]',
  'stroke-zinc-900 dark:stroke-[#FAFAFA]',
  'stroke-zinc-500 dark:stroke-[#71717A]',
  'stroke-zinc-400 dark:stroke-[#52525B]',
  'stroke-zinc-300 dark:stroke-[#27272A]',
];

const DONUT_SWATCH_CLASSES = [
  'bg-[#EF4444]',
  'bg-zinc-900 dark:bg-[#FAFAFA]',
  'bg-zinc-500 dark:bg-[#71717A]',
  'bg-zinc-400 dark:bg-[#52525B]',
  'bg-zinc-300 dark:bg-[#27272A]',
];

const DonutChart: React.FC<{
  title: string;
  totalLabel: string;
  items: { category: string; amount: number; percent: number }[];
  singleStrokeClass: string;
  singleSwatchClass: string;
  currencyCode: CurrencyCode;
}> = ({ title, totalLabel, items, singleStrokeClass, singleSwatchClass, currencyCode }) => {
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  let accumulated = 0;

  return (
    <div className="p-4 sm:p-5 space-y-4">
      <h3 className="text-xs font-semibold uppercase tracking-[0.06em] text-zinc-900 dark:text-[#FAFAFA]">
        {title}
      </h3>
      <div className="flex flex-col sm:flex-row items-center gap-6">
        <div className="relative h-28 w-28 shrink-0 flex items-center justify-center">
          <svg className="h-28 w-28 -rotate-90" viewBox="0 0 100 100" aria-hidden="true">
            <circle
              cx="50"
              cy="50"
              r={radius}
              fill="none"
              stroke="currentColor"
              strokeWidth="8"
              className="text-zinc-100 dark:text-[#141416]"
            />
            {items.map((item, idx) => {
              const dash = (item.percent / 100) * circumference;
              const offset = -accumulated;
              accumulated += dash;
              const strokeCls =
                items.length === 1
                  ? singleStrokeClass
                  : DONUT_STROKE_CLASSES[idx % DONUT_STROKE_CLASSES.length];
              return (
                <circle
                  key={item.category}
                  cx="50"
                  cy="50"
                  r={radius}
                  fill="none"
                  className={strokeCls}
                  strokeWidth="8"
                  strokeDasharray={`${dash} ${circumference}`}
                  strokeDashoffset={offset}
                />
              );
            })}
          </svg>
          <span className="absolute font-mono text-[11px] font-semibold tabular-nums text-zinc-900 dark:text-[#FAFAFA] px-2 text-center">
            {totalLabel}
          </span>
        </div>

        <ul className="flex-1 w-full space-y-1.5 text-xs">
          {items.length === 0 ? (
            <li className="font-mono text-[11px] text-zinc-500 dark:text-[#71717A]">
              NO ENTRIES THIS MONTH
            </li>
          ) : (
            items.map((item, idx) => {
              const swatchCls =
                items.length === 1
                  ? singleSwatchClass
                  : DONUT_SWATCH_CLASSES[idx % DONUT_SWATCH_CLASSES.length];
              return (
                <li key={item.category} className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-zinc-700 dark:text-[#A1A1AA]">
                    <span className={`h-2 w-2 rounded-[1px] shrink-0 ${swatchCls}`} />
                    <span>{item.category}</span>
                  </span>
                  <span className="font-mono text-[11px] tabular-nums text-zinc-600 dark:text-[#71717A]">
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
  const transactions = entries.filter((e) => e.entryType === 'transaction');
  const subscriptions = entries.filter((e) => e.entryType === 'subscription');

  const [showRecordForm, setShowRecordForm] = useState(false);
  const [entryType, setEntryType] = useState<FinanceEntryType>('transaction');
  const [txType, setTxType] = useState<FinanceTxType>('expense');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('Operations');
  const [accountName] = useState(accounts[0]?.accountName ?? 'Main Checking');
  const [date] = useState(todayIso);
  const [err, setErr] = useState('');

  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editAmount, setEditAmount] = useState('');
  const [editDate, setEditDate] = useState(todayIso);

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
    setShowRecordForm(false);
  };

  return (
    <div className="border border-zinc-200 dark:border-[#141416] bg-white dark:bg-[#000000]">
      {/* Currency Switcher Bar */}
      <div className="border-b border-zinc-200 dark:border-[#141416] px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-zinc-600 dark:text-[#A1A1AA]">
          <Globe2 className="h-3.5 w-3.5 text-[#EF4444] shrink-0" />
          <span className="font-mono text-[11px]">
            DISPLAY CURRENCY:{' '}
            <strong className="font-semibold text-zinc-900 dark:text-[#FAFAFA]">
              {currencyMeta.code} ({currencyMeta.symbol.trim()}) · {currencyMeta.name}
            </strong>
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="finance-currency-select" className="font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-500 dark:text-[#71717A]">
            Switch currency
          </label>
          <select
            id="finance-currency-select"
            aria-label="Finance currency selector"
            value={currencyCode}
            onChange={(e) => onChangeCurrency(e.target.value as CurrencyCode)}
            className="rounded-[2px] border border-zinc-200 dark:border-[#1F1F23] bg-zinc-50 dark:bg-[#09090B] px-2.5 py-1 font-mono text-[11px] font-medium text-zinc-900 dark:text-[#FAFAFA]"
          >
            {SUPPORTED_CURRENCIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} ({c.symbol.trim()}) — {c.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setShowRecordForm((v) => !v)}
            aria-expanded={showRecordForm}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[3px] font-mono text-[10px] uppercase tracking-[0.06em] border border-zinc-300 dark:border-[#27272A] bg-zinc-900 text-white dark:bg-[#09090B] dark:text-[#FAFAFA] hover:border-[#EF4444] whitespace-nowrap"
          >
            <Plus className="h-3 w-3 text-[#EF4444]" />
            <span>{showRecordForm ? 'Close' : 'Log Entry'}</span>
          </button>
        </div>
      </div>

      {showRecordForm && (
        <section className="border-b border-zinc-200 dark:border-[#141416] bg-zinc-50 dark:bg-[#050505] p-4 sm:p-5 space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-[0.06em] text-zinc-900 dark:text-[#FAFAFA]">
            Record Transaction, Account, or Subscription
          </h2>
          <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-6 gap-2.5">
            <select
              aria-label="Finance entry type"
              value={entryType}
              onChange={(e) => setEntryType(e.target.value as FinanceEntryType)}
              className="rounded-[2px] border border-zinc-200 dark:border-[#1F1F23] bg-white dark:bg-[#000000] px-2.5 py-1.5 font-mono text-xs text-zinc-900 dark:text-[#FAFAFA]"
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
                className="rounded-[2px] border border-zinc-200 dark:border-[#1F1F23] bg-white dark:bg-[#000000] px-2.5 py-1.5 font-mono text-xs text-zinc-900 dark:text-[#FAFAFA]"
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
              className="rounded-[2px] border border-zinc-200 dark:border-[#1F1F23] bg-white dark:bg-[#000000] px-2.5 py-1.5 text-xs text-zinc-900 dark:text-[#FAFAFA]"
            />
            <input
              type="number"
              step="0.01"
              aria-label="Finance amount"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder={`Amount (${currencyMeta.symbol.trim()})`}
              className="rounded-[2px] border border-zinc-200 dark:border-[#1F1F23] bg-white dark:bg-[#000000] px-2.5 py-1.5 text-xs font-mono tabular-nums text-zinc-900 dark:text-[#FAFAFA]"
            />
            <input
              type="text"
              aria-label="Finance category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="Category"
              className="rounded-[2px] border border-zinc-200 dark:border-[#1F1F23] bg-white dark:bg-[#000000] px-2.5 py-1.5 text-xs text-zinc-900 dark:text-[#FAFAFA]"
            />
            <button
              type="submit"
              className="flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-[3px] font-mono text-[10px] uppercase tracking-[0.06em] border border-[#EF4444] bg-[#09090B] text-[#FAFAFA] whitespace-nowrap"
            >
              <Plus className="h-3 w-3 text-[#EF4444]" />
              <span>Save Entry</span>
            </button>
            {err && (
              <p role="alert" className="sm:col-span-6 text-xs text-[#EF4444]">
                {err}
              </p>
            )}
          </form>
        </section>
      )}

      {/* Unified KPI Bar */}
      <section
        aria-label="Finance Overview"
        className="border-b border-zinc-200 dark:border-[#141416] grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-zinc-200 dark:divide-[#141416]"
      >
        <div className="p-4 sm:p-5">
          <p className="font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-500 dark:text-[#71717A]">
            Total Net Balance
          </p>
          <p
            data-testid="finance-total-balance"
            className="font-mono text-xl sm:text-2xl font-semibold tabular-nums text-zinc-950 dark:text-[#FAFAFA] mt-1"
          >
            {formatCurrency(summary.totalBalance, currencyCode)}
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-500 dark:text-[#71717A]">
            Monthly Income
          </p>
          <p
            data-testid="finance-monthly-income"
            className="font-mono text-xl sm:text-2xl font-semibold tabular-nums text-zinc-950 dark:text-[#FAFAFA] mt-1"
          >
            {formatCurrency(summary.monthlyIncome, currencyCode, { signed: true })}
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-500 dark:text-[#71717A]">
            Monthly Expenses
          </p>
          <p
            data-testid="finance-monthly-expense"
            className="font-mono text-xl sm:text-2xl font-semibold tabular-nums text-[#EF4444] mt-1"
          >
            -{formatCurrency(summary.monthlyExpense, currencyCode)}
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-500 dark:text-[#71717A]">
            Subscriptions / mo
          </p>
          <p className="font-mono text-xl sm:text-2xl font-semibold tabular-nums text-zinc-950 dark:text-[#FAFAFA] mt-1">
            {formatCurrency(summary.monthlySubscriptions, currencyCode)}
          </p>
        </div>
      </section>

      {/* Net Worth Trajectory Area Chart */}
      <section className="border-b border-zinc-200 dark:border-[#141416] p-4 sm:p-5">
        <FinanceAreaChart
          currentBalance={summary.totalBalance}
          monthlyIncome={summary.monthlyIncome}
          monthlyExpense={summary.monthlyExpense}
          currencyCode={currencyCode}
        />
      </section>

      {/* Donut Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 border-b border-zinc-200 dark:border-[#141416] divide-y lg:divide-y-0 lg:divide-x divide-zinc-200 dark:divide-[#141416]">
        <DonutChart
          title="Current Expenses"
          totalLabel={formatCurrency(summary.monthlyExpense, currencyCode, { compact: true })}
          items={summary.expenseByCategory}
          singleStrokeClass="stroke-[#EF4444]"
          singleSwatchClass="bg-[#EF4444]"
          currencyCode={currencyCode}
        />
        <DonutChart
          title="Current Income"
          totalLabel={formatCurrency(summary.monthlyIncome, currencyCode, { compact: true })}
          items={summary.incomeByCategory}
          singleStrokeClass="stroke-zinc-900 dark:stroke-[#FAFAFA]"
          singleSwatchClass="bg-zinc-900 dark:bg-[#FAFAFA]"
          currencyCode={currencyCode}
        />
      </div>

      {/* Accounts Strip */}
      <section className="border-b border-zinc-200 dark:border-[#141416]">
        <div className="px-4 sm:px-5 py-3 border-b border-zinc-200 dark:border-[#141416]">
          <h2 className="text-xs font-semibold uppercase tracking-[0.06em] text-zinc-900 dark:text-[#FAFAFA]">
            Accounts
          </h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-zinc-200 dark:divide-[#141416]">
          {accounts.map((acc) => (
            <div key={acc.id} className="p-4 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-medium text-zinc-900 dark:text-[#FAFAFA] truncate">{acc.title}</p>
                <p className="font-mono text-[10.5px] text-zinc-500 dark:text-[#71717A] truncate">
                  {acc.accountName} · {acc.category}
                </p>
              </div>
              <span className="font-mono text-sm font-semibold tabular-nums text-zinc-900 dark:text-[#FAFAFA] shrink-0">
                {formatCurrency(acc.amount, currencyCode)}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Transactions & Subscriptions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-zinc-200 dark:divide-[#141416]">
        <section className="lg:col-span-8 p-4 sm:p-5 space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-[0.06em] text-zinc-900 dark:text-[#FAFAFA]">
            Transaction Ledger
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[500px] text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-zinc-200 dark:border-[#141416] font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-500 dark:text-[#71717A]">
                  <th className="py-2 pr-3 font-medium">Date</th>
                  <th className="py-2 px-3 font-medium">Description</th>
                  <th className="py-2 px-3 font-medium">Category</th>
                  <th className="py-2 px-3 font-medium text-right">Amount</th>
                  <th className="py-2 pl-2 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-[#141416]">
                {transactions.map((tx) => {
                  const isEditing = editingEntryId === tx.id;
                  return (
                    <tr key={tx.id} className="group hover:bg-zinc-50/70 dark:hover:bg-[#050505]">
                      <td className="py-2.5 pr-3 font-mono text-[11px] tabular-nums text-zinc-500 dark:text-[#71717A] whitespace-nowrap">
                        {isEditing ? (
                          <input
                            type="date"
                            aria-label={`Edit date for ${tx.title}`}
                            value={editDate}
                            onChange={(e) => setEditDate(e.target.value)}
                            className="rounded-[2px] border border-zinc-300 dark:border-[#27272A] bg-white dark:bg-[#09090B] px-1.5 py-1 text-xs font-mono text-zinc-900 dark:text-[#FAFAFA]"
                          />
                        ) : (
                          tx.date
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-zinc-900 dark:text-[#FAFAFA]">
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
                            className="w-full rounded-[2px] border border-zinc-300 dark:border-[#27272A] bg-white dark:bg-[#09090B] px-2 py-1 text-xs text-zinc-900 dark:text-[#FAFAFA]"
                          />
                        ) : (
                          <button
                            type="button"
                            onClick={() => beginEditEntry(tx)}
                            title="Click to edit transaction"
                            className="text-left hover:text-[#EF4444] transition-colors"
                          >
                            {tx.title}
                          </button>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[10.5px] uppercase tracking-[0.04em] text-zinc-500 dark:text-[#71717A]">
                        {isEditing ? (
                          <input
                            type="text"
                            aria-label={`Edit category for ${tx.title}`}
                            value={editCategory}
                            onChange={(e) => setEditCategory(e.target.value)}
                            className="w-28 rounded-[2px] border border-zinc-300 dark:border-[#27272A] bg-white dark:bg-[#09090B] px-2 py-1 text-xs text-zinc-900 dark:text-[#FAFAFA]"
                          />
                        ) : (
                          tx.category
                        )}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                          tx.txType === 'income'
                            ? 'text-zinc-950 dark:text-[#FAFAFA]'
                            : 'text-[#EF4444]'
                        }`}
                      >
                        {isEditing ? (
                          <input
                            type="number"
                            step="0.01"
                            aria-label={`Edit amount for ${tx.title}`}
                            value={editAmount}
                            onChange={(e) => setEditAmount(e.target.value)}
                            className="w-24 rounded-[2px] border border-zinc-300 dark:border-[#27272A] bg-white dark:bg-[#09090B] px-2 py-1 text-right text-xs font-mono tabular-nums text-zinc-900 dark:text-[#FAFAFA]"
                          />
                        ) : tx.txType === 'income' ? (
                          formatCurrency(tx.amount, currencyCode, { signed: true })
                        ) : (
                          `-${formatCurrency(tx.amount, currencyCode)}`
                        )}
                      </td>
                      <td className="py-2.5 pl-2 text-right whitespace-nowrap">
                        {isEditing ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => saveEditEntry(tx.id)}
                              aria-label={`Save transaction ${tx.title}`}
                              className="p-1 text-[#FAFAFA]"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingEntryId(null)}
                              aria-label={`Cancel editing ${tx.title}`}
                              className="p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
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
                              className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-[#FAFAFA] sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
                            >
                              <Pencil className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteFinance(tx.id)}
                              aria-label={`Delete transaction ${tx.title}`}
                              className="p-1 text-zinc-400 hover:text-[#EF4444]"
                            >
                              <Trash2 className="h-3 w-3" />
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
        </section>

        <section className="lg:col-span-4 p-4 sm:p-5 space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-[0.06em] text-zinc-900 dark:text-[#FAFAFA]">
            Recurring Subscriptions
          </h2>
          <ul className="divide-y divide-zinc-100 dark:divide-[#141416] text-xs">
            {subscriptions.map((sub) => {
              const isEditing = editingEntryId === sub.id;
              return (
                <li key={sub.id} className="group py-2.5">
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
                        className="w-full rounded-[2px] border border-zinc-300 dark:border-[#27272A] bg-zinc-50 dark:bg-[#09090B] px-2 py-1 text-xs text-zinc-900 dark:text-[#FAFAFA]"
                      />
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          aria-label={`Edit subscription category for ${sub.title}`}
                          value={editCategory}
                          onChange={(e) => setEditCategory(e.target.value)}
                          className="flex-1 min-w-0 rounded-[2px] border border-zinc-300 dark:border-[#27272A] bg-zinc-50 dark:bg-[#09090B] px-2 py-1 text-xs text-zinc-900 dark:text-[#FAFAFA]"
                        />
                        <input
                          type="number"
                          step="0.01"
                          aria-label={`Edit subscription amount for ${sub.title}`}
                          value={editAmount}
                          onChange={(e) => setEditAmount(e.target.value)}
                          className="w-24 rounded-[2px] border border-zinc-300 dark:border-[#27272A] bg-zinc-50 dark:bg-[#09090B] px-2 py-1 text-right text-xs font-mono tabular-nums text-zinc-900 dark:text-[#FAFAFA]"
                        />
                        <button
                          type="button"
                          onClick={() => saveEditEntry(sub.id)}
                          aria-label={`Save subscription ${sub.title}`}
                          className="p-1 text-[#FAFAFA] shrink-0"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingEntryId(null)}
                          aria-label={`Cancel editing subscription ${sub.title}`}
                          className="p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 shrink-0"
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
                        className="text-left min-w-0"
                      >
                        <p className="font-medium text-zinc-900 dark:text-[#FAFAFA] hover:text-[#EF4444] transition-colors truncate">
                          {sub.title}
                        </p>
                        <p className="font-mono text-[10.5px] text-zinc-500 dark:text-[#71717A]">
                          {sub.category} · {sub.cadence || 'monthly'}
                        </p>
                      </button>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="font-mono font-semibold tabular-nums text-zinc-900 dark:text-[#FAFAFA]">
                          {formatCurrency(sub.amount, currencyCode)}/mo
                        </span>
                        <button
                          type="button"
                          onClick={() => beginEditEntry(sub)}
                          aria-label={`Edit subscription ${sub.title}`}
                          className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-[#FAFAFA] sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteFinance(sub.id)}
                          aria-label={`Delete subscription ${sub.title}`}
                          className="p-1 text-zinc-400 hover:text-[#EF4444]"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </div>
  );
};
