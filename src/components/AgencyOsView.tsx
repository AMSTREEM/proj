import React, { useMemo, useState } from 'react';
import { ArrowRight, Briefcase, CalendarClock, Check, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { motion } from 'motion/react';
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
import { CollapsiblePanel, MotionProgressBar, SegmentedControl, TactileCheckbox } from './MotionPrimitives';
import { AgencyPipelineChart } from './VisualCharts';
import { ActionButton, EmptyState, SectionHeader, Surface } from './DesignSystem';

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
  { id: 'active', label: 'Active Retainer' },
  { id: 'completed', label: 'Completed' },
];

const FUNNEL_STAGES: { id: ClientStage; label: string }[] = STAGES.slice(0, 4);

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
  const followUpClients = useMemo(() => clients
    .filter((client) => client.stage !== 'completed' && client.nextActionDate)
    .sort((a, b) => a.nextActionDate.localeCompare(b.nextActionDate)), [clients]);
  const overdueFollowUps = followUpClients.filter((client) => client.nextActionDate < todayIso);
  const dueTodayFollowUps = followUpClients.filter((client) => client.nextActionDate === todayIso);
  const upcomingFollowUps = followUpClients.filter((client) => client.nextActionDate > todayIso && client.nextActionDate <= nextSevenDaysIso);
  const hasQueuedFollowUp = (client: AgencyClient) => agencyTasks.some((task) =>
    task.clientId === client.id && task.status !== 'done' && task.title === `${client.nextAction} — ${client.company}`
  );

  const createClientFollowUp = (client: AgencyClient) => {
    if (hasQueuedFollowUp(client)) return;
    onAddTask({
      id: makeSafeId('task'), title: `${client.nextAction} — ${client.company}`,
      domain: 'agency', status: 'todo', priority: client.nextActionDate < todayIso ? 'high' : 'normal',
      dueDate: client.nextActionDate || todayIso, areaId: 'business_agency', clientId: client.id, isExam: false,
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

  return (
    <div className="oryn-module oryn-module--agency space-y-3">
      <header className="oryn-module-heading">
        <div><p className="ui-section-label">AGENCY SYSTEM / CLIENT OPERATIONS</p><h1>Agency</h1><p>Pipeline, retainers, deliverables and the next client action.</p></div>
        <span>02 / WORK</span>
      </header>
      {/* Flush 1px Hairline KPI Overview + MRR Goal */}
      <Surface aria-label="Agency Metrics" padding="none" className="overflow-hidden divide-y divide-[var(--border-subtle)]">
        <div className="grid grid-cols-2 lg:grid-cols-4">
          <div className="px-3.5 py-2.5 border-b border-r lg:border-b-0 border-[var(--border-subtle)]">
            <p className="ui-section-label">Active Retainer MRR</p>
            <p
              data-testid="agency-mrr"
              className="font-mono text-xl font-semibold tabular-nums text-[var(--text-primary)] mt-1"
            >
              {formatCurrency(metrics.monthlyRecurringRevenue, currencyCode)}
            </p>
          </div>
          <div className="px-3.5 py-2.5 border-b lg:border-b-0 lg:border-r border-[var(--border-subtle)]">
            <p className="ui-section-label">Open Pipeline</p>
            <p
              data-testid="agency-pipeline"
              className="font-mono text-xl font-semibold tabular-nums text-[var(--text-primary)] mt-1"
            >
              {formatCurrency(metrics.pipelineValue, currencyCode)}
            </p>
          </div>
          <div className="px-3.5 py-2.5 border-r border-[var(--border-subtle)]">
            <p className="ui-section-label">Active Retainers</p>
            <p className="font-mono text-xl font-semibold tabular-nums text-[var(--domain-agency)] mt-1">
              {metrics.activeRetainers}
            </p>
          </div>
          <div className="px-3.5 py-2.5">
            <p className="ui-section-label">Deals in Funnel</p>
            <p className="font-mono text-xl font-semibold tabular-nums text-[var(--text-primary)] mt-1">
              {metrics.leadsCount}
            </p>
          </div>
        </div>

        <div className="px-3.5 py-2 bg-[var(--bg-elevated)]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center justify-between sm:justify-start gap-2">
            <span className="text-xs font-medium text-[var(--text-primary)]">MRR Target</span>
            <span className="font-mono text-xs tabular-nums text-[var(--text-muted)] whitespace-nowrap shrink-0">
              {formatCurrency(metrics.monthlyRecurringRevenue, currencyCode)} /{' '}
              {formatCurrency(mrrTarget, currencyCode)}
            </span>
          </div>
          <div className="flex items-center gap-2 flex-1 sm:max-w-md">
            <div className="flex-1">
              <MotionProgressBar percent={mrrProgressPct} accent="agency" heightClass="h-1" />
            </div>
            <span className="font-mono text-xs font-semibold tabular-nums text-[var(--text-primary)] shrink-0">
              {mrrProgressPct}%
            </span>
          </div>
        </div>
      </Surface>

      {/* Flush 1px Hairline Split: Retainer Flow + Pipeline Distribution */}
      <Surface padding="none" className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[var(--border-subtle)] overflow-hidden">
        <div className="lg:col-span-7 p-3.5 space-y-2.5 min-w-0">
          <SectionHeader
            title="Retainer & Pipeline Flow"
            subtitle={`Contract yield flowing into projected monthly run-rate (${currencyMeta.code})`}
            rightSlot={
              <span className="font-mono text-xs font-semibold tabular-nums text-[var(--text-primary)]">
                {formatCurrency(projectedRunRate, currencyCode)}/mo
              </span>
            }
          />

          <div className="surface-sunken rounded-[10px] p-2">
            <svg
              viewBox="0 0 540 124"
              className="w-full h-[126px] block select-none"
              role="img"
              aria-label="Retainer and pipeline run-rate flow diagram"
            >
              <path
                d="M 142 36 C 200 36, 210 62, 260 62"
                fill="none"
                stroke="var(--domain-agency)"
                strokeOpacity="0.25"
                strokeWidth="1.5"
              />
              <path
                d="M 142 36 C 200 36, 210 62, 260 62"
                fill="none"
                stroke="var(--domain-agency)"
                strokeWidth="1.5"
                strokeDasharray="6 6"
                className="animate-conduit-flow"
              />
              <path
                d="M 142 90 C 200 90, 210 62, 260 62"
                fill="none"
                stroke="var(--border-strong)"
                strokeWidth="1.2"
                strokeDasharray="3 3"
              />
              <path
                d="M 358 62 L 404 62"
                fill="none"
                stroke="var(--text-primary)"
                strokeOpacity="0.28"
                strokeWidth="1.5"
              />
              <path
                d="M 358 62 L 404 62"
                fill="none"
                stroke="var(--text-primary)"
                strokeWidth="1.5"
                strokeDasharray="5 5"
                className="animate-conduit-flow"
              />

              <circle cx="204" cy="49" r="2.5" fill="var(--domain-agency)" />
              <circle cx="204" cy="76" r="2.2" fill="var(--text-muted)" />
              <circle cx="381" cy="62" r="2.5" fill="var(--text-primary)" />

              {/* Left Node 1: Active Retainers */}
              <g
                onClick={() => setStageFilter(stageFilter === 'active' ? 'all' : 'active')}
                className="cursor-pointer"
              >
                <rect
                  x="12"
                  y="14"
                  width="130"
                  height="44"
                  rx="6"
                  fill="var(--bg-surface)"
                  stroke={stageFilter === 'active' ? 'var(--domain-agency)' : 'var(--border-default)'}
                  strokeWidth={stageFilter === 'active' ? '1.5' : '1'}
                />
                <text
                  x="22"
                  y="31"
                  fontSize="8.5"
                  fontWeight="600"
                  fill="var(--text-muted)"
                >
                  Active MRR ({metrics.activeRetainers})
                </text>
                <text
                  x="22"
                  y="48"
                  fontSize="12"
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
                  x="12"
                  y="68"
                  width="130"
                  height="44"
                  rx="6"
                  fill="var(--bg-surface)"
                  stroke={stageFilter === 'proposal' ? 'var(--text-primary)' : 'var(--border-default)'}
                  strokeWidth={stageFilter === 'proposal' ? '1.5' : '1'}
                />
                <text
                  x="22"
                  y="85"
                  fontSize="8.5"
                  fontWeight="600"
                  fill="var(--text-muted)"
                >
                  Weighted Funnel
                </text>
                <text
                  x="22"
                  y="102"
                  fontSize="12"
                  fontWeight="600"
                  className="font-mono tabular-nums"
                  fill="var(--text-secondary)"
                >
                  +{formatCurrency(weightedPipeline, currencyCode, { compact: true })}
                </text>
              </g>

              {/* Center Node: Run Rate */}
              <rect
                x="260"
                y="40"
                width="98"
                height="44"
                rx="6"
                fill="var(--bg-elevated)"
                stroke="var(--text-primary)"
                strokeWidth="1.2"
              />
              <text
                x="309"
                y="57"
                textAnchor="middle"
                fontSize="8.5"
                fontWeight="600"
                fill="var(--text-primary)"
              >
                Run Rate
              </text>
              <text
                x="309"
                y="73"
                textAnchor="middle"
                fontSize="11"
                fontWeight="600"
                className="font-mono tabular-nums"
                fill="var(--text-primary)"
              >
                {mrrProgressPct}% goal
              </text>

              {/* Right Node: Projected Balance */}
              <rect
                x="404"
                y="34"
                width="124"
                height="56"
                rx="6"
                fill="var(--bg-surface)"
                stroke="var(--border-strong)"
                strokeWidth="1"
              />
              <text
                x="414"
                y="52"
                fontSize="8.5"
                fontWeight="600"
                fill="var(--text-muted)"
              >
                Projected / mo
              </text>
              <text
                x="414"
                y="72"
                fontSize="13"
                fontWeight="600"
                className="font-mono tabular-nums"
                fill="var(--text-primary)"
              >
                {formatCurrency(projectedRunRate, currencyCode, { compact: true })}
              </text>
            </svg>
          </div>
        </div>

        <div className="lg:col-span-5 p-3.5 min-w-0">
          <AgencyPipelineChart clients={clients} currencyCode={currencyCode} />
        </div>
      </Surface>

      <Surface className="space-y-2.5">
        <SectionHeader
          title="Client follow-up desk"
          subtitle="Turn the next commitment into a dated task. Existing queued follow-ups are not duplicated."
          rightSlot={<span className="text-[10px] font-mono tabular-nums text-[var(--text-muted)]">{followUpClients.length} SCHEDULED</span>}
        />
        <div className="flex flex-col sm:flex-row surface-sunken rounded-[10px] overflow-hidden divide-y sm:divide-y-0 sm:divide-x divide-[var(--border-subtle)]">
          <div className="flex-1 p-2.5"><p className="ui-section-label">Overdue</p><p className="font-mono text-xl tabular-nums mt-1 text-[var(--semantic-danger)]">{overdueFollowUps.length}</p></div>
          <div className="flex-1 p-2.5"><p className="ui-section-label">Due today</p><p className="font-mono text-xl tabular-nums mt-1">{dueTodayFollowUps.length}</p></div>
          <div className="flex-1 p-2.5"><p className="ui-section-label">Next 7 days</p><p className="font-mono text-xl tabular-nums mt-1">{upcomingFollowUps.length}</p></div>
        </div>
        {followUpClients.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)] py-3 text-center">No dated client follow-ups yet. Add a next action and date to a lead.</p>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)]">
            {followUpClients.slice(0, 6).map((client) => {
              const overdue = client.nextActionDate < todayIso;
              const queued = hasQueuedFollowUp(client);
              return <div key={client.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2"><p className="text-xs font-semibold text-[var(--text-primary)] truncate">{client.company}</p><span className={`text-[10px] font-mono tabular-nums ${overdue ? 'text-[var(--semantic-danger)]' : 'text-[var(--text-muted)]'}`}>{overdue ? 'OVERDUE' : client.nextActionDate === todayIso ? 'TODAY' : client.nextActionDate}</span></div>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5 truncate">{client.nextAction}</p>
                </div>
                <ActionButton size="sm" variant="secondary" disabled={queued} onClick={() => createClientFollowUp(client)}>
                  <CalendarClock className="h-3.5 w-3.5" />{queued ? 'In task queue' : 'Create task'}
                </ActionButton>
              </div>;
            })}
          </div>
        )}
      </Surface>

      {/* Client Pipeline & CRM */}
      <Surface padding="none" className="overflow-hidden">
        <div className="px-3.5 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Briefcase className="h-4 w-4 text-[var(--domain-agency)]" />
            <h2 className="font-display text-base font-normal text-[var(--text-primary)]">
              Client Pipeline
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <label className="relative min-w-[150px] flex-1 sm:flex-none"><Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" /><input type="search" aria-label="Search clients" value={clientSearch} onChange={(e) => setClientSearch(e.target.value)} placeholder="Find a client…" className="ui-input w-full pl-8 pr-2.5 py-1.5 text-xs" /></label>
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

            <ActionButton
              variant={showClientForm ? 'secondary' : 'primary'}
              size="sm"
              onClick={() => setShowClientForm((v) => !v)}
              aria-expanded={showClientForm}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{showClientForm ? 'Close' : 'Add Lead'}</span>
            </ActionButton>
          </div>
        </div>

        <CollapsiblePanel open={showClientForm}>
          <form
            onSubmit={handleAddClient}
            className="p-3.5 border-b border-[var(--border-subtle)] bg-[var(--bg-sunken)] grid grid-cols-1 sm:grid-cols-6 gap-2"
          >
            <input
              type="text"
              autoFocus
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
              className="ui-input px-2.5 py-1.5 text-xs font-mono tabular-nums"
            />
            <input
              type="text"
              aria-label="Next action"
              value={nextAction}
              onChange={(e) => setNextAction(e.target.value)}
              placeholder="Next action step"
              className="ui-input px-2.5 py-1.5 text-xs"
            />
            <input
              type="date"
              aria-label="Next action due date"
              value={nextActionDate}
              onChange={(e) => setNextActionDate(e.target.value)}
              className="ui-input px-2.5 py-1.5 text-xs font-mono"
            />
            <ActionButton type="submit" variant="primary" size="sm">
              <Plus className="h-3.5 w-3.5" />
              <span>Save Lead</span>
            </ActionButton>
            {err && (
              <p role="alert" className="sm:col-span-6 text-xs text-[var(--semantic-danger)]">
                {err}
              </p>
            )}
          </form>
        </CollapsiblePanel>

        {pipelineMode === 'board' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 xl:divide-x divide-[var(--border-subtle)]">
            {FUNNEL_STAGES.map((col) => {
              const colClients = visibleClients.filter((c) => c.stage === col.id);
              const colTotal = colClients.reduce((sum, c) => sum + c.monthlyValue, 0);
              return (
                <div key={col.id} className="p-3 space-y-2 flex flex-col">
                  <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[var(--border-subtle)]">
                    <h3 className="text-xs font-semibold text-[var(--text-primary)] truncate">
                      {col.label}
                    </h3>
                    <span className="text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                      {formatCurrency(colTotal, currencyCode)}/mo
                    </span>
                  </div>

                  <div className="divide-y divide-[var(--border-subtle)] flex-1">
                    {colClients.length === 0 ? (
                      <p className="text-xs text-[var(--text-muted)] py-5 text-center">Empty</p>
                    ) : (
                      colClients.map((client) => {
                        const nextStage = getNextStage(client.stage);
                        return (
                          <div key={client.id} className="py-2 first:pt-0 space-y-1.5">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-[var(--text-primary)] truncate">
                                  {client.company}
                                </p>
                                <p className="text-[11px] text-[var(--text-muted)] truncate">
                                  {client.name}
                                </p>
                              </div>
                              <span className="font-mono text-xs font-semibold tabular-nums text-[var(--text-primary)] shrink-0">
                                {formatCurrency(client.monthlyValue, currencyCode)}
                              </span>
                            </div>

                            <p className="text-[11px] text-[var(--text-secondary)] line-clamp-2">
                              {client.serviceType} · {client.nextAction}
                            </p>

                            <div className="flex items-center justify-between gap-1.5 pt-1">
                              <select
                                aria-label={`Pipeline stage for ${client.company}`}
                                value={client.stage}
                                onChange={(e) => onUpdateClientStage(client.id, e.target.value as ClientStage)}
                                className="ui-input px-2 py-1 text-[11px] min-w-0"
                              >
                                {STAGES.map((st) => (
                                  <option key={st.id} value={st.id}>
                                    {st.label}
                                  </option>
                                ))}
                              </select>
                              <div className="flex items-center gap-1 shrink-0">
                                {nextStage && (
                                  <motion.button
                                    type="button"
                                    whileTap={{ scale: 0.9 }}
                                    transition={SPRING_SNAPPY}
                                    onClick={() => onUpdateClientStage(client.id, nextStage)}
                                    title="Advance to next stage"
                                    aria-label={`Advance ${client.company} to ${nextStage}`}
                                    className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded-[8px] border border-[var(--border-default)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] transition-colors"
                                  >
                                    <ArrowRight className="h-3.5 w-3.5" />
                                  </motion.button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => onDeleteClient(client.id)}
                                  aria-label={`Delete client ${client.company}`}
                                  className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded-[8px] text-[var(--text-muted)] hover:text-[var(--semantic-danger)] hover:bg-[var(--semantic-danger-soft)] transition-colors"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : visibleClients.length === 0 ? (
          <div className="p-3.5">
            <EmptyState
              icon={<Briefcase className="h-4 w-4" />}
              title="No clients in this stage"
              description="Switch the stage filter or add a new lead to populate your CRM pipeline."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[660px] text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 text-[11px] font-medium text-[var(--text-muted)]">
                  <th className="sticky left-0 z-20 min-w-[155px] bg-[var(--bg-elevated)] py-2 pl-3.5 pr-3 font-medium border-r border-[var(--border-subtle)]">Client / Brand</th>
                  <th className="py-2 px-3 font-medium">Service Offer</th>
                  <th className="py-2 px-3 font-medium">Stage</th>
                  <th className="py-2 px-3 font-medium text-right">Monthly Value</th>
                  <th className="py-2 px-3 font-medium">Next Action</th>
                  <th className="py-2 pl-2 pr-3.5 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
                {visibleClients.map((client) => {
                  const isEditing = editingClientId === client.id;
                  return (
                    <tr key={client.id} className="group hover:bg-[var(--bg-hover)]/60 transition-colors">
                      <td className="sticky left-0 z-10 min-w-[155px] bg-[var(--bg-surface)] group-hover:bg-[var(--bg-hover)] py-2 pl-3.5 pr-3 border-r border-[var(--border-subtle)] transition-colors">
                        {isEditing ? (
                          <div className="space-y-1">
                            <input
                              type="text"
                              autoFocus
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
                              className="ui-input w-full px-2 py-1 text-xs font-semibold"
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
                            className="text-left group/btn"
                          >
                            <p className="font-semibold text-[var(--text-primary)] group-hover/btn:underline transition-colors">
                              {client.company}
                            </p>
                            <p className="text-[11px] text-[var(--text-muted)]">{client.name}</p>
                          </button>
                        )}
                      </td>
                      <td className="py-2 px-3 text-[var(--text-secondary)]">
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
                      <td className="py-2 px-3">
                        <select
                          aria-label={`Pipeline stage for ${client.company}`}
                          value={client.stage}
                          onChange={(e) => onUpdateClientStage(client.id, e.target.value as ClientStage)}
                          className={`ui-input px-2 py-1 text-[11px] font-medium ${
                            client.stage === 'active'
                              ? '!border-[var(--domain-agency)]/60 text-[var(--domain-agency)]'
                              : ''
                          }`}
                        >
                          {STAGES.map((st) => (
                            <option key={st.id} value={st.id}>
                              {st.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                        {isEditing ? (
                          <input
                            type="number"
                            aria-label={`Edit monthly value for ${client.company}`}
                            value={editMonthlyValue}
                            onChange={(e) => setEditMonthlyValue(e.target.value)}
                            className="ui-input w-24 px-2 py-1 text-right text-xs font-mono tabular-nums"
                          />
                        ) : (
                          `${formatCurrency(client.monthlyValue, currencyCode)}/mo`
                        )}
                      </td>
                      <td className="py-2 px-3 text-[var(--text-secondary)]">
                        {isEditing ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              aria-label={`Edit next action for ${client.company}`}
                              value={editNextAction}
                              onChange={(e) => setEditNextAction(e.target.value)}
                              className="ui-input flex-1 min-w-[140px] px-2 py-1 text-xs"
                            />
                            <input
                              type="date"
                              aria-label={`Edit next action date for ${client.company}`}
                              value={editNextActionDate}
                              onChange={(e) => setEditNextActionDate(e.target.value)}
                              className="ui-input px-1.5 py-1 text-xs font-mono"
                            />
                          </div>
                        ) : (
                          <>
                            <span>{client.nextAction}</span>
                            {client.nextActionDate && (
                              <span className="ml-2 font-mono text-[10.5px] tabular-nums text-[var(--text-muted)]">
                                {client.nextActionDate}
                              </span>
                            )}
                          </>
                        )}
                      </td>
                      <td className="py-2 pl-2 pr-3.5 text-right whitespace-nowrap">
                        {isEditing ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => saveEditClient(client.id)}
                              aria-label={`Save client ${client.company}`}
                              className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded-[8px] text-[var(--semantic-success)] hover:bg-[var(--bg-hover)] transition-colors"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingClientId(null)}
                              aria-label={`Cancel editing ${client.company}`}
                              className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded-[8px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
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
                              className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded-[8px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] sm:opacity-0 sm:group-hover:opacity-100 transition-all"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteClient(client.id)}
                              aria-label={`Delete client ${client.company}`}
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
      </Surface>

      {/* Deliverables Queue */}
      <Surface className="space-y-3">
        <SectionHeader
          title="Agency Deliverables"
          subtitle="Client sprints, audits, and outreach execution queue"
        />
        <form onSubmit={handleAddDeliverable} className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_minmax(150px,0.7fr)_auto_auto] gap-2">
          <input
            type="text"
            aria-label="New agency deliverable"
            value={deliverableTitle}
            onChange={(e) => setDeliverableTitle(e.target.value)}
            placeholder="Deliverable, outreach sprint, SOP..."
            className="ui-input min-w-0 px-2.5 py-1.5 text-xs"
          />
          <select aria-label="Link deliverable to client" value={deliverableClientId} onChange={(e) => setDeliverableClientId(e.target.value)} className="ui-input min-w-0 px-2 py-1.5 text-xs">
            <option value="">General agency work</option>
            {clients.filter((client) => client.stage !== 'completed').map((client) => <option key={client.id} value={client.id}>{client.company}</option>)}
          </select>
          <input type="date" aria-label="Deliverable due date" value={deliverableDueDate} onChange={(e) => setDeliverableDueDate(e.target.value)} className="ui-input px-2 py-1.5 text-xs font-mono" />
          <ActionButton type="submit" variant="primary" size="sm">
            <Plus className="h-3.5 w-3.5" />
            <span>Add Deliverable</span>
          </ActionButton>
        </form>
        {agencyTasks.length === 0 ? (
          <EmptyState
            title="No agency deliverables queued"
            description="Log client milestones or outreach sprints above to keep fulfillment on schedule."
          />
        ) : (
          <ul className="divide-y divide-[var(--border-subtle)]">
            {agencyTasks.map((t) => {
              const done = t.status === 'done';
              const linkedClient = clients.find((client) => client.id === t.clientId);
              const isEditingTask = editingTaskId === t.id;
              return (
                <li key={t.id} className="group py-2 flex items-center justify-between gap-3">
                  {isEditingTask ? (
                    <div className="flex-1 flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        autoFocus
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
                        className="ui-input flex-1 min-w-[180px] px-2.5 py-1 text-xs"
                      />
                      <input
                        type="date"
                        aria-label={`Edit due date for ${t.title}`}
                        value={editTaskDue}
                        onChange={(e) => setEditTaskDue(e.target.value)}
                        className="ui-input px-2 py-1 text-xs font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => saveEditTask(t.id)}
                        aria-label={`Save deliverable ${t.title}`}
                        className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded-[8px] text-[var(--semantic-success)] hover:bg-[var(--bg-hover)] transition-colors"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingTaskId(null)}
                        aria-label={`Cancel editing deliverable ${t.title}`}
                        className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded-[8px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center gap-2.5 min-w-0">
                        <TactileCheckbox
                          checked={done}
                          onToggle={() => onToggleTask(t.id)}
                          ariaLabel={`Toggle agency deliverable ${t.title}`}
                        />
                        <button
                          type="button"
                          onClick={() => beginEditTask(t)}
                          title="Click to edit deliverable"
                          className={`text-[13px] truncate text-left hover:underline transition-colors ${
                            done
                              ? 'line-through text-[var(--text-muted)]'
                              : 'text-[var(--text-primary)] font-medium'
                          }`}
                        >
                          <span className="block truncate">{t.title}</span>
                          {linkedClient && <span className="block text-[10px] font-normal text-[var(--text-muted)] mt-0.5 truncate">{linkedClient.company}</span>}
                        </button>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                          {t.dueDate}
                        </span>
                        <button
                          type="button"
                          onClick={() => beginEditTask(t)}
                          aria-label={`Edit deliverable ${t.title}`}
                          className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded-[8px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] sm:opacity-0 sm:group-hover:opacity-100 transition-all"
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
      </Surface>
    </div>
  );
};
