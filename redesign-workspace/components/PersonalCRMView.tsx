'use client';

import React, { useMemo, useRef, useState } from 'react';
import { CalendarPlus, Mail, Phone, Plus, Search, Trash2, Users, X } from 'lucide-react';
import { TaskItem, VaultEntry } from '../types/os';
import { makeSafeId, toLocalIsoDate } from '../utils/osLogic';
import {
  ElasticTetherSvg,
  EnergyFilament,
  FloatingHudDrawer,
  SupernovaBurstSvg,
  useNBodyPhysics,
  useReducedMotionFlag,
} from './SpatialPhysicsEngine';
import { NBodyNodeInput } from '../utils/spatialPhysics';
import { dispatchCanvasRipple } from './AmbientConstellationCanvas';

interface PersonalCRMViewProps {
  contacts: VaultEntry[];
  onAddContact: (entry: VaultEntry) => void;
  onUpdateContact: (id: string, patch: Partial<VaultEntry>) => void;
  onDeleteContact: (id: string) => void;
  onAddTask: (task: TaskItem) => void;
}

type OrbitTier = 'close' | 'steady' | 'drift';

const ORBIT_RINGS: { tier: OrbitTier; label: string; radius: number; color: string }[] = [
  { tier: 'close', label: 'Close Orbit', radius: 96, color: '#6B9E7E' },
  { tier: 'steady', label: 'Steady Orbit', radius: 172, color: '#C89B6E' },
  { tier: 'drift', label: 'Follow-Up / Drift', radius: 246, color: '#D4726A' },
];

const STAGE_SIZE = 580;
const CENTER = STAGE_SIZE / 2;

function daysBetween(olderIso: string, newerIso: string): number {
  const a = new Date(`${olderIso}T12:00:00`).getTime();
  const b = new Date(`${newerIso}T12:00:00`).getTime();
  return Math.round((b - a) / 86400000);
}

function classifyContactTier(contact: VaultEntry, today: string): {
  tier: OrbitTier;
  isDue: boolean;
} {
  const isDue = Boolean(contact.contactFollowUpDate && contact.contactFollowUpDate <= today);
  if (isDue) return { tier: 'drift', isDue: true };
  if (contact.contactLastContacted) {
    const age = daysBetween(contact.contactLastContacted, today);
    if (age <= 14) return { tier: 'close', isDue: false };
    if (age <= 45) return { tier: 'steady', isDue: false };
    return { tier: 'drift', isDue: false };
  }
  return { tier: 'steady', isDue: false };
}

function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}

export const PersonalCRMView: React.FC<PersonalCRMViewProps> = ({
  contacts,
  onAddContact,
  onUpdateContact,
  onDeleteContact,
  onAddTask,
}) => {
  const reducedMotion = useReducedMotionFlag();
  const stageRef = useRef<HTMLDivElement | null>(null);
  const today = toLocalIsoDate();

  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [supernova, setSupernova] = useState<{ x: number; y: number; key: number } | null>(null);

  // Drag-inward to log touchpoint today
  const [draggingContact, setDraggingContact] = useState<{
    id: string;
    startClientX: number;
    startClientY: number;
    stageX: number;
    stageY: number;
    moved: boolean;
  } | null>(null);

  // New contact form
  const [name, setName] = useState('');
  const [organization, setOrganization] = useState('');
  const [role, setRole] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [context, setContext] = useState('');
  const [tags, setTags] = useState('');
  const [lastContacted, setLastContacted] = useState('');
  const [followUp, setFollowUp] = useState('');

  const filteredContacts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter((contact) =>
      [
        contact.title,
        contact.contactOrganization,
        contact.contactRole,
        contact.body,
        ...(contact.contactTags ?? []),
      ]
        .join(' ')
        .toLowerCase()
        .includes(q),
    );
  }, [contacts, search]);

  const dueCount = useMemo(
    () => contacts.filter((c) => c.contactFollowUpDate && c.contactFollowUpDate <= today).length,
    [contacts, today],
  );
  const upcomingCount = useMemo(
    () => contacts.filter((c) => c.contactFollowUpDate && c.contactFollowUpDate > today).length,
    [contacts, today],
  );

  const contactNodes = useMemo(() => {
    const grouped: Record<OrbitTier, VaultEntry[]> = { close: [], steady: [], drift: [] };
    const meta = new Map<string, { tier: OrbitTier; isDue: boolean }>();
    for (const c of filteredContacts) {
      const m = classifyContactTier(c, today);
      meta.set(c.id, m);
      grouped[m.tier].push(c);
    }

    return filteredContacts.map((contact) => {
      const info = meta.get(contact.id) ?? { tier: 'steady' as OrbitTier, isDue: false };
      const ring = ORBIT_RINGS.find((r) => r.tier === info.tier) ?? ORBIT_RINGS[1];
      const siblings = grouped[info.tier];
      const idx = Math.max(
        0,
        siblings.findIndex((s) => s.id === contact.id),
      );
      const angleOffset = info.tier === 'close' ? -Math.PI / 2 : info.tier === 'steady' ? -0.4 : 0.35;
      const angle = (idx / Math.max(1, siblings.length)) * Math.PI * 2 + angleOffset;
      return {
        contact,
        ring,
        isDue: info.isDue,
        x: CENTER + Math.cos(angle) * ring.radius,
        y: CENTER + Math.sin(angle) * ring.radius,
      };
    });
  }, [filteredContacts, today]);

  const physicsTargets = useMemo<NBodyNodeInput[]>(
    () =>
      contactNodes.map((n, idx) => ({
        id: n.contact.id,
        homeX: n.x,
        homeY: n.y,
        radius: 24,
        mass: 1,
        charge: 1,
        phase: (idx * 1.19) % (Math.PI * 2),
        driftAmp: n.isDue ? 10 : 7,
      })),
    [contactNodes],
  );

  const crmPhysics = useNBodyPhysics(physicsTargets, {
    width: STAGE_SIZE,
    height: STAGE_SIZE,
    springK: 0.032,
    damping: 0.87,
    repelStrength: 0.7,
    magnetStrength: 0.36,
    magnetRadius: 155,
  });

  const selected = useMemo(
    () => contacts.find((c) => c.id === selectedId) ?? null,
    [contacts, selectedId],
  );

  const isHoveringCore = useMemo(() => {
    if (!draggingContact || !draggingContact.moved) return false;
    return Math.hypot(draggingContact.stageX - CENTER, draggingContact.stageY - CENTER) <= 78;
  }, [draggingContact]);

  const isPlasmaBridging = useMemo(() => {
    if (!draggingContact || !draggingContact.moved) return false;
    return Math.hypot(draggingContact.stageX - CENTER, draggingContact.stageY - CENTER) <= 135;
  }, [draggingContact]);

  const resetForm = () => {
    setName('');
    setOrganization('');
    setRole('');
    setEmail('');
    setPhone('');
    setContext('');
    setTags('');
    setLastContacted('');
    setFollowUp('');
    setShowForm(false);
  };

  const handleCreateContact = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) return;
    onAddContact({
      id: makeSafeId('contact'),
      kind: 'contact',
      title: cleanName,
      body: context.trim(),
      topic: 'Personal CRM',
      areaId: 'relationships',
      favorite: false,
      status: 'active',
      createdDate: today,
      contactOrganization: organization.trim(),
      contactRole: role.trim(),
      contactEmail: email.trim(),
      contactPhone: phone.trim(),
      contactLastContacted: lastContacted,
      contactFollowUpDate: followUp,
      contactTags: tags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
    });
    resetForm();
  };

  const createFollowUpTask = (contact: VaultEntry) => {
    const dueDate = contact.contactFollowUpDate || today;
    onAddTask({
      id: makeSafeId('task'),
      title: `Follow up with ${contact.title}`,
      domain: 'life',
      status: 'todo',
      priority: 'normal',
      dueDate,
      areaId: 'relationships',
      isExam: false,
    });
    onUpdateContact(contact.id, { contactFollowUpDate: '' });
  };

  const getStageCoords = (clientX: number, clientY: number) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return { x: CENTER, y: CENTER };
    return {
      x: ((clientX - rect.left) / rect.width) * STAGE_SIZE,
      y: ((clientY - rect.top) / rect.height) * STAGE_SIZE,
    };
  };

  const triggerTouchpointBurst = (stageX = CENTER, stageY = CENTER) => {
    setSupernova({ x: stageX, y: stageY, key: Date.now() });
    window.setTimeout(() => setSupernova(null), 750);
    const rect = stageRef.current?.getBoundingClientRect();
    if (rect) {
      dispatchCanvasRipple({
        x: rect.left + (stageX / STAGE_SIZE) * rect.width,
        y: rect.top + (stageY / STAGE_SIZE) * rect.height,
        tone: 'sage',
        burst: true,
      });
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const pt = getStageCoords(e.clientX, e.clientY);
    crmPhysics.setCursor(pt.x, pt.y, true);
    if (!draggingContact) return;
    const moved =
      draggingContact.moved ||
      Math.hypot(e.clientX - draggingContact.startClientX, e.clientY - draggingContact.startClientY) > 6;
    if (moved) {
      crmPhysics.moveDrag(pt.x, pt.y);
    }
    setDraggingContact({
      ...draggingContact,
      stageX: pt.x,
      stageY: pt.y,
      moved,
    });
  };

  const handlePointerUp = () => {
    const release = crmPhysics.endDrag();
    if (!draggingContact) return;
    if (!draggingContact.moved) {
      setSelectedId(draggingContact.id);
      setDraggingContact(null);
      return;
    }
    const dist = Math.hypot(draggingContact.stageX - CENTER, draggingContact.stageY - CENTER);
    const headingInward = release
      ? (CENTER - release.x) * release.vx + (CENTER - release.y) * release.vy > 0
      : false;
    const flungIntoCore = Boolean(release && release.speed > 9 && headingInward && dist <= 165);

    if (dist <= 78 || flungIntoCore) {
      onUpdateContact(draggingContact.id, { contactLastContacted: today });
      triggerTouchpointBurst(CENTER, CENTER);
    }
    setDraggingContact(null);
  };

  return (
    <div
      className="oryn-view-enter relative min-h-[calc(100vh-48px)] w-full flex flex-col justify-between pb-24"
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onPointerLeave={() => crmPhysics.clearCursor()}
    >
      {/* Top Spatial HUD */}
      <header className="flex flex-wrap items-start justify-between gap-4 px-2 pt-2 pr-36 sm:pr-44">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.14em] text-[#6B9E7E]">
            <Users className="h-3.5 w-3.5" />
            <span>Relationship Gravity</span>
          </div>
          <h1 className="mt-1 text-[26px] font-light tracking-[-0.025em] text-[#F4F1EA]">
            Personal CRM
          </h1>
          <p className="mt-1 text-[13px] text-[#9A9389]">
            {contacts.length} people · {dueCount} follow-ups due · {upcomingCount} scheduled · Drag
            any orb to center to log today
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="oryn-dock-glass flex items-center gap-2 rounded-full px-3.5 py-1.5">
            <Search className="h-3.5 w-3.5 text-[#9A9389]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter orbit..."
              aria-label="Filter contacts"
              className="w-32 sm:w-44 bg-transparent text-[12px] text-[#F4F1EA] placeholder:text-[#9A9389] focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="oryn-dock-glass inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12px] text-[#F4F1EA] hover:bg-white/[0.08] cursor-pointer"
          >
            {showForm ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
            <span>{showForm ? 'Close' : 'Add Person'}</span>
          </button>
        </div>
      </header>

      {/* Floating Add Person Glass Form */}
      {showForm && (
        <form
          onSubmit={handleCreateContact}
          className="oryn-dock-glass oryn-view-enter mx-auto mt-4 w-full max-w-[740px] rounded-[14px] p-4 grid grid-cols-1 sm:grid-cols-3 gap-2.5"
        >
          <input
            required
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Full name *"
            className="rounded-[8px] border border-white/10 bg-[#0E0D0C]/80 px-3 py-2 text-[12.5px] text-[#F4F1EA] placeholder:text-[#9A9389]"
          />
          <input
            type="text"
            value={organization}
            onChange={(e) => setOrganization(e.target.value)}
            placeholder="Organization"
            className="rounded-[8px] border border-white/10 bg-[#0E0D0C]/80 px-3 py-2 text-[12.5px] text-[#F4F1EA] placeholder:text-[#9A9389]"
          />
          <input
            type="text"
            value={role}
            onChange={(e) => setRole(e.target.value)}
            placeholder="Role / relationship"
            className="rounded-[8px] border border-white/10 bg-[#0E0D0C]/80 px-3 py-2 text-[12.5px] text-[#F4F1EA] placeholder:text-[#9A9389]"
          />
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email"
            className="rounded-[8px] border border-white/10 bg-[#0E0D0C]/80 px-3 py-2 text-[12.5px] text-[#F4F1EA] placeholder:text-[#9A9389]"
          />
          <input
            type="text"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Phone"
            className="rounded-[8px] border border-white/10 bg-[#0E0D0C]/80 px-3 py-2 text-[12.5px] text-[#F4F1EA] placeholder:text-[#9A9389]"
          />
          <input
            type="text"
            value={tags}
            onChange={(e) => setTags(e.target.value)}
            placeholder="Tags (comma separated)"
            className="rounded-[8px] border border-white/10 bg-[#0E0D0C]/80 px-3 py-2 text-[12.5px] text-[#F4F1EA] placeholder:text-[#9A9389]"
          />
          <label className="text-[11px] text-[#9A9389]">
            Last contacted
            <input
              type="date"
              value={lastContacted}
              onChange={(e) => setLastContacted(e.target.value)}
              className="mt-1 w-full rounded-[8px] border border-white/10 bg-[#0E0D0C]/80 px-2.5 py-1.5 font-mono text-[11.5px] text-[#F4F1EA]"
            />
          </label>
          <label className="text-[11px] text-[#9A9389]">
            Follow-up date
            <input
              type="date"
              value={followUp}
              onChange={(e) => setFollowUp(e.target.value)}
              className="mt-1 w-full rounded-[8px] border border-white/10 bg-[#0E0D0C]/80 px-2.5 py-1.5 font-mono text-[11.5px] text-[#F4F1EA]"
            />
          </label>
          <div className="flex items-end">
            <button
              type="submit"
              className="w-full rounded-[8px] bg-[#6B9E7E] py-2 text-[12px] font-medium text-[#0E0D0C] hover:brightness-110 cursor-pointer"
            >
              Add to Orbit
            </button>
          </div>
          <input
            type="text"
            value={context}
            onChange={(e) => setContext(e.target.value)}
            placeholder="Shared context, how you met, or what matters to them..."
            className="sm:col-span-3 rounded-[8px] border border-white/10 bg-[#0E0D0C]/80 px-3 py-2 text-[12.5px] text-[#F4F1EA] placeholder:text-[#9A9389]"
          />
        </form>
      )}

      {/* Concentric Proximity Orbit Stage */}
      <div className="relative flex-1 flex flex-col items-center justify-center my-4">
        <div
          ref={stageRef}
          className="relative w-full max-w-[580px] aspect-square flex items-center justify-center touch-none select-none"
        >
          <svg
            viewBox={`0 0 ${STAGE_SIZE} ${STAGE_SIZE}`}
            className="absolute inset-0 h-full w-full overflow-visible"
          >
            <defs>
              <radialGradient id="crm-core-glow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="rgba(107, 158, 126, 0.25)" />
                <stop offset="70%" stopColor="rgba(200, 155, 110, 0.08)" />
                <stop offset="100%" stopColor="rgba(7, 7, 9, 0)" />
              </radialGradient>
            </defs>

            <circle cx={CENTER} cy={CENTER} r={120} fill="url(#crm-core-glow)" />

            {ORBIT_RINGS.map((ring) => (
              <g key={ring.tier}>
                <circle
                  cx={CENTER}
                  cy={CENTER}
                  r={ring.radius}
                  fill="none"
                  stroke={ring.color}
                  strokeOpacity={0.22}
                  strokeDasharray={ring.tier === 'drift' ? '4 6' : undefined}
                />
                <text
                  x={CENTER}
                  y={CENTER - ring.radius - 6}
                  textAnchor="middle"
                  fill={ring.color}
                  fillOpacity={0.75}
                  fontSize="9"
                  fontFamily="monospace"
                  letterSpacing="0.12em"
                >
                  {ring.label.toUpperCase()}
                </text>
              </g>
            ))}

            {/* Liquid Plasma Metaball Fusion Bridge when dragging close to Core */}
            {isPlasmaBridging && draggingContact && (
              <g filter="url(#oryn-liquid-plasma)" className="pointer-events-none">
                <circle cx={CENTER} cy={CENTER} r={46} fill="rgba(107, 158, 126, 0.52)" />
                <circle
                  cx={(CENTER + draggingContact.stageX) / 2}
                  cy={(CENTER + draggingContact.stageY) / 2}
                  r={22}
                  fill="rgba(107, 158, 126, 0.44)"
                />
                <circle
                  cx={draggingContact.stageX}
                  cy={draggingContact.stageY}
                  r={24}
                  fill="rgba(107, 158, 126, 0.65)"
                />
              </g>
            )}

            {/* Filaments & Motion Trails from Personal Core to Contact Orbs */}
            {contactNodes.map((node) => {
              const pState = crmPhysics.stateMap.get(node.contact.id);
              const isDraggingThis =
                draggingContact?.id === node.contact.id && draggingContact.moved;
              const x = isDraggingThis ? draggingContact.stageX : (pState?.x ?? node.x);
              const y = isDraggingThis ? draggingContact.stageY : (pState?.y ?? node.y);
              const trailPts =
                pState && pState.trail.length > 1
                  ? pState.trail.map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(' ')
                  : '';
              return (
                <React.Fragment key={`crm-fil-${node.contact.id}`}>
                  {trailPts && (
                    <polyline
                      points={trailPts}
                      fill="none"
                      stroke={node.ring.color}
                      strokeOpacity={0.26}
                      strokeWidth={1.6}
                      strokeLinecap="round"
                    />
                  )}
                  <EnergyFilament
                    x1={CENTER}
                    y1={CENTER}
                    x2={x}
                    y2={y}
                    color={node.ring.color}
                    opacity={selectedId === node.contact.id ? 0.72 : 0.26}
                    strokeWidth={selectedId === node.contact.id ? 1.6 : 1.05}
                    curveOffset={10}
                    animated={!reducedMotion}
                  />
                </React.Fragment>
              );
            })}

            {/* Live Elastic Tether while dragging */}
            {draggingContact && draggingContact.moved && (
              <ElasticTetherSvg
                x1={CENTER}
                y1={CENTER}
                x2={draggingContact.stageX}
                y2={draggingContact.stageY}
                maxDist={260}
              />
            )}

            {/* 30-Particle Supernova Burst on touchpoint log */}
            {supernova && !reducedMotion && (
              <SupernovaBurstSvg
                key={supernova.key}
                x={supernova.x}
                y={supernova.y}
                tone="sage"
              />
            )}
          </svg>

          {/* Central Personal Core Drop Target */}
          <div
            className={`relative z-10 flex h-24 w-24 flex-col items-center justify-center rounded-full border transition-all duration-300 text-center pointer-events-none ${
              isHoveringCore
                ? 'scale-115 border-[#6B9E7E] bg-[#6B9E7E]/25 shadow-[0_0_36px_rgba(107,158,126,0.5)]'
                : 'border-white/15 bg-[#121110]/90 shadow-[0_0_24px_rgba(107,158,126,0.2)]'
            }`}
          >
            <span className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-[#6B9E7E]">
              {isHoveringCore ? 'Release' : 'Core'}
            </span>
            <span className="mt-0.5 text-[11px] text-[#F4F1EA]">
              {isHoveringCore ? 'Log Today' : `${contacts.length} people`}
            </span>
          </div>

          {/* Orbiting Contact Orbs */}
          {contactNodes.map((node) => {
            const pState = crmPhysics.stateMap.get(node.contact.id);
            const isDraggingThis =
              draggingContact?.id === node.contact.id && draggingContact.moved;
            const x = isDraggingThis ? draggingContact.stageX : (pState?.x ?? node.x);
            const y = isDraggingThis ? draggingContact.stageY : (pState?.y ?? node.y);
            const leftPct = (x / STAGE_SIZE) * 100;
            const topPct = (y / STAGE_SIZE) * 100;
            const isSelected = selectedId === node.contact.id;

            return (
              <div
                key={node.contact.id}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  const pt = getStageCoords(e.clientX, e.clientY);
                  crmPhysics.startDrag(node.contact.id, pt.x, pt.y);
                  setDraggingContact({
                    id: node.contact.id,
                    startClientX: e.clientX,
                    startClientY: e.clientY,
                    stageX: pt.x,
                    stageY: pt.y,
                    moved: false,
                  });
                }}
                style={{
                  left: `${leftPct}%`,
                  top: `${topPct}%`,
                  transform: 'translate(-50%, -50%)',
                }}
                className="group absolute z-20 flex flex-col items-center cursor-grab active:cursor-grabbing"
              >
                <div
                  style={{
                    borderColor: isSelected ? '#F4F1EA' : `${node.ring.color}CC`,
                    boxShadow: isSelected
                      ? `0 0 28px ${node.ring.color}99`
                      : `0 0 16px ${node.ring.color}44`,
                  }}
                  className={`relative flex h-11 w-11 items-center justify-center rounded-full border bg-[#141210]/95 text-[11.5px] font-medium text-[#F4F1EA] transition-transform duration-200 group-hover:scale-115 ${
                    node.isDue ? 'ring-2 ring-[#D4726A]/50' : ''
                  }`}
                >
                  {getInitials(node.contact.title) || '?'}
                  {node.isDue && (
                    <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-[#D4726A]" />
                  )}
                </div>
                <span className="mt-1 max-w-[104px] truncate rounded bg-[#070709]/85 px-1.5 py-0.5 text-[10.5px] text-[#F4F1EA]">
                  {node.contact.title}
                </span>
                {node.contact.contactFollowUpDate && (
                  <span className="font-mono text-[9px] text-[#9A9389]">
                    {node.isDue ? 'Due ' : ''}
                    {node.contact.contactFollowUpDate.slice(5)}
                  </span>
                )}
              </div>
            );
          })}

          {filteredContacts.length === 0 && (
            <div className="absolute bottom-8 z-20 text-center">
              <p className="text-[13px] text-[#9A9389]">
                {contacts.length === 0
                  ? 'No people in orbit yet. Add someone you want to stay close to.'
                  : 'No contacts match that filter.'}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Contact Inspector FloatingHudDrawer */}
      <FloatingHudDrawer
        open={Boolean(selected)}
        eyebrow={
          selected
            ? [selected.contactRole, selected.contactOrganization].filter(Boolean).join(' · ') ||
              'Relationship Orbit'
            : undefined
        }
        title={selected?.title ?? ''}
        onClose={() => setSelectedId(null)}
        ariaLabel="Contact Inspector"
      >
        {selected && (
          <div className="space-y-4">
            {selected.body && (
              <p className="text-[12.5px] leading-relaxed text-[#9A9389] whitespace-pre-wrap">
                {selected.body}
              </p>
            )}

            <div className="space-y-2 text-[12px]">
              {selected.contactEmail && (
                <p className="flex items-center gap-2 text-[#F4F1EA]">
                  <Mail className="h-3.5 w-3.5 text-[#9A9389] shrink-0" />
                  <span className="break-all">{selected.contactEmail}</span>
                </p>
              )}
              {selected.contactPhone && (
                <p className="flex items-center gap-2 font-mono text-[#F4F1EA]">
                  <Phone className="h-3.5 w-3.5 text-[#9A9389] shrink-0" />
                  <span>{selected.contactPhone}</span>
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 text-[11.5px]">
              <label className="text-[#9A9389]">
                Last interaction
                <input
                  type="date"
                  value={selected.contactLastContacted ?? ''}
                  onChange={(e) =>
                    onUpdateContact(selected.id, { contactLastContacted: e.target.value })
                  }
                  className="mt-1 w-full rounded-[6px] border border-white/10 bg-[#0E0D0C]/80 px-2 py-1 font-mono text-[11px] text-[#F4F1EA]"
                />
              </label>
              <label className="text-[#9A9389]">
                Follow-up date
                <input
                  type="date"
                  value={selected.contactFollowUpDate ?? ''}
                  onChange={(e) =>
                    onUpdateContact(selected.id, { contactFollowUpDate: e.target.value })
                  }
                  className="mt-1 w-full rounded-[6px] border border-white/10 bg-[#0E0D0C]/80 px-2 py-1 font-mono text-[11px] text-[#F4F1EA]"
                />
              </label>
            </div>

            {selected.contactTags && selected.contactTags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {selected.contactTags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full bg-white/[0.06] px-2.5 py-0.5 text-[10.5px] text-[#9A9389]"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            )}

            <div className="flex flex-wrap gap-2 pt-2 border-t border-white/[0.08]">
              <button
                type="button"
                onClick={() => {
                  onUpdateContact(selected.id, { contactLastContacted: today });
                  triggerTouchpointBurst(CENTER, CENTER);
                }}
                className="flex-1 rounded-[8px] bg-[#6B9E7E] px-3 py-1.5 text-[12px] font-medium text-[#0E0D0C] hover:brightness-110 cursor-pointer"
              >
                Log Touchpoint Today
              </button>

              {selected.contactFollowUpDate && (
                <button
                  type="button"
                  onClick={() => createFollowUpTask(selected)}
                  className="inline-flex items-center gap-1.5 rounded-[8px] bg-white/[0.08] px-3 py-1.5 text-[12px] text-[#F4F1EA] hover:bg-white/[0.14] cursor-pointer"
                >
                  <CalendarPlus className="h-3.5 w-3.5" /> Task
                </button>
              )}
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => {
                  onDeleteContact(selected.id);
                  setSelectedId(null);
                }}
                className="inline-flex items-center gap-1 text-[11.5px] text-[#D4726A] hover:brightness-125 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" /> Remove person
              </button>
            </div>
          </div>
        )}
      </FloatingHudDrawer>
    </div>
  );
};
