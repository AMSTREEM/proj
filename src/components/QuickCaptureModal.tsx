import React, { useState } from 'react';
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
  TaskItem,
  TaskPriority,
  VaultEntry,
  VaultKind,
} from '../types/os';
import { getCurrencyMeta, makeSafeId, toLocalIsoDate } from '../utils/osLogic';

export type QuickCaptureTab = 'task' | 'inbox' | 'finance' | 'habit' | 'client';

interface QuickCaptureModalProps {
  open: boolean;
  initialTab: QuickCaptureTab;
  currencyCode: CurrencyCode;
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
  currencyCode,
  onClose,
  onAddTask,
  onAddVault,
  onAddFinance,
  onAddHabit,
  onAddClient,
}) => {
  const today = toLocalIsoDate();
  const currencyMeta = getCurrencyMeta(currencyCode);
  const [tab, setTab] = useState<QuickCaptureTab>(initialTab);
  const [errorMsg, setErrorMsg] = useState<string>('');

  const [title, setTitle] = useState('');
  const [domain, setDomain] = useState<DomainType>('life');
  const [priority, setPriority] = useState<TaskPriority>('normal');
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

  React.useEffect(() => {
    if (open) {
      setTab(initialTab);
      setErrorMsg('');
      const timer = window.setTimeout(() => titleInputRef.current?.focus(), 20);
      return () => window.clearTimeout(timer);
    }
  }, [open, initialTab]);

  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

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
        isExam,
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

  const inputClass =
    'w-full rounded-[2px] border border-zinc-200 dark:border-[#1F1F23] bg-zinc-50 dark:bg-[#09090B] px-3 py-2 text-xs text-zinc-900 dark:text-[#FAFAFA] focus:outline-none focus:border-[#EF4444]';

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={resetAndClose}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="quick-capture-title"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-[3px] border border-zinc-300 dark:border-[#1F1F23] bg-white dark:bg-[#000000] overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-zinc-200 dark:border-[#141416] bg-zinc-50 dark:bg-[#050505]">
              <h2
                id="quick-capture-title"
                className="text-xs font-semibold uppercase tracking-[0.06em] text-zinc-900 dark:text-[#FAFAFA]"
              >
                New Workspace Entry
              </h2>
              <button
                type="button"
                onClick={resetAndClose}
                aria-label="Close quick capture modal"
                className="p-1 rounded-[2px] text-zinc-500 hover:text-zinc-900 dark:text-[#71717A] dark:hover:text-[#FAFAFA]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="flex flex-wrap border border-zinc-200 dark:border-[#1F1F23] rounded-[2px] bg-zinc-50 dark:bg-[#050505] divide-x divide-zinc-200 dark:divide-[#1F1F23]">
                {(
                  [
                    { id: 'task', label: 'Task' },
                    { id: 'inbox', label: 'Inbox / Note' },
                    { id: 'habit', label: 'Habit' },
                    { id: 'client', label: 'Agency Lead' },
                    { id: 'finance', label: 'Transaction' },
                  ] as { id: QuickCaptureTab; label: string }[]
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setTab(item.id);
                      setErrorMsg('');
                    }}
                    className={`flex-1 px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.05em] transition-colors whitespace-nowrap ${
                      tab === item.id
                        ? 'bg-zinc-900 text-white dark:bg-[#09090B] dark:text-[#EF4444] font-semibold'
                        : 'text-zinc-600 hover:text-zinc-900 dark:text-[#71717A] dark:hover:text-[#FAFAFA]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <form onSubmit={handleSubmit} className="space-y-3.5">
                <div className="space-y-1">
                  <label
                    htmlFor="qc-title"
                    className="block font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-600 dark:text-[#71717A]"
                  >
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
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label htmlFor="qc-domain" className="block font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-600 dark:text-[#71717A]">
                        Domain
                      </label>
                      <select
                        id="qc-domain"
                        value={domain}
                        onChange={(e) => setDomain(e.target.value as DomainType)}
                        className={inputClass}
                      >
                        <option value="life">Personal / Second Brain</option>
                        <option value="student">Academics</option>
                        <option value="agency">Agency</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="qc-priority" className="block font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-600 dark:text-[#71717A]">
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
                      <label htmlFor="qc-area" className="block font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-600 dark:text-[#71717A]">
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
                      <label htmlFor="qc-due" className="block font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-600 dark:text-[#71717A]">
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
                    {domain === 'student' && (
                      <label className="col-span-2 flex items-center gap-2 text-xs text-zinc-700 dark:text-[#A1A1AA]">
                        <input
                          type="checkbox"
                          checked={isExam}
                          onChange={(e) => setIsExam(e.target.checked)}
                          className="rounded-[2px] border-zinc-300 dark:border-[#27272A]"
                        />
                        Mark as upcoming Exam / Major Assessment
                      </label>
                    )}
                  </div>
                )}

                {tab === 'inbox' && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label htmlFor="qc-vkind" className="block font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-600 dark:text-[#71717A]">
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
                        <label htmlFor="qc-topic" className="block font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-600 dark:text-[#71717A]">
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
                      <label htmlFor="qc-body" className="block font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-600 dark:text-[#71717A]">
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
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label htmlFor="qc-txtype" className="block font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-600 dark:text-[#71717A]">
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
                      <label htmlFor="qc-amount" className="block font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-600 dark:text-[#71717A]">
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
                      <label htmlFor="qc-fincat" className="block font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-600 dark:text-[#71717A]">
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
                      <label htmlFor="qc-findate" className="block font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-600 dark:text-[#71717A]">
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
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label htmlFor="qc-hcat" className="block font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-600 dark:text-[#71717A]">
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
                      <label htmlFor="qc-hpol" className="block font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-600 dark:text-[#71717A]">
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
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label htmlFor="qc-comp" className="block font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-600 dark:text-[#71717A]">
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
                      <label htmlFor="qc-mval" className="block font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-600 dark:text-[#71717A]">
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
                      <label htmlFor="qc-srv" className="block font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-600 dark:text-[#71717A]">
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
                      <label htmlFor="qc-stage" className="block font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-600 dark:text-[#71717A]">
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
                  <p role="alert" className="text-xs font-medium text-[#EF4444]">
                    {errorMsg}
                  </p>
                )}

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-zinc-100 dark:border-[#141416]">
                  <button
                    type="button"
                    onClick={resetAndClose}
                    className="px-3.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.06em] rounded-[2px] border border-zinc-200 dark:border-[#27272A] text-zinc-700 dark:text-[#A1A1AA] hover:text-zinc-950 dark:hover:text-[#FAFAFA]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 font-mono text-[10px] uppercase tracking-[0.06em] rounded-[3px] border border-[#EF4444] bg-zinc-900 text-white dark:bg-[#09090B] dark:text-[#FAFAFA] hover:bg-[#EF4444]/15 transition-colors"
                  >
                    Save to Workspace
                  </button>
                </div>
              </form>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
