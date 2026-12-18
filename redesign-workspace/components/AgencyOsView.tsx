'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { AgencyClient, ClientStage, CurrencyCode, TaskItem } from '../types/os';
import {
  calculateAgencyMetrics,
  convertCurrencyAmount,
  formatCurrency,
  makeSafeId,
  toLocalIsoDate,
} from '../utils/osLogic';
import {
  ElasticTetherSvg,
  FloatingHudDrawer,
  useNBodyPhysics,
  useReducedMotionFlag,
} from './SpatialPhysicsEngine';
import { dispatchCanvasRipple } from './AmbientConstellationCanvas';

export interface AgencyOsViewProps {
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

const RADAR_RINGS: { stage: ClientStage; label: string; radius: number; color: string }[] = [
  { stage: 'active', label: 'Retainer', radius: 74, color: '#6B9E7E' },
  { stage: 'proposal', label: 'Proposal', radius: 132, color: '#C89B6E' },
  { stage: 'discovery', label: 'Discovery', radius: 192, color: '#6E85A3' },
  { stage: 'lead', label: 'Lead', radius: 252, color: '#9A9389' },
];

const STAGE_SIZE = 580;
const CENTER = STAGE_SIZE / 2;

export const AgencyOsView: React.FC<AgencyOsViewProps> = ({
  clients,
  tasks,
  currencyCode,
  onAddClient,
  onUpdateClientStage,
  onUpdateClient,
  onDeleteClient,
  onToggleTask,
  onAddTask,
}) => {
  const reducedMotion = useReducedMotionFlag();
  const stageRef = useRef<HTMLDivElement | null>(null);
  const todayIso = toLocalIsoDate();

  const metrics = useMemo(() => calculateAgencyMetrics(clients), [clients]);
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const [spawnOpen, setSpawnOpen] = useState(false);

  const [draggingClient, setDraggingClient] = useState<{
    clientId: string;
    startClientX: number;
    startClientY: number;
    stageX: number;
    stageY: number;
    moved: boolean;
  } | null>(null);

  // Quick client spawn
  const [name, setName] = useState('');
  const [company, setCompany] = useState('');
  const [monthlyValue, setMonthlyValue] = useState(() =>
    String(convertCurrencyAmount(2000, 'USD', currencyCode)),
  );
  const [nextAction, setNextAction] = useState('');
  const [childTaskDraft, setChildTaskDraft] = useState('');

  const clientNodes = useMemo(() => {
    const activeClients = clients.filter((c) => c.stage !== 'completed');
    return activeClients.map((client) => {
      const ring = RADAR_RINGS.find((r) => r.stage === client.stage) ?? RADAR_RINGS[3];
      const siblings = activeClients.filter((c) => c.stage === client.stage);
      const localIdx = Math.max(
        0,
        siblings.findIndex((s) => s.id === client.id),
      );
      const angle = (localIdx / Math.max(1, siblings.length)) * Math.PI * 2 - Math.PI / 2;
      return {
        client,
        ring,
        x: CENTER + Math.cos(angle) * ring.radius,
        y: CENTER + Math.sin(angle) * ring.radius,
      };
    });
  }, [clients]);

  const nbodyTargets = useMemo(
    () =>
      clientNodes.map((n, idx) => ({
        id: n.client.id,
        homeX: n.x,
        homeY: n.y,
        radius: 18,
        phase: idx * 1.1,
        driftAmp: 5,
      })),
    [clientNodes],
  );

  const agencyPhysics = useNBodyPhysics(nbodyTargets, {
    width: STAGE_SIZE,
    height: STAGE_SIZE,
    springK: 0.036,
    damping: 0.87,
    repelStrength: 0.6,
    magnetStrength: 0.25,
    magnetRadius: 130,
  });

  useEffect(() => {
    if (!spawnOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSpawnOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [spawnOpen]);

  const hoveredStage = useMemo(() => {
    if (!draggingClient || !draggingClient.moved) return null;
    const dist = Math.hypot(draggingClient.stageX - CENTER, draggingClient.stageY - CENTER);
    let best = RADAR_RINGS[0];
    let bestDiff = Infinity;
    for (const r of RADAR_RINGS) {
      const diff = Math.abs(dist - r.radius);
      if (diff < bestDiff) {
        bestDiff = diff;
        best = r;
      }
    }
    return best.stage;
  }, [draggingClient]);

  const selectedClient = useMemo(
    () => clients.find((c) => c.id === selectedClientId) ?? null,
    [clients, selectedClientId],
  );

  const clientTasks = useMemo(() => {
    if (!selectedClient) return [];
    return tasks.filter(
      (t) =>
        t.clientId === selectedClient.id ||
        (t.domain === 'agency' &&
          t.title.toLowerCase().includes(selectedClient.company.toLowerCase())),
    );
  }, [tasks, selectedClient]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    agencyPhysics.setCursor(sx, sy, true);
    if (!draggingClient) return;
    agencyPhysics.moveDrag(sx, sy);
    const dist = Math.hypot(
      e.clientX - draggingClient.startClientX,
      e.clientY - draggingClient.startClientY,
    );
    setDraggingClient((prev) =>
      prev ? { ...prev, stageX: sx, stageY: sy, moved: prev.moved || dist > 6 } : null,
    );
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const release = agencyPhysics.endDrag();
    if (!draggingClient) return;
    if (!draggingClient.moved) {
      setSelectedClientId(draggingClient.clientId);
    } else if (hoveredStage) {
      const current = clients.find((c) => c.id === draggingClient.clientId);
      // Also allow momentum fling toward center to advance one extra inner stage
      let resolvedStage = hoveredStage;
      if (release && release.speed > 10 && current) {
        const order: ClientStage[] = ['lead', 'discovery', 'proposal', 'active'];
        const curIdx = order.indexOf(current.stage);
        const inwardVec =
          (CENTER - draggingClient.stageX) * release.vx +
          (CENTER - draggingClient.stageY) * release.vy;
        if (inwardVec > 0 && curIdx >= 0 && curIdx < order.length - 1 && resolvedStage === current.stage) {
          resolvedStage = order[curIdx + 1];
        }
      }
      if (current && current.stage !== resolvedStage) {
        onUpdateClientStage(current.id, resolvedStage);
        dispatchCanvasRipple({
          x: e.clientX,
          y: e.clientY,
          tone: resolvedStage === 'active' ? 'sage' : 'amber',
        });
      }
    }
    setDraggingClient(null);
  };

  const handleCreateClient = (e: React.FormEvent) => {
    e.preventDefault();
    if (!company.trim() && !name.trim()) return;
    const id = makeSafeId('client');
    const val = Number(monthlyValue) || 0;
    onAddClient({
      id,
      name: name.trim() || company.trim(),
      company: company.trim() || name.trim(),
      serviceType: 'Retainer Ops',
      stage: 'lead',
      monthlyValue: val,
      originalMonthlyValue: val,
      originalCurrencyCode: currencyCode,
      nextAction: nextAction.trim() || 'Discovery call',
      nextActionDate: todayIso,
    });
    setName('');
    setCompany('');
    setNextAction('');
    setSpawnOpen(false);
    setSelectedClientId(id);
  };

  return (
    <div className="oryn-module oryn-module--agency relative w-full min-h-[calc(100vh-88px)] px-2 sm:px-6 pb-20 select-none">
      {/* Whisper Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 pt-1 mb-4">
        <div>
          <h1 className="text-[16px] font-medium tracking-[-0.02em] text-[var(--text-primary)]">
            Orbital Deal Radar
          </h1>
          <p className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
            Active MRR {formatCurrency(metrics.monthlyRecurringRevenue, currencyCode)} · Pipeline{' '}
            {formatCurrency(metrics.pipelineValue, currencyCode)} · Drag orbs inward to advance stage
          </p>
        </div>

        <div className="flex items-center gap-2 pr-36 sm:pr-44">
          <button
            type="button"
            onClick={() => setSpawnOpen((v) => !v)}
            className="oryn-dock-glass h-8 px-3 rounded-[6px] text-[11.5px] font-medium inline-flex items-center gap-1.5 text-[var(--text-primary)] hover:border-[var(--accent-primary)]/50 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            <span>New Client Orb</span>
          </button>
        </div>
      </header>

      {/* Concentric Orbital Radar Canvas */}
      <div className="flex items-center justify-center pt-2">
        <div
          ref={stageRef}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          style={{ width: STAGE_SIZE, height: STAGE_SIZE }}
          className="relative max-w-full aspect-square flex items-center justify-center"
        >
          <svg
            width={STAGE_SIZE}
            height={STAGE_SIZE}
            viewBox={`0 0 ${STAGE_SIZE} ${STAGE_SIZE}`}
            className="pointer-events-none absolute inset-0 overflow-visible"
          >
            {RADAR_RINGS.map((ring) => {
              const isHot = hoveredStage === ring.stage;
              return (
                <g key={ring.stage}>
                  <circle
                    cx={CENTER}
                    cy={CENTER}
                    r={ring.radius}
                    fill={isHot ? `${ring.color}12` : 'none'}
                    stroke={ring.color}
                    strokeOpacity={isHot ? 0.85 : 0.24}
                    strokeWidth={isHot ? 1.6 : 1}
                  />
                  <text
                    x={CENTER}
                    y={CENTER - ring.radius - 7}
                    textAnchor="middle"
                    fill={isHot ? 'var(--text-primary)' : ring.color}
                    fontSize="9.5"
                    fontFamily="var(--font-mono)"
                  >
                    {ring.label.toUpperCase()}
                  </text>
                </g>
              );
            })}

            {/* Core MRR Sun */}
            <circle
              cx={CENTER}
              cy={CENTER}
              r={36}
              fill="var(--bg-floating)"
              stroke="var(--semantic-success)"
              strokeWidth={1.4}
              className={reducedMotion ? '' : 'oryn-orb-breathe'}
            />

            {draggingClient?.moved && (
              <ElasticTetherSvg
                x1={CENTER}
                y1={CENTER}
                x2={draggingClient.stageX}
                y2={draggingClient.stageY}
                maxDist={260}
              />
            )}
          </svg>

          <div className="pointer-events-none relative z-10 text-center">
            <span className="block font-mono text-[8.5px] uppercase tracking-[0.12em] text-[var(--semantic-success)]">
              MRR
            </span>
            <span className="font-mono text-[12px] font-semibold text-[var(--text-primary)] tabular-nums">
              {formatCurrency(metrics.monthlyRecurringRevenue, currencyCode)}
            </span>
          </div>

          {clientNodes.map(({ client, ring, x, y }) => {
            const phys = agencyPhysics.stateMap.get(client.id);
            const isDragging = draggingClient?.clientId === client.id && draggingClient.moved;
            const nx = isDragging ? draggingClient.stageX : (phys?.x ?? x);
            const ny = isDragging ? draggingClient.stageY : (phys?.y ?? y);
            const isSelected = selectedClientId === client.id;

            return (
              <div
                key={client.id}
                style={{
                  left: nx,
                  top: ny,
                  transform: 'translate(-50%, -50%)',
                }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  if (!stageRef.current) return;
                  const rect = stageRef.current.getBoundingClientRect();
                  const sx = e.clientX - rect.left;
                  const sy = e.clientY - rect.top;
                  agencyPhysics.startDrag(client.id, sx, sy);
                  setDraggingClient({
                    clientId: client.id,
                    startClientX: e.clientX,
                    startClientY: e.clientY,
                    stageX: sx,
                    stageY: sy,
                    moved: false,
                  });
                }}
                className={`group absolute flex flex-col items-center ${
                  isDragging ? 'z-30 cursor-grabbing' : 'z-20 cursor-grab'
                }`}
              >
                <div
                  style={{
                    borderColor: isSelected ? 'var(--text-primary)' : ring.color,
                    boxShadow: `0 0 18px ${ring.color}38`,
                  }}
                  className="h-9 w-9 rounded-full border bg-[var(--bg-floating)]/95 flex items-center justify-center transition-transform duration-150 group-hover:scale-115"
                >
                  <span
                    style={{ backgroundColor: ring.color }}
                    className="h-2.5 w-2.5 rounded-full"
                  />
                </div>
                <span className="pointer-events-none mt-1 max-w-[120px] truncate rounded-[4px] bg-[var(--bg-floating)]/90 border border-[var(--border-subtle)] px-1.5 py-0.5 text-[10.5px] text-[var(--text-primary)]">
                  {client.company || client.name}
                </span>
              </div>
            );
          })}

          {clients.length === 0 && (
            <div className="pointer-events-none absolute bottom-12 text-center">
              <Sparkles className="h-5 w-5 text-[var(--accent-primary)] mx-auto mb-1 opacity-80" />
              <p className="text-[12.5px] text-[var(--text-muted)]">
                Add a client orb to populate the deal radar.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Quick Client Spawn */}
      {spawnOpen && (
        <form
          onSubmit={handleCreateClient}
          className="oryn-dock-glass oryn-view-enter fixed top-20 right-6 z-30 w-[300px] rounded-[10px] p-5 space-y-3"
        >
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--accent-primary)]">
              Launch Lead Orb
            </span>
            <button
              type="button"
              aria-label="Close new client form"
              onClick={() => setSpawnOpen(false)}
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <input
            type="text"
            value={company}
            onChange={(e) => setCompany(e.target.value)}
            placeholder="Company..."
            autoFocus
            className="ui-input w-full h-8 px-2.5 text-[12.5px]"
          />
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Contact name..."
            className="ui-input w-full h-8 px-2.5 text-[12px]"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              value={monthlyValue}
              onChange={(e) => setMonthlyValue(e.target.value)}
              placeholder="Monthly value"
              className="ui-input h-8 px-2.5 text-[12px]"
            />
            <input
              type="text"
              value={nextAction}
              onChange={(e) => setNextAction(e.target.value)}
              placeholder="Next action"
              className="ui-input h-8 px-2.5 text-[12px]"
            />
          </div>
          <button
            type="submit"
            className="w-full h-8 rounded-[5px] bg-[var(--accent-primary)] text-[var(--accent-contrast)] text-[12px] font-semibold cursor-pointer"
          >
            Enter Lead Orbit
          </button>
        </form>
      )}

      {/* Floating Client Inspector */}
      <FloatingHudDrawer
        open={Boolean(selectedClient)}
        eyebrow={selectedClient?.stage}
        title={selectedClient?.company || selectedClient?.name || ''}
        onClose={() => setSelectedClientId(null)}
      >
        {selectedClient && (
          <>
            <div className="grid grid-cols-2 gap-1.5">
              {(['lead', 'discovery', 'proposal', 'active', 'completed'] as ClientStage[]).map(
                (st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => onUpdateClientStage(selectedClient.id, st)}
                    className={`h-7 rounded-[5px] text-[11px] capitalize border cursor-pointer ${
                      selectedClient.stage === st
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]/18 text-[var(--text-primary)]'
                        : 'border-[var(--border-subtle)] text-[var(--text-muted)]'
                    }`}
                  >
                    {st}
                  </button>
                ),
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="block font-mono text-[10px] uppercase text-[var(--text-muted)]">
                  Company
                </label>
                <input
                  type="text"
                  value={selectedClient.company}
                  onChange={(e) =>
                    onUpdateClient(selectedClient.id, { company: e.target.value })
                  }
                  className="ui-input w-full h-8 px-2.5 text-[12px]"
                />
              </div>
              <div className="space-y-1">
                <label className="block font-mono text-[10px] uppercase text-[var(--text-muted)]">
                  Contact
                </label>
                <input
                  type="text"
                  value={selectedClient.name}
                  onChange={(e) =>
                    onUpdateClient(selectedClient.id, { name: e.target.value })
                  }
                  className="ui-input w-full h-8 px-2.5 text-[12px]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="block font-mono text-[10px] uppercase text-[var(--text-muted)]">
                  Retainer ({currencyCode})
                </label>
                <input
                  type="number"
                  value={selectedClient.monthlyValue}
                  onChange={(e) =>
                    onUpdateClient(selectedClient.id, {
                      monthlyValue: Number(e.target.value) || 0,
                    })
                  }
                  className="ui-input w-full h-8 px-2.5 text-[12.5px] font-mono tabular-nums"
                />
              </div>
              <div className="space-y-1">
                <label className="block font-mono text-[10px] uppercase text-[var(--text-muted)]">
                  Next Action Date
                </label>
                <input
                  type="date"
                  value={selectedClient.nextActionDate}
                  onChange={(e) =>
                    onUpdateClient(selectedClient.id, { nextActionDate: e.target.value })
                  }
                  className="ui-input w-full h-8 px-2 text-[11.5px] font-mono tabular-nums"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block font-mono text-[10px] uppercase text-[var(--text-muted)]">
                Next Action
              </label>
              <input
                type="text"
                value={selectedClient.nextAction}
                onChange={(e) =>
                  onUpdateClient(selectedClient.id, { nextAction: e.target.value })
                }
                className="ui-input w-full h-8 px-2.5 text-[12px]"
              />
            </div>

            <div className="space-y-1.5 pt-2 border-t border-[var(--border-subtle)]">
              <span className="block font-mono text-[10px] uppercase text-[var(--text-muted)]">
                Deliverables ({clientTasks.length})
              </span>
              {clientTasks.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onToggleTask(t.id)}
                  className="w-full flex items-center gap-2 rounded-[5px] px-2 py-1 text-left text-[12px] hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  <Check
                    className={`h-3.5 w-3.5 ${
                      t.status === 'done' ? 'text-[var(--semantic-success)]' : 'text-[var(--text-muted)]'
                    }`}
                  />
                  <span
                    className={
                      t.status === 'done'
                        ? 'line-through text-[var(--text-muted)]'
                        : 'text-[var(--text-primary)]'
                    }
                  >
                    {t.title}
                  </span>
                </button>
              ))}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const clean = childTaskDraft.trim();
                  if (!clean) return;
                  onAddTask({
                    id: makeSafeId('task'),
                    title: clean,
                    domain: 'agency',
                    status: 'todo',
                    priority: 'normal',
                    dueDate: todayIso,
                    areaId: 'business_agency',
                    clientId: selectedClient.id,
                    isExam: false,
                  });
                  setChildTaskDraft('');
                }}
                className="flex gap-1.5 pt-1"
              >
                <input
                  type="text"
                  value={childTaskDraft}
                  onChange={(e) => setChildTaskDraft(e.target.value)}
                  placeholder="Add deliverable..."
                  className="ui-input flex-1 h-7 px-2 text-[11.5px]"
                />
                <button
                  type="submit"
                  className="h-7 px-2.5 rounded-[4px] bg-[var(--accent-primary)] text-[var(--accent-contrast)] text-[11px] font-semibold cursor-pointer"
                >
                  Add
                </button>
              </form>
            </div>

            <div className="pt-2 border-t border-[var(--border-subtle)] flex justify-end">
              <button
                type="button"
                onClick={() => {
                  onDeleteClient(selectedClient.id);
                  setSelectedClientId(null);
                }}
                className="inline-flex items-center gap-1 text-[11.5px] text-[var(--semantic-danger)] cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Remove Client</span>
              </button>
            </div>
          </>
        )}
      </FloatingHudDrawer>
    </div>
  );
};
