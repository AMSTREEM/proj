'use client';

import React, { useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArrowUpRight,
  FolderPlus,
  ListChecks,
  Plus,
  Search,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { LIFE_AREAS } from '../data/seedData';
import { ProjectOrGoal, TaskItem, VaultEntry, VaultKind } from '../types/os';
import { makeSafeId, toLocalIsoDate } from '../utils/osLogic';
import {
  buildThoughtCosmosLayout,
  computeThoughtConnectedIds,
  findTargetVaultCluster,
} from '../utils/spatialPhysics';
import { dispatchCanvasRipple } from './AmbientConstellationCanvas';
import { SupernovaBurstSvg, useNBodyPhysics } from './SpatialPhysicsEngine';

export interface InboxViewProps {
  entries: VaultEntry[];
  onAddVault: (entry: VaultEntry) => void;
  onUpdateVault?: (entryId: string, patch: Partial<VaultEntry>) => void;
  onPromoteToTask: (entry: VaultEntry) => void;
  onPromoteToProject: (entry: VaultEntry) => void;
  onMoveToVault: (entryId: string, nextKind: VaultKind) => void;
  onDeleteVault: (entryId: string) => void;
}

export interface VaultViewProps {
  entries: VaultEntry[];
  projects?: ProjectOrGoal[];
  onAddVault: (entry: VaultEntry) => void;
  onUpdateVault: (entryId: string, patch: Partial<VaultEntry>) => void;
  onToggleFavorite: (entryId: string) => void;
  onMoveToVault?: (entryId: string, nextKind: VaultKind) => void;
  onDeleteVault: (entryId: string) => void;
}

const WORLD_W = 1080;
const WORLD_H = 640;

interface SharedThoughtCosmosProps {
  mode: 'inbox' | 'vault';
  entries: VaultEntry[];
  onAddVault: (entry: VaultEntry) => void;
  onUpdateVault?: (entryId: string, patch: Partial<VaultEntry>) => void;
  onToggleFavorite?: (entryId: string) => void;
  onPromoteToTask?: (entry: VaultEntry) => void;
  onPromoteToProject?: (entry: VaultEntry) => void;
  onMoveToVault?: (entryId: string, nextKind: VaultKind) => void;
  onDeleteVault: (entryId: string) => void;
}

const ThoughtCosmosStage: React.FC<SharedThoughtCosmosProps> = ({
  mode,
  entries,
  onAddVault,
  onUpdateVault,
  onToggleFavorite,
  onPromoteToTask,
  onPromoteToProject,
  onMoveToVault,
  onDeleteVault,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [cosmosScope, setCosmosScope] = useState<'global' | 'local'>('global');
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(null);
  const [captureOpen, setCaptureOpen] = useState(false);

  // Quick capture orb state
  const [newTitle, setNewTitle] = useState('');
  const [newBody, setNewBody] = useState('');
  const [newTopic, setNewTopic] = useState('Agency');
  const [newKind, setNewKind] = useState<VaultKind>(mode === 'inbox' ? 'inbox' : 'note');
  const [newUrl, setNewUrl] = useState('');

  // Dragging inbox orb into vault cluster
  const [draggingNode, setDraggingNode] = useState<{
    entryId: string;
    isInbox: boolean;
    startClientX: number;
    startClientY: number;
    worldX: number;
    worldY: number;
    moved: boolean;
  } | null>(null);

  const [absorptionRing, setAbsorptionRing] = useState<{
    id: string;
    x: number;
    y: number;
    color: string;
  } | null>(null);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const base = entries.filter((e) => e.kind !== 'contact' && e.kind !== 'health');
    if (!q) return base;
    return base.filter((e) =>
      `${e.title} ${e.body} ${e.topic} ${e.url ?? ''}`.toLowerCase().includes(q),
    );
  }, [entries, searchQuery]);

  const cosmos = useMemo(
    () =>
      buildThoughtCosmosLayout({
        entries: filteredEntries,
        width: WORLD_W,
        height: WORLD_H,
        mode: mode === 'inbox' ? 'all' : 'vault',
      }),
    [filteredEntries, mode],
  );

  const nebulaTargets = useMemo(
    () =>
      cosmos.nodes.map((n) => ({
        id: n.id,
        homeX: n.x,
        homeY: n.y,
        radius: n.radius,
        phase: n.driftPhase,
        driftAmp: n.isInbox ? 12 : 7,
      })),
    [cosmos.nodes],
  );

  const nebulaPhysics = useNBodyPhysics(nebulaTargets, {
    width: WORLD_W,
    height: WORLD_H,
    springK: 0.025,
    damping: 0.89,
    repelStrength: 0.78,
    magnetStrength: 0.36,
    magnetRadius: 170,
  });

  const focusNodeId = hoveredNodeId ?? (cosmosScope === 'local' ? selectedEntryId : null);

  const connectedIds = useMemo(
    () => computeThoughtConnectedIds(focusNodeId, cosmos.links),
    [focusNodeId, cosmos.links],
  );

  const hoveredCluster = useMemo(() => {
    if (!draggingNode || !draggingNode.moved || !draggingNode.isInbox) return null;
    return findTargetVaultCluster(draggingNode.worldX, draggingNode.worldY, cosmos.clusters);
  }, [draggingNode, cosmos.clusters]);

  const selectedEntry = useMemo(
    () => entries.find((e) => e.id === selectedEntryId) ?? null,
    [entries, selectedEntryId],
  );

  const inboxCount = useMemo(
    () => entries.filter((e) => e.kind === 'inbox').length,
    [entries],
  );
  const vaultCount = useMemo(
    () => entries.filter((e) => e.kind !== 'inbox' && e.kind !== 'contact' && e.kind !== 'health').length,
    [entries],
  );

  const clientToWorld = (clientX: number, clientY: number) => {
    const el = stageRef.current;
    if (!el) return { x: WORLD_W / 2, y: WORLD_H / 2 };
    const rect = el.getBoundingClientRect();
    const scaleX = WORLD_W / Math.max(1, rect.width);
    const scaleY = WORLD_H / Math.max(1, rect.height);
    const scale = Math.max(scaleX, scaleY);
    const wx = (clientX - rect.left - rect.width / 2) * scale + WORLD_W / 2;
    const wy = (clientY - rect.top - rect.height / 2) * scale + WORLD_H / 2;
    return { x: wx, y: wy };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const world = clientToWorld(e.clientX, e.clientY);
    nebulaPhysics.setCursor(world.x, world.y, true);
    if (!draggingNode) return;
    nebulaPhysics.moveDrag(world.x, world.y);
    const movedDist = Math.hypot(
      e.clientX - draggingNode.startClientX,
      e.clientY - draggingNode.startClientY,
    );
    setDraggingNode((prev) =>
      prev
        ? {
            ...prev,
            worldX: world.x,
            worldY: world.y,
            moved: prev.moved || movedDist > 6,
          }
        : null,
    );
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    nebulaPhysics.endDrag();
    if (!draggingNode) return;
    if (!draggingNode.moved) {
      setSelectedEntryId(draggingNode.entryId);
    } else if (draggingNode.isInbox) {
      const targetCluster = findTargetVaultCluster(
        draggingNode.worldX,
        draggingNode.worldY,
        cosmos.clusters,
      );
      if (targetCluster) {
        if (onMoveToVault) {
          onMoveToVault(draggingNode.entryId, 'note');
        }
        if (onUpdateVault) {
          onUpdateVault(draggingNode.entryId, { kind: 'note', topic: targetCluster.topic });
        }
        setAbsorptionRing({
          id: `abs-${Date.now()}`,
          x: targetCluster.x,
          y: targetCluster.y,
          color: targetCluster.accentHex,
        });
        dispatchCanvasRipple({ x: e.clientX, y: e.clientY, tone: 'amber', burst: true });
        window.setTimeout(() => setAbsorptionRing(null), 700);
      }
    }
    setDraggingNode(null);
  };

  const handleCreateEntry = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newTitle.trim();
    if (!clean) return;
    const id = makeSafeId('vault');
    onAddVault({
      id,
      kind: mode === 'inbox' ? 'inbox' : newKind,
      title: clean,
      body: newBody.trim(),
      url: newUrl.trim() || undefined,
      topic: newTopic.trim() || 'General',
      areaId: LIFE_AREAS[0]?.id ?? 'personal_dev',
      favorite: false,
      status: mode === 'inbox' ? 'to_review' : 'active',
      createdDate: toLocalIsoDate(),
    });
    setNewTitle('');
    setNewBody('');
    setNewUrl('');
    setCaptureOpen(false);
    setSelectedEntryId(id);
  };

  return (
    <div className="oryn-module oryn-module--vault relative w-full h-[calc(100vh-88px)] min-h-[600px] overflow-hidden select-none">
      {/* Whisper Top Controls */}
      <header className="relative z-20 flex flex-wrap items-center justify-between gap-3 px-2 pt-1">
        <div>
          <h1 className="text-[16px] font-medium tracking-[-0.015em] text-[var(--text-primary)]">
            {mode === 'inbox' ? 'Capture Orbit & Routing' : 'Kinetic Thought Cosmos'}
          </h1>
          <p className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
            {mode === 'inbox'
              ? `${inboxCount} unfiled captures · Drag capture orb into any topic cluster to file`
              : `${vaultCount} notes · ${cosmos.clusters.length} topic attractors · Hover to illuminate connections`}
          </p>
        </div>

        <div className="flex items-center gap-2 pr-36 sm:pr-44">
          <div className="oryn-dock-glass rounded-[6px] p-0.5 flex items-center">
            {(
              [
                ['local', 'Local 1-hop'],
                ['global', 'Global'],
              ] as const
            ).map(([scopeId, label]) => (
              <button
                key={scopeId}
                type="button"
                onClick={() => setCosmosScope(scopeId)}
                className={`h-7 px-2.5 rounded-[5px] font-mono text-[10.5px] transition-colors cursor-pointer ${
                  cosmosScope === scopeId
                    ? 'bg-[var(--accent-primary)]/20 text-[var(--accent-primary)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--text-muted)]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter cosmos..."
              aria-label="Filter thoughts"
              className="oryn-dock-glass h-8 w-[160px] sm:w-[200px] rounded-[6px] pl-8 pr-2.5 text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-primary)]/60"
            />
          </div>

          <button
            type="button"
            onClick={() => setCaptureOpen((v) => !v)}
            className="h-8 px-3 rounded-[6px] text-[11.5px] font-medium inline-flex items-center gap-1.5 oryn-dock-glass text-[var(--text-primary)] hover:border-[var(--accent-primary)]/50 transition-colors cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            <span>{mode === 'inbox' ? 'Capture' : 'New Thought'}</span>
          </button>
        </div>
      </header>

      {/* Open Kinetic Cosmos Field */}
      <div
        ref={stageRef}
        data-testid="thought-cosmos-canvas"
        onPointerMove={handlePointerMove}
        onPointerLeave={() => nebulaPhysics.clearCursor()}
        onPointerUp={handlePointerUp}
        className="relative w-full h-[calc(100%-56px)] flex items-center justify-center overflow-hidden"
      >
        <div
          style={{ width: WORLD_W, height: WORLD_H }}
          className="relative max-w-full max-h-full"
        >
          {/* Connection Web & Cluster Gravity Rings */}
          <svg
            viewBox={`0 0 ${WORLD_W} ${WORLD_H}`}
            className="pointer-events-none absolute inset-0 w-full h-full overflow-visible"
          >
            {/* Topic Gravity Attractor Halos */}
            {cosmos.clusters.map((cluster) => {
              const isDropHot = hoveredCluster?.id === cluster.id;
              return (
                <g key={cluster.id} transform={`translate(${cluster.x}, ${cluster.y})`}>
                  <circle
                    r={isDropHot ? cluster.radius + 14 : cluster.radius}
                    fill={isDropHot ? `${cluster.accentHex}1F` : `${cluster.accentHex}08`}
                    stroke={cluster.accentHex}
                    strokeOpacity={isDropHot ? 0.72 : 0.22}
                    strokeWidth={isDropHot ? 1.6 : 1}
                    strokeDasharray={isDropHot ? 'none' : '3 7'}
                    className="transition-all duration-200"
                  />
                  <text
                    y={-cluster.radius - 10}
                    textAnchor="middle"
                    fill={isDropHot ? '#F4F1EA' : cluster.accentHex}
                    fontSize="10.5"
                    fontFamily="var(--font-mono)"
                    opacity={isDropHot ? 1 : 0.82}
                  >
                    {cluster.topic.toUpperCase()} ({cluster.count})
                  </text>
                </g>
              );
            })}

            {/* Thought Links */}
            {cosmos.links.map((link) => {
              const isLit =
                focusNodeId !== null &&
                (link.fromId === focusNodeId || link.toId === focusNodeId);
              const isDimmed = focusNodeId !== null && !isLit;
              if (cosmosScope === 'local' && focusNodeId !== null && !isLit) return null;
              return (
                <line
                  key={link.id}
                  x1={link.x1}
                  y1={link.y1}
                  x2={link.x2}
                  y2={link.y2}
                  stroke={isLit ? '#C89B6E' : 'rgba(255, 248, 238, 0.12)'}
                  strokeWidth={isLit ? 1.4 : 0.8}
                  strokeOpacity={isDimmed ? 0.06 : isLit ? 0.78 : 0.3}
                />
              );
            })}

            {/* Liquid Metaball Plasma Absorption Bridge when Inbox comet approaches Vault cluster */}
            {draggingNode?.moved && draggingNode.isInbox && hoveredCluster && (
              <g filter="url(#oryn-liquid-plasma)" opacity={0.52}>
                <circle
                  cx={hoveredCluster.x}
                  cy={hoveredCluster.y}
                  r={hoveredCluster.radius * 0.72}
                  fill={hoveredCluster.accentHex}
                />
                <circle
                  cx={draggingNode.worldX}
                  cy={draggingNode.worldY}
                  r={22}
                  fill={hoveredCluster.accentHex}
                />
              </g>
            )}

            {/* Supernova Absorption Ripple on Filing */}
            {absorptionRing && (
              <SupernovaBurstSvg
                key={absorptionRing.id}
                x={absorptionRing.x}
                y={absorptionRing.y}
                tone="amber"
              />
            )}
          </svg>

          {/* Orbiting & 60fps Drifting Thought Orbs */}
          {cosmos.nodes.map((node) => {
            const phys = nebulaPhysics.stateMap.get(node.id);
            const isDraggingThis = draggingNode?.entryId === node.id && draggingNode.moved;
            const nx = isDraggingThis ? draggingNode.worldX : (phys?.x ?? node.x);
            const ny = isDraggingThis ? draggingNode.worldY : (phys?.y ?? node.y);
            const isDimmed = focusNodeId !== null && !connectedIds.has(node.id);
            if (cosmosScope === 'local' && focusNodeId !== null && isDimmed) return null;
            const isSelected = selectedEntryId === node.id;

            return (
              <div
                key={node.id}
                data-cosmos-node={node.id}
                style={{
                  left: `${(nx / WORLD_W) * 100}%`,
                  top: `${(ny / WORLD_H) * 100}%`,
                  transform: 'translate(-50%, -50%)',
                  opacity: isDimmed ? 0.25 : 1,
                }}
                onMouseEnter={() => setHoveredNodeId(node.id)}
                onMouseLeave={() => setHoveredNodeId((cur) => (cur === node.id ? null : cur))}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  const world = clientToWorld(e.clientX, e.clientY);
                  nebulaPhysics.startDrag(node.id, world.x, world.y);
                  setDraggingNode({
                    entryId: node.id,
                    isInbox: node.isInbox,
                    startClientX: e.clientX,
                    startClientY: e.clientY,
                    worldX: world.x,
                    worldY: world.y,
                    moved: false,
                  });
                }}
                className={`group absolute flex flex-col items-center transition-opacity duration-200 ${
                  isDraggingThis ? 'z-30 cursor-grabbing' : 'z-20 cursor-grab'
                }`}
              >
                <div
                  style={{
                    width: node.radius * 2,
                    height: node.radius * 2,
                    borderColor: isSelected
                      ? '#F4F1EA'
                      : node.isInbox
                        ? '#C89B6E'
                        : `${node.accentHex}AA`,
                    boxShadow: `0 0 ${node.isInbox ? 22 : 16}px ${node.accentHex}44`,
                  }}
                  className="rounded-full border bg-[#141210]/95 flex items-center justify-center transition-transform duration-150 group-hover:scale-120"
                >
                  <span
                    style={{ backgroundColor: node.accentHex }}
                    className={`rounded-full ${
                      node.entry.favorite ? 'h-2.5 w-2.5' : 'h-2 w-2'
                    }`}
                  />
                </div>

                <span className="pointer-events-none mt-1.5 max-w-[136px] truncate rounded-[4px] bg-[#070709]/80 px-1.5 py-0.5 text-[10.5px] text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]">
                  {node.entry.title}
                </span>
              </div>
            );
          })}

          {cosmos.nodes.length === 0 && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-6">
              <Sparkles className="h-6 w-6 text-[var(--accent-primary)] mb-2 opacity-80" />
              <p className="text-[14px] text-[var(--text-primary)] font-medium">
                {mode === 'inbox' ? 'Capture orbit is clear' : 'No matching thoughts in cosmos'}
              </p>
              <p className="text-[12px] text-[var(--text-muted)] mt-1">
                Spawn a capture orb or adjust your filter.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Floating Capture Orb Form */}
      {captureOpen && (
        <form
          onSubmit={handleCreateEntry}
          className="oryn-dock-glass oryn-view-enter fixed top-20 right-6 z-30 w-[310px] rounded-[10px] p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--accent-primary)]">
              {mode === 'inbox' ? 'Raw Capture Orb' : 'New Thought Orb'}
            </span>
            <button
              type="button"
              aria-label="Close capture form"
              onClick={() => setCaptureOpen(false)}
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <input
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Thought or link title..."
            autoFocus
            className="ui-input w-full h-8 px-2.5 text-[12.5px]"
          />

          <textarea
            value={newBody}
            onChange={(e) => setNewBody(e.target.value)}
            placeholder="Notes, fragments, or context..."
            rows={3}
            className="ui-input w-full p-2.5 text-[12px] resize-none"
          />

          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={newTopic}
              onChange={(e) => setNewTopic(e.target.value)}
              placeholder="Topic cluster"
              className="ui-input h-8 px-2 text-[11.5px]"
            />
            {mode === 'vault' ? (
              <select
                aria-label="Entry kind"
                value={newKind}
                onChange={(e) => setNewKind(e.target.value as VaultKind)}
                className="ui-input h-8 px-2 text-[11.5px]"
              >
                <option value="note">Note</option>
                <option value="resource">Resource</option>
                <option value="book">Book</option>
                <option value="journal">Journal</option>
              </select>
            ) : (
              <input
                type="url"
                value={newUrl}
                onChange={(e) => setNewUrl(e.target.value)}
                placeholder="https://..."
                className="ui-input h-8 px-2 text-[11.5px]"
              />
            )}
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="h-8 px-3.5 rounded-[5px] bg-[var(--accent-primary)] text-[#11100E] text-[11.5px] font-semibold cursor-pointer"
            >
              Launch Orb
            </button>
          </div>
        </form>
      )}

      {/* Floating Glass Thought Editor Sheet */}
      {selectedEntry && (
        <aside
          aria-label="Thought Inspector"
          className="oryn-dock-glass oryn-view-enter fixed top-20 right-4 z-30 w-[340px] max-w-[calc(100vw-32px)] max-h-[calc(100vh-120px)] overflow-y-auto rounded-[12px] p-4 space-y-3.5"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--accent-primary)]">
                {selectedEntry.kind} · {selectedEntry.topic || 'General'}
              </span>
              {onUpdateVault ? (
                <input
                  type="text"
                  value={selectedEntry.title}
                  onChange={(e) => onUpdateVault(selectedEntry.id, { title: e.target.value })}
                  className="mt-1 w-full bg-transparent text-[15px] font-medium text-[var(--text-primary)] focus:outline-none border-b border-transparent focus:border-[var(--accent-primary)]/40"
                />
              ) : (
                <h2 className="text-[15px] font-medium text-[var(--text-primary)] mt-0.5">
                  {selectedEntry.title}
                </h2>
              )}
            </div>
            <button
              type="button"
              aria-label="Close thought inspector"
              onClick={() => setSelectedEntryId(null)}
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {onUpdateVault ? (
            <textarea
              value={selectedEntry.body}
              onChange={(e) => onUpdateVault(selectedEntry.id, { body: e.target.value })}
              rows={5}
              placeholder="Write freely..."
              className="ui-input w-full p-2.5 text-[12.5px] leading-relaxed resize-y"
            />
          ) : (
            <p className="text-[12.5px] text-[var(--text-secondary)] whitespace-pre-line leading-relaxed">
              {selectedEntry.body || 'No notes recorded.'}
            </p>
          )}

          {onUpdateVault && (
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={selectedEntry.topic}
                onChange={(e) => onUpdateVault(selectedEntry.id, { topic: e.target.value })}
                placeholder="Topic"
                className="ui-input h-8 px-2 text-[11.5px]"
              />
              <select
                aria-label="Thought kind"
                value={selectedEntry.kind}
                onChange={(e) =>
                  onUpdateVault(selectedEntry.id, { kind: e.target.value as VaultKind })
                }
                className="ui-input h-8 px-2 text-[11.5px]"
              >
                <option value="inbox">Inbox</option>
                <option value="note">Note</option>
                <option value="resource">Resource</option>
                <option value="book">Book</option>
                <option value="journal">Journal</option>
              </select>
            </div>
          )}

          {selectedEntry.url && (
            <a
              href={selectedEntry.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-[11.5px] text-[var(--accent-primary)] hover:underline"
            >
              <span>Open Reference Link</span>
              <ArrowUpRight className="h-3 w-3" />
            </a>
          )}

          {/* Routing & Actions */}
          <div className="pt-2 border-t border-[var(--border-subtle)] flex flex-wrap items-center gap-2">
            {selectedEntry.kind === 'inbox' && onMoveToVault && (
              <button
                type="button"
                onClick={(e) => {
                  onMoveToVault(selectedEntry.id, 'note');
                  dispatchCanvasRipple({ x: e.clientX, y: e.clientY, tone: 'amber', burst: true });
                }}
                className="h-7 px-2.5 rounded-[5px] border border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/16 text-[11px] text-[var(--accent-primary)] inline-flex items-center gap-1 cursor-pointer"
              >
                <Archive className="h-3 w-3" />
                <span>File to Vault</span>
              </button>
            )}

            {onPromoteToTask && (
              <button
                type="button"
                onClick={() => {
                  onPromoteToTask(selectedEntry);
                  setSelectedEntryId(null);
                }}
                className="h-7 px-2.5 rounded-[5px] oryn-dock-glass text-[11px] text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer"
              >
                <ListChecks className="h-3 w-3 text-[#6B9E7E]" />
                <span>To Task</span>
              </button>
            )}

            {onPromoteToProject && (
              <button
                type="button"
                onClick={() => {
                  onPromoteToProject(selectedEntry);
                  setSelectedEntryId(null);
                }}
                className="h-7 px-2.5 rounded-[5px] oryn-dock-glass text-[11px] text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer"
              >
                <FolderPlus className="h-3 w-3 text-[#6E85A3]" />
                <span>To Project</span>
              </button>
            )}

            {onToggleFavorite && (
              <button
                type="button"
                onClick={() => onToggleFavorite(selectedEntry.id)}
                className={`h-7 px-2.5 rounded-[5px] oryn-dock-glass text-[11px] inline-flex items-center gap-1 cursor-pointer ${
                  selectedEntry.favorite ? 'text-[var(--accent-primary)]' : 'text-[var(--text-muted)]'
                }`}
              >
                <Star className="h-3 w-3" />
                <span>{selectedEntry.favorite ? 'Starred' : 'Star'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                onDeleteVault(selectedEntry.id);
                setSelectedEntryId(null);
              }}
              className="ml-auto inline-flex items-center gap-1 text-[11px] text-[var(--semantic-danger)] hover:opacity-80 cursor-pointer"
            >
              <Trash2 className="h-3 w-3" />
              <span>Delete</span>
            </button>
          </div>
        </aside>
      )}
    </div>
  );
};

export const InboxView: React.FC<InboxViewProps> = ({
  entries,
  onAddVault,
  onUpdateVault,
  onPromoteToTask,
  onPromoteToProject,
  onMoveToVault,
  onDeleteVault,
}) => (
  <ThoughtCosmosStage
    mode="inbox"
    entries={entries}
    onAddVault={onAddVault}
    onUpdateVault={onUpdateVault}
    onPromoteToTask={onPromoteToTask}
    onPromoteToProject={onPromoteToProject}
    onMoveToVault={onMoveToVault}
    onDeleteVault={onDeleteVault}
  />
);

export const VaultView: React.FC<VaultViewProps> = ({
  entries,
  onAddVault,
  onUpdateVault,
  onToggleFavorite,
  onMoveToVault,
  onDeleteVault,
}) => (
  <ThoughtCosmosStage
    mode="vault"
    entries={entries}
    onAddVault={onAddVault}
    onUpdateVault={onUpdateVault}
    onToggleFavorite={onToggleFavorite}
    onMoveToVault={onMoveToVault}
    onDeleteVault={onDeleteVault}
  />
);

export function createPromotedTaskFromInbox(entry: VaultEntry): TaskItem {
  const domain =
    entry.areaId === 'studies'
      ? 'student'
      : entry.areaId === 'business_agency'
        ? 'agency'
        : 'life';
  return {
    id: makeSafeId('task'),
    title: entry.title,
    domain,
    status: 'todo',
    priority: 'normal',
    dueDate: toLocalIsoDate(),
    areaId: entry.areaId || 'personal_dev',
    isExam: false,
  };
}

export function createPromotedProjectFromInbox(entry: VaultEntry): ProjectOrGoal {
  const domain =
    entry.areaId === 'studies'
      ? 'student'
      : entry.areaId === 'business_agency'
        ? 'agency'
        : 'life';
  return {
    id: makeSafeId('proj'),
    kind: 'project',
    title: entry.title,
    domain,
    areaId: entry.areaId || 'personal_dev',
    quarter: 'Q1',
    status: 'in_progress',
    actionSteps: entry.body ? [entry.body.slice(0, 140)] : ['Define first milestone'],
    dueDate: `${new Date().getFullYear()}-12-31`,
  };
}
