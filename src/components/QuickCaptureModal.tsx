import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  Briefcase,
  CheckSquare,
  Maximize2,
  Minimize2,
  MoreHorizontal,
  Sparkles,
  Wallet,
  X,
} from 'lucide-react';
import { AnimatePresence } from 'motion/react';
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
  WorkspaceView,
} from '../types/os';
import {
  getCurrencyMeta,
  getDefaultAreaForDomain,
  getSmartQuickCaptureDefaults,
  isModuleEnabled,
  makeIdempotentDocId,
  makeSafeId,
  toLocalIsoDate,
} from '../utils/osLogic';
import {
  readLastUsedCaptureDefaults,
  VIEW_ENTITY_TONE,
  writeLastUsedCaptureDefaults,
} from '../utils/workspaceUiHelpers';
import { CollapsiblePanel, SegmentedControl, SwipeToDismissSheet } from './MotionPrimitives';
import { Chip, DatePill, IconButton, IconTile, PillSelect } from './DesignSystem';

export type QuickCaptureTab = 'task' | 'inbox' | 'finance' | 'habit' | 'client';
type ComposerTab = QuickCaptureTab | 'ai';
type PrimaryTab = 'task' | 'inbox' | 'ai';

const VIEW_LABELS: Record<WorkspaceView, string> = {
  command: 'Overview',
  inbox: 'Inbox',
  projects: 'Projects & Goals',
  habits: 'Habits',
  health: 'Gym',
  calendar: 'Calendar',
  contacts: 'Personal CRM',
  vault: 'Knowledge Vault',
  student: 'Academics',
  agency: 'Agency CRM',
  finance: 'Finance',
  reset: 'Review Studio',
  settings: 'Settings',
};

interface QuickCaptureModalProps {
  open: boolean;
  initialTab: QuickCaptureTab;
  useViewTab?: boolean;
  activeView?: WorkspaceView;
  tasks?: TaskItem[];
  defaultPriority?: TaskPriority;
  defaultDomain?: DomainType;
  defaultAreaId?: string;
  defaultVaultKind?: VaultKind;
  currencyCode: CurrencyCode;
  enabledModules: OptionalModuleId[];
  storageScope?: string | null;
  onAskAssistant?: (prompt: string) => void;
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
  useViewTab = false,
  activeView = 'command',
  tasks = [],
  defaultPriority = 'normal',
  defaultDomain,
  defaultAreaId,
  defaultVaultKind,
  currencyCode,
  enabledModules,
  storageScope = null,
  onAskAssistant,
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

  const [tab, setTab] = useState<ComposerTab>(initialTab);
  const [menuOpen, setMenuOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [title, setTitle] = useState('');
  const [domain, setDomain] = useState<DomainType>('life');
  const [priority, setPriority] = useState<TaskPriority>(defaultPriority);
  const [dueDate, setDueDate] = useState(today);
  const [areaId, setAreaId] = useState('');
  const [isExam, setIsExam] = useState(false);

  const [vaultKind, setVaultKind] = useState<VaultKind>('inbox');
  const [body, setBody] = useState('');
  const [topic, setTopic] = useState('');

  const [amount, setAmount] = useState('');
  const [txType, setTxType] = useState<FinanceTxType>('expense');
  const [category, setCategory] = useState('');

  const [habitCategory, setHabitCategory] = useState('Productivity');
  const [polarity, setPolarity] = useState<HabitPolarity>('good');

  const [company, setCompany] = useState('');
  const [serviceType, setServiceType] = useState('');
  const [stage, setStage] = useState<ClientStage>('lead');
  const [monthlyValue, setMonthlyValue] = useState('');

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const draftSessionRef = useRef<string>(makeSafeId('draft'));
  const submittingRef = useRef(false);
  const tasksRef = useRef(tasks);
  tasksRef.current = tasks;

  useEffect(() => {
    if (!open) return;
    submittingRef.current = false;
    draftSessionRef.current = makeSafeId('draft');
    setMenuOpen(false);
    setMoreOpen(false);
    setErrorMsg('');

    const freshToday = toLocalIsoDate();
    const lastUsed = readLastUsedCaptureDefaults(storageScope);
    const smart = getSmartQuickCaptureDefaults({
      activeView,
      requestedTab: initialTab,
      useViewTab,
      tasks: tasksRef.current,
      enabledModules,
      fallbackPriority: defaultPriority,
      todayIso: freshToday,
    });
    const resolvedDomain =
      defaultDomain &&
      (defaultDomain === 'life' ||
        (defaultDomain === 'student' && academicsEnabled) ||
        (defaultDomain === 'agency' && agencyEnabled))
        ? defaultDomain
        : smart.domain;

    setTab(smart.tab);
    setDomain(resolvedDomain);
    setAreaId(
      defaultAreaId ??
        (defaultDomain ? getDefaultAreaForDomain(resolvedDomain) : lastUsed.taskAreaId),
    );
    setPriority(smart.priority);
    setDueDate(smart.dueDate);
    setVaultKind(defaultVaultKind ?? smart.vaultKind);
    setHabitCategory(smart.habitCategory);
    setCategory(lastUsed.financeCategory);
    setServiceType(lastUsed.clientServiceType);
    setMonthlyValue(lastUsed.clientMonthlyValue);
    setIsExam(false);

    const timer = window.setTimeout(() => textareaRef.current?.focus(), 20);
    return () => window.clearTimeout(timer);
  }, [
    open,
    initialTab,
    useViewTab,
    activeView,
    defaultPriority,
    defaultDomain,
    defaultAreaId,
    defaultVaultKind,
    enabledModules,
    academicsEnabled,
    agencyEnabled,
    storageScope,
  ]);

  // Auto-grow composer textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const minPx = expanded ? 140 : 48;
    const maxPx = expanded ? 320 : 180;
    el.style.height = `${Math.max(minPx, Math.min(maxPx, el.scrollHeight))}px`;
  }, [title, expanded, open]);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [menuOpen]);

  const resetAndClose = () => {
    setTitle('');
    setBody('');
    setTopic('');
    setAmount('');
    setCompany('');
    setErrorMsg('');
    setMenuOpen(false);
    setMoreOpen(false);
    onClose();
  };

  const submitEntry = () => {
    if (submittingRef.current) return;
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setErrorMsg(tab === 'ai' ? 'Enter a prompt for the assistant.' : 'Enter a title before saving.');
      return;
    }

    if (tab === 'ai') {
      submittingRef.current = true;
      resetAndClose();
      onAskAssistant?.(cleanTitle);
      return;
    }

    const freshToday = toLocalIsoDate();
    const draftSeed = `${draftSessionRef.current}|${tab}|${cleanTitle.toLowerCase()}`;

    if (tab === 'task') {
      submittingRef.current = true;
      const resolvedArea = areaId || getDefaultAreaForDomain(domain);
      writeLastUsedCaptureDefaults(storageScope, { taskAreaId: areaId });
      onAddTask({
        id: makeIdempotentDocId('task', `${draftSeed}|${dueDate || freshToday}|${domain}`),
        title: cleanTitle,
        domain,
        status: 'todo',
        priority,
        dueDate: dueDate || freshToday,
        areaId: resolvedArea,
        isExam: domain === 'student' ? isExam : false,
      });
      resetAndClose();
      return;
    }

    if (tab === 'inbox') {
      submittingRef.current = true;
      onAddVault({
        id: makeIdempotentDocId('vault', `${draftSeed}|${vaultKind}`),
        kind: vaultKind,
        title: cleanTitle.split('\n')[0].slice(0, 120),
        body: body.trim() || (cleanTitle.includes('\n') ? cleanTitle : ''),
        topic: topic.trim() || 'General',
        areaId: areaId || getDefaultAreaForDomain(domain),
        favorite: false,
        status: vaultKind === 'inbox' ? 'to_review' : 'active',
        createdDate: freshToday,
      });
      resetAndClose();
      return;
    }

    if (tab === 'finance') {
      const parsed = Number(amount);
      if (!Number.isFinite(parsed) || parsed <= 0) {
        setErrorMsg('Enter an amount greater than 0.');
        return;
      }
      submittingRef.current = true;
      writeLastUsedCaptureDefaults(storageScope, { financeCategory: category.trim() });
      onAddFinance({
        id: makeIdempotentDocId('fin', `${draftSeed}|${parsed}|${txType}|${dueDate || freshToday}`),
        entryType: 'transaction',
        title: cleanTitle,
        amount: parsed,
        txType,
        category: category.trim() || 'General',
        accountName: 'Main Account',
        date: dueDate || freshToday,
      });
      resetAndClose();
      return;
    }

    if (tab === 'habit') {
      submittingRef.current = true;
      onAddHabit({
        id: makeIdempotentDocId('habit', `${draftSeed}|${habitCategory}|${polarity}`),
        title: cleanTitle,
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
      submittingRef.current = true;
      writeLastUsedCaptureDefaults(storageScope, {
        clientServiceType: serviceType.trim(),
        clientMonthlyValue: monthlyValue.trim(),
      });
      onAddClient({
        id: makeIdempotentDocId('client', `${draftSeed}|${company.trim().toLowerCase()}`),
        name: cleanTitle,
        company: company.trim(),
        serviceType: serviceType.trim() || 'Retainer',
        stage,
        monthlyValue: Math.max(0, Number(monthlyValue) || 0),
        nextAction: 'Send intro & discovery agenda',
        nextActionDate: freshToday,
      });
      resetAndClose();
    }
  };

  const overflowTabs: { id: QuickCaptureTab; label: string }[] = [
    { id: 'habit', label: 'Habit' },
    ...(agencyEnabled ? [{ id: 'client' as const, label: 'Agency Lead' }] : []),
    ...(financeEnabled ? [{ id: 'finance' as const, label: 'Transaction' }] : []),
  ];

  const isOverflowTab = tab === 'habit' || tab === 'client' || tab === 'finance';
  const activeOverflowLabel = overflowTabs.find((t) => t.id === tab)?.label;

  const placeholderByTab: Record<ComposerTab, string> = {
    task: 'Task title... (Enter to save)',
    inbox: 'Capture a note or thought... (Enter to save)',
    ai: 'Ask ORYN Assistant anything about your workspace...',
    habit: 'Habit name...',
    client: 'Contact name...',
    finance: 'Transaction description...',
  };

  return (
    <AnimatePresence>
      {open && (
        <SwipeToDismissSheet
          variant="sheet"
          alignTop
          backdropClassName="bg-black/50"
          wrapperClassName={
            expanded
              ? 'relative z-10 w-full max-w-[800px] flex justify-center pointer-events-none'
              : 'relative z-10 w-full max-w-[680px] flex justify-center pointer-events-none'
          }
          className="p-1.5"
          onDismiss={resetAndClose}
          ariaLabel="Quick capture composer"
        >
          {({ startDrag }) => (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                submitEntry();
              }}
              className="flex flex-col"
            >
              {/* Top Mode Bar */}
              <div
                onPointerDown={startDrag}
                className="flex items-center justify-between gap-2 px-1 py-1 touch-none sm:touch-auto select-none sm:select-auto"
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <SegmentedControl<PrimaryTab>
                    layoutId="qc-primary-tab"
                    ariaLabel="Entry type"
                    value={isOverflowTab ? ('__none__' as PrimaryTab) : (tab as PrimaryTab)}
                    onChange={(next) => {
                      setTab(next);
                      setErrorMsg('');
                      setMenuOpen(false);
                    }}
                    options={[
                      { id: 'task', label: 'Task' },
                      { id: 'inbox', label: 'Note' },
                      { id: 'ai', label: 'AI' },
                    ]}
                  />
                  {isOverflowTab && activeOverflowLabel && (
                    <Chip active shape="pill" label={activeOverflowLabel} />
                  )}
                  <div ref={menuRef} className="relative">
                    <IconButton
                      size="sm"
                      pill
                      active={menuOpen}
                      aria-label="More capture types"
                      aria-haspopup="menu"
                      aria-expanded={menuOpen}
                      onClick={() => setMenuOpen((v) => !v)}
                    >
                      <MoreHorizontal className="h-4 w-4" strokeWidth={1.5} />
                    </IconButton>
                    {menuOpen && (
                      <div
                        role="menu"
                        className="absolute left-0 mt-1.5 w-44 rounded-xl border border-[var(--border-default)] bg-[var(--bg-floating)] p-1 z-30 space-y-0.5"
                      >
                        {overflowTabs.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setTab(item.id);
                              setErrorMsg('');
                              setMenuOpen(false);
                            }}
                            className={`flex h-8 w-full items-center gap-2 rounded-md px-2 text-left text-[13px] font-medium transition-colors cursor-pointer ${
                              tab === item.id
                                ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            <IconTile
                              entity={
                                item.id === 'finance'
                                  ? 'finance'
                                  : item.id === 'client'
                                    ? 'agency'
                                    : 'life'
                              }
                              size="xs"
                              icon={
                                item.id === 'finance' ? (
                                  <Wallet className="h-3 w-3" />
                                ) : item.id === 'client' ? (
                                  <Briefcase className="h-3 w-3" />
                                ) : (
                                  <CheckSquare className="h-3 w-3" />
                                )
                              }
                            />
                            <span>{item.label}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-0.5">
                  <IconButton
                    size="sm"
                    onClick={() => setExpanded((v) => !v)}
                    aria-label={expanded ? 'Compact composer' : 'Expand composer'}
                    className="hidden sm:inline-flex"
                  >
                    {expanded ? (
                      <Minimize2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                    ) : (
                      <Maximize2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                    )}
                  </IconButton>
                  <IconButton
                    size="sm"
                    onClick={resetAndClose}
                    aria-label="Close quick capture modal"
                  >
                    <X className="h-4 w-4" strokeWidth={1.5} />
                  </IconButton>
                </div>
              </div>

              {/* Composer Body */}
              <div className="px-2.5 py-2 space-y-2.5 overflow-y-auto">
                <div className="flex items-center gap-1.5">
                  <Chip
                    icon={
                      tab === 'ai' ? (
                        <Sparkles className="h-3 w-3 text-[var(--accent-primary)]" />
                      ) : (
                        <span
                          aria-hidden="true"
                          style={{ backgroundColor: `var(--entity-${VIEW_ENTITY_TONE[activeView] ?? 'accent'})` }}
                          className="h-1.5 w-1.5 rounded-full"
                        />
                      )
                    }
                    label={VIEW_LABELS[activeView] ?? 'Workspace'}
                  />
                </div>

                <label htmlFor="qc-title" className="sr-only">
                  {tab === 'client' ? 'Contact name' : tab === 'ai' ? 'Assistant prompt' : 'Title'}
                </label>
                <textarea
                  ref={textareaRef}
                  id="qc-title"
                  rows={2}
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    if (errorMsg) setErrorMsg('');
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      submitEntry();
                    }
                  }}
                  placeholder={placeholderByTab[tab]}
                  className="w-full resize-none bg-transparent text-[14px] leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                />

                {tab === 'finance' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      id="qc-amount"
                      type="number"
                      step="0.01"
                      aria-label={`Amount in ${currencyMeta.code}`}
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      placeholder={`Amount (${currencyMeta.code} ${currencyMeta.symbol.trim()})`}
                      className="ui-input h-8 px-2.5 font-mono text-[13px]"
                    />
                    <input
                      id="qc-fincat"
                      type="text"
                      aria-label="Category"
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      placeholder="Category (optional)"
                      className="ui-input h-8 px-2.5 text-[13px]"
                    />
                  </div>
                )}

                {tab === 'client' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      id="qc-comp"
                      type="text"
                      aria-label="Company or brand"
                      value={company}
                      onChange={(e) => setCompany(e.target.value)}
                      placeholder="Company or brand"
                      className="ui-input h-8 px-2.5 text-[13px]"
                    />
                    <input
                      id="qc-mval"
                      type="number"
                      aria-label={`Monthly value in ${currencyMeta.code}`}
                      value={monthlyValue}
                      onChange={(e) => setMonthlyValue(e.target.value)}
                      placeholder={`Monthly value (${currencyMeta.code})`}
                      className="ui-input h-8 px-2.5 font-mono text-[13px]"
                    />
                  </div>
                )}

                {/* Secondary Fields Disclosure */}
                <CollapsiblePanel open={moreOpen}>
                  <div className="space-y-2 border-t border-[var(--border-subtle)] pt-2">
                    {tab === 'task' && (
                      <div className="flex flex-wrap items-center gap-2">
                        <PillSelect
                          id="qc-area"
                          aria-label="Life area"
                          value={areaId || getDefaultAreaForDomain(domain)}
                          onChange={(e) => setAreaId(e.target.value)}
                          options={LIFE_AREAS.map((area) => ({ value: area.id, label: area.name }))}
                        />
                        {domain === 'student' && academicsEnabled && (
                          <label className="inline-flex items-center gap-1.5 text-[12px] text-[var(--text-secondary)] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={isExam}
                              onChange={(e) => setIsExam(e.target.checked)}
                              className="accent-[var(--accent-primary)]"
                            />
                            <span>Exam or major assessment</span>
                          </label>
                        )}
                      </div>
                    )}

                    {tab === 'inbox' && (
                      <textarea
                        id="qc-body"
                        rows={3}
                        aria-label="Note details"
                        value={body}
                        onChange={(e) => setBody(e.target.value)}
                        placeholder="Additional details..."
                        className="ui-input w-full px-2.5 py-1.5 text-[13px]"
                      />
                    )}

                    {tab === 'client' && (
                      <input
                        id="qc-srv"
                        type="text"
                        aria-label="Service scope"
                        value={serviceType}
                        onChange={(e) => setServiceType(e.target.value)}
                        placeholder="Service scope (optional)"
                        className="ui-input h-8 w-full px-2.5 text-[13px]"
                      />
                    )}
                  </div>
                </CollapsiblePanel>

                {errorMsg && (
                  <p role="alert" className="text-[12px] font-medium text-[var(--semantic-danger)]">
                    {errorMsg}
                  </p>
                )}
              </div>

              {/* Bottom Pill Row & Round Send Button */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] px-1.5 pt-2 pb-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  {tab === 'task' && (
                    <>
                      <DatePill
                        id="qc-due"
                        ariaLabel="Due date"
                        value={dueDate}
                        onChange={setDueDate}
                      />
                      <PillSelect
                        id="qc-priority"
                        aria-label="Priority"
                        value={priority}
                        onChange={(e) => setPriority(e.target.value as TaskPriority)}
                        options={[
                          { value: 'now', label: 'Now' },
                          { value: 'high', label: 'High' },
                          { value: 'normal', label: 'Normal' },
                          { value: 'quick', label: 'Quick' },
                        ]}
                      />
                      <PillSelect
                        id="qc-domain"
                        aria-label="Domain"
                        value={domain}
                        onChange={(e) => {
                          const nextDomain = e.target.value as DomainType;
                          setDomain(nextDomain);
                          setAreaId(getDefaultAreaForDomain(nextDomain));
                        }}
                        options={[
                          { value: 'life', label: 'Personal' },
                          ...(academicsEnabled ? [{ value: 'student', label: 'Academics' }] : []),
                          ...(agencyEnabled ? [{ value: 'agency', label: 'Agency' }] : []),
                        ]}
                      />
                      <Chip
                        active={moreOpen}
                        onClick={() => setMoreOpen((v) => !v)}
                        label="More"
                      />
                    </>
                  )}

                  {tab === 'inbox' && (
                    <>
                      <PillSelect
                        id="qc-vkind"
                        aria-label="Note type"
                        value={vaultKind}
                        onChange={(e) => setVaultKind(e.target.value as VaultKind)}
                        options={[
                          { value: 'inbox', label: 'Inbox' },
                          { value: 'note', label: 'Note' },
                          { value: 'idea', label: 'Idea' },
                          { value: 'resource', label: 'Resource' },
                          { value: 'book', label: 'Reading' },
                          { value: 'journal', label: 'Journal' },
                          { value: 'health', label: 'Health' },
                        ]}
                      />
                      <input
                        id="qc-topic"
                        type="text"
                        aria-label="Topic"
                        value={topic}
                        onChange={(e) => setTopic(e.target.value)}
                        placeholder="Topic"
                        className="h-6 w-28 rounded-md border border-[var(--border-default)] bg-transparent px-2 text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--border-strong)]"
                      />
                      <Chip
                        active={moreOpen}
                        onClick={() => setMoreOpen((v) => !v)}
                        label="More"
                      />
                    </>
                  )}

                  {tab === 'ai' && (
                    <span className="px-1 text-[12px] text-[var(--text-muted)]">
                      Sends to ORYN Assistant
                    </span>
                  )}

                  {tab === 'habit' && (
                    <>
                      <PillSelect
                        id="qc-hcat"
                        aria-label="Habit category"
                        value={habitCategory}
                        onChange={(e) => setHabitCategory(e.target.value)}
                        options={[
                          { value: 'Productivity', label: 'Productivity' },
                          { value: 'Sleep', label: 'Sleep' },
                          { value: 'Fitness', label: 'Fitness' },
                          { value: 'Health', label: 'Health' },
                          { value: 'Career', label: 'Career' },
                          { value: 'Study', label: 'Study' },
                        ]}
                      />
                      <PillSelect
                        id="qc-hpol"
                        aria-label="Habit type"
                        value={polarity}
                        onChange={(e) => setPolarity(e.target.value as HabitPolarity)}
                        options={[
                          { value: 'good', label: 'Build habit' },
                          { value: 'bad', label: 'Break habit' },
                        ]}
                      />
                    </>
                  )}

                  {tab === 'client' && (
                    <>
                      <PillSelect
                        id="qc-stage"
                        aria-label="Pipeline stage"
                        value={stage}
                        onChange={(e) => setStage(e.target.value as ClientStage)}
                        options={[
                          { value: 'lead', label: 'Lead' },
                          { value: 'discovery', label: 'Discovery' },
                          { value: 'proposal', label: 'Proposal' },
                          { value: 'active', label: 'Active' },
                        ]}
                      />
                      <Chip
                        active={moreOpen}
                        onClick={() => setMoreOpen((v) => !v)}
                        label="More"
                      />
                    </>
                  )}

                  {tab === 'finance' && (
                    <>
                      <PillSelect
                        id="qc-txtype"
                        aria-label="Transaction type"
                        value={txType}
                        onChange={(e) => setTxType(e.target.value as FinanceTxType)}
                        options={[
                          { value: 'expense', label: 'Expense' },
                          { value: 'income', label: 'Income' },
                        ]}
                      />
                      <DatePill
                        id="qc-findate"
                        ariaLabel="Transaction date"
                        value={dueDate}
                        onChange={setDueDate}
                      />
                    </>
                  )}
                </div>

                <button
                  type="submit"
                  aria-label={tab === 'ai' ? 'Ask ORYN Assistant' : 'Save to Workspace'}
                  disabled={!title.trim()}
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--text-primary)] text-[var(--bg-canvas)] transition-opacity hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <ArrowUp className="h-4 w-4" strokeWidth={2} />
                </button>
              </div>
            </form>
          )}
        </SwipeToDismissSheet>
      )}
    </AnimatePresence>
  );
};
