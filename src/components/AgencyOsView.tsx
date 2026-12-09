import React, { useMemo, useState } from 'react';
import { ArrowRight, Check, LayoutGrid, Pencil, Plus, Table2, Trash2, X } from 'lucide-react';
import { AgencyClient, ClientStage, CurrencyCode, TaskItem } from '../types/os';
import {
  calculateAgencyMetrics,
  convertCurrencyAmount,
  formatCurrency,
  getCurrencyMeta,
  makeSafeId,
  toLocalIsoDate,
} from '../utils/osLogic';
import { AgencyPipelineChart } from './VisualCharts';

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
  const currencyMeta = getCurrencyMeta(currencyCode);
  const metrics = useMemo(() => calculateAgencyMetrics(clients), [clients]);
  const agencyTasks = tasks.filter((t) => t.domain === 'agency');
  const mrrTarget = useMemo(() => convertCurrencyAmount(5000, 'USD', currencyCode), [currencyCode]);

  const [pipelineMode, setPipelineMode] = useState<'board' | 'table'>('table');
  const [stageFilter, setStageFilter] = useState<'all' | ClientStage>('all');
  const [showClientForm, setShowClientForm] = useState(false);
  const [name, setName] = useState('');
  const [company, setCompany] = useState('');
  const [serviceType, setServiceType] = useState('Web Design & Funnel Ops');
  const [monthlyValue, setMonthlyValue] = useState(() =>
    String(convertCurrencyAmount(1800, 'USD', currencyCode)),
  );
  const [nextAction, setNextAction] = useState('');
  const [err, setErr] = useState('');

  const [deliverableTitle, setDeliverableTitle] = useState('');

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

  const visibleClients = clients.filter((c) => (stageFilter === 'all' ? true : c.stage === stageFilter));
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
      nextActionDate: todayIso,
    });
    setName('');
    setCompany('');
    setNextAction('');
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
      dueDate: todayIso,
      areaId: 'business_agency',
      isExam: false,
    });
    setDeliverableTitle('');
  };

  return (
    <div className="border border-zinc-200 dark:border-[#141416] bg-white dark:bg-[#000000]">
      {/* Unified KPI Strip */}
      <section aria-label="Agency Metrics" className="border-b border-zinc-200 dark:border-[#141416]">
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-zinc-200 dark:divide-[#141416]">
          <div className="p-4 sm:p-5">
            <p className="font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-500 dark:text-[#71717A]">
              Active Retainer MRR
            </p>
            <p
              data-testid="agency-mrr"
              className="font-mono text-xl sm:text-2xl font-semibold tabular-nums text-zinc-950 dark:text-[#FAFAFA] mt-1"
            >
              {formatCurrency(metrics.monthlyRecurringRevenue, currencyCode)}
            </p>
          </div>
          <div className="p-4 sm:p-5">
            <p className="font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-500 dark:text-[#71717A]">
              Open Pipeline
            </p>
            <p
              data-testid="agency-pipeline"
              className="font-mono text-xl sm:text-2xl font-semibold tabular-nums text-zinc-950 dark:text-[#FAFAFA] mt-1"
            >
              {formatCurrency(metrics.pipelineValue, currencyCode)}
            </p>
          </div>
          <div className="p-4 sm:p-5">
            <p className="font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-500 dark:text-[#71717A]">
              Active Retainers
            </p>
            <p className="font-mono text-xl sm:text-2xl font-semibold tabular-nums text-zinc-950 dark:text-[#FAFAFA] mt-1">
              {metrics.activeRetainers}
            </p>
          </div>
          <div className="p-4 sm:p-5">
            <p className="font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-500 dark:text-[#71717A]">
              Deals in Funnel
            </p>
            <p className="font-mono text-xl sm:text-2xl font-semibold tabular-nums text-[#EF4444] mt-1">
              {metrics.leadsCount}
            </p>
          </div>
        </div>

        <div className="border-t border-zinc-200 dark:border-[#141416] px-4 sm:px-5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center justify-between sm:justify-start gap-3">
            <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-700 dark:text-[#A1A1AA]">
              2027 MRR Target
            </span>
            <span className="font-mono text-[11px] tabular-nums text-zinc-500 dark:text-[#71717A] whitespace-nowrap shrink-0">
              {formatCurrency(metrics.monthlyRecurringRevenue, currencyCode)} /{' '}
              {formatCurrency(mrrTarget, currencyCode)}
            </span>
          </div>
          <div className="flex items-center gap-3 flex-1 sm:max-w-md">
            <div className="h-1 flex-1 bg-zinc-100 dark:bg-[#141416] overflow-hidden">
              <div
                className="h-full bg-[#EF4444] transition-all duration-300"
                style={{ width: `${mrrProgressPct}%` }}
              />
            </div>
            <span className="font-mono text-[11px] font-semibold tabular-nums text-zinc-900 dark:text-[#FAFAFA] shrink-0">
              {mrrProgressPct}%
            </span>
          </div>
        </div>
      </section>

      {/* Retainer-to-Balance Telemetry Conduit + Pipeline Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-12 border-b border-zinc-200 dark:border-[#141416] divide-y lg:divide-y-0 lg:divide-x divide-zinc-200 dark:divide-[#141416]">
        <section className="lg:col-span-7 p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-xs font-semibold uppercase tracking-[0.06em] text-zinc-900 dark:text-[#FAFAFA]">
                Retainer-to-Balance Telemetry Conduit
              </h2>
              <p className="font-mono text-[11px] text-zinc-500 dark:text-[#71717A] mt-0.5">
                Live contract yield flowing into projected monthly run-rate ({currencyMeta.code})
              </p>
            </div>
            <span className="font-mono text-[11px] font-semibold tabular-nums text-[#EF4444]">
              {formatCurrency(projectedRunRate, currencyCode)}/MO
            </span>
          </div>

          <div className="border border-zinc-200 dark:border-[#141416] bg-zinc-50 dark:bg-[#050505] rounded-[2px] p-2">
            <svg
              viewBox="0 0 540 124"
              className="w-full h-[124px] block select-none"
              role="img"
              aria-label="Retainer to balance telemetry conduit flow diagram"
            >
              {/* Conduit lines */}
              <path
                d="M 142 36 C 200 36, 210 62, 260 62"
                fill="none"
                stroke="#EF4444"
                strokeWidth="1.5"
                style={{ filter: 'drop-shadow(0 0 4px rgba(239,68,68,0.35))' }}
              />
              <path
                d="M 142 90 C 200 90, 210 62, 260 62"
                fill="none"
                stroke="currentColor"
                strokeWidth="1"
                strokeDasharray="3 3"
                className="text-zinc-400 dark:text-[#52525B]"
              />
              <path
                d="M 358 62 L 404 62"
                fill="none"
                stroke="#EF4444"
                strokeWidth="1.5"
              />

              {/* Pulse nodes on conduits */}
              <circle cx="204" cy="49" r="2.2" fill="#EF4444" />
              <circle cx="204" cy="76" r="2" className="fill-zinc-500 dark:fill-[#71717A]" />
              <circle cx="381" cy="62" r="2.2" fill="#EF4444" />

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
                  rx="2"
                  className="fill-white dark:fill-[#000000]"
                  stroke={stageFilter === 'active' ? '#EF4444' : 'currentColor'}
                  strokeWidth={stageFilter === 'active' ? '1.25' : '0.8'}
                  style={{ color: '#27272A' }}
                />
                <text
                  x="22"
                  y="31"
                  fontSize="8.5"
                  className="font-mono uppercase tracking-[0.08em] fill-zinc-500 dark:fill-[#71717A]"
                >
                  ACTIVE MRR ({metrics.activeRetainers})
                </text>
                <text
                  x="22"
                  y="48"
                  fontSize="12"
                  fontWeight="600"
                  className="font-mono fill-zinc-950 dark:fill-[#FAFAFA]"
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
                  rx="2"
                  className="fill-white dark:fill-[#000000]"
                  stroke={stageFilter === 'proposal' ? '#EF4444' : 'currentColor'}
                  strokeWidth={stageFilter === 'proposal' ? '1.25' : '0.8'}
                  style={{ color: '#27272A' }}
                />
                <text
                  x="22"
                  y="85"
                  fontSize="8.5"
                  className="font-mono uppercase tracking-[0.08em] fill-zinc-500 dark:fill-[#71717A]"
                >
                  WEIGHTED FUNNEL
                </text>
                <text
                  x="22"
                  y="102"
                  fontSize="12"
                  fontWeight="600"
                  className="font-mono fill-zinc-700 dark:fill-[#A1A1AA]"
                >
                  +{formatCurrency(weightedPipeline, currencyCode, { compact: true })}
                </text>
              </g>

              {/* Center Node: Cashflow Bus */}
              <rect
                x="260"
                y="40"
                width="98"
                height="44"
                rx="2"
                className="fill-white dark:fill-[#09090B]"
                stroke="#EF4444"
                strokeWidth="1"
              />
              <text
                x="309"
                y="57"
                textAnchor="middle"
                fontSize="8.5"
                className="font-mono uppercase tracking-[0.08em] fill-[#EF4444]"
              >
                RUN RATE
              </text>
              <text
                x="309"
                y="73"
                textAnchor="middle"
                fontSize="11"
                fontWeight="600"
                className="font-mono fill-zinc-950 dark:fill-[#FAFAFA]"
              >
                {mrrProgressPct}% GOAL
              </text>

              {/* Right Node: Projected Balance */}
              <rect
                x="404"
                y="34"
                width="124"
                height="56"
                rx="2"
                className="fill-white dark:fill-[#000000]"
                stroke="currentColor"
                strokeWidth="0.9"
                style={{ color: '#3F3F46' }}
              />
              <text
                x="414"
                y="52"
                fontSize="8.5"
                className="font-mono uppercase tracking-[0.08em] fill-zinc-500 dark:fill-[#71717A]"
              >
                PROJECTED / MO
              </text>
              <text
                x="414"
                y="72"
                fontSize="13"
                fontWeight="600"
                className="font-mono fill-zinc-950 dark:fill-[#FAFAFA]"
              >
                {formatCurrency(projectedRunRate, currencyCode, { compact: true })}
              </text>
            </svg>
          </div>
        </section>

        <section className="lg:col-span-5 p-4 sm:p-5">
          <AgencyPipelineChart clients={clients} currencyCode={currencyCode} />
        </section>
      </div>

      {/* Client Pipeline & CRM */}
      <section className="border-b border-zinc-200 dark:border-[#141416]">
        <div className="px-4 sm:px-5 py-3.5 border-b border-zinc-200 dark:border-[#141416] flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xs font-semibold uppercase tracking-[0.06em] text-zinc-900 dark:text-[#FAFAFA]">
            Client Pipeline
          </h2>

          <div className="flex flex-wrap items-center gap-2">
            {pipelineMode === 'table' && (
              <div className="flex flex-wrap items-center border border-zinc-200 dark:border-[#1F1F23] rounded-[2px] bg-zinc-50 dark:bg-[#050505] divide-x divide-zinc-200 dark:divide-[#1F1F23]">
                <button
                  type="button"
                  onClick={() => setStageFilter('all')}
                  className={`px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.05em] whitespace-nowrap shrink-0 ${
                    stageFilter === 'all'
                      ? 'bg-zinc-900 text-white dark:bg-[#09090B] dark:text-[#EF4444] font-semibold'
                      : 'text-zinc-600 dark:text-[#71717A] hover:text-zinc-900 dark:hover:text-[#FAFAFA]'
                  }`}
                >
                  All
                </button>
                {STAGES.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setStageFilter(st.id)}
                    className={`px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.05em] whitespace-nowrap shrink-0 ${
                      stageFilter === st.id
                        ? 'bg-zinc-900 text-white dark:bg-[#09090B] dark:text-[#EF4444] font-semibold'
                        : 'text-zinc-600 dark:text-[#71717A] hover:text-zinc-900 dark:hover:text-[#FAFAFA]'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            )}

            <div className="flex items-center border border-zinc-200 dark:border-[#1F1F23] rounded-[2px] bg-zinc-50 dark:bg-[#050505] divide-x divide-zinc-200 dark:divide-[#1F1F23]">
              <button
                type="button"
                onClick={() => setPipelineMode('table')}
                className={`flex items-center gap-1.5 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.05em] whitespace-nowrap shrink-0 ${
                  pipelineMode === 'table'
                    ? 'bg-zinc-900 text-white dark:bg-[#09090B] dark:text-[#FAFAFA]'
                    : 'text-zinc-600 dark:text-[#71717A]'
                }`}
              >
                <Table2 className="h-3 w-3" />
                <span>Table</span>
              </button>
              <button
                type="button"
                onClick={() => setPipelineMode('board')}
                className={`flex items-center gap-1.5 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.05em] whitespace-nowrap shrink-0 ${
                  pipelineMode === 'board'
                    ? 'bg-zinc-900 text-white dark:bg-[#09090B] dark:text-[#FAFAFA]'
                    : 'text-zinc-600 dark:text-[#71717A]'
                }`}
              >
                <LayoutGrid className="h-3 w-3" />
                <span>Board</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowClientForm((v) => !v)}
              aria-expanded={showClientForm}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[3px] font-mono text-[10px] uppercase tracking-[0.06em] border border-zinc-300 dark:border-[#27272A] bg-zinc-900 text-white dark:bg-[#09090B] dark:text-[#FAFAFA] hover:border-[#EF4444] whitespace-nowrap"
            >
              <Plus className="h-3 w-3 text-[#EF4444]" />
              <span>{showClientForm ? 'Close' : 'Add Lead'}</span>
            </button>
          </div>
        </div>

        {showClientForm && (
          <form
            onSubmit={handleAddClient}
            className="p-4 border-b border-zinc-200 dark:border-[#141416] bg-zinc-50 dark:bg-[#050505] grid grid-cols-1 sm:grid-cols-6 gap-2.5"
          >
            <input
              type="text"
              autoFocus
              aria-label="Client contact name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contact name"
              className="rounded-[2px] border border-zinc-200 dark:border-[#1F1F23] bg-white dark:bg-[#000000] px-2.5 py-1.5 text-xs text-zinc-900 dark:text-[#FAFAFA]"
            />
            <input
              type="text"
              aria-label="Client company"
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              placeholder="Company / Brand"
              className="rounded-[2px] border border-zinc-200 dark:border-[#1F1F23] bg-white dark:bg-[#000000] px-2.5 py-1.5 text-xs text-zinc-900 dark:text-[#FAFAFA]"
            />
            <input
              type="text"
              aria-label="Service scope"
              value={serviceType}
              onChange={(e) => setServiceType(e.target.value)}
              placeholder="Service offer"
              className="rounded-[2px] border border-zinc-200 dark:border-[#1F1F23] bg-white dark:bg-[#000000] px-2.5 py-1.5 text-xs text-zinc-900 dark:text-[#FAFAFA]"
            />
            <input
              type="number"
              aria-label="Monthly retainer value"
              value={monthlyValue}
              onChange={(e) => setMonthlyValue(e.target.value)}
              placeholder={`Monthly ${currencyMeta.symbol.trim()}`}
              className="rounded-[2px] border border-zinc-200 dark:border-[#1F1F23] bg-white dark:bg-[#000000] px-2.5 py-1.5 text-xs font-mono tabular-nums text-zinc-900 dark:text-[#FAFAFA]"
            />
            <input
              type="text"
              aria-label="Next action"
              value={nextAction}
              onChange={(e) => setNextAction(e.target.value)}
              placeholder="Next action step"
              className="rounded-[2px] border border-zinc-200 dark:border-[#1F1F23] bg-white dark:bg-[#000000] px-2.5 py-1.5 text-xs text-zinc-900 dark:text-[#FAFAFA]"
            />
            <button
              type="submit"
              className="flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-[3px] font-mono text-[10px] uppercase tracking-[0.06em] border border-[#EF4444] bg-[#09090B] text-[#FAFAFA] whitespace-nowrap"
            >
              <Plus className="h-3 w-3 text-[#EF4444]" />
              <span>Save Lead</span>
            </button>
            {err && (
              <p role="alert" className="sm:col-span-6 text-xs text-[#EF4444]">
                {err}
              </p>
            )}
          </form>
        )}

        {pipelineMode === 'board' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 xl:divide-x divide-zinc-200 dark:divide-[#141416]">
            {FUNNEL_STAGES.map((col) => {
              const colClients = clients.filter((c) => c.stage === col.id);
              const colTotal = colClients.reduce((sum, c) => sum + c.monthlyValue, 0);
              return (
                <div key={col.id} className="p-4 space-y-3 flex flex-col">
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-zinc-200 dark:border-[#141416]">
                    <h3 className="font-mono text-[10px] uppercase tracking-[0.06em] font-semibold text-zinc-900 dark:text-[#FAFAFA] truncate">
                      {col.label}
                    </h3>
                    <span className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-[#71717A]">
                      {formatCurrency(colTotal, currencyCode)}/mo
                    </span>
                  </div>

                  <div className="divide-y divide-zinc-100 dark:divide-[#141416] flex-1">
                    {colClients.length === 0 ? (
                      <p className="font-mono text-[10px] uppercase text-zinc-400 dark:text-[#52525B] py-4 text-center">
                        Empty
                      </p>
                    ) : (
                      colClients.map((client) => {
                        const nextStage = getNextStage(client.stage);
                        return (
                          <div key={client.id} className="py-3 first:pt-0 space-y-2">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-zinc-900 dark:text-[#FAFAFA] truncate">
                                  {client.company}
                                </p>
                                <p className="text-[11px] text-zinc-500 dark:text-[#71717A] truncate">
                                  {client.name}
                                </p>
                              </div>
                              <span className="font-mono text-xs font-semibold tabular-nums text-zinc-900 dark:text-[#FAFAFA] shrink-0">
                                {formatCurrency(client.monthlyValue, currencyCode)}
                              </span>
                            </div>

                            <p className="text-[11px] text-zinc-600 dark:text-[#A1A1AA] line-clamp-2">
                              {client.serviceType} · {client.nextAction}
                            </p>

                            <div className="flex items-center justify-between gap-1.5 pt-1">
                              <select
                                aria-label={`Pipeline stage for ${client.company}`}
                                value={client.stage}
                                onChange={(e) => onUpdateClientStage(client.id, e.target.value as ClientStage)}
                                className="rounded-[2px] border border-zinc-200 dark:border-[#1F1F23] bg-zinc-50 dark:bg-[#09090B] px-1.5 py-1 font-mono text-[10px] text-zinc-800 dark:text-[#FAFAFA] min-w-0"
                              >
                                {STAGES.map((st) => (
                                  <option key={st.id} value={st.id}>
                                    {st.label}
                                  </option>
                                ))}
                              </select>
                              <div className="flex items-center gap-1 shrink-0">
                                {nextStage && (
                                  <button
                                    type="button"
                                    onClick={() => onUpdateClientStage(client.id, nextStage)}
                                    title="Advance to next stage"
                                    aria-label={`Advance ${client.company} to ${nextStage}`}
                                    className="p-1 rounded-[2px] border border-zinc-200 dark:border-[#27272A] text-zinc-600 dark:text-[#A1A1AA] hover:border-[#EF4444] hover:text-[#EF4444]"
                                  >
                                    <ArrowRight className="h-3 w-3" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => onDeleteClient(client.id)}
                                  aria-label={`Delete client ${client.company}`}
                                  className="p-1 text-zinc-400 hover:text-[#EF4444]"
                                >
                                  <Trash2 className="h-3 w-3" />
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
        ) : (
          <div className="p-4 sm:p-5 overflow-x-auto">
            <table className="w-full min-w-[640px] text-left border-collapse">
              <thead>
                <tr className="border-b border-zinc-200 dark:border-[#141416] font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-500 dark:text-[#71717A]">
                  <th className="py-2 pr-4 font-medium">Client / Brand</th>
                  <th className="py-2 px-3 font-medium">Service Offer</th>
                  <th className="py-2 px-3 font-medium">Stage</th>
                  <th className="py-2 px-3 font-medium text-right">Monthly Value</th>
                  <th className="py-2 px-3 font-medium">Next Action</th>
                  <th className="py-2 pl-2 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-[#141416] text-xs">
                {visibleClients.map((client) => {
                  const isEditing = editingClientId === client.id;
                  return (
                    <tr key={client.id} className="group hover:bg-zinc-50/70 dark:hover:bg-[#050505]">
                      <td className="py-2.5 pr-4">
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
                              className="w-full rounded-[2px] border border-zinc-300 dark:border-[#27272A] bg-white dark:bg-[#09090B] px-2 py-1 text-xs font-semibold text-zinc-900 dark:text-[#FAFAFA]"
                            />
                            <input
                              type="text"
                              aria-label={`Edit contact name for ${client.company}`}
                              value={editContactName}
                              onChange={(e) => setEditContactName(e.target.value)}
                              className="w-full rounded-[2px] border border-zinc-300 dark:border-[#27272A] bg-white dark:bg-[#09090B] px-2 py-1 text-[11px] text-zinc-700 dark:text-[#A1A1AA]"
                            />
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => beginEditClient(client)}
                            title="Click to edit client"
                            className="text-left hover:text-[#EF4444] transition-colors"
                          >
                            <p className="font-semibold text-zinc-900 dark:text-[#FAFAFA]">{client.company}</p>
                            <p className="text-[11px] text-zinc-500 dark:text-[#71717A]">{client.name}</p>
                          </button>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-zinc-700 dark:text-[#A1A1AA]">
                        {isEditing ? (
                          <input
                            type="text"
                            aria-label={`Edit service offer for ${client.company}`}
                            value={editService}
                            onChange={(e) => setEditService(e.target.value)}
                            className="w-full rounded-[2px] border border-zinc-300 dark:border-[#27272A] bg-white dark:bg-[#09090B] px-2 py-1 text-xs text-zinc-900 dark:text-[#FAFAFA]"
                          />
                        ) : (
                          client.serviceType
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <select
                          aria-label={`Pipeline stage for ${client.company}`}
                          value={client.stage}
                          onChange={(e) => onUpdateClientStage(client.id, e.target.value as ClientStage)}
                          className={`rounded-[2px] border bg-zinc-50 dark:bg-[#09090B] px-2 py-1 font-mono text-[11px] ${
                            client.stage === 'active'
                              ? 'border-[#EF4444]/60 text-[#EF4444]'
                              : 'border-zinc-200 dark:border-[#1F1F23] text-zinc-800 dark:text-[#FAFAFA]'
                          }`}
                        >
                          {STAGES.map((st) => (
                            <option key={st.id} value={st.id}>
                              {st.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-semibold tabular-nums text-zinc-900 dark:text-[#FAFAFA]">
                        {isEditing ? (
                          <input
                            type="number"
                            aria-label={`Edit monthly value for ${client.company}`}
                            value={editMonthlyValue}
                            onChange={(e) => setEditMonthlyValue(e.target.value)}
                            className="w-24 rounded-[2px] border border-zinc-300 dark:border-[#27272A] bg-white dark:bg-[#09090B] px-2 py-1 text-right text-xs font-mono tabular-nums text-zinc-900 dark:text-[#FAFAFA]"
                          />
                        ) : (
                          `${formatCurrency(client.monthlyValue, currencyCode)}/mo`
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-zinc-600 dark:text-[#A1A1AA]">
                        {isEditing ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              aria-label={`Edit next action for ${client.company}`}
                              value={editNextAction}
                              onChange={(e) => setEditNextAction(e.target.value)}
                              className="flex-1 min-w-[140px] rounded-[2px] border border-zinc-300 dark:border-[#27272A] bg-white dark:bg-[#09090B] px-2 py-1 text-xs text-zinc-900 dark:text-[#FAFAFA]"
                            />
                            <input
                              type="date"
                              aria-label={`Edit next action date for ${client.company}`}
                              value={editNextActionDate}
                              onChange={(e) => setEditNextActionDate(e.target.value)}
                              className="rounded-[2px] border border-zinc-300 dark:border-[#27272A] bg-white dark:bg-[#09090B] px-1.5 py-1 text-xs font-mono text-zinc-900 dark:text-[#FAFAFA]"
                            />
                          </div>
                        ) : (
                          <>
                            <span>{client.nextAction}</span>
                            {client.nextActionDate && (
                              <span className="ml-2 font-mono text-[10.5px] tabular-nums text-zinc-500 dark:text-[#71717A]">
                                {client.nextActionDate}
                              </span>
                            )}
                          </>
                        )}
                      </td>
                      <td className="py-2.5 pl-2 text-right whitespace-nowrap">
                        {isEditing ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => saveEditClient(client.id)}
                              aria-label={`Save client ${client.company}`}
                              className="p-1 text-[#FAFAFA]"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingClientId(null)}
                              aria-label={`Cancel editing ${client.company}`}
                              className="p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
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
                              className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-[#FAFAFA] sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
                            >
                              <Pencil className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteClient(client.id)}
                              aria-label={`Delete client ${client.company}`}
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
        )}
      </section>

      {/* Deliverables Queue */}
      <section className="p-4 sm:p-5 space-y-4">
        <h2 className="text-xs font-semibold uppercase tracking-[0.06em] text-zinc-900 dark:text-[#FAFAFA]">
          Agency Deliverables
        </h2>
        <form onSubmit={handleAddDeliverable} className="flex gap-2">
          <input
            type="text"
            aria-label="New agency deliverable"
            value={deliverableTitle}
            onChange={(e) => setDeliverableTitle(e.target.value)}
            placeholder="Add client deliverable, outreach sprint, or SOP..."
            className="flex-1 rounded-[2px] border border-zinc-200 dark:border-[#1F1F23] bg-zinc-50 dark:bg-[#09090B] px-3 py-1.5 text-xs text-zinc-900 dark:text-[#FAFAFA]"
          />
          <button
            type="submit"
            className="px-3.5 py-1.5 rounded-[3px] font-mono text-[10px] uppercase tracking-[0.06em] border border-zinc-300 dark:border-[#27272A] bg-zinc-900 text-white dark:bg-[#09090B] dark:text-[#FAFAFA] hover:border-[#EF4444] whitespace-nowrap"
          >
            Add Deliverable
          </button>
        </form>
        <ul className="divide-y divide-zinc-100 dark:divide-[#141416]">
          {agencyTasks.map((t) => {
            const done = t.status === 'done';
            const isEditingTask = editingTaskId === t.id;
            return (
              <li key={t.id} className="group py-2.5 flex items-center justify-between gap-3">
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
                      className="flex-1 min-w-[180px] rounded-[2px] border border-zinc-300 dark:border-[#27272A] bg-zinc-50 dark:bg-[#09090B] px-2.5 py-1 text-xs text-zinc-900 dark:text-[#FAFAFA]"
                    />
                    <input
                      type="date"
                      aria-label={`Edit due date for ${t.title}`}
                      value={editTaskDue}
                      onChange={(e) => setEditTaskDue(e.target.value)}
                      className="rounded-[2px] border border-zinc-300 dark:border-[#27272A] bg-zinc-50 dark:bg-[#09090B] px-2 py-1 text-xs font-mono text-zinc-900 dark:text-[#FAFAFA]"
                    />
                    <button
                      type="button"
                      onClick={() => saveEditTask(t.id)}
                      aria-label={`Save deliverable ${t.title}`}
                      className="p-1 text-[#FAFAFA]"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingTaskId(null)}
                      aria-label={`Cancel editing deliverable ${t.title}`}
                      className="p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-3 min-w-0">
                      <button
                        type="button"
                        onClick={() => onToggleTask(t.id)}
                        aria-label={`Toggle agency deliverable ${t.title}`}
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-[2px] border ${
                          done
                            ? 'bg-[#EF4444]/15 border-[#EF4444] text-[#EF4444]'
                            : 'border-zinc-300 dark:border-[#27272A] bg-white dark:bg-[#09090B]'
                        }`}
                      >
                        {done && <Check className="h-2.5 w-2.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => beginEditTask(t)}
                        title="Click to edit deliverable"
                        className={`text-[13px] truncate text-left hover:text-[#EF4444] transition-colors ${
                          done ? 'line-through text-zinc-400 dark:text-[#52525B]' : 'text-zinc-900 dark:text-[#FAFAFA]'
                        }`}
                      >
                        {t.title}
                      </button>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono text-[11px] tabular-nums text-zinc-500 dark:text-[#71717A]">
                        {t.dueDate}
                      </span>
                      <button
                        type="button"
                        onClick={() => beginEditTask(t)}
                        aria-label={`Edit deliverable ${t.title}`}
                        className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-[#FAFAFA] sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                    </div>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
};
