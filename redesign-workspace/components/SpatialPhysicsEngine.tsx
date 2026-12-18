'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { X } from 'lucide-react';
import { isReducedMotionActive } from '../utils/motionConfig';
import {
  computeElasticTether,
  NBodyNodeInput,
  NBodyNodeState,
  stepNBodySimulation,
} from '../utils/spatialPhysics';

const subscribeMotion = (cb: () => void) => {
  if (typeof window === 'undefined') return () => {};
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  mq.addEventListener('change', cb);
  return () => mq.removeEventListener('change', cb);
};

function getReducedSnapshot() {
  return typeof window !== 'undefined' && isReducedMotionActive();
}

function getServerReducedSnapshot() {
  return false;
}

export function useReducedMotionFlag(): boolean {
  return useSyncExternalStore(subscribeMotion, getReducedSnapshot, getServerReducedSnapshot);
}

/**
 * Shared SVG Liquid Plasma Metaball Filter (`#oryn-liquid-plasma`).
 * Overlapping circles/paths inside a container using `filter="url(#oryn-liquid-plasma)"`
 * visibly stretch, bridge, and fuse like liquid plasma.
 */
export const LiquidMetaballDefs: React.FC<{ id?: string }> = ({ id = 'oryn-liquid-plasma' }) => (
  <defs>
    <filter id={id} x="-35%" y="-35%" width="170%" height="170%">
      <feGaussianBlur in="SourceGraphic" stdDeviation="8" result="blur" />
      <feColorMatrix
        in="blur"
        mode="matrix"
        values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -9"
        result="plasma"
      />
      <feComposite in="SourceGraphic" in2="plasma" operator="atop" />
    </filter>
  </defs>
);

export const GlobalLiquidPlasmaFilter: React.FC = () => (
  <svg
    aria-hidden="true"
    width="0"
    height="0"
    className="pointer-events-none fixed h-0 w-0 overflow-hidden"
  >
    <LiquidMetaballDefs />
  </svg>
);

const SUPERNOVA_30 = Array.from({ length: 30 }, (_, i) => {
  const angle = (i / 30) * Math.PI * 2 + (i % 3) * 0.08;
  const dist = 34 + (i % 5) * 16;
  return {
    id: i,
    tx: Math.cos(angle) * dist,
    ty: Math.sin(angle) * dist,
    r: i % 4 === 0 ? 2.6 : 1.6,
    ivory: i % 3 === 0,
  };
});

export interface SupernovaBurstProps {
  x: number;
  y: number;
  tone?: 'amber' | 'sage' | 'ivory';
}

export const SupernovaBurstSvg: React.FC<SupernovaBurstProps> = ({ x, y, tone = 'amber' }) => {
  const color = tone === 'sage' ? '#6B9E7E' : tone === 'ivory' ? '#F4F1EA' : '#C89B6E';
  return (
    <g transform={`translate(${x.toFixed(1)}, ${y.toFixed(1)})`} className="pointer-events-none">
      <circle
        r={24}
        fill="none"
        stroke={color}
        strokeWidth={2.2}
        className="oryn-shockwave"
      />
      <circle
        r={14}
        fill="none"
        stroke="#F4F1EA"
        strokeWidth={1.4}
        style={{ animationDelay: '70ms' }}
        className="oryn-shockwave"
      />
      {SUPERNOVA_30.map((p) => (
        <circle
          key={p.id}
          r={p.r}
          fill={p.ivory ? '#F4F1EA' : color}
          style={{
            ['--tx' as string]: `${p.tx.toFixed(1)}px`,
            ['--ty' as string]: `${p.ty.toFixed(1)}px`,
          }}
          className="oryn-particle-burst"
        />
      ))}
    </g>
  );
};

export interface ElasticTetherSvgProps {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  maxDist?: number;
}

export const ElasticTetherSvg: React.FC<ElasticTetherSvgProps> = ({
  x1,
  y1,
  x2,
  y2,
  maxDist = 260,
}) => {
  const tether = computeElasticTether(x1, y1, x2, y2, maxDist);
  return (
    <g className="pointer-events-none">
      <path
        d={tether.pathD}
        fill="none"
        stroke={tether.color}
        strokeOpacity={0.35 + tether.tension * 0.5}
        strokeWidth={tether.strokeWidth + 2.4}
        strokeLinecap="round"
        style={{ filter: 'blur(3px)' }}
      />
      <path
        d={tether.pathD}
        fill="none"
        stroke={tether.color}
        strokeOpacity={0.92}
        strokeWidth={tether.strokeWidth}
        strokeDasharray="6 6"
        strokeLinecap="round"
        className="oryn-filament-flow"
      />
    </g>
  );
};

export interface UseNBodyOptions {
  width: number;
  height: number;
  springK?: number;
  damping?: number;
  repelStrength?: number;
  magnetStrength?: number;
  magnetRadius?: number;
  disabled?: boolean;
}

export function useNBodyPhysics(targets: NBodyNodeInput[], options: UseNBodyOptions) {
  const reduced = useReducedMotionFlag();
  const isDisabled = reduced || Boolean(options.disabled);

  const targetsRef = useRef<NBodyNodeInput[]>(targets);
  const optionsRef = useRef<UseNBodyOptions>(options);
  const cursorRef = useRef<{ x: number; y: number; active: boolean }>({ x: 0, y: 0, active: false });
  const dragRef = useRef<{
    id: string;
    x: number;
    y: number;
    vx: number;
    vy: number;
    lastX: number;
    lastY: number;
    lastTime: number;
  } | null>(null);
  const statesRef = useRef<NBodyNodeState[]>([]);
  const [renderedStates, setRenderedStates] = useState<NBodyNodeState[]>(() =>
    targets.map((t, idx) => ({
      id: t.id,
      x: t.homeX,
      y: t.homeY,
      vx: 0,
      vy: 0,
      radius: t.radius,
      mass: t.mass ?? 1,
      charge: t.charge ?? 1,
      phase: t.phase ?? (idx * 1.37) % (Math.PI * 2),
      trail: [],
    })),
  );

  useEffect(() => {
    targetsRef.current = targets;
    optionsRef.current = options;
  });

  useEffect(() => {
    if (isDisabled) {
      return;
    }

    let raf = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.max(0.4, Math.min(2.0, (now - lastTime) / 16.67));
      lastTime = now;
      const opt = optionsRef.current;
      const drag = dragRef.current;
      const next = stepNBodySimulation(statesRef.current, targetsRef.current, {
        timeMs: now,
        dt,
        width: opt.width,
        height: opt.height,
        cursor: cursorRef.current,
        dragged: drag ? { id: drag.id, x: drag.x, y: drag.y, vx: drag.vx, vy: drag.vy } : null,
        springK: opt.springK,
        damping: opt.damping,
        repelStrength: opt.repelStrength,
        magnetStrength: opt.magnetStrength,
        magnetRadius: opt.magnetRadius,
      });
      statesRef.current = next;
      setRenderedStates(next);
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isDisabled]);

  const setCursor = useCallback((x: number, y: number, active = true) => {
    cursorRef.current = { x, y, active };
  }, []);

  const clearCursor = useCallback(() => {
    cursorRef.current = { ...cursorRef.current, active: false };
  }, []);

  const startDrag = useCallback((id: string, x: number, y: number) => {
    dragRef.current = {
      id,
      x,
      y,
      vx: 0,
      vy: 0,
      lastX: x,
      lastY: y,
      lastTime: performance.now(),
    };
  }, []);

  const moveDrag = useCallback((x: number, y: number) => {
    const cur = dragRef.current;
    if (!cur) return;
    const now = performance.now();
    const dtFrames = Math.max(0.4, (now - cur.lastTime) / 16.67);
    const vx = Math.max(-36, Math.min(36, (x - cur.lastX) / dtFrames));
    const vy = Math.max(-36, Math.min(36, (y - cur.lastY) / dtFrames));
    dragRef.current = {
      ...cur,
      x,
      y,
      vx: cur.vx * 0.35 + vx * 0.65,
      vy: cur.vy * 0.35 + vy * 0.65,
      lastX: x,
      lastY: y,
      lastTime: now,
    };
  }, []);

  const endDrag = useCallback((): { id: string; x: number; y: number; vx: number; vy: number; speed: number } | null => {
    const cur = dragRef.current;
    dragRef.current = null;
    if (!cur) return null;
    const speed = Math.hypot(cur.vx, cur.vy);
    return { id: cur.id, x: cur.x, y: cur.y, vx: cur.vx, vy: cur.vy, speed };
  }, []);

  const stateMap = useMemo(() => {
    if (isDisabled) {
      return new Map(
        targets.map((t, idx) => [
          t.id,
          {
            id: t.id,
            x: t.homeX,
            y: t.homeY,
            vx: 0,
            vy: 0,
            radius: t.radius,
            mass: t.mass ?? 1,
            charge: t.charge ?? 1,
            phase: t.phase ?? (idx * 1.37) % (Math.PI * 2),
            trail: [] as { x: number; y: number }[],
          },
        ]),
      );
    }
    return new Map(renderedStates.map((s) => [s.id, s]));
  }, [isDisabled, renderedStates, targets]);

  return {
    states: renderedStates,
    stateMap,
    setCursor,
    clearCursor,
    startDrag,
    moveDrag,
    endDrag,
  };
}

export interface EnergyFilamentProps {
  id?: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color?: string;
  opacity?: number;
  strokeWidth?: number;
  curveOffset?: number;
  animated?: boolean;
  dashed?: boolean;
}

export const EnergyFilament: React.FC<EnergyFilamentProps> = ({
  x1,
  y1,
  x2,
  y2,
  color = '#C89B6E',
  opacity = 0.34,
  strokeWidth = 1.25,
  curveOffset = 16,
  animated = true,
  dashed = false,
}) => {
  const reduced = useReducedMotionFlag();
  const mx = (x1 + x2) / 2 + curveOffset;
  const my = (y1 + y2) / 2 - curveOffset * 0.8;
  const d = `M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`;

  return (
    <path
      d={d}
      fill="none"
      stroke={color}
      strokeOpacity={opacity}
      strokeWidth={strokeWidth}
      strokeDasharray={dashed ? '4 6' : undefined}
      className={animated && !reduced ? 'oryn-filament-flow' : undefined}
    />
  );
};

export interface LuminousOrbProps {
  x: number;
  y: number;
  radius?: number;
  accentHex?: string;
  label?: string;
  sublabel?: string;
  active?: boolean;
  done?: boolean;
  breathing?: boolean;
  draggable?: boolean;
  onPointerDown?: (e: React.PointerEvent<HTMLDivElement>) => void;
  onClick?: (e: React.MouseEvent<HTMLDivElement>) => void;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
  children?: React.ReactNode;
}

export const LuminousOrb: React.FC<LuminousOrbProps> = ({
  x,
  y,
  radius = 20,
  accentHex = '#C89B6E',
  label,
  sublabel,
  active = false,
  done = false,
  breathing = true,
  draggable = false,
  onPointerDown,
  onClick,
  onMouseEnter,
  onMouseLeave,
  children,
}) => {
  const reduced = useReducedMotionFlag();
  const resolvedColor = done ? '#6B9E7E' : accentHex;

  return (
    <div
      style={{
        left: x,
        top: y,
        transform: 'translate(-50%, -50%)',
        transition: 'transform 340ms cubic-bezier(0.22, 1, 0.36, 1)',
      }}
      onPointerDown={onPointerDown}
      onClick={onClick}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      className={`group absolute z-20 flex flex-col items-center select-none ${
        draggable ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
      }`}
    >
      <div
        style={{
          width: radius * 2,
          height: radius * 2,
          borderColor: active ? '#F4F1EA' : `${resolvedColor}B3`,
          backgroundColor: done ? 'rgba(107, 158, 126, 0.22)' : 'rgba(20, 18, 16, 0.92)',
          boxShadow: active
            ? `0 0 32px ${resolvedColor}77, inset 0 0 18px ${resolvedColor}33`
            : `0 0 20px ${resolvedColor}44`,
        }}
        className={`rounded-full border flex items-center justify-center transition-transform duration-200 group-hover:scale-115 ${
          breathing && !reduced ? 'oryn-node-drift' : ''
        }`}
      >
        {children ?? (
          <span
            style={{ backgroundColor: resolvedColor }}
            className="h-2.5 w-2.5 rounded-full"
          />
        )}
      </div>

      {label && (
        <span className="pointer-events-none mt-1.5 max-w-[144px] truncate rounded-[4px] bg-[#070709]/80 px-1.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]">
          {label}
        </span>
      )}
      {sublabel && (
        <span className="pointer-events-none font-mono text-[9.5px] text-[var(--text-muted)] tabular-nums">
          {sublabel}
        </span>
      )}
    </div>
  );
};

export interface FloatingHudDrawerProps {
  open: boolean;
  eyebrow?: string;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  ariaLabel?: string;
}

export const FloatingHudDrawer: React.FC<FloatingHudDrawerProps> = ({
  open,
  eyebrow,
  title,
  onClose,
  children,
  ariaLabel = 'Details Inspector',
}) => {
  if (!open) return null;

  return (
    <aside
      aria-label={ariaLabel}
      className="oryn-dock-glass oryn-view-enter fixed top-20 right-4 sm:right-6 z-30 w-[340px] max-w-[calc(100vw-32px)] max-h-[calc(100vh-116px)] overflow-y-auto rounded-[12px] p-4 space-y-4 backdrop-blur-xl"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          {eyebrow && (
            <span className="block font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--accent-primary)]">
              {eyebrow}
            </span>
          )}
          <h2 className="text-[15px] font-medium text-[var(--text-primary)] mt-0.5 truncate">
            {title}
          </h2>
        </div>
        <button
          type="button"
          aria-label="Close inspector"
          onClick={onClose}
          className="h-7 w-7 inline-flex items-center justify-center rounded-[5px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-white/[0.06] cursor-pointer shrink-0"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {children}
    </aside>
  );
};
