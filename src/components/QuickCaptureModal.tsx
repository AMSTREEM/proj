import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { LIFE_AREAS } from '../data/seedData';
import {
  AgencyClient,
  ClientStage,
  CurrencyCode,
  DomainType,
  FinanceEntry,
  FinanceTxType,
  HabitItem,
  HabitPolarity,
  OptionalModuleId,
  TaskItem,
  TaskPriority,
  VaultEntry,
  VaultKind,
} from '../types/os';
import { getCurrencyMeta, isModuleEnabled, makeSafeId, toLocalIsoDate } from '../utils/osLogic';
import { EASE_SETTLE, SPRING_GENTLE } from '../utils/motionConfig';
import { SegmentedControl, SegmentedOption } from './MotionPrimitives';
import { ActionButton } from './DesignSystem';

export type QuickCaptureTab = 'task' | 'inbox' | 'finance' | 'habit' | 'client';

interface QuickCaptureModalProps {
  open: boolean;
  initialTab: QuickCaptureTab;
  defaultPriority?: TaskPriority;
  currencyCode: CurrencyCode;
  enabledModules: OptionalModuleId[];
  onClose: () => void;
  onAddTask: (task: TaskItem) => void;
  onAddVault: (entry: VaultEntry) => void;
  onAddFinance: (entry: FinanceEntry) => void;
  onAddHabit: (habit: HabitItem) => void;
  onAddClient: (client: AgencyClient) => void;
}

export const QuickCaptureModal: React.FC<QuickCaptureModalProps> = ({
  open,
  initialTab,
  defaultPriority = 'normal',
  currencyCode,
  enabledModules,
  onClose,
  onAddTask,
  onAddVault,
  onAddFinance,
  onAddHabit,
  onAddClient,
}) => {
  const today = toLocalIsoDate();
  const currencyMeta = getCurrencyMeta(currencyCode);
  const academicsEnabled = isModuleEnabled(enabledModules, 'academics');
  const agencyEnabled = isModuleEnabled(enabledModules, 'agency');
  const financeEnabled = isModuleEnabled(enabledModules, 'finance');

  const availableTabs: SegmentedOption<QuickCaptureTab>[] = [
    { id: 'task', label: 'Task' },
    { id: 'inbox', label: 'Inbox / Note' },
    { id: 'habit', label: 'Habit' },
    ...(agencyEnabled ? [{ id: 'client' as const, label: 'Agency Lead' }] : []),
    ...(financeEnabled ? [{ id: 'finance' as const, label: 'Transaction' }] : []),
  ];

  const [tab, setTab] = useState<QuickCaptureTab>(initialTab);
  const [errorMsg, setErrorMsg] = useState<string>('');

  const [title, setTitle] = useState('');
  const [domain, setDomain] = useState<DomainType>('life');
  const [priority, setPriority] = useState<TaskPriority>(defaultPriority);
  const [dueDate, setDueDate] = useState(today);
  const [areaId, setAreaId] = useState('personal_dev');
  const [isExam, setIsExam] = useState(false);

  const [vaultKind, setVaultKind] = useState<VaultKind>('inbox');
  const [body, setBody] = useState('');
  const [topic, setTopic] = useState('');

  const [amount, setAmount] = useState('');
  const [txType, setTxType] = useState<FinanceTxType>('expense');
  const [category, setCategory] = useState('Operations');

  const [habitCategory, setHabitCategory] = useState('Productivity');
  const [polarity, setPolarity] = useState<HabitPolarity>('good');

  const [company, setCompany] = useState('');
  const [serviceType, setServiceType] = useState('Web Design & Automation');
  const [stage, setStage] = useState<ClientStage>('lead');
  const [monthlyValue, setMonthlyValue] = useState('1500');

  const titleInputRef = React.useRef<HTMLInputElement>(null);
  const dialogContentRef = React.useRef<HTMLDivElement>(null);
  const previouslyFocusedRef = React.useRef<HTMLElement | null>(null);
  const onCloseRef = React.useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (open) {
      previouslyFocusedRef.current = document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
      const tabAllowed = availableTabs.some((t) => t.id === initialTab);
      setTab(tabAllowed ? initialTab : 'task');
      setPriority(defaultPriority);
      setDomain((prev) => {
        if (prev === 'student' && !academicsEnabled) return 'life';
        if (prev === 'agency' && !agencyEnabled) return 'life';
        return prev;
      });
      setErrorMsg('');
      const timer = window.setTimeout(() => titleInputRef.current?.focus(), 20);
      return () => window.clearTimeout(timer);
    }
  }, [open, initialTab, defaultPriority, academicsEnabled, agencyEnabled, financeEnabled]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseRef.current();
        return;
      }
      if (e.key !== 'Tab') return;
      const focusable = Array.from(
        dialogContentRef.current?.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ) ?? [],
      ).filter((element) => element.getAttribute('aria-hidden') !== 'true');
      if (focusable.length === 0) {
        e.preventDefault();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      if (previouslyFocusedRef.current?.isConnected) previouslyFocusedRef.current.focus();
    };
  }, [open]);

  const resetAndClose = () => {
    setTitle('');
    setBody('');
    setTopic('');
    setAmount('');
    setCompany('');
    setErrorMsg('');
    onClose();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setErrorMsg('Please enter a title before saving.');
      return;
    }

    if (tab === 'task') {
      onAddTask({
        id: makeSafeId('task'),
        title: title.trim(),
        domain,
        status: 'todo',
        priority,
        dueDate: dueDate || today,
        areaId,
        isExam: domain === 'student' ? isExam : false,
      });
      resetAndClose();
      return;
    }

    if (tab === 'inbox') {
      onAddVault({
        id: makeSafeId('vault'),
        kind: vaultKind,
        title: title.trim(),
        body: body.trim(),
        topic: topic.trim() || 'General',
        areaId,
        favorite: false,
        status: vaultKind === 'inbox' ? 'to_review' : 'active',
        createdDate: today,
      });
      resetAndClose();
      return;
    }

    if (tab === 'finance') {
      const parsed = Number(amount);
      if (!Number.isFinite(parsed) || parsed <= 0) {
        setErrorMsg('Enter a valid amount greater than 0.');
        return;
      }
      onAddFinance({
        id: makeSafeId('fin'),
        entryType: 'transaction',
        title: title.trim(),
        amount: parsed,
        txType,
        category: category.trim() || 'General',
        accountName: 'Main Account',
        date: dueDate || today,
      });
      resetAndClose();
      return;
    }

    if (tab === 'habit') {
      onAddHabit({
        id: makeSafeId('habit'),
        title: title.trim(),
        category: habitCategory.trim() || 'Productivity',
        polarity,
        targetDaysPerMonth: polarity === 'good' ? 25 : 5,
        completedDates: [],
      });
      resetAndClose();
      return;
    }

    if (tab === 'client') {
      if (!company.trim()) {
        setErrorMsg('Enter the client company or brand name.');
        return;
      }
      onAddClient({
        id: makeSafeId('client'),
        name: title.trim(),
        company: company.trim(),
        serviceType: serviceType.trim() || 'Retainer',
        stage,
        monthlyValue: Math.max(0, Number(monthlyValue) || 0),
        nextAction: 'Send intro & discovery agenda',
        nextActionDate: today,
      });
      resetAndClose();
    }
  };

  const inputClass = 'ui-input w-full px-2.5 py-1.5 text-xs';
  const labelClass = 'block text-[11px] font-medium text-[var(--text-secondary)]';

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14, ease: EASE_SETTLE }}
          onClick={resetAndClose}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--bg-backdrop)] backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="quick-capture-title"
        >
          <motion.div
            ref={dialogContentRef}
            initial={{ opacity: 0, scale: 0.98, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: 6 }}
            transition={SPRING_GENTLE}
            onClick={(e) => e.stopPropagation()}
            style={{ boxShadow: 'var(--shadow-popover)' }}
            className="w-full max-w-lg rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] overflow-hidden"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
              <h2
                id="quick-capture-title"
                className="font-display text-xs font-semibold tracking-tight text-[var(--text-primary)]"
              >
                New Workspace Entry
              </h2>
              <button
                type="button"
                onClick={resetAndClose}
                aria-label="Close quick capture modal"
                className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-4 space-y-3.5">
              <SegmentedControl
                layoutId="qc-tab"
                ariaLabel="Entry type"
                fullWidth
                value={tab}
                onChange={(next) => {
                  setTab(next);
                  setErrorMsg('');
                }}
                options={availableTabs}
              />

              <form onSubmit={handleSubmit} className="space-y-3">
                <div className="space-y-1">
                  <label htmlFor="qc-title" className={labelClass}>
                    {tab === 'client' ? 'Contact Name' : 'Title'}
                  </label>
                  <input
                    ref={titleInputRef}
                    id="qc-title"
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={
                      tab === 'task'
                        ? 'e.g., Ship client landing page wireframe'
                        : tab === 'client'
                          ? 'e.g., Elena Brooks'
                          : tab === 'finance'
                            ? 'e.g., Client Retainer Deposit'
                            : 'Capture a thought, habit, or resource'
                    }
                    className={inputClass}
                  />
                </div>

                {tab === 'task' && (
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label htmlFor="qc-domain" className={labelClass}>
                        Domain
                      </label>
                      <select
                        id="qc-domain"
                        value={domain}
                        onChange={(e) => setDomain(e.target.value as DomainType)}
                        className={inputClass}
                      >
                        <option value="life">Personal / Second Brain</option>
                        {academicsEnabled && <option value="student">Academics</option>}
                        {agencyEnabled && <option value="agency">Agency</option>}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="qc-priority" className={labelClass}>
                        Priority
                      </label>
                      <select
                        id="qc-priority"
                        value={priority}
                        onChange={(e) => setPriority(e.target.value as TaskPriority)}
                        className={inputClass}
                      >
                        <option value="now">Now (Focus)</option>
                        <option value="high">High</option>
                        <option value="normal">Normal</option>
                        <option value="quick">Quick (&lt;15m)</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="qc-area" className={labelClass}>
                        Life Area
                      </label>
                      <select
                        id="qc-area"
                        value={areaId}
                        onChange={(e) => setAreaId(e.target.value)}
                        className={inputClass}
                      >
                        {LIFE_AREAS.map((area) => (
                          <option key={area.id} value={area.id}>
                            {area.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="qc-due" className={labelClass}>
                        Due Date
                      </label>
                      <input
                        id="qc-due"
                        type="date"
                        value={dueDate}
                        onChange={(e) => setDueDate(e.target.value)}
                        className={`${inputClass} font-mono`}
                      />
                    </div>
                    {domain === 'student' && academicsEnabled && (
                      <label className="col-span-2 flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                        <input
                          type="checkbox"
                          checked={isExam}
                          onChange={(e) => setIsExam(e.target.checked)}
                          className="rounded border-[var(--border-default)] accent-[var(--accent-primary)]"
                        />
                        Mark as upcoming Exam / Major Assessment
                      </label>
                    )}
                  </div>
                )}

                {tab === 'inbox' && (
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="space-y-1">
                        <label htmlFor="qc-vkind" className={labelClass}>
                          Entry Type
                        </label>
                        <select
                          id="qc-vkind"
                          value={vaultKind}
                          onChange={(e) => setVaultKind(e.target.value as VaultKind)}
                          className={inputClass}
                        >
                          <option value="inbox">Inbox Capture</option>
                          <option value="note">Note</option>
                          <option value="idea">Idea</option>
                          <option value="resource">Resource / Link</option>
                          <option value="book">Reading Log</option>
                          <option value="journal">Journal Entry</option>
                          <option value="health">Health / Workout Log</option>
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label htmlFor="qc-topic" className={labelClass}>
                          Topic
                        </label>
                        <input
                          id="qc-topic"
                          type="text"
                          value={topic}
                          onChange={(e) => setTopic(e.target.value)}
                          placeholder="e.g., Agency, CS 301"
                          className={inputClass}
                        />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="qc-body" className={labelClass}>
                        Details
                      </label>
                      <textarea
                        id="qc-body"
                        rows={3}
                        value={body}
                        onChange={(e) => setBody(e.target.value)}
                        placeholder="Write notes, key takeaways, or reflection..."
                        className={inputClass}
                      />
                    </div>
                  </div>
                )}

                {tab === 'finance' && (
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label htmlFor="qc-txtype" className={labelClass}>
                        Type
                      </label>
                      <select
                        id="qc-txtype"
                        value={txType}
                        onChange={(e) => setTxType(e.target.value as FinanceTxType)}
                        className={inputClass}
                      >
                        <option value="expense">Expense</option>
                        <option value="income">Income</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="qc-amount" className={labelClass}>
                        Amount ({currencyMeta.code} {currencyMeta.symbol.trim()})
                      </label>
                      <input
                        id="qc-amount"
                        type="number"
                        step="0.01"
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                        placeholder="0.00"
                        className={`${inputClass} font-mono tabular-nums`}
                      />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="qc-fincat" className={labelClass}>
                        Category
                      </label>
                      <input
                        id="qc-fincat"
                        type="text"
                        value={category}
                        onChange={(e) => setCategory(e.target.value)}
                        className={inputClass}
                      />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="qc-findate" className={labelClass}>
                        Date
                      </label>
                      <input
                        id="qc-findate"
                        type="date"
                        value={dueDate}
                        onChange={(e) => setDueDate(e.target.value)}
                        className={`${inputClass} font-mono`}
                      />
                    </div>
                  </div>
                )}

                {tab === 'habit' && (
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label htmlFor="qc-hcat" className={labelClass}>
                        Category
                      </label>
                      <select
                        id="qc-hcat"
                        value={habitCategory}
                        onChange={(e) => setHabitCategory(e.target.value)}
                        className={inputClass}
                      >
                        <option value="Productivity">Productivity</option>
                        <option value="Sleep">Sleep</option>
                        <option value="Fitness">Fitness</option>
                        <option value="Health">Health</option>
                        <option value="Career">Career</option>
                        <option value="Study">Study</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="qc-hpol" className={labelClass}>
                        Habit Type
                      </label>
                      <select
                        id="qc-hpol"
                        value={polarity}
                        onChange={(e) => setPolarity(e.target.value as HabitPolarity)}
                        className={inputClass}
                      >
                        <option value="good">Build Good Habit</option>
                        <option value="bad">Break Bad Habit</option>
                      </select>
                    </div>
                  </div>
                )}

                {tab === 'client' && (
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label htmlFor="qc-comp" className={labelClass}>
                        Company / Brand
                      </label>
                      <input
                        id="qc-comp"
                        type="text"
                        value={company}
                        onChange={(e) => setCompany(e.target.value)}
                        placeholder="e.g., Horizon Studio"
                        className={inputClass}
                      />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="qc-mval" className={labelClass}>
                        Monthly Value ({currencyMeta.code} {currencyMeta.symbol.trim()})
                      </label>
                      <input
                        id="qc-mval"
                        type="number"
                        value={monthlyValue}
                        onChange={(e) => setMonthlyValue(e.target.value)}
                        className={`${inputClass} font-mono tabular-nums`}
                      />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="qc-srv" className={labelClass}>
                        Service Scope
                      </label>
                      <input
                        id="qc-srv"
                        type="text"
                        value={serviceType}
                        onChange={(e) => setServiceType(e.target.value)}
                        className={inputClass}
                      />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="qc-stage" className={labelClass}>
                        Pipeline Stage
                      </label>
                      <select
                        id="qc-stage"
                        value={stage}
                        onChange={(e) => setStage(e.target.value as ClientStage)}
                        className={inputClass}
                      >
                        <option value="lead">Lead</option>
                        <option value="discovery">Discovery</option>
                        <option value="proposal">Proposal</option>
                        <option value="active">Active Retainer</option>
                      </select>
                    </div>
                  </div>
                )}

                {errorMsg && (
                  <p role="alert" className="text-xs font-medium text-[var(--semantic-danger)]">
                    {errorMsg}
                  </p>
                )}

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--border-subtle)]">
                  <ActionButton variant="ghost" onClick={resetAndClose}>
                    Cancel
                  </ActionButton>
                  <ActionButton type="submit" variant="primary">
                    Save to Workspace
                  </ActionButton>
                </div>
              </form>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
