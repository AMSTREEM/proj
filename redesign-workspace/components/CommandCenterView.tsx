'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  CurrencyCode,
  DomainType,
  HabitItem,
  OptionalModuleId,
  TaskItem,
  VaultEntry,
  WorkspaceData,
  WorkspaceView,
} from '../types/os';
import {
  calculateDailyMomentum,
  calculateDailyProgress,
  makeSafeId,
  toLocalIsoDate,
} from '../utils/osLogic';
import { getTimeOfDayGreeting } from '../utils/commandCenterOverview';
import {
  AmbientSoundPreset,
  DEFAULT_PREFERENCES,
  playFocusChime,
  readPreferences,
  sendBrowserNotification,
  WorkspacePreferences,
} from '../utils/preferences';
import { CommandCenterSkeleton } from './DesignSystem';
import { QuickCaptureTab } from './QuickCaptureModal';
import { CommandCenterSchedulePanel } from './CommandCenterSchedulePanel';
import { dispatchCanvasRipple } from './AmbientConstellationCanvas';
import {
  ElasticTetherSvg,
  SupernovaBurstSvg,
  useNBodyPhysics,
} from './SpatialPhysicsEngine';

export interface CommandCenterViewProps {
  data: WorkspaceData;
  currencyCode: CurrencyCode;
  enabledModules: OptionalModuleId[];
  preferences?: WorkspacePreferences;
  isLoading?: boolean;
  storageScope?: string | null;
  onToggleTask: (taskId: string) => void;
  onCycleTaskPriority: (taskId: string) => void;
  onUpdateTask: (taskId: string, patch: Partial<TaskItem>) => void;
  onRescheduleTask: (taskId: string, nextDueDate: string) => void;
  onAddTask: (task: TaskItem) => void;
  onAddVault?: (entry: VaultEntry) => void;
  onAddHabit?: (habit: HabitItem) => void;
  displayName?: string;
  onUpdateDisplayName?: (name: string) => void;
  onDeleteTask: (taskId: string) => void;
  onToggleHabitToday: (habitId: string) => void;
  onNavigate: (view: WorkspaceView) => void;
  onOpenQuickCapture: (tab: QuickCaptureTab) => void;
  onOpenDataModal?: () => void;
}

interface OrbitNode {
  task: TaskItem;
  x: number;
  y: number;
  ring: 'inner' | 'outer';
  radius: number;
  accentHex: string;
}

interface ShockwaveBurst {
  id: string;
  x: number;
  y: number;
  tone: 'sage' | 'amber';
}

interface CaptureOrbState {
  x: number;
  y: number;
}

interface FocusSessionState {
  active: boolean;
  taskId: string | null;
  title: string;
  presetMinutes: number;
  secondsLeft: number;
  running: boolean;
  ambient: AmbientSoundPreset;
}

const AREA_BY_DOMAIN: Record<DomainType, string> = {
  life: 'personal_dev',
  student: 'studies',
  agency: 'business_agency',
};

const SECONDS_TICKS = Array.from({ length: 60 }, (_, idx) => idx);
const STAGE_SIZE = 560;
const CORE_CENTER = STAGE_SIZE / 2;

function domainAccentHex(domain: DomainType): string {
  if (domain === 'agency') return '#6B9E7E';
  if (domain === 'student') return '#6E85A3';
  return '#C89B6E';
}

function domainGlowRgba(domain: DomainType): string {
  if (domain === 'agency') return 'rgba(107, 158, 126, 0.34)';
  if (domain === 'student') return 'rgba(110, 133, 163, 0.34)';
  return 'rgba(200, 155, 110, 0.38)';
}

export const CommandCenterView: React.FC<CommandCenterViewProps> = ({
  data,
  enabledModules,
  preferences: preferencesProp,
  isLoading = false,
  storageScope = null,
  onToggleTask,
  onRescheduleTask,
  onAddTask,
  displayName = '',
  onNavigate,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const noiseSourceRef = useRef<AudioNode | null>(null);

  const preferences = useMemo(
    () => preferencesProp ?? (typeof window !== 'undefined' ? readPreferences(storageScope) : DEFAULT_PREFERENCES),
    [preferencesProp, storageScope],
  );

  const todayIso = toLocalIsoDate();
  const greeting = getTimeOfDayGreeting(new Date().getHours(), displayName);
  const progress = useMemo(
    () => calculateDailyProgress(data.tasks, data.habits, todayIso),
    [data.tasks, data.habits, todayIso],
  );
  const momentum = useMemo(
    () => calculateDailyMomentum(data.tasks, data.habits, todayIso),
    [data.tasks, data.habits, todayIso],
  );

  const activeOrbitTasks = useMemo(() => {
    const open = data.tasks.filter((t) => t.status !== 'done');
    const todayOrPriority = open.filter(
      (t) => t.dueDate <= todayIso || t.priority === 'now' || t.priority === 'high',
    );
    const pool = todayOrPriority.length > 0 ? todayOrPriority : open;
    return pool.slice(0, 9);
  }, [data.tasks, todayIso]);

  const orbitNodes = useMemo<OrbitNode[]>(() => {
    const count = activeOrbitTasks.length;
    return activeOrbitTasks.map((task, idx) => {
      const isInner = idx < 4 || task.priority === 'now' || task.priority === 'high';
      const ringRadius = isInner ? 154 : 230;
      const angle = (idx / Math.max(1, count)) * Math.PI * 2 - Math.PI / 2;
      return {
        task,
        x: CORE_CENTER + Math.cos(angle) * ringRadius,
        y: CORE_CENTER + Math.sin(angle) * ringRadius,
        ring: isInner ? 'inner' : 'outer',
        radius: isInner ? 21 : 17,
        accentHex: domainAccentHex(task.domain),
      };
    });
  }, [activeOrbitTasks]);

  const nbodyTargets = useMemo(
    () =>
      orbitNodes.map((n, idx) => ({
        id: n.task.id,
        homeX: n.x,
        homeY: n.y,
        radius: n.radius,
        mass: n.ring === 'inner' ? 1.1 : 0.9,
        phase: idx * 1.15,
        driftAmp: 10,
      })),
    [orbitNodes],
  );

  const physics = useNBodyPhysics(nbodyTargets, {
    width: STAGE_SIZE,
    height: STAGE_SIZE,
    springK: 0.032,
    damping: 0.88,
    repelStrength: 0.72,
    magnetStrength: 0.42,
    magnetRadius: 180,
  });

  const [draggingOrb, setDraggingOrb] = useState<{
    taskId: string;
    startClientX: number;
    startClientY: number;
    stageX: number;
    stageY: number;
    moved: boolean;
  } | null>(null);

  const [bursts, setBursts] = useState<ShockwaveBurst[]>([]);
  const [captureOrb, setCaptureOrb] = useState<CaptureOrbState | null>(null);
  const [captureTitle, setCaptureTitle] = useState('');
  const [captureDomain, setCaptureDomain] = useState<DomainType>('life');

  const [focusSession, setFocusSession] = useState<FocusSessionState>({
    active: false,
    taskId: null,
    title: 'Deep Focus',
    presetMinutes: preferences.focusMinutes || 25,
    secondsLeft: (preferences.focusMinutes || 25) * 60,
    running: false,
    ambient: preferences.defaultAmbient || 'off',
  });

  // Auto-expire shockwave bursts cleanly without ref mutations in handlers
  useEffect(() => {
    if (bursts.length === 0) return;
    const timer = window.setTimeout(() => {
      setBursts((prev) => prev.slice(1));
    }, 780);
    return () => window.clearTimeout(timer);
  }, [bursts]);

  // Countdown tick for active plasma focus session
  useEffect(() => {
    if (!focusSession.active || !focusSession.running) return;
    const interval = window.setInterval(() => {
      setFocusSession((prev) => {
        if (prev.secondsLeft <= 1) {
          if (preferences.focusChimeEnabled) playFocusChime();
          if (preferences.browserAlertsEnabled) {
            sendBrowserNotification('Focus Session Complete', prev.title);
          }
          return { ...prev, secondsLeft: 0, running: false };
        }
        return { ...prev, secondsLeft: prev.secondsLeft - 1 };
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [focusSession.active, focusSession.running, preferences.browserAlertsEnabled, preferences.focusChimeEnabled]);

  // Ambient sound synthesis for active focus session
  useEffect(() => {
    const stopAudio = () => {
      try {
        noiseSourceRef.current?.disconnect();
        noiseSourceRef.current = null;
        if (audioCtxRef.current) {
          audioCtxRef.current.close().catch(() => {});
          audioCtxRef.current = null;
        }
      } catch {
        // Ignore audio cleanup errors
      }
    };

    if (!focusSession.active || !focusSession.running || focusSession.ambient === 'off') {
      stopAudio();
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      const bufferSize = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = buffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i += 1) {
        const white = Math.random() * 2 - 1;
        output[i] =
          focusSession.ambient === 'brown'
            ? (lastOut = (lastOut + 0.02 * white) / 1.02) * 2.4
            : white * 0.12;
      }
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = focusSession.ambient === 'rain' ? 1400 : 380;

      const gain = ctx.createGain();
      gain.gain.value = 0.08;

      source.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      source.start();
      noiseSourceRef.current = source;
    } catch {
      // Ignore WebAudio restrictions
    }

    return stopAudio;
  }, [focusSession.active, focusSession.running, focusSession.ambient]);

  // Global `+` shortcut to summon floating quick-capture orb
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        setCaptureOrb({ x: CORE_CENTER, y: 128 });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const isHoveringCore = useMemo(() => {
    if (!draggingOrb || !draggingOrb.moved) return false;
    return Math.hypot(draggingOrb.stageX - CORE_CENTER, draggingOrb.stageY - CORE_CENTER) < 105;
  }, [draggingOrb]);

  // Global drag & fling momentum listeners for orbital tasks
  useEffect(() => {
    if (!draggingOrb) return;

    const handleMove = (e: PointerEvent) => {
      const stage = stageRef.current;
      if (!stage) return;
      const rect = stage.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const dist = Math.hypot(
        e.clientX - draggingOrb.startClientX,
        e.clientY - draggingOrb.startClientY,
      );
      physics.moveDrag(sx, sy);
      setDraggingOrb((prev) =>
        prev ? { ...prev, stageX: sx, stageY: sy, moved: prev.moved || dist > 6 } : null,
      );
    };

    const handleUp = (e: PointerEvent) => {
      const release = physics.endDrag();
      const node = orbitNodes.find((n) => n.task.id === draggingOrb.taskId);
      const pos = physics.stateMap.get(draggingOrb.taskId);
      const nodeX = pos?.x ?? node?.x ?? CORE_CENTER;
      const nodeY = pos?.y ?? node?.y ?? CORE_CENTER;

      if (!draggingOrb.moved && node) {
        onToggleTask(node.task.id);
        setBursts((prev) => [
          ...prev,
          { id: `burst-${Date.now()}`, x: nodeX, y: nodeY, tone: 'sage' },
        ]);
        dispatchCanvasRipple({
          x: e.clientX,
          y: e.clientY,
          tone: 'sage',
          burst: true,
        });
      } else if (draggingOrb.moved && node) {
        const distToCore = Math.hypot(
          draggingOrb.stageX - CORE_CENTER,
          draggingOrb.stageY - CORE_CENTER,
        );
        // Either drop directly inside Focus Core OR fling inward with momentum
        const toCoreX = CORE_CENTER - draggingOrb.stageX;
        const toCoreY = CORE_CENTER - draggingOrb.stageY;
        const toCoreMag = Math.hypot(toCoreX, toCoreY) || 1;
        const inwardSpeed = release
          ? (release.vx * toCoreX + release.vy * toCoreY) / toCoreMag
          : 0;
        const flungInward = distToCore < 170 && inwardSpeed > 7;

        if (distToCore < 112 || flungInward) {
          const mins = preferences.focusMinutes || 25;
          setBursts((prev) => [
            ...prev,
            { id: `core-${Date.now()}`, x: CORE_CENTER, y: CORE_CENTER, tone: 'amber' },
          ]);
          setFocusSession({
            active: true,
            taskId: node.task.id,
            title: node.task.title,
            presetMinutes: mins,
            secondsLeft: mins * 60,
            running: true,
            ambient: preferences.defaultAmbient || 'off',
          });
          dispatchCanvasRipple({
            x: e.clientX,
            y: e.clientY,
            tone: 'amber',
            burst: true,
          });
        }
      }
      setDraggingOrb(null);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };
  }, [draggingOrb, orbitNodes, onToggleTask, physics, preferences.defaultAmbient, preferences.focusMinutes]);

  if (isLoading) {
    return <CommandCenterSkeleton />;
  }

  const handleCreateOrbitTask = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = captureTitle.trim();
    if (!clean) return;
    onAddTask({
      id: makeSafeId('task'),
      title: clean,
      domain: captureDomain,
      status: 'todo',
      priority: 'high',
      dueDate: todayIso,
      areaId: AREA_BY_DOMAIN[captureDomain],
      isExam: false,
    });
    setCaptureTitle('');
    setCaptureOrb(null);
  };

  const mins = String(Math.floor(focusSession.secondsLeft / 60)).padStart(2, '0');
  const secs = String(focusSession.secondsLeft % 60).padStart(2, '0');
  const activeTickIndex = (60 - (focusSession.secondsLeft % 60)) % 60;

  return (
    <div className="oryn-module oryn-module--today relative w-full min-h-[calc(100vh-88px)] flex flex-col justify-between select-none">
      {/* Quiet Editorial Whisper Header */}
      <header className="flex items-center justify-between px-4 sm:px-6 pr-36 sm:pr-44 pt-2">
        <div>
          <h1 className="text-[16px] font-medium tracking-[-0.015em] text-[var(--text-primary)]">
            {greeting}
          </h1>
          <p className="mt-0.5 font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
            {progress.tasksCompletedToday}/{progress.tasksTotalToday} tasks · {progress.habitsCompletedToday}/
            {progress.habitsTotal} habits · {momentum.overallPercent}% daily momentum
          </p>
        </div>

        <button
          type="button"
          onClick={() => setCaptureOrb({ x: CORE_CENTER, y: 120 })}
          className="inline-flex items-center gap-1.5 h-8 px-3 rounded-[6px] text-[11.5px] font-medium text-[var(--text-primary)] oryn-dock-glass hover:border-[var(--accent-primary)]/50 transition-colors cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
          <span>Orbit Task</span>
        </button>
      </header>

      {/* Center Gravitational Singularity Stage */}
      <div className="relative flex-1 flex items-center justify-center py-4">
        <div
          ref={stageRef}
          onPointerMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            physics.setCursor(e.clientX - rect.left, e.clientY - rect.top, true);
          }}
          onPointerLeave={() => physics.clearCursor()}
          onClick={(e) => {
            const target = e.target as HTMLElement;
            if (target.closest('[data-orbit-node="true"]')) return;
            if (target.closest('[data-focus-core="true"]')) return;
            if (target.closest('[data-capture-orb="true"]')) return;
            const rect = e.currentTarget.getBoundingClientRect();
            setCaptureOrb({
              x: Math.max(120, Math.min(STAGE_SIZE - 120, e.clientX - rect.left)),
              y: Math.max(70, Math.min(STAGE_SIZE - 120, e.clientY - rect.top)),
            });
          }}
          style={{ width: STAGE_SIZE, height: STAGE_SIZE }}
          className="relative max-w-full aspect-square flex items-center justify-center cursor-crosshair"
        >
          {/* SVG Orbital Rings, Velocity Trails, Liquid Metaball Core & Elastic Tethers */}
          <svg
            width={STAGE_SIZE}
            height={STAGE_SIZE}
            viewBox={`0 0 ${STAGE_SIZE} ${STAGE_SIZE}`}
            className="pointer-events-none absolute inset-0 overflow-visible"
          >
            <circle
              cx={CORE_CENTER}
              cy={CORE_CENTER}
              r={154}
              fill="none"
              stroke="rgba(255, 248, 238, 0.055)"
              strokeWidth={1}
              strokeDasharray="3 8"
              className="oryn-orbit-spin"
            />
            <circle
              cx={CORE_CENTER}
              cy={CORE_CENTER}
              r={230}
              fill="none"
              stroke="rgba(255, 248, 238, 0.035)"
              strokeWidth={1}
              strokeDasharray="2 10"
              className="oryn-orbit-spin-reverse"
            />

            {/* Liquid Metaball Plasma Core + Dragged Orb Fusion Bridge */}
            <g filter="url(#oryn-liquid-plasma)" opacity={0.42}>
              <circle
                cx={CORE_CENTER}
                cy={CORE_CENTER}
                r={isHoveringCore ? 84 : 72}
                fill="#C89B6E"
              />
              {draggingOrb?.moved && (
                <circle
                  cx={draggingOrb.stageX}
                  cy={draggingOrb.stageY}
                  r={26}
                  fill="#C89B6E"
                />
              )}
            </g>

            {/* Velocity Trails & Elastic Filaments */}
            {orbitNodes.map((node) => {
              const phys = physics.stateMap.get(node.task.id);
              const isDraggingThis = draggingOrb?.taskId === node.task.id && draggingOrb.moved;
              const nx = isDraggingThis ? draggingOrb.stageX : (phys?.x ?? node.x);
              const ny = isDraggingThis ? draggingOrb.stageY : (phys?.y ?? node.y);
              const trailPts = phys?.trail ?? [];
              const mx = (CORE_CENTER + nx) / 2 + 16;
              const my = (CORE_CENTER + ny) / 2 - 14;

              return (
                <g key={`fil-${node.task.id}`}>
                  {trailPts.length >= 2 && (
                    <polyline
                      points={trailPts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}
                      fill="none"
                      stroke={node.accentHex}
                      strokeOpacity={0.28}
                      strokeWidth={2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  )}
                  {isDraggingThis ? (
                    <ElasticTetherSvg
                      x1={CORE_CENTER}
                      y1={CORE_CENTER}
                      x2={nx}
                      y2={ny}
                      maxDist={240}
                    />
                  ) : (
                    <path
                      d={`M ${CORE_CENTER} ${CORE_CENTER} Q ${mx} ${my} ${nx} ${ny}`}
                      fill="none"
                      stroke={node.accentHex}
                      strokeOpacity={0.24}
                      strokeWidth={1}
                      className="oryn-filament-flow"
                    />
                  )}
                </g>
              );
            })}

            {/* 30-Particle Supernova Shockwaves */}
            {bursts.map((burst) => (
              <SupernovaBurstSvg
                key={burst.id}
                x={burst.x}
                y={burst.y}
                tone={burst.tone}
              />
            ))}
          </svg>

          {/* Central Gravitational Focus Core */}
          <div
            data-focus-core="true"
            onClick={(e) => {
              e.stopPropagation();
              if (!focusSession.active) {
                const minsDefault = preferences.focusMinutes || 25;
                setFocusSession({
                  active: true,
                  taskId: orbitNodes[0]?.task.id ?? null,
                  title: orbitNodes[0]?.task.title ?? 'Deep Focus Singularity',
                  presetMinutes: minsDefault,
                  secondsLeft: minsDefault * 60,
                  running: true,
                  ambient: preferences.defaultAmbient || 'off',
                });
              }
            }}
            style={{
              width: isHoveringCore ? 166 : 146,
              height: isHoveringCore ? 166 : 146,
              boxShadow: isHoveringCore
                ? '0 0 68px rgba(200, 155, 110, 0.45), inset 0 0 32px rgba(200, 155, 110, 0.24)'
                : '0 0 42px rgba(200, 155, 110, 0.2), inset 0 0 24px rgba(200, 155, 110, 0.1)',
            }}
            className={`relative z-10 rounded-full border transition-all duration-300 flex flex-col items-center justify-center text-center cursor-pointer oryn-orb-breathe ${
              isHoveringCore
                ? 'border-[#C89B6E] bg-[#1D1915]'
                : 'border-[rgba(200,155,110,0.35)] bg-[#12110F]/90'
            }`}
          >
            <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--accent-primary)]">
              {isHoveringCore ? 'Liquid Fuse' : 'Focus Core'}
            </span>
            <span className="mt-1 font-mono text-[26px] font-semibold tracking-tight text-[var(--text-primary)] tabular-nums">
              {momentum.overallPercent}%
            </span>
            <span className="mt-0.5 text-[10.5px] text-[var(--text-muted)]">
              {isHoveringCore ? 'Release to fuse' : 'Fling orb or tap'}
            </span>
          </div>

          {/* 60fps N-Body Priority Task Orbs */}
          {orbitNodes.map((node) => {
            const phys = physics.stateMap.get(node.task.id);
            const isDragging = draggingOrb?.taskId === node.task.id && draggingOrb.moved;
            const nx = isDragging ? draggingOrb.stageX : (phys?.x ?? node.x);
            const ny = isDragging ? draggingOrb.stageY : (phys?.y ?? node.y);

            return (
              <div
                key={node.task.id}
                data-orbit-node="true"
                data-task-id={node.task.id}
                style={{
                  left: nx,
                  top: ny,
                  transform: 'translate(-50%, -50%)',
                }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  const stage = stageRef.current;
                  if (!stage) return;
                  const rect = stage.getBoundingClientRect();
                  const sx = e.clientX - rect.left;
                  const sy = e.clientY - rect.top;
                  physics.startDrag(node.task.id, sx, sy);
                  setDraggingOrb({
                    taskId: node.task.id,
                    startClientX: e.clientX,
                    startClientY: e.clientY,
                    stageX: sx,
                    stageY: sy,
                    moved: false,
                  });
                }}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  onToggleTask(node.task.id);
                  setBursts((prev) => [
                    ...prev,
                    { id: `sup-${Date.now()}`, x: nx, y: ny, tone: 'sage' },
                  ]);
                  dispatchCanvasRipple({
                    x: e.clientX,
                    y: e.clientY,
                    tone: 'sage',
                    burst: true,
                  });
                }}
                className={`group absolute flex flex-col items-center ${
                  isDragging ? 'z-30 cursor-grabbing' : 'z-20 cursor-grab'
                }`}
              >
                <div
                  style={{
                    width: node.radius * 2,
                    height: node.radius * 2,
                    borderColor: `${node.accentHex}99`,
                    boxShadow: `0 0 22px ${domainGlowRgba(node.task.domain)}`,
                  }}
                  className="rounded-full border bg-[#161412]/95 flex items-center justify-center transition-transform duration-150 group-hover:scale-120"
                >
                  <span
                    style={{ backgroundColor: node.accentHex }}
                    className="h-2.5 w-2.5 rounded-full"
                  />
                </div>
                <span
                  style={{ top: node.radius * 2 + 5 }}
                  className="pointer-events-none absolute left-1/2 -translate-x-1/2 whitespace-nowrap max-w-[140px] truncate rounded-[4px] bg-[#070709]/75 px-1.5 py-0.5 text-[11px] text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]"
                >
                  {node.task.title}
                </span>
              </div>
            );
          })}

          {/* Floating Quick-Capture Orb */}
          {captureOrb && (
            <form
              data-capture-orb="true"
              onSubmit={handleCreateOrbitTask}
              onClick={(e) => e.stopPropagation()}
              style={{
                left: captureOrb.x,
                top: captureOrb.y,
                transform: 'translate(-50%, -50%)',
              }}
              className="oryn-dock-glass oryn-view-enter absolute z-30 w-[270px] rounded-[10px] p-3.5 space-y-2.5"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--accent-primary)]">
                  Spawn Orbit Task
                </span>
                <button
                  type="button"
                  aria-label="Cancel quick capture"
                  onClick={() => setCaptureOrb(null)}
                  className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <input
                type="text"
                value={captureTitle}
                onChange={(e) => setCaptureTitle(e.target.value)}
                placeholder="Priority action..."
                autoFocus
                className="ui-input w-full h-8 px-2.5 text-[12.5px]"
              />
              <div className="flex items-center justify-between gap-2">
                <select
                  aria-label="Task domain"
                  value={captureDomain}
                  onChange={(e) => setCaptureDomain(e.target.value as DomainType)}
                  className="ui-input h-7 px-2 text-[11px]"
                >
                  <option value="life">Life</option>
                  <option value="student">Studies</option>
                  <option value="agency">Agency</option>
                </select>
                <button
                  type="submit"
                  className="h-7 px-3 rounded-[4px] bg-[var(--accent-primary)] text-[#11100E] text-[11px] font-semibold cursor-pointer"
                >
                  Launch
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      {/* Full-Bleed Animated Plasma / Ring Focus Session Overlay */}
      {focusSession.active && (
        <div
          role="dialog"
          aria-label="Active Focus Session"
          className="fixed inset-0 z-50 bg-[#070709]/92 backdrop-blur-xl flex flex-col items-center justify-center p-6 oryn-view-enter"
        >
          <button
            type="button"
            aria-label="Exit focus session"
            onClick={() => setFocusSession((prev) => ({ ...prev, active: false, running: false }))}
            className="absolute top-6 right-6 h-9 w-9 rounded-full oryn-dock-glass inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>

          <div className="relative flex items-center justify-center w-[320px] h-[320px]">
            <svg
              width={320}
              height={320}
              viewBox="0 0 320 320"
              className="absolute inset-0 overflow-visible"
            >
              <circle
                cx={160}
                cy={160}
                r={136}
                fill="none"
                stroke="rgba(200, 155, 110, 0.16)"
                strokeWidth={1.5}
              />
              {SECONDS_TICKS.map((tick) => {
                const angle = (tick / 60) * Math.PI * 2 - Math.PI / 2;
                const tx = 160 + Math.cos(angle) * 136;
                const ty = 160 + Math.sin(angle) * 136;
                const isHead = tick === activeTickIndex;
                return (
                  <circle
                    key={tick}
                    cx={tx}
                    cy={ty}
                    r={isHead ? 4 : tick % 5 === 0 ? 1.8 : 0.9}
                    fill={isHead ? '#F4F1EA' : '#C89B6E'}
                    opacity={isHead ? 1 : tick % 5 === 0 ? 0.65 : 0.22}
                  />
                );
              })}
            </svg>

            <div className="relative text-center space-y-2 px-6">
              <div className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--accent-primary)]">
                <Sparkles className="h-3 w-3" />
                <span>Singularity Focus</span>
              </div>
              <div className="font-mono text-[48px] font-semibold tracking-tight text-[var(--text-primary)] tabular-nums leading-none">
                {mins}:{secs}
              </div>
              <p className="text-[13px] text-[var(--text-secondary)] max-w-[210px] mx-auto truncate">
                {focusSession.title}
              </p>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() =>
                setFocusSession((prev) => ({ ...prev, running: !prev.running }))
              }
              className="h-10 px-5 rounded-full bg-[var(--accent-primary)] text-[#11100E] text-[13px] font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              {focusSession.running ? (
                <>
                  <Pause className="h-4 w-4" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="h-4 w-4" />
                  <span>Resume</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() =>
                setFocusSession((prev) => ({
                  ...prev,
                  secondsLeft: prev.presetMinutes * 60,
                  running: false,
                }))
              }
              className="h-10 px-4 rounded-full oryn-dock-glass text-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset</span>
            </button>

            <button
              type="button"
              onClick={() =>
                setFocusSession((prev) => ({
                  ...prev,
                  ambient: prev.ambient === 'off' ? 'brown' : 'off',
                }))
              }
              className="h-10 px-4 rounded-full oryn-dock-glass text-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              {focusSession.ambient === 'off' ? (
                <VolumeX className="h-3.5 w-3.5" />
              ) : (
                <Volume2 className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              )}
              <span>{focusSession.ambient === 'off' ? 'Ambient Off' : 'Brown Noise'}</span>
            </button>

            {focusSession.taskId && (
              <button
                type="button"
                onClick={() => {
                  if (focusSession.taskId) {
                    onToggleTask(focusSession.taskId);
                  }
                  setFocusSession((prev) => ({ ...prev, active: false, running: false }));
                }}
                className="h-10 px-4 rounded-full border border-[#6B9E7E]/50 bg-[#6B9E7E]/18 text-[#6B9E7E] text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Check className="h-3.5 w-3.5" />
                <span>Complete Task</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Minimalist Kinetic 7-Day Horizon Stream */}
      <CommandCenterSchedulePanel
        data={data}
        enabledModules={enabledModules}
        storageScope={storageScope}
        timeFormat={preferences.timeFormat}
        weekStartsOn={preferences.weekStartsOn}
        onNavigate={onNavigate}
        onToggleTask={onToggleTask}
        onRescheduleTask={onRescheduleTask}
        onAddTask={onAddTask}
      />
    </div>
  );
};
