'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { CurrencyCode, FinanceEntry, FinanceEntryType, FinanceTxType } from '../types/os';
import {
  calculateFinanceSummary,
  formatCurrency,
  getCurrencyMeta,
  makeSafeId,
  SUPPORTED_CURRENCIES,
  toLocalIsoDate,
} from '../utils/osLogic';
import { FloatingHudDrawer, useReducedMotionFlag } from './SpatialPhysicsEngine';
import { dispatchCanvasRipple } from './AmbientConstellationCanvas';

export interface FinanceViewProps {
  entries: FinanceEntry[];
  currencyCode: CurrencyCode;
  onChangeCurrency: (code: CurrencyCode) => void;
  onAddFinance: (entry: FinanceEntry) => void;
  onUpdateFinance: (entryId: string, patch: Partial<FinanceEntry>) => void;
  onDeleteFinance: (entryId: string) => void;
}

const RIVER_W = 1040;
const RIVER_H = 420;
const CORE_X = RIVER_W / 2;
const CORE_Y = RIVER_H / 2;

export const FinanceView: React.FC<FinanceViewProps> = ({
  entries,
  currencyCode,
  onChangeCurrency,
  onAddFinance,
  onUpdateFinance,
  onDeleteFinance,
}) => {
  const reducedMotion = useReducedMotionFlag();
  const riverCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const todayIso = toLocalIsoDate();
  const monthPrefix = todayIso.slice(0, 7);
  const currencyMeta = getCurrencyMeta(currencyCode);

  const summary = useMemo(
    () => calculateFinanceSummary(entries, monthPrefix),
    [entries, monthPrefix],
  );

  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(null);
  const [logOpen, setLogOpen] = useState(false);

  // Quick-log state
  const [entryType, setEntryType] = useState<FinanceEntryType>('transaction');
  const [txType, setTxType] = useState<FinanceTxType>('expense');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('Operations');
  const [accountName, setAccountName] = useState('Main Operating');
  const [date, setDate] = useState(todayIso);

  const incomeCategories = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of entries) {
      if (e.txType !== 'income') continue;
      const cat = e.category || 'Income';
      map.set(cat, (map.get(cat) ?? 0) + e.amount);
    }
    return Array.from(map.entries())
      .map(([cat, amt]) => ({ category: cat, amount: amt }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 5);
  }, [entries]);

  const expenseCategories = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of entries) {
      if (e.txType !== 'expense') continue;
      const cat = e.category || 'General';
      map.set(cat, (map.get(cat) ?? 0) + e.amount);
    }
    return Array.from(map.entries())
      .map(([cat, amt]) => ({ category: cat, amount: amt }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 6);
  }, [entries]);

  const maxCatAmt = Math.max(
    1,
    ...incomeCategories.map((c) => c.amount),
    ...expenseCategories.map((c) => c.amount),
  );

  const categoryEntries = useMemo(() => {
    if (!selectedCategory) return [];
    return entries
      .filter((e) => (e.category || 'General') === selectedCategory)
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [entries, selectedCategory]);

  const selectedEntry = useMemo(
    () => entries.find((e) => e.id === selectedEntryId) ?? null,
    [entries, selectedEntryId],
  );

  useEffect(() => {
    if (!logOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLogOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [logOpen]);

  // 60fps Particle Cashflow River streaming luminous micro-particles along cubic Bezier currents
  useEffect(() => {
    const canvas = riverCanvasRef.current;
    if (!canvas || reducedMotion || entries.length === 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = RIVER_W * dpr;
    canvas.height = RIVER_H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    type FlowCurve = {
      x0: number;
      y0: number;
      cx1: number;
      cy1: number;
      cx2: number;
      cy2: number;
      x1: number;
      y1: number;
      rgb: string;
    };

    const curves: FlowCurve[] = [];
    const inCount = Math.max(1, incomeCategories.length);
    incomeCategories.forEach((_, idx) => {
      const y = inCount === 1 ? CORE_Y : 86 + (idx / (inCount - 1)) * (RIVER_H - 172);
      const sx = 156;
      curves.push({
        x0: sx,
        y0: y,
        cx1: sx + 140,
        cy1: y,
        cx2: CORE_X - 150,
        cy2: CORE_Y,
        x1: CORE_X - 54,
        y1: CORE_Y,
        rgb: '107, 158, 126',
      });
    });

    const outCount = Math.max(1, expenseCategories.length);
    expenseCategories.forEach((_, idx) => {
      const y = outCount === 1 ? CORE_Y : 72 + (idx / (outCount - 1)) * (RIVER_H - 144);
      const ex = RIVER_W - 156;
      curves.push({
        x0: CORE_X + 54,
        y0: CORE_Y,
        cx1: CORE_X + 150,
        cy1: CORE_Y,
        cx2: ex - 140,
        cy2: y,
        x1: ex,
        y1: y,
        rgb: '200, 155, 110',
      });
    });

    if (curves.length === 0) return;

    const particles = Array.from({ length: Math.min(240, curves.length * 26) }, (_, i) => ({
      curveIdx: i % curves.length,
      t: Math.random(),
      speed: 0.0045 + Math.random() * 0.0055,
      r: 1.1 + Math.random() * 1.4,
      offset: (Math.random() - 0.5) * 6,
    }));

    let raf = 0;
    const render = () => {
      ctx.clearRect(0, 0, RIVER_W, RIVER_H);
      for (const p of particles) {
        p.t = (p.t + p.speed) % 1;
        const c = curves[p.curveIdx];
        const mt = 1 - p.t;
        const x =
          mt * mt * mt * c.x0 +
          3 * mt * mt * p.t * c.cx1 +
          3 * mt * p.t * p.t * c.cx2 +
          p.t * p.t * p.t * c.x1;
        const y =
          mt * mt * mt * c.y0 +
          3 * mt * mt * p.t * c.cy1 +
          3 * mt * p.t * p.t * c.cy2 +
          p.t * p.t * p.t * c.y1 +
          p.offset;
        const alpha = Math.sin(p.t * Math.PI) * 0.85;
        ctx.fillStyle = `rgba(${c.rgb}, ${alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(x, y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      raf = requestAnimationFrame(render);
    };

    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [entries.length, expenseCategories, incomeCategories, reducedMotion]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(amount);
    if (!title.trim() || !Number.isFinite(num) || num <= 0) return;
    const resolvedTx: FinanceTxType = entryType === 'account' ? 'balance' : txType;
    onAddFinance({
      id: makeSafeId('fin'),
      entryType,
      title: title.trim(),
      amount: num,
      originalAmount: num,
      originalCurrencyCode: currencyCode,
      txType: resolvedTx,
      category: category.trim() || 'General',
      accountName: accountName.trim() || 'Main Operating',
      date,
    });
    setTitle('');
    setAmount('');
    setLogOpen(false);
    dispatchCanvasRipple({
      x: window.innerWidth / 2,
      y: window.innerHeight / 2,
      tone: resolvedTx === 'income' ? 'sage' : 'amber',
    });
  };

  return (
    <div className="oryn-module oryn-module--finance relative w-full min-h-[calc(100vh-88px)] px-2 sm:px-6 pb-20 select-none">
      {/* Whisper Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 pt-1 mb-6">
        <div>
          <h1 className="text-[16px] font-medium tracking-[-0.02em] text-[var(--text-primary)]">
            Cashflow Energy River
          </h1>
          <p className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
            Inflow {formatCurrency(summary.monthlyIncome, currencyCode)} · Outflow{' '}
            {formatCurrency(summary.monthlyExpense, currencyCode)} · Net{' '}
            {formatCurrency(summary.monthlyNet, currencyCode)}
          </p>
        </div>

        <div className="flex items-center gap-2 pr-36 sm:pr-44">
          <select
            aria-label="Currency"
            value={currencyCode}
            onChange={(e) => onChangeCurrency(e.target.value as CurrencyCode)}
            className="oryn-dock-glass h-8 px-2.5 rounded-[6px] font-mono text-[11px] text-[var(--text-primary)] cursor-pointer focus:outline-none"
          >
            {SUPPORTED_CURRENCIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} ({c.symbol})
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setLogOpen((v) => !v)}
            className="oryn-dock-glass h-8 px-3 rounded-[6px] text-[11.5px] font-medium inline-flex items-center gap-1.5 text-[var(--text-primary)] hover:border-[var(--accent-primary)]/50 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            <span>Quick Log</span>
          </button>
        </div>
      </header>

      {/* Open Cashflow River Canvas */}
      <div className="relative max-w-[1120px] mx-auto flex flex-col items-center">
        {entries.length === 0 ? (
          <div className="min-h-[380px] flex flex-col items-center justify-center text-center">
            <Sparkles className="h-6 w-6 text-[var(--accent-primary)] mb-2 opacity-80" />
            <p className="text-[14px] text-[var(--text-primary)] font-medium">
              Cashflow river is quiet
            </p>
            <p className="text-[12px] text-[var(--text-muted)] mt-1">
              Click Quick Log to launch your first income, expense, or balance stream.
            </p>
          </div>
        ) : (
          <div className="relative w-full overflow-x-auto no-scrollbar">
            <canvas
              ref={riverCanvasRef}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 w-full min-w-[680px] h-[400px]"
            />
            <svg
              viewBox={`0 0 ${RIVER_W} ${RIVER_H}`}
              className="relative w-full min-w-[680px] h-[400px] overflow-visible"
            >
              {/* Inflow Streams (Left -> Core) */}
              {incomeCategories.map((cat, idx) => {
                const count = Math.max(1, incomeCategories.length);
                const y =
                  count === 1
                    ? CORE_Y
                    : 86 + (idx / (count - 1)) * (RIVER_H - 172);
                const sx = 156;
                const radius = 18 + (cat.amount / maxCatAmt) * 18;
                const isSelected = selectedCategory === cat.category;
                const strokeW = Math.max(1.5, (cat.amount / maxCatAmt) * 5.5);

                return (
                  <g
                    key={`in-${cat.category}`}
                    className="cursor-pointer"
                    onClick={() => setSelectedCategory(cat.category)}
                  >
                    <path
                      d={`M ${sx} ${y} C ${sx + 140} ${y}, ${CORE_X - 150} ${CORE_Y}, ${CORE_X - 54} ${CORE_Y}`}
                      fill="none"
                      stroke="var(--semantic-success)"
                      strokeOpacity={isSelected ? 0.85 : 0.36}
                      strokeWidth={strokeW}
                      className={reducedMotion ? '' : 'oryn-filament-flow'}
                    />
                    <circle
                      cx={sx}
                      cy={y}
                      r={radius}
                      fill="var(--bg-floating)"
                      stroke={isSelected ? 'var(--text-primary)' : 'var(--semantic-success)'}
                      strokeWidth={isSelected ? 2 : 1.4}
                      style={{ filter: 'drop-shadow(0 0 10px rgba(107, 158, 126, 0.25))' }}
                    />
                    <text
                      x={sx}
                      y={y - 2}
                      textAnchor="middle"
                      fill="var(--text-primary)"
                      fontSize="10.5"
                      fontFamily="var(--font-sans)"
                    >
                      {cat.category}
                    </text>
                    <text
                      x={sx}
                      y={y + 12}
                      textAnchor="middle"
                      fill="var(--semantic-success)"
                      fontSize="9.5"
                      fontFamily="var(--font-mono)"
                    >
                      {formatCurrency(cat.amount, currencyCode)}
                    </text>
                  </g>
                );
              })}

              {/* Outflow Streams (Core -> Right Category Rings) */}
              {expenseCategories.map((cat, idx) => {
                const count = Math.max(1, expenseCategories.length);
                const y =
                  count === 1
                    ? CORE_Y
                    : 72 + (idx / (count - 1)) * (RIVER_H - 144);
                const ex = RIVER_W - 156;
                const radius = 18 + (cat.amount / maxCatAmt) * 18;
                const isSelected = selectedCategory === cat.category;
                const strokeW = Math.max(1.4, (cat.amount / maxCatAmt) * 5.2);

                return (
                  <g
                    key={`out-${cat.category}`}
                    className="cursor-pointer"
                    onClick={() => setSelectedCategory(cat.category)}
                  >
                    <path
                      d={`M ${CORE_X + 54} ${CORE_Y} C ${CORE_X + 150} ${CORE_Y}, ${ex - 140} ${y}, ${ex} ${y}`}
                      fill="none"
                      stroke="var(--accent-primary)"
                      strokeOpacity={isSelected ? 0.85 : 0.34}
                      strokeWidth={strokeW}
                      className={reducedMotion ? '' : 'oryn-filament-flow'}
                    />
                    <circle
                      cx={ex}
                      cy={y}
                      r={radius}
                      fill="var(--bg-floating)"
                      stroke={isSelected ? 'var(--text-primary)' : 'var(--accent-primary)'}
                      strokeWidth={isSelected ? 2 : 1.4}
                      style={{ filter: 'drop-shadow(0 0 10px rgba(200, 155, 110, 0.25))' }}
                    />
                    <text
                      x={ex}
                      y={y - 2}
                      textAnchor="middle"
                      fill="var(--text-primary)"
                      fontSize="10.5"
                      fontFamily="var(--font-sans)"
                    >
                      {cat.category}
                    </text>
                    <text
                      x={ex}
                      y={y + 12}
                      textAnchor="middle"
                      fill="var(--accent-primary)"
                      fontSize="9.5"
                      fontFamily="var(--font-mono)"
                    >
                      {formatCurrency(cat.amount, currencyCode)}
                    </text>
                  </g>
                );
              })}

              {/* Central Operating Net Core */}
              <g transform={`translate(${CORE_X}, ${CORE_Y})`}>
                <circle
                  r={66}
                  fill="none"
                  stroke="var(--border-default)"
                  strokeWidth={1}
                />
                <circle
                  r={54}
                  fill="var(--bg-floating)"
                  stroke="var(--accent-primary)"
                  strokeWidth={1.6}
                  style={{ filter: 'drop-shadow(0 0 20px rgba(200, 155, 110, 0.18))' }}
                  className={reducedMotion ? '' : 'oryn-orb-breathe'}
                />
                <text
                  y={-12}
                  textAnchor="middle"
                  fill="var(--text-muted)"
                  fontSize="9.5"
                  fontFamily="var(--font-mono)"
                >
                  TOTAL BALANCE
                </text>
                <text
                  y={8}
                  textAnchor="middle"
                  fill="var(--text-primary)"
                  fontSize="14.5"
                  fontWeight="600"
                  fontFamily="var(--font-mono)"
                >
                  {formatCurrency(summary.totalBalance, currencyCode)}
                </text>
                <text
                  y={24}
                  textAnchor="middle"
                  fill={summary.monthlyNet >= 0 ? 'var(--semantic-success)' : 'var(--semantic-danger)'}
                  fontSize="9.5"
                  fontFamily="var(--font-mono)"
                >
                  {summary.monthlyNet >= 0 ? '+' : ''}
                  {formatCurrency(summary.monthlyNet, currencyCode)}/mo
                </text>
              </g>
            </svg>
          </div>
        )}

        {/* Recent Floating Transaction Capsules */}
        {entries.length > 0 && (
          <div className="w-full mt-4 flex flex-wrap items-center justify-center gap-2">
            {entries.slice(0, 10).map((entry) => {
              const isIncome = entry.txType === 'income';
              const isBal = entry.txType === 'balance';
              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => setSelectedEntryId(entry.id)}
                  className="oryn-dock-glass rounded-full px-3 py-1.5 flex items-center gap-2 text-[11.5px] hover:-translate-y-0.5 transition-transform cursor-pointer"
                >
                  {isIncome ? (
                    <ArrowDownLeft className="h-3 w-3 text-[var(--semantic-success)]" />
                  ) : isBal ? (
                    <span className="h-2 w-2 rounded-full bg-[var(--entity-student)]" />
                  ) : (
                    <ArrowUpRight className="h-3 w-3 text-[var(--semantic-danger)]" />
                  )}
                  <span className="text-[var(--text-primary)] max-w-[140px] truncate">
                    {entry.title}
                  </span>
                  <span
                    className={`font-mono text-[10.5px] tabular-nums ${
                      isIncome
                        ? 'text-[var(--semantic-success)]'
                        : isBal
                          ? 'text-[var(--entity-student)]'
                          : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {formatCurrency(entry.amount, currencyCode)}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Quick Log Floating Modal */}
      {logOpen && (
        <form
          onSubmit={handleCreate}
          className="oryn-dock-glass oryn-view-enter fixed top-20 right-6 z-30 w-[310px] rounded-[10px] p-5 space-y-3"
        >
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--accent-primary)]">
              Log Cashflow Pulse
            </span>
            <button
              type="button"
              aria-label="Close quick log"
              onClick={() => setLogOpen(false)}
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-1">
            {(['transaction', 'subscription', 'account'] as FinanceEntryType[]).map((et) => (
              <button
                key={et}
                type="button"
                onClick={() => setEntryType(et)}
                className={`h-7 rounded-[4px] text-[10.5px] capitalize cursor-pointer ${
                  entryType === et
                    ? 'bg-[var(--accent-primary)]/20 text-[var(--accent-primary)] border border-[var(--accent-primary)]/40'
                    : 'text-[var(--text-muted)]'
                }`}
              >
                {et}
              </button>
            ))}
          </div>

          {entryType !== 'account' && (
            <div className="grid grid-cols-2 gap-1.5">
              {(['expense', 'income'] as const).map((tt) => (
                <button
                  key={tt}
                  type="button"
                  onClick={() => setTxType(tt)}
                  className={`h-7 rounded-[4px] text-[11px] capitalize cursor-pointer ${
                    txType === tt
                      ? 'bg-[var(--bg-hover)] text-[var(--text-primary)] border border-[var(--border-strong)]'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  {tt}
                </button>
              ))}
            </div>
          )}

          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Label..."
            autoFocus
            className="ui-input w-full h-8 px-2.5 text-[12.5px]"
          />

          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              step="any"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder={`Amount (${currencyMeta.symbol})`}
              className="ui-input h-8 px-2.5 text-[12px]"
            />
            <input
              type="text"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="Category"
              className="ui-input h-8 px-2.5 text-[12px]"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={accountName}
              onChange={(e) => setAccountName(e.target.value)}
              placeholder="Account"
              className="ui-input h-8 px-2.5 text-[11.5px]"
            />
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="ui-input h-8 px-2 text-[11.5px]"
            />
          </div>

          <button
            type="submit"
            className="w-full h-8 rounded-[5px] bg-[var(--accent-primary)] text-[var(--accent-contrast)] text-[12px] font-semibold cursor-pointer"
          >
            Record Stream
          </button>
        </form>
      )}

      {/* Floating Glass Category / Entry Inspector */}
      <FloatingHudDrawer
        open={Boolean(selectedCategory || selectedEntry)}
        eyebrow={selectedEntry ? selectedEntry.entryType : 'Category Stream'}
        title={selectedEntry ? selectedEntry.title : selectedCategory ?? ''}
        onClose={() => {
          setSelectedCategory(null);
          setSelectedEntryId(null);
        }}
      >
        {selectedEntry ? (
          <div className="space-y-3">
            <div className="space-y-1">
              <label className="block font-mono text-[10px] uppercase text-[var(--text-muted)]">
                Label
              </label>
              <input
                type="text"
                value={selectedEntry.title}
                onChange={(e) =>
                  onUpdateFinance(selectedEntry.id, { title: e.target.value })
                }
                className="ui-input w-full h-8 px-2.5 text-[12.5px]"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="block font-mono text-[10px] uppercase text-[var(--text-muted)]">
                  Amount ({currencyCode})
                </label>
                <input
                  type="number"
                  step="any"
                  value={selectedEntry.amount}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    if (Number.isFinite(val) && val >= 0) {
                      onUpdateFinance(selectedEntry.id, { amount: val });
                    }
                  }}
                  className="ui-input w-full h-8 px-2.5 text-[12.5px] font-mono tabular-nums"
                />
              </div>
              <div className="space-y-1">
                <label className="block font-mono text-[10px] uppercase text-[var(--text-muted)]">
                  Date
                </label>
                <input
                  type="date"
                  value={selectedEntry.date}
                  onChange={(e) =>
                    onUpdateFinance(selectedEntry.id, { date: e.target.value })
                  }
                  className="ui-input w-full h-8 px-2 text-[11.5px] font-mono tabular-nums"
                />
              </div>
            </div>
            <div className="space-y-1">
              <label className="block font-mono text-[10px] uppercase text-[var(--text-muted)]">
                Category
              </label>
              <input
                type="text"
                value={selectedEntry.category}
                onChange={(e) =>
                  onUpdateFinance(selectedEntry.id, { category: e.target.value })
                }
                className="ui-input w-full h-8 px-2.5 text-[12.5px]"
              />
            </div>
            <div className="pt-2 border-t border-[var(--border-subtle)] flex justify-end">
              <button
                type="button"
                onClick={() => {
                  onDeleteFinance(selectedEntry.id);
                  setSelectedEntryId(null);
                }}
                className="inline-flex items-center gap-1 text-[11.5px] text-[var(--semantic-danger)] cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete Entry</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            {categoryEntries.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 rounded-[6px] px-2.5 py-2 hover:bg-[var(--bg-hover)]"
              >
                <button
                  type="button"
                  onClick={() => setSelectedEntryId(item.id)}
                  className="text-left min-w-0 flex-1 cursor-pointer"
                >
                  <p className="text-[12.5px] text-[var(--text-primary)] truncate">{item.title}</p>
                  <span className="font-mono text-[10px] text-[var(--text-muted)]">
                    {item.date} · {item.accountName}
                  </span>
                </button>
                <span className="font-mono text-[12px] text-[var(--accent-primary)] tabular-nums shrink-0">
                  {formatCurrency(item.amount, currencyCode)}
                </span>
              </div>
            ))}
          </div>
        )}
      </FloatingHudDrawer>
    </div>
  );
};
