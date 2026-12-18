'use client';

import React, { useSyncExternalStore } from 'react';
import { X } from 'lucide-react';
import { isReducedMotionActive } from '../utils/motionConfig';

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
