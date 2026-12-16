import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Briefcase, CalendarClock, Check, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import { AgencyClient, ClientStage, CurrencyCode, TaskItem } from '../types/os';
import {
  calculateAgencyMetrics,
  convertCurrencyAmount,
  formatCurrency,
  getCurrencyMeta,
  makeSafeId,
  toLocalIsoDate,
} from '../utils/osLogic';
import { SPRING_SNAPPY } from '../utils/motionConfig';
import { CollapsiblePanel, MotionProgressBar, SegmentedControl } from './MotionPrimitives';
import { AgencyDealFunnelDiagram, AgencyPipelineChart } from './VisualCharts';
import {
  ActionButton,
  Avatar,
  DatePill,
  EmptyState,
  HeroMetricsRow,
  PillSelect,
  SectionHeader,
  StatusGlyph,
  ViewHeader,
} from './DesignSystem';

interface AgencyOsViewProps {
  clients: AgencyClient[];
  tasks: TaskItem[];
  currencyCode: CurrencyCode;
  onAddClient: (client: AgencyClient) => void;
  onUpdateClientStage: (clientId: string, stage: ClientStage) => void;
  onUpdateClient: (clientId: string, patch: Partial<AgencyClient>) => void;
  onDeleteClient: (clientId: string) => void;
  onToggleTask: (taskId: string) => void;
  onUpdateTask: (taskId: string, patch: Partial<TaskItem>) => void;
  onAddTask: (task: TaskItem) => void;
}

const STAGES: { id: ClientStage; label: string }[] = [
  { id: 'lead', label: 'Lead' },
  { id: 'discovery', label: 'Discovery' },
  { id: 'proposal', label: 'Proposal' },
  { id: 'active', label: 'Active retainer' },
  { id: 'completed', label: 'Completed' },
];

const FUNNEL_STAGES: { id: ClientStage; label: string }[] = STAGES.slice(0, 4);

const STAGE_SELECT_OPTIONS = STAGES.map((st) => ({ value: st.id, label: st.label }));

export const AgencyOsView: React.FC<AgencyOsViewProps> = ({
  clients,
  tasks,
  currencyCode,
  onAddClient,
  onUpdateClientStage,
  onUpdateClient,
  onDeleteClient,
  onToggleTask,
  onUpdateTask,
  onAddTask,
}) => {
  const todayIso = toLocalIsoDate();
  const nextSevenDaysDate = new Date(`${todayIso}T00:00:00Z`);
  nextSevenDaysDate.setUTCDate(nextSevenDaysDate.getUTCDate() + 7);
  const nextSevenDaysIso = nextSevenDaysDate.toISOString().slice(0, 10);
  const currencyMeta = getCurrencyMeta(currencyCode);
  const metrics = useMemo(() => calculateAgencyMetrics(clients), [clients]);
  const agencyTasks = tasks.filter((t) => t.domain === 'agency');
  const mrrTarget = useMemo(() => convertCurrencyAmount(5000, 'USD', currencyCode), [currencyCode]);

  const [pipelineMode, setPipelineMode] = useState<'board' | 'table'>('board');
  const [stageFilter, setStageFilter] = useState<'all' | ClientStage>('all');
  const [clientSearch, setClientSearch] = useState('');
  const [showClientForm, setShowClientForm] = useState(false);
  const newClientInputRef = useRef<HTMLInputElement | null>(null);
  const editClientInputRef = useRef<HTMLInputElement | null>(null);
  const editTaskInputRef = useRef<HTMLInputElement | null>(null);
  const [name, setName] = useState('');
  const [company, setCompany] = useState('');
  const [serviceType, setServiceType] = useState('Web Design & Funnel Ops');
  const [monthlyValue, setMonthlyValue] = useState(() =>
    String(convertCurrencyAmount(1800, 'USD', currencyCode)),
  );
  const [nextAction, setNextAction] = useState('');
  const [nextActionDate, setNextActionDate] = useState(todayIso);
  const [err, setErr] = useState('');

  const [deliverableTitle, setDeliverableTitle] = useState('');
  const [deliverableClientId, setDeliverableClientId] = useState('');
  const [deliverableDueDate, setDeliverableDueDate] = useState(todayIso);

  const [editingClientId, setEditingClientId] = useState<string | null>(null);
  const [editCompany, setEditCompany] = useState('');
  const [editContactName, setEditContactName] = useState('');
  const [editService, setEditService] = useState('');
  const [editMonthlyValue, setEditMonthlyValue] = useState('0');
  const [editNextAction, setEditNextAction] = useState('');
  const [editNextActionDate, setEditNextActionDate] = useState(todayIso);

  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editTaskTitle, setEditTaskTitle] = useState('');
  const [editTaskDue, setEditTaskDue] = useState(todayIso);

  useEffect(() => {
    if (showClientForm) newClientInputRef.current?.focus({ preventScroll: true });
  }, [showClientForm]);
  useEffect(() => {
    if (editingClientId) editClientInputRef.current?.focus({ preventScroll: true });
  }, [editingClientId]);
  useEffect(() => {
    if (editingTaskId) editTaskInputRef.current?.focus({ preventScroll: true });
  }, [editingTaskId]);

  const beginEditClient = (client: AgencyClient) => {
    setEditingClientId(client.id);
    setEditCompany(client.company);
    setEditContactName(client.name);
    setEditService(client.serviceType);
    setEditMonthlyValue(String(client.monthlyValue));
    setEditNextAction(client.nextAction);
    setEditNextActionDate(client.nextActionDate || todayIso);
  };

  const saveEditClient = (clientId: string) => {
    const cleanCompany = editCompany.trim();
    if (!cleanCompany) {
      setEditingClientId(null);
      return;
    }
    onUpdateClient(clientId, {
      company: cleanCompany,
      name: editContactName.trim() || 'Contact',
      serviceType: editService.trim() || 'Retainer',
      monthlyValue: Math.max(0, Number(editMonthlyValue) || 0),
      nextAction: editNextAction.trim() || 'Follow up',
      nextActionDate: editNextActionDate || todayIso,
    });
    setEditingClientId(null);
  };

  const beginEditTask = (task: TaskItem) => {
    setEditingTaskId(task.id);
    setEditTaskTitle(task.title);
    setEditTaskDue(task.dueDate);
  };

  const saveEditTask = (taskId: string) => {
    const clean = editTaskTitle.trim();
    if (!clean) {
      setEditingTaskId(null);
      return;
    }
    onUpdateTask(taskId, {
      title: clean,
      dueDate: editTaskDue || todayIso,
    });
    setEditingTaskId(null);
  };

  const visibleClients = clients.filter((c) => {
    if (stageFilter !== 'all' && c.stage !== stageFilter) return false;
    const q = clientSearch.trim().toLowerCase();
    return !q || (c.company + ' ' + c.name + ' ' + c.serviceType + ' ' + c.nextAction).toLowerCase().includes(q);
  });

  const mrrProgressPct = Math.min(
    100,
    mrrTarget <= 0 ? 0 : Math.round((metrics.monthlyRecurringRevenue / mrrTarget) * 100),
  );

  // Weighted pipeline projection (proposal 55%, discovery 30%, lead 15%)
  const weightedPipeline = useMemo(() => {
    return Math.round(
      clients.reduce((sum, c) => {
        if (c.stage === 'proposal') return sum + c.monthlyValue * 0.55;
        if (c.stage === 'discovery') return sum + c.monthlyValue * 0.3;
        if (c.stage === 'lead') return sum + c.monthlyValue * 0.15;
        return sum;
      }, 0),
    );
  }, [clients]);

  const projectedRunRate = metrics.monthlyRecurringRevenue + weightedPipeline;
  const followUpClients = useMemo(
    () =>
      clients
        .filter((client) => client.stage !== 'completed' && client.nextActionDate)
        .sort((a, b) => a.nextActionDate.localeCompare(b.nextActionDate)),
    [clients],
  );
  const overdueFollowUps = followUpClients.filter((client) => client.nextActionDate < todayIso);
  const dueTodayFollowUps = followUpClients.filter((client) => client.nextActionDate === todayIso);
  const upcomingFollowUps = followUpClients.filter(
    (client) => client.nextActionDate > todayIso && client.nextActionDate <= nextSevenDaysIso,
  );

  const hasQueuedFollowUp = (client: AgencyClient) =>
    agencyTasks.some(
      (task) =>
        task.clientId === client.id &&
        task.status !== 'done' &&
        task.title === `${client.nextAction} — ${client.company}`,
    );

  const createClientFollowUp = (client: AgencyClient) => {
    if (hasQueuedFollowUp(client)) return;
    onAddTask({
      id: makeSafeId('task'),
      title: `${client.nextAction} — ${client.company}`,
      domain: 'agency',
      status: 'todo',
      priority: client.nextActionDate < todayIso ? 'high' : 'normal',
      dueDate: client.nextActionDate || todayIso,
      areaId: 'business_agency',
      clientId: client.id,
      isExam: false,
    });
  };

  const getNextStage = (stage: ClientStage): ClientStage | null => {
    const idx = STAGES.findIndex((s) => s.id === stage);
    if (idx === -1 || idx >= STAGES.length - 1) return null;
    return STAGES[idx + 1].id;
  };

  const handleAddClient = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !company.trim()) {
      setErr('Enter both contact name and company.');
      return;
    }
    setErr('');
    onAddClient({
      id: makeSafeId('client'),
      name: name.trim(),
      company: company.trim(),
      serviceType: serviceType.trim() || 'Retainer',
      stage: 'lead',
      monthlyValue: Math.max(0, Number(monthlyValue) || 0),
      nextAction: nextAction.trim() || 'Send Loom audit & outreach email',
      nextActionDate: nextActionDate || todayIso,
    });
    setName('');
    setCompany('');
    setNextAction('');
    setNextActionDate(todayIso);
    setShowClientForm(false);
  };

  const handleAddDeliverable = (e: React.FormEvent) => {
    e.preventDefault();
    if (!deliverableTitle.trim()) return;
    onAddTask({
      id: makeSafeId('task'),
      title: deliverableTitle.trim(),
      domain: 'agency',
      status: 'todo',
      priority: 'high',
      dueDate: deliverableDueDate || todayIso,
      areaId: 'business_agency',
      clientId: deliverableClientId || undefined,
      isExam: false,
    });
    setDeliverableTitle('');
  };

  const clientSelectOptions = useMemo(
    () => [
      { value: '', label: 'General agency work' },
      ...clients
        .filter((client) => client.stage !== 'completed')
        .map((client) => ({ value: client.id, label: client.company })),
    ],
    [clients],
  );

  return (
    <div className="oryn-module oryn-module--agency oryn-doc-wide space-y-8 pb-12">
      <ViewHeader
        entity="agency"
        icon={<Briefcase className="h-5 w-5" strokeWidth={1.6} />}
        title="Agency"
        subtitle="Pipeline, retainers, deliverables and the next client action."
        rightSlot={
          <ActionButton
            variant={showClientForm ? 'secondary' : 'primary'}
            size="sm"
            onClick={() => setShowClientForm((v) => !v)}
            aria-expanded={showClientForm}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{showClientForm ? 'Close' : 'Add lead'}</span>
          </ActionButton>
        }
      />

      {/* Key Metrics + MRR Goal */}
      <section aria-label="Agency Metrics" className="space-y-3">
        <HeroMetricsRow
          items={[
            {
              label: 'Active retainer MRR',
              value: formatCurrency(metrics.monthlyRecurringRevenue, currencyCode),
              testId: 'agency-mrr',
              subtext: `${mrrProgressPct}% of target`,
            },
            {
              label: 'Open pipeline',
              value: formatCurrency(metrics.pipelineValue, currencyCode),
              testId: 'agency-pipeline',
              subtext: `${formatCurrency(weightedPipeline, currencyCode)} weighted`,
            },
            {
              label: 'Active retainers',
              value: String(metrics.activeRetainers),
              subtext: 'Recurring contracts',
            },
            {
              label: 'Deals in funnel',
              value: String(metrics.leadsCount),
              subtext: 'Lead to proposal',
            },
          ]}
        />

        <div className="flex flex-col gap-2 border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center justify-between gap-2 sm:justify-start">
            <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
              MRR target
            </span>
            <span className="font-mono text-xs tabular-nums text-[var(--text-primary)] whitespace-nowrap shrink-0">
              {formatCurrency(metrics.monthlyRecurringRevenue, currencyCode)} /{' '}
              {formatCurrency(mrrTarget, currencyCode)}
            </span>
          </div>
          <div className="flex flex-1 items-center gap-2.5 sm:max-w-md">
            <div className="flex-1">
              <MotionProgressBar percent={mrrProgressPct} accent="agency" heightClass="h-1" />
            </div>
            <span className="shrink-0 font-mono text-xs font-medium tabular-nums text-[var(--text-primary)]">
              {mrrProgressPct}%
            </span>
          </div>
        </div>
      </section>

      {/* Deal Pipeline Funnel & Weighted Value Flow */}
      <AgencyDealFunnelDiagram
        clients={clients}
        currencyCode={currencyCode}
        activeStageFilter={stageFilter}
        onSelectStage={setStageFilter}
      />

      <section className="space-y-3">
        <div className="flex items-baseline justify-between gap-2"><div><h2 className="text-[15px] font-semibold text-[var(--text-primary)]">Client pipeline</h2><p className="text-[11px] text-[var(--text-muted)]">Move real client records forward one stage at a time.</p></div><span className="font-mono text-[11px] text-[var(--text-muted)]">{clients.length} total</span></div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-5">
          {([
            { id: 'lead', label: 'Lead', next: 'discovery' },
            { id: 'discovery', label: 'Discovery', next: 'proposal' },
            { id: 'proposal', label: 'Proposal', next: 'active' },
            { id: 'active', label: 'Retainer', next: 'completed' },
            { id: 'completed', label: 'Closed', next: 'lead' },
          ] as const).map((stage) => {
            const items = clients.filter((client) => client.stage === stage.id);
            const total = items.reduce((sum, client) => sum + client.monthlyValue, 0);
            return <div key={stage.id} className="min-h-[150px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-3 py-2.5"><div><h3 className="text-[11px] font-semibold text-[var(--text-primary)]">{stage.label}</h3><p className="font-mono text-[10px] text-[var(--text-muted)]">{formatCurrency(total, currencyCode, { compact: true })}/mo</p></div><span className="font-mono text-[12px] tabular-nums text-[var(--text-secondary)]">{items.length}</span></div>
              <div className="space-y-2 p-2">
                {items.length ? items.map((client) => <article key={client.id} className="space-y-2 border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2.5">
                  <div className="min-w-0"><p className="truncate text-[12px] font-medium text-[var(--text-primary)]">{client.company}</p><p className="truncate text-[10px] text-[var(--text-muted)]">{client.name} · {client.nextActionDate || 'No follow-up date'}</p></div>
                  <div className="flex items-center justify-between gap-2"><span className="font-mono text-[11px] tabular-nums text-[var(--text-secondary)]">{formatCurrency(client.monthlyValue, currencyCode)}/mo</span><button type="button" onClick={() => onUpdateClientStage(client.id, stage.next)} className="text-[10px] font-medium text-[var(--accent-primary)] hover:underline">{stage.id === 'completed' ? 'Reopen →' : stage.id === 'active' ? 'Close →' : 'Advance →'}</button></div>
                </article>) : <p className="px-1 py-3 text-[10px] text-[var(--text-faint)]">No clients in stage.</p>}
              </div>
            </div>;
          })}
        </div>
      </section>

      {/* Retainer Flow + Pipeline Distribution */}
      <section className="grid grid-cols-1 border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y lg:grid-cols-12 lg:divide-x lg:divide-y-0 divide-[var(--border-subtle)]">
        <div className="min-w-0 space-y-3 p-4 lg:col-span-7">
          <SectionHeader
            title="Retainer & pipeline flow"
            subtitle={`Contract yield flowing into projected monthly run-rate (${currencyMeta.code}).`}
            rightSlot={
              <span className="font-mono text-xs font-medium tabular-nums text-[var(--text-primary)]">
                {formatCurrency(projectedRunRate, currencyCode)}/mo
              </span>
            }
          />

          <div className="overflow-x-auto border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2">
            <svg
              viewBox="0 0 600 132"
              className="block h-[132px] w-full min-w-[480px] select-none"
              role="img"
              aria-label="Retainer and pipeline run-rate flow diagram"
            >
              <path
                d="M 164 38 C 224 38, 232 66, 282 66"
                fill="none"
                stroke="var(--entity-agency)"
                strokeOpacity="0.3"
                strokeWidth="1.5"
              />
              <path
                d="M 164 38 C 224 38, 232 66, 282 66"
                fill="none"
                stroke="var(--entity-agency)"
                strokeWidth="1.5"
                strokeDasharray="6 6"
                className="animate-conduit-flow"
              />
              <path
                d="M 164 94 C 224 94, 232 66, 282 66"
                fill="none"
                stroke="var(--border-strong)"
                strokeWidth="1.5"
                strokeDasharray="3 3"
              />
              <path
                d="M 398 66 L 444 66"
                fill="none"
                stroke="var(--text-primary)"
                strokeOpacity="0.28"
                strokeWidth="1.5"
              />
              <path
                d="M 398 66 L 444 66"
                fill="none"
                stroke="var(--text-primary)"
                strokeWidth="1.5"
                strokeDasharray="5 5"
                className="animate-conduit-flow"
              />

              <circle cx="226" cy="52" r="2.5" fill="var(--entity-agency)" />
              <circle cx="226" cy="80" r="2.2" fill="var(--text-muted)" />
              <circle cx="421" cy="66" r="2.5" fill="var(--text-primary)" />

              {/* Left Node 1: Active Retainers */}
              <g
                onClick={() => setStageFilter(stageFilter === 'active' ? 'all' : 'active')}
                className="cursor-pointer"
              >
                <rect
                  x="10"
                  y="14"
                  width="154"
                  height="48"
                  rx="6"
                  fill="var(--bg-surface)"
                  stroke={stageFilter === 'active' ? 'var(--entity-agency)' : 'var(--border-default)'}
                  strokeWidth={stageFilter === 'active' ? '1.5' : '1'}
                />
                <text x="20" y="33" fontSize="11" fontWeight="500" fill="var(--text-muted)">
                  Active MRR ({metrics.activeRetainers})
                </text>
                <text
                  x="20"
                  y="51"
                  fontSize="13"
                  fontWeight="600"
                  className="font-mono tabular-nums"
                  fill="var(--text-primary)"
                >
                  {formatCurrency(metrics.monthlyRecurringRevenue, currencyCode, { compact: true })}
                </text>
              </g>

              {/* Left Node 2: Weighted Pipeline */}
              <g
                onClick={() => setStageFilter(stageFilter === 'proposal' ? 'all' : 'proposal')}
                className="cursor-pointer"
              >
                <rect
                  x="10"
                  y="70"
                  width="154"
                  height="48"
                  rx="6"
                  fill="var(--bg-surface)"
                  stroke={stageFilter === 'proposal' ? 'var(--text-primary)' : 'var(--border-default)'}
                  strokeWidth={stageFilter === 'proposal' ? '1.5' : '1'}
                />
                <text x="20" y="89" fontSize="11" fontWeight="500" fill="var(--text-muted)">
                  Weighted funnel
                </text>
                <text
                  x="20"
                  y="107"
                  fontSize="13"
                  fontWeight="600"
                  className="font-mono tabular-nums"
                  fill="var(--text-secondary)"
                >
                  +{formatCurrency(weightedPipeline, currencyCode, { compact: true })}
                </text>
              </g>

              {/* Center Node: Run Rate */}
              <rect
                x="282"
                y="41"
                width="116"
                height="50"
                rx="6"
                fill="var(--bg-surface)"
                stroke="var(--border-strong)"
                strokeWidth="1.2"
              />
              <text
                x="340"
                y="61"
                textAnchor="middle"
                fontSize="11"
                fontWeight="500"
                fill="var(--text-secondary)"
              >
                Run rate
              </text>
              <text
                x="340"
                y="79"
                textAnchor="middle"
                fontSize="12"
                fontWeight="600"
                className="font-mono tabular-nums"
                fill="var(--text-primary)"
              >
                {mrrProgressPct}% goal
              </text>

              {/* Right Node: Projected Balance */}
              <rect
                x="444"
                y="36"
                width="146"
                height="60"
                rx="6"
                fill="var(--bg-surface)"
                stroke="var(--border-strong)"
                strokeWidth="1"
              />
              <text x="456" y="57" fontSize="11" fontWeight="500" fill="var(--text-muted)">
                Projected / mo
              </text>
              <text
                x="456"
                y="79"
                fontSize="14"
                fontWeight="600"
                className="font-mono tabular-nums"
                fill="var(--text-primary)"
              >
                {formatCurrency(projectedRunRate, currencyCode, { compact: true })}
              </text>
            </svg>
          </div>
        </div>

        <div className="min-w-0 p-4 lg:col-span-5">
          <AgencyPipelineChart clients={clients} currencyCode={currencyCode} />
        </div>
      </section>

      {/* Client Follow-up Desk */}
      <section className="space-y-4 border-b border-[var(--border-subtle)] pb-8">
        <SectionHeader
          title="Client follow-up desk"
          subtitle="Turn the next commitment into a dated task. Existing queued follow-ups are not duplicated."
          rightSlot={
            <span className="text-xs text-[var(--text-muted)]">
              <span className="font-mono tabular-nums text-[var(--text-primary)]">{followUpClients.length}</span> scheduled
            </span>
          }
        />

        <div className="border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <div className="grid grid-cols-3 divide-x divide-[var(--border-subtle)] border-b border-[var(--border-subtle)]">
            <div className="px-4 py-3">
              <p className="text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
                Overdue
              </p>
              <p className="mt-1 font-mono text-lg font-semibold leading-none tabular-nums text-[var(--semantic-danger)]">
                {overdueFollowUps.length}
              </p>
            </div>
            <div className="px-4 py-3">
              <p className="text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
                Due today
              </p>
              <p className="mt-1 font-mono text-lg font-semibold leading-none tabular-nums text-[var(--text-primary)]">
                {dueTodayFollowUps.length}
              </p>
            </div>
            <div className="px-4 py-3">
              <p className="text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
                Next 7 days
              </p>
              <p className="mt-1 font-mono text-lg font-semibold leading-none tabular-nums text-[var(--text-primary)]">
                {upcomingFollowUps.length}
              </p>
            </div>
          </div>

          {followUpClients.length === 0 ? (
            <p className="px-4 py-4 text-xs text-[var(--text-muted)]">
              No dated client follow-ups yet. Add a next action and date to a lead.
            </p>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {followUpClients.slice(0, 6).map((client) => {
                const overdue = client.nextActionDate < todayIso;
                const isToday = client.nextActionDate === todayIso;
                const queued = hasQueuedFollowUp(client);
                return (
                  <div
                    key={client.id}
                    className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_148px] items-center gap-3 px-4 py-2.5 transition-colors hover:bg-[var(--bg-hover)]/40"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Avatar name={client.name || client.company} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate text-[13px] font-medium text-[var(--text-primary)]">
                            {client.company}
                          </p>
                          {overdue ? (
                            <span className="text-[11px] font-medium text-[var(--semantic-danger)]">
                              Overdue · <span className="font-mono tabular-nums">{client.nextActionDate}</span>
                            </span>
                          ) : isToday ? (
                            <span className="text-[11px] font-medium text-[var(--entity-agency)]">Due today</span>
                          ) : (
                            <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                              {client.nextActionDate}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">{client.nextAction}</p>
                      </div>
                    </div>
                    <div className="flex items-center justify-end sm:w-[148px] shrink-0">
                      <ActionButton
                        size="xs"
                        variant="secondary"
                        disabled={queued}
                        onClick={() => createClientFollowUp(client)}
                        className="w-full sm:w-[136px] justify-center"
                      >
                        <CalendarClock className="h-3.5 w-3.5" />
                        <span>{queued ? 'In task queue' : 'Create task'}</span>
                      </ActionButton>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Client Pipeline & CRM */}
      <section className="space-y-4 border-b border-[var(--border-subtle)] pb-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <SectionHeader
            title="Client pipeline"
            subtitle="Active accounts and prospects moving toward retainer."
          />

          <div className="flex flex-wrap items-center gap-1.5">
            <label className="relative min-w-[160px] flex-1 sm:flex-none">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="search"
                aria-label="Search clients"
                value={clientSearch}
                onChange={(e) => setClientSearch(e.target.value)}
                placeholder="Find a client…"
                className="ui-input w-full py-1.5 pl-8 pr-2.5 text-xs"
              />
            </label>

            {pipelineMode === 'table' && (
              <SegmentedControl
                layoutId="agency-stage-filter"
                ariaLabel="Filter pipeline by stage"
                value={stageFilter}
                onChange={setStageFilter}
                options={[
                  { id: 'all', label: 'All' },
                  ...STAGES.map((st) => ({ id: st.id, label: st.label })),
                ]}
              />
            )}

            <SegmentedControl
              layoutId="agency-mode-toggle"
              ariaLabel="Pipeline view mode"
              value={pipelineMode}
              onChange={setPipelineMode}
              options={[
                { id: 'table', label: 'Table' },
                { id: 'board', label: 'Board' },
              ]}
            />
          </div>
        </div>

        <CollapsiblePanel open={showClientForm}>
          <form
            onSubmit={handleAddClient}
            className="grid grid-cols-1 gap-2 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 sm:grid-cols-6"
          >
            <input
              ref={newClientInputRef}
              type="text"
              aria-label="Client contact name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contact name"
              className="ui-input px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              aria-label="Client company"
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              placeholder="Company / Brand"
              className="ui-input px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              aria-label="Service scope"
              value={serviceType}
              onChange={(e) => setServiceType(e.target.value)}
              placeholder="Service offer"
              className="ui-input px-2.5 py-1.5 text-xs"
            />
            <input
              type="number"
              aria-label="Monthly retainer value"
              value={monthlyValue}
              onChange={(e) => setMonthlyValue(e.target.value)}
              placeholder={`Monthly ${currencyMeta.symbol.trim()}`}
              className="ui-input px-2.5 py-1.5 font-mono text-xs tabular-nums"
            />
            <input
              type="text"
              aria-label="Next action"
              value={nextAction}
              onChange={(e) => setNextAction(e.target.value)}
              placeholder="Next action step"
              className="ui-input px-2.5 py-1.5 text-xs"
            />
            <DatePill
              ariaLabel="Next action due date"
              value={nextActionDate}
              onChange={setNextActionDate}
              className="w-full justify-between"
            />
            <div className="sm:col-span-6 flex items-center justify-end gap-2 pt-1">
              <ActionButton type="button" variant="ghost" size="sm" onClick={() => setShowClientForm(false)}>
                Cancel
              </ActionButton>
              <ActionButton type="submit" variant="primary" size="sm">
                <Plus className="h-3.5 w-3.5" />
                <span>Save lead</span>
              </ActionButton>
            </div>
            {err && (
              <p role="alert" className="text-xs text-[var(--semantic-danger)] sm:col-span-6">
                {err}
              </p>
            )}
          </form>
        </CollapsiblePanel>

        <AnimatePresence mode="wait" initial={false}>
        {pipelineMode === 'board' ? (
          <motion.div key="agency-pipeline-board" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -5 }} transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}>
          <LayoutGroup>
          <div className="grid grid-cols-1 divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)] sm:grid-cols-2 xl:grid-cols-4 xl:divide-x xl:divide-y-0">
            {FUNNEL_STAGES.map((col, idx) => {
              const colClients = visibleClients.filter((c) => c.stage === col.id);
              const colTotal = colClients.reduce((sum, c) => sum + c.monthlyValue, 0);
              return (
                <div
                  key={col.id}
                  className={`flex flex-col space-y-2 py-3 ${
                    idx === 0 ? 'xl:pr-4' : idx === FUNNEL_STAGES.length - 1 ? 'xl:pl-4' : 'xl:px-4'
                  } ${idx % 2 === 0 ? 'sm:pr-4 xl:pr-4' : 'sm:pl-4'}`}
                >
                  <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span
                        className="h-2 w-2 shrink-0 rounded-[2px]"
                        style={{
                          backgroundColor:
                            col.id === 'active' ? 'var(--entity-agency)' : 'var(--border-strong)',
                        }}
                        aria-hidden="true"
                      />
                      <h3 className="truncate text-xs font-medium text-[var(--text-primary)]">{col.label}</h3>
                    </div>
                    <span className="shrink-0 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                      {formatCurrency(colTotal, currencyCode)}/mo
                    </span>
                  </div>

                  <div className="flex-1 divide-y divide-[var(--border-subtle)]">
                    {colClients.length === 0 ? (
                      <p className="py-5 text-center text-xs text-[var(--text-muted)]">No deals</p>
                    ) : (
                      colClients.map((client) => {
                        const nextStage = getNextStage(client.stage);
                        return (
                          <motion.div layoutId={`agency-client-${client.id}`} key={client.id} whileHover={{ x: 2 }} transition={{ layout: { type: 'spring', stiffness: 440, damping: 36 }, duration: 0.16 }} className="space-y-2 py-2.5 first:pt-1">
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex min-w-0 items-center gap-2">
                                <Avatar name={client.name || client.company} size="sm" />
                                <div className="min-w-0">
                                  <p className="truncate text-xs font-medium text-[var(--text-primary)]">
                                    {client.company}
                                  </p>
                                  <p className="truncate text-[11px] text-[var(--text-muted)]">{client.name}</p>
                                </div>
                              </div>
                              <span className="shrink-0 font-mono text-xs font-medium tabular-nums text-[var(--text-primary)]">
                                {formatCurrency(client.monthlyValue, currencyCode)}
                              </span>
                            </div>

                            <p className="line-clamp-2 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                              {client.serviceType} · {client.nextAction}
                            </p>

                            <div className="flex items-center justify-between gap-1.5 pt-0.5">
                              <PillSelect
                                aria-label={`Pipeline stage for ${client.company}`}
                                value={client.stage}
                                onChange={(e) => onUpdateClientStage(client.id, e.target.value as ClientStage)}
                                options={STAGE_SELECT_OPTIONS}
                                containerClassName="min-w-0 flex-1"
                              />
                              <div className="flex shrink-0 items-center gap-1">
                                {nextStage && (
                                  <motion.button
                                    type="button"
                                    whileTap={{ scale: 0.92 }}
                                    transition={SPRING_SNAPPY}
                                    onClick={() => onUpdateClientStage(client.id, nextStage)}
                                    title="Advance to next stage"
                                    aria-label={`Advance ${client.company} to ${nextStage}`}
                                    className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[var(--border-subtle)] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                                  >
                                    <ArrowRight className="h-3.5 w-3.5" />
                                  </motion.button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => onDeleteClient(client.id)}
                                  aria-label={`Delete client ${client.company}`}
                                  className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--semantic-danger-soft)] hover:text-[var(--semantic-danger)]"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          </motion.div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          </LayoutGroup>
          </motion.div>
        ) : visibleClients.length === 0 ? (
          <EmptyState
            artwork="agency"
            icon={<Briefcase className="h-4 w-4" />}
            title="No clients in this stage"
            description="Switch the stage filter or add a new lead to populate your pipeline."
          />
        ) : (
          <motion.div key="agency-pipeline-table" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -5 }} transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}>
          <div className="overflow-x-auto border-y border-[var(--border-subtle)]">
            <table className="oryn-table w-full min-w-[680px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[11px] font-medium text-[var(--text-muted)]">
                  <th className="sticky left-0 z-20 min-w-[180px] border-r border-[var(--border-subtle)] bg-[var(--bg-canvas)] py-2 pl-2 pr-3 font-medium">
                    Client / Brand
                  </th>
                  <th className="px-3 py-2 font-medium">Service offer</th>
                  <th className="px-3 py-2 font-medium">Stage</th>
                  <th className="px-3 py-2 text-right font-medium">Monthly value</th>
                  <th className="px-3 py-2 font-medium">Next action</th>
                  <th className="py-2 pl-2 pr-2 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
                {visibleClients.map((client) => {
                  const isEditing = editingClientId === client.id;
                  return (
                    <tr key={client.id} className="group transition-colors hover:bg-[var(--bg-hover)]">
                      <td className="sticky left-0 z-10 min-w-[180px] border-r border-[var(--border-subtle)] bg-[var(--bg-canvas)] py-2.5 pl-2 pr-3 transition-colors group-hover:bg-[var(--bg-hover)]">
                        {isEditing ? (
                          <div className="space-y-1">
                            <input
                              ref={editClientInputRef}
                              type="text"
                              aria-label={`Edit company for ${client.company}`}
                              value={editCompany}
                              onChange={(e) => setEditCompany(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  saveEditClient(client.id);
                                } else if (e.key === 'Escape') {
                                  setEditingClientId(null);
                                }
                              }}
                              className="ui-input w-full px-2 py-1 text-xs font-medium"
                            />
                            <input
                              type="text"
                              aria-label={`Edit contact name for ${client.company}`}
                              value={editContactName}
                              onChange={(e) => setEditContactName(e.target.value)}
                              className="ui-input w-full px-2 py-1 text-[11px]"
                            />
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => beginEditClient(client)}
                            title="Click to edit client"
                            className="group/btn flex items-center gap-2 text-left"
                          >
                            <Avatar name={client.name || client.company} size="sm" />
                            <div className="min-w-0">
                              <p className="truncate font-medium text-[var(--text-primary)] group-hover/btn:underline">
                                {client.company}
                              </p>
                              <p className="truncate text-[11px] text-[var(--text-muted)]">{client.name}</p>
                            </div>
                          </button>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-[var(--text-secondary)]">
                        {isEditing ? (
                          <input
                            type="text"
                            aria-label={`Edit service offer for ${client.company}`}
                            value={editService}
                            onChange={(e) => setEditService(e.target.value)}
                            className="ui-input w-full px-2 py-1 text-xs"
                          />
                        ) : (
                          client.serviceType
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <PillSelect
                          aria-label={`Pipeline stage for ${client.company}`}
                          value={client.stage}
                          onChange={(e) => onUpdateClientStage(client.id, e.target.value as ClientStage)}
                          options={STAGE_SELECT_OPTIONS}
                          className={
                            client.stage === 'active'
                              ? 'border-[var(--entity-agency-border)] text-[var(--entity-agency)]'
                              : ''
                          }
                        />
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-medium tabular-nums text-[var(--text-primary)]">
                        {isEditing ? (
                          <input
                            type="number"
                            aria-label={`Edit monthly value for ${client.company}`}
                            value={editMonthlyValue}
                            onChange={(e) => setEditMonthlyValue(e.target.value)}
                            className="ui-input w-24 px-2 py-1 text-right font-mono text-xs tabular-nums"
                          />
                        ) : (
                          `${formatCurrency(client.monthlyValue, currencyCode)}/mo`
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-[var(--text-secondary)]">
                        {isEditing ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              aria-label={`Edit next action for ${client.company}`}
                              value={editNextAction}
                              onChange={(e) => setEditNextAction(e.target.value)}
                              className="ui-input min-w-[140px] flex-1 px-2 py-1 text-xs"
                            />
                            <DatePill
                              ariaLabel={`Edit next action date for ${client.company}`}
                              value={editNextActionDate}
                              onChange={setEditNextActionDate}
                              align="right"
                            />
                          </div>
                        ) : (
                          <>
                            <span>{client.nextAction}</span>
                            {client.nextActionDate && (
                              <span className="ml-2 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                                {client.nextActionDate}
                              </span>
                            )}
                          </>
                        )}
                      </td>
                      <td className="whitespace-nowrap py-2.5 pl-2 pr-2 text-right">
                        {isEditing ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => saveEditClient(client.id)}
                              aria-label={`Save client ${client.company}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--semantic-success)] transition-colors hover:bg-[var(--bg-hover)]"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingClientId(null)}
                              aria-label={`Cancel editing ${client.company}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => beginEditClient(client)}
                              aria-label={`Edit client ${client.company}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--text-muted)] transition-all hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] sm:opacity-0 sm:group-hover:opacity-100"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteClient(client.id)}
                              aria-label={`Delete client ${client.company}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--semantic-danger-soft)] hover:text-[var(--semantic-danger)]"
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
          </motion.div>
        )}
        </AnimatePresence>
      </section>

      {/* Deliverables Queue */}
      <section className="space-y-4">
        <SectionHeader
          title="Agency deliverables"
          subtitle="Client sprints, audits, and outreach execution queue."
        />
        <form
          onSubmit={handleAddDeliverable}
          className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(160px,0.65fr)_auto_auto]"
        >
          <input
            type="text"
            aria-label="New agency deliverable"
            value={deliverableTitle}
            onChange={(e) => setDeliverableTitle(e.target.value)}
            placeholder="Deliverable, outreach sprint, SOP…"
            className="ui-input min-w-0 px-2.5 py-1.5 text-xs"
          />
          <PillSelect
            aria-label="Link deliverable to client"
            value={deliverableClientId}
            onChange={(e) => setDeliverableClientId(e.target.value)}
            options={clientSelectOptions}
            containerClassName="min-w-0 w-full"
          />
          <DatePill
            ariaLabel="Deliverable due date"
            value={deliverableDueDate}
            onChange={setDeliverableDueDate}
          />
          <ActionButton type="submit" variant="primary" size="sm">
            <Plus className="h-3.5 w-3.5" />
            <span>Add deliverable</span>
          </ActionButton>
        </form>

        {agencyTasks.length === 0 ? (
          <EmptyState
            artwork="agency"
            title="No agency deliverables queued"
            description="Log client milestones or outreach sprints above to keep fulfillment on schedule."
          />
        ) : (
          <ul className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y divide-[var(--border-subtle)]">
            {agencyTasks.map((t) => {
              const done = t.status === 'done';
              const linkedClient = clients.find((client) => client.id === t.clientId);
              const isEditingTask = editingTaskId === t.id;
              return (
                <li
                  key={t.id}
                  className="group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-2.5 transition-colors hover:bg-[var(--bg-hover)]/40"
                >
                  {isEditingTask ? (
                    <div className="col-span-2 flex flex-1 flex-wrap items-center gap-2">
                      <input
                        ref={editTaskInputRef}
                        type="text"
                        aria-label={`Edit deliverable ${t.title}`}
                        value={editTaskTitle}
                        onChange={(e) => setEditTaskTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            saveEditTask(t.id);
                          } else if (e.key === 'Escape') {
                            setEditingTaskId(null);
                          }
                        }}
                        className="ui-input min-w-[180px] flex-1 px-2.5 py-1 text-xs"
                      />
                      <DatePill
                        ariaLabel={`Edit due date for ${t.title}`}
                        value={editTaskDue}
                        onChange={setEditTaskDue}
                        align="right"
                      />
                      <button
                        type="button"
                        onClick={() => saveEditTask(t.id)}
                        aria-label={`Save deliverable ${t.title}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--semantic-success)] transition-colors hover:bg-[var(--bg-hover)]"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingTaskId(null)}
                        aria-label={`Cancel editing deliverable ${t.title}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="flex min-w-0 items-center gap-2.5">
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={done}
                          aria-label={`Toggle agency deliverable ${t.title}`}
                          onClick={() => onToggleTask(t.id)}
                          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)]"
                        >
                          <StatusGlyph status={t.status} />
                        </button>
                        <button
                          type="button"
                          onClick={() => beginEditTask(t)}
                          title="Click to edit deliverable"
                          className="min-w-0 text-left"
                        >
                          <p
                            className={`truncate text-[13px] transition-colors hover:underline ${
                              done
                                ? 'line-through text-[var(--text-muted)]'
                                : 'font-medium text-[var(--text-primary)]'
                            }`}
                          >
                            {t.title}
                          </p>
                          {linkedClient && (
                            <p className="mt-0.5 truncate text-[11px] text-[var(--text-muted)]">
                              {linkedClient.company}
                            </p>
                          )}
                        </button>
                      </div>
                      <div className="flex shrink-0 items-center justify-end gap-2">
                        <span className="w-[82px] text-right font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                          {t.dueDate}
                        </span>
                        <button
                          type="button"
                          onClick={() => beginEditTask(t)}
                          aria-label={`Edit deliverable ${t.title}`}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] transition-all hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] sm:opacity-0 sm:group-hover:opacity-100"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
};
