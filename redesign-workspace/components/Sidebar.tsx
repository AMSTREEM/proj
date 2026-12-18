'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Briefcase,
  Calendar,
  CheckSquare,
  Dumbbell,
  FolderKanban,
  GraduationCap,
  Inbox,
  LayoutDashboard,
  Plus,
  RefreshCw,
  Settings,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { CurrencyCode, OptionalModuleId, WorkspaceView } from '../types/os';
import { isModuleEnabled } from '../utils/osLogic';
import { EASE_SETTLE } from '../utils/motionConfig';
import { computeDockMagnification } from '../utils/spatialPhysics';
import { Avatar } from './DesignSystem';

export interface SidebarProps {
  activeView: WorkspaceView;
  onSelectView: (view: WorkspaceView) => void;
  displayName: string;
  onUpdateDisplayName: (name: string) => void;
  currencyCode: CurrencyCode;
  onChangeCurrency: (code: CurrencyCode) => void;
  enabledModules: OptionalModuleId[];
  inboxCount: number;
  todayPendingCount: number;
  monthlyBalance: number;
  studyStreak: number;
  userEmail: string | null;
  isSyncing: boolean;
  onAuthAction: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onOpenDataModal: () => void;
  onOpenQuickCapture?: () => void;
  favoriteViews?: WorkspaceView[];
}

interface NavItem {
  id: WorkspaceView;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  count?: number;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeView,
  onSelectView,
  displayName,
  enabledModules,
  inboxCount,
  todayPendingCount,
  userEmail,
  isSyncing,
  onAuthAction,
  mobileOpen,
  onCloseMobile,
  onOpenQuickCapture,
}) => {
  const [cursorX, setCursorX] = useState<number | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const navRef = useRef<HTMLElement | null>(null);
  const buttonRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [centersX, setCentersX] = useState<Record<string, number>>({});

  const mobileDrawerRef = useRef<HTMLElement>(null);
  const onCloseMobileRef = useRef(onCloseMobile);

  useEffect(() => {
    onCloseMobileRef.current = onCloseMobile;
  });

  useEffect(() => {
    if (!mobileOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseMobileRef.current();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [mobileOpen]);

  const academicsEnabled = isModuleEnabled(enabledModules, 'academics');
  const agencyEnabled = isModuleEnabled(enabledModules, 'agency');
  const financeEnabled = isModuleEnabled(enabledModules, 'finance');

  const dockItems = useMemo<NavItem[]>(() => {
    const base: NavItem[] = [
      { id: 'command', label: 'Overview', icon: LayoutDashboard, count: todayPendingCount },
      { id: 'inbox', label: 'Inbox', icon: Inbox, count: inboxCount },
      { id: 'projects', label: 'Projects & Goals', icon: FolderKanban },
      { id: 'habits', label: 'Habits', icon: CheckSquare },
      { id: 'calendar', label: 'Calendar', icon: Calendar },
      { id: 'vault', label: 'Knowledge Vault', icon: BookOpen },
      { id: 'health', label: 'Gym', icon: Dumbbell },
      { id: 'contacts', label: 'Personal CRM', icon: Users },
    ];
    if (academicsEnabled) {
      base.push({ id: 'student', label: 'Academics', icon: GraduationCap });
    }
    if (agencyEnabled) {
      base.push({ id: 'agency', label: 'Agency CRM', icon: Briefcase });
    }
    if (financeEnabled) {
      base.push({ id: 'finance', label: 'Finance', icon: Wallet });
    }
    base.push({ id: 'reset', label: 'Review Studio', icon: RefreshCw });
    base.push({ id: 'settings', label: 'Settings', icon: Settings });
    return base;
  }, [
    academicsEnabled,
    agencyEnabled,
    financeEnabled,
    inboxCount,
    todayPendingCount,
  ]);

  const accountLabel = userEmail || displayName || 'Local workspace';

  const measureCenters = () => {
    const next: Record<string, number> = {};
    for (const item of dockItems) {
      const btn = buttonRefs.current[item.id];
      if (btn) {
        const rect = btn.getBoundingClientRect();
        next[item.id] = rect.left + rect.width / 2;
      }
    }
    setCentersX(next);
  };

  return (
    <>
      {/* Desktop Ultra-Minimal Bottom Floating Glass Pill with macOS Spring Magnification */}
      <aside
        aria-label="Floating Spatial Dock"
        className="hidden lg:flex fixed bottom-4 left-1/2 -translate-x-1/2 z-40 items-center gap-2.5"
      >
        <nav
          ref={navRef}
          aria-label="Workspace Navigation"
          onMouseEnter={measureCenters}
          onMouseMove={(e) => {
            if (Object.keys(centersX).length !== dockItems.length) {
              measureCenters();
            }
            setCursorX(e.clientX);
          }}
          onMouseLeave={() => {
            setCursorX(null);
            setHoveredId(null);
          }}
          className="oryn-dock-bottom-pill rounded-full px-3 py-1.5 flex items-center gap-1"
        >
          {/* ORYN Singularity Mark */}
          <button
            type="button"
            onClick={() => onSelectView('command')}
            title="ORYN Spatial OS"
            className="mr-1 flex h-8 w-8 items-center justify-center rounded-full text-[var(--accent-primary)] hover:bg-[var(--bg-hover)] transition-colors duration-150 cursor-pointer"
          >
            <span className="h-3 w-3 rounded-full border-[1.8px] border-current" />
          </button>

          {dockItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            const isHovered = hoveredId === item.id;
            const center = centersX[item.id];
            const scale =
              cursorX !== null && center !== undefined
                ? computeDockMagnification(cursorX, center, 108, 1.44)
                : isHovered
                  ? 1.32
                  : 1;
            const liftY = -(scale - 1) * 18;

            return (
              <div
                key={item.id}
                onMouseEnter={() => setHoveredId(item.id)}
                className="relative flex flex-col items-center"
              >
                {/* Floating Magnetic Tooltip Label */}
                {isHovered && (
                  <div className="pointer-events-none absolute bottom-[calc(100%+14px)] z-50 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] oryn-dock-bottom-pill">
                    <span>{item.label}</span>
                    {item.count !== undefined && item.count > 0 && (
                      <span className="ml-1.5 font-mono text-[10px] text-[var(--accent-primary)] tabular-nums">
                        {item.count}
                      </span>
                    )}
                  </div>
                )}

                <button
                  ref={(el) => {
                    buttonRefs.current[item.id] = el;
                  }}
                  type="button"
                  onClick={() => onSelectView(item.id)}
                  aria-label={item.label}
                  aria-current={isActive ? 'page' : undefined}
                  style={{
                    transform: `translate3d(0, ${liftY.toFixed(2)}px, 0) scale(${scale})`,
                    transition: 'transform 160ms cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                  className={`relative flex h-9 w-9 items-center justify-center rounded-full transition-colors duration-150 cursor-pointer ${
                    isActive
                      ? 'text-[var(--text-primary)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="oryn-dock-active"
                      aria-hidden="true"
                      transition={{ type: 'spring', stiffness: 500, damping: 32 }}
                      className="absolute inset-0 rounded-full border border-[var(--accent-primary)]/45 bg-[var(--accent-primary)]/14"
                    />
                  )}
                  <Icon className="relative h-4 w-4" strokeWidth={1.7} />

                  {item.count !== undefined && item.count > 0 && (
                    <span
                      aria-hidden="true"
                      className="absolute top-0.5 right-0.5 h-1.5 w-1.5 rounded-full bg-[var(--accent-primary)]"
                    />
                  )}
                </button>
              </div>
            );
          })}

          {onOpenQuickCapture && (
            <button
              type="button"
              onClick={onOpenQuickCapture}
              aria-label="Quick capture"
              title="Quick capture (C)"
              className="ml-1 flex h-9 w-9 items-center justify-center rounded-full border border-[var(--accent-primary)]/35 bg-[var(--accent-primary)]/14 text-[var(--accent-primary)] hover:bg-[var(--accent-primary)]/24 hover:scale-[1.06] transition-all duration-150 cursor-pointer"
            >
              <Plus className="h-4 w-4" strokeWidth={2} />
            </button>
          )}

          <button
            type="button"
            onClick={onAuthAction}
            disabled={isSyncing}
            title={userEmail ? `Synced: ${userEmail}` : 'Local mode · Sign in to sync'}
            aria-label={userEmail ? `Account: ${userEmail}` : 'Sign in to sync'}
            className="ml-1 h-9 w-9 rounded-full flex items-center justify-center hover:scale-110 transition-transform cursor-pointer disabled:opacity-60"
          >
            <Avatar name={accountLabel} size="sm" />
          </button>
        </nav>
      </aside>

      {/* Mobile Slide-Over Glass Dock Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.14, ease: EASE_SETTLE }}
              className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden"
              onClick={onCloseMobile}
              aria-hidden="true"
            />
            <motion.aside
              ref={mobileDrawerRef}
              initial={{ x: -260 }}
              animate={{ x: 0 }}
              exit={{ x: -260 }}
              transition={{ duration: 0.22, ease: EASE_SETTLE }}
              role="dialog"
              aria-modal="true"
              aria-label="Mobile workspace navigation"
              className="oryn-dock-glass fixed inset-y-3 left-3 z-50 w-64 rounded-[12px] p-4 flex flex-col justify-between lg:hidden"
            >
              <div className="space-y-3 overflow-y-auto">
                <div className="flex items-center justify-between pb-2 border-b border-[var(--border-subtle)]">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full border border-[var(--accent-primary)]" />
                    <span className="text-[13px] font-semibold tracking-tight text-[var(--text-primary)]">
                      ORYN
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={onCloseMobile}
                    aria-label="Close navigation menu"
                    className="h-7 w-7 inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <nav aria-label="Mobile Navigation" className="space-y-1">
                  {dockItems.map((item) => {
                    const Icon = item.icon;
                    const active = activeView === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          onSelectView(item.id);
                          onCloseMobile();
                        }}
                        className={`w-full flex items-center justify-between px-2.5 py-2 rounded-[6px] text-[13px] transition-colors ${
                          active
                            ? 'bg-[var(--accent-primary)]/18 text-[var(--text-primary)]'
                            : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <span className="flex items-center gap-2.5">
                          <Icon className="h-4 w-4" />
                          <span>{item.label}</span>
                        </span>
                        {item.count !== undefined && item.count > 0 && (
                          <span className="font-mono text-[11px] text-[var(--accent-primary)]">
                            {item.count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </nav>
              </div>

              <button
                type="button"
                onClick={onAuthAction}
                className="mt-3 pt-3 border-t border-[var(--border-subtle)] flex items-center gap-2.5 text-left text-[12px] text-[var(--text-secondary)]"
              >
                <Avatar name={accountLabel} size="sm" />
                <span className="truncate">{accountLabel}</span>
              </button>
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  );
};
