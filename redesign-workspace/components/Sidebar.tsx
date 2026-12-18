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
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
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

  const getDockScale = (idx: number) => {
    if (hoveredIdx === null) return 1;
    const dist = Math.abs(idx - hoveredIdx);
    if (dist === 0) return 1.24;
    if (dist === 1) return 1.11;
    if (dist === 2) return 1.04;
    return 1;
  };

  return (
    <>
      {/* Desktop Ultra-Minimal Floating Glass-Obsidian Dock */}
      <aside
        aria-label="Floating Spatial Dock"
        className="hidden lg:flex fixed left-4 top-1/2 -translate-y-1/2 z-40 flex-col items-center gap-2"
      >
        <nav
          aria-label="Workspace Navigation"
          onMouseLeave={() => setHoveredIdx(null)}
          className="oryn-dock-glass rounded-[14px] px-1.5 py-2 flex flex-col items-center gap-1"
        >
          {/* ORYN Singularity Mark */}
          <button
            type="button"
            onClick={() => onSelectView('command')}
            title="ORYN Spatial OS"
            className="mb-1 flex h-8 w-8 items-center justify-center rounded-[9px] text-[var(--accent-primary)] hover:bg-white/5 transition-colors cursor-pointer"
          >
            <span className="h-3 w-3 rounded-full border-[1.8px] border-current shadow-[0_0_12px_rgba(200,155,110,0.65)]" />
          </button>

          {dockItems.map((item, idx) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            const isHovered = hoveredIdx === idx;
            const scale = getDockScale(idx);
            const translateX =
              hoveredIdx === null
                ? 0
                : Math.abs(idx - hoveredIdx) === 0
                  ? 5
                  : Math.abs(idx - hoveredIdx) === 1
                    ? 2.5
                    : 0;

            return (
              <div
                key={item.id}
                onMouseEnter={() => setHoveredIdx(idx)}
                className="relative flex items-center"
              >
                <button
                  type="button"
                  onClick={() => onSelectView(item.id)}
                  aria-label={item.label}
                  aria-current={isActive ? 'page' : undefined}
                  style={{
                    transform: `translate3d(${translateX}px, 0, 0) scale(${scale})`,
                    transition: 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)',
                  }}
                  className={`relative flex h-8 w-8 items-center justify-center rounded-[8px] cursor-pointer ${
                    isActive
                      ? 'text-[var(--text-primary)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="oryn-dock-active"
                      aria-hidden="true"
                      transition={{ type: 'spring', stiffness: 520, damping: 36 }}
                      className="absolute inset-0 rounded-[8px] border border-[var(--accent-primary)]/45 bg-[var(--accent-primary)]/18 shadow-[0_0_16px_rgba(200,155,110,0.28)]"
                    />
                  )}
                  <Icon className="relative h-3.5 w-3.5" strokeWidth={1.7} />

                  {item.count !== undefined && item.count > 0 && (
                    <span
                      aria-hidden="true"
                      className="absolute -top-0.5 -right-0.5 h-1.5 w-1.5 rounded-full bg-[var(--accent-primary)]"
                    />
                  )}
                </button>

                {/* Floating Magnetic Tooltip Label */}
                {isHovered && (
                  <div className="pointer-events-none absolute left-[calc(100%+12px)] z-50 whitespace-nowrap rounded-[6px] px-2.5 py-1 text-[11.5px] font-medium text-[var(--text-primary)] oryn-dock-glass">
                    <span>{item.label}</span>
                    {item.count !== undefined && item.count > 0 && (
                      <span className="ml-1.5 font-mono text-[10px] text-[var(--accent-primary)] tabular-nums">
                        {item.count}
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          {onOpenQuickCapture && (
            <button
              type="button"
              onClick={onOpenQuickCapture}
              aria-label="Quick capture"
              title="Quick capture (C)"
              className="mt-1 flex h-8 w-8 items-center justify-center rounded-[8px] border border-[var(--dock-border)] bg-[var(--accent-primary)]/16 text-[var(--accent-primary)] hover:bg-[var(--accent-primary)]/28 transition-colors cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2} />
            </button>
          )}
        </nav>

        {/* Compact Account / Sync Orb */}
        <button
          type="button"
          onClick={onAuthAction}
          disabled={isSyncing}
          title={userEmail ? `Synced: ${userEmail}` : 'Local mode · Sign in to sync'}
          aria-label={userEmail ? `Account: ${userEmail}` : 'Sign in to sync'}
          className="oryn-dock-glass h-9 w-9 rounded-full flex items-center justify-center hover:border-[var(--accent-primary)]/50 transition-colors cursor-pointer disabled:opacity-60"
        >
          <Avatar name={accountLabel} size="sm" />
        </button>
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
