import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Briefcase,
  Calendar,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Dumbbell,
  FolderKanban,
  GraduationCap,
  Inbox,
  LayoutDashboard,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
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
import { VIEW_ENTITY_TONE } from '../utils/workspaceUiHelpers';
import { CollapsiblePanel } from './MotionPrimitives';
import { Avatar, IconButton, IconTile, Skeleton, Tooltip } from './DesignSystem';

const SIDEBAR_SECTIONS_STORAGE_KEY = 'oryn_sidebar_sections_v1';

interface SectionOpenState {
  favorites: boolean;
  workspace: boolean;
  views: boolean;
}

const DEFAULT_SECTION_STATE: SectionOpenState = {
  favorites: true,
  workspace: true,
  views: true,
};

function readSectionOpenState(): SectionOpenState {
  if (typeof window === 'undefined') return DEFAULT_SECTION_STATE;
  try {
    const raw = window.localStorage.getItem(SIDEBAR_SECTIONS_STORAGE_KEY);
    if (!raw) return DEFAULT_SECTION_STATE;
    const parsed = JSON.parse(raw) as Partial<SectionOpenState> | null;
    return {
      favorites: typeof parsed?.favorites === 'boolean' ? parsed.favorites : true,
      workspace: typeof parsed?.workspace === 'boolean' ? parsed.workspace : true,
      views: typeof parsed?.views === 'boolean' ? parsed.views : true,
    };
  } catch {
    return DEFAULT_SECTION_STATE;
  }
}

interface SidebarProps {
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
  collapsed,
  onToggleCollapse,
  onOpenDataModal,
  onOpenQuickCapture,
  favoriteViews = [],
}) => {
  const [hoverExpanded, setHoverExpanded] = useState(false);
  const [sectionsOpen, setSectionsOpen] = useState<SectionOpenState>(readSectionOpenState);
  const sidebarRef = useRef<HTMLElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseMobileRef = useRef(onCloseMobile);
  onCloseMobileRef.current = onCloseMobile;

  useEffect(() => {
    try {
      window.localStorage.setItem(SIDEBAR_SECTIONS_STORAGE_KEY, JSON.stringify(sectionsOpen));
    } catch {
      // Ignore storage errors
    }
  }, [sectionsOpen]);

  useEffect(() => {
    if (!mobileOpen) return;
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const focusTimer = window.setTimeout(() => {
      sidebarRef.current?.querySelector<HTMLElement>('[aria-label="Close navigation menu"]')?.focus();
    }, 0);
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onCloseMobileRef.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const focusable = Array.from(
        sidebarRef.current?.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ) ?? [],
      ).filter(
        (element) => element.getClientRects().length > 0 && !element.closest('[aria-hidden="true"]'),
      );
      if (!focusable.length) {
        event.preventDefault();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', handleKeyDown);
      if (previousFocusRef.current?.isConnected) previousFocusRef.current.focus();
    };
  }, [mobileOpen]);

  const visuallyCollapsed = collapsed && !hoverExpanded;

  const academicsEnabled = isModuleEnabled(enabledModules, 'academics');
  const agencyEnabled = isModuleEnabled(enabledModules, 'agency');
  const financeEnabled = isModuleEnabled(enabledModules, 'finance');

  const navRegistry = useMemo<Record<WorkspaceView, NavItem>>(
    () => ({
      command: { id: 'command', label: 'Overview', icon: LayoutDashboard, count: todayPendingCount },
      inbox: { id: 'inbox', label: 'Inbox', icon: Inbox, count: inboxCount },
      projects: { id: 'projects', label: 'Projects & Goals', icon: FolderKanban },
      habits: { id: 'habits', label: 'Habits', icon: CheckSquare },
      health: { id: 'health', label: 'Gym', icon: Dumbbell },
      calendar: { id: 'calendar', label: 'Calendar', icon: Calendar },
      contacts: { id: 'contacts', label: 'Personal CRM', icon: Users },
      vault: { id: 'vault', label: 'Knowledge Vault', icon: BookOpen },
      student: { id: 'student', label: 'Academics', icon: GraduationCap },
      agency: { id: 'agency', label: 'Agency CRM', icon: Briefcase },
      finance: { id: 'finance', label: 'Finance', icon: Wallet },
      reset: { id: 'reset', label: 'Review Studio', icon: RefreshCw },
      settings: { id: 'settings', label: 'Settings', icon: Settings },
    }),
    [inboxCount, todayPendingCount],
  );

  const isViewEnabled = (id: WorkspaceView): boolean => {
    if (id === 'student') return academicsEnabled;
    if (id === 'agency') return agencyEnabled;
    if (id === 'finance') return financeEnabled;
    return true;
  };

  const favoriteIds: WorkspaceView[] = useMemo(() => {
    const base: WorkspaceView[] = ['command', 'inbox'];
    for (const id of favoriteViews) {
      if (!base.includes(id) && id !== 'settings' && isViewEnabled(id) && navRegistry[id]) {
        base.push(id);
      }
    }
    return base;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [favoriteViews, academicsEnabled, agencyEnabled, financeEnabled]);

  const workspaceItems: NavItem[] = [
    navRegistry.projects,
    navRegistry.habits,
    navRegistry.health,
    navRegistry.calendar,
    navRegistry.contacts,
    navRegistry.vault,
  ];

  const viewItems: NavItem[] = [
    ...(academicsEnabled ? [navRegistry.student] : []),
    ...(agencyEnabled ? [navRegistry.agency] : []),
    ...(financeEnabled ? [navRegistry.finance] : []),
    navRegistry.reset,
  ];

  const sections: { key: keyof SectionOpenState; label: string; items: NavItem[] }[] = [
    { key: 'favorites', label: 'Favorites', items: favoriteIds.map((id) => navRegistry[id]) },
    { key: 'workspace', label: 'Workspace', items: workspaceItems },
    { key: 'views', label: 'Views', items: viewItems },
  ];

  const handleSelect = (view: WorkspaceView) => {
    onSelectView(view);
    onCloseMobile();
  };

  const toggleSection = (key: keyof SectionOpenState) => {
    setSectionsOpen((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const renderNavItem = (item: NavItem) => {
    const Icon = item.icon;
    const isActive = activeView === item.id;
    const buttonEl = (
      <button
        key={item.id}
        type="button"
        onClick={() => handleSelect(item.id)}
        aria-label={item.label}
        aria-current={isActive ? 'page' : undefined}
        className={`oryn-nav-item group relative flex h-8 w-full items-center gap-2 rounded-md squircle-control text-[13px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
          visuallyCollapsed ? 'lg:justify-center lg:px-0 px-1.5 justify-between' : 'justify-between px-1.5'
        } ${
          isActive
            ? 'text-[var(--text-primary)]'
            : 'text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
        }`}
      >
        {isActive && (
          <motion.span
            layoutId="oryn-nav-active"
            aria-hidden="true"
            transition={{ type: 'spring', stiffness: 520, damping: 38 }}
            className="absolute inset-0 rounded-md border border-[var(--border-default)] bg-[var(--bg-active)] shadow-[var(--shadow-sm)]"
          >
            <span className="absolute left-0 top-1/2 h-4 w-[3px] -translate-x-[5px] -translate-y-1/2 rounded-full bg-[var(--accent-primary)] shadow-[0_0_10px_var(--accent-primary)]" />
          </motion.span>
        )}
        <span className="relative flex items-center gap-2 min-w-0">
          <IconTile
            entity={VIEW_ENTITY_TONE[item.id]}
            size="sm"
            muted={!isActive}
            className="group-hover:opacity-100"
            icon={<Icon className="h-3.5 w-3.5" strokeWidth={1.6} />}
          />
          <span className={`truncate ${visuallyCollapsed ? 'lg:hidden' : ''}`}>{item.label}</span>
        </span>
        {item.count !== undefined && item.count > 0 && (
          <span
            data-num=""
            className={`relative inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--accent-primary-soft)] px-1.5 font-mono text-[11px] font-semibold tabular-nums text-[var(--accent-primary)] shrink-0 ${
              visuallyCollapsed ? 'lg:hidden' : ''
            }`}
          >
            {item.count}
          </span>
        )}
      </button>
    );

    if (visuallyCollapsed) {
      return (
        <Tooltip key={item.id} content={item.label} side="right">
          {buttonEl}
        </Tooltip>
      );
    }
    return buttonEl;
  };

  const accountLabel = userEmail || displayName || 'Local workspace';

  return (
    <>
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14, ease: EASE_SETTLE }}
            className="fixed inset-0 z-40 bg-black/50 lg:hidden"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
        )}
      </AnimatePresence>

      <aside
        ref={sidebarRef}
        onMouseEnter={() => setHoverExpanded(true)}
        onMouseLeave={() => setHoverExpanded(false)}
        role={mobileOpen ? 'dialog' : undefined}
        aria-modal={mobileOpen ? true : undefined}
        aria-label={mobileOpen ? 'Mobile workspace navigation' : 'Workspace navigation rail'}
        className={`oryn-sidebar fixed inset-y-0 left-0 z-50 w-60 max-w-[82vw] flex flex-col transition-[width,transform] duration-200 ease-out lg:sticky lg:top-0 lg:h-screen lg:max-w-none lg:shrink-0 lg:translate-x-0 safe-area-top safe-area-bottom ${
          visuallyCollapsed ? 'lg:w-14' : 'oryn-sidebar-desktop-expanded lg:w-60'
        } ${mobileOpen ? 'translate-x-0' : '-translate-x-full'}`}
      >
        {/* Workspace Header */}
        <div
          className={`flex h-14 shrink-0 items-center justify-between gap-1 ${
            visuallyCollapsed ? 'lg:justify-center lg:px-1.5 px-2.5' : 'px-2.5'
          }`}
        >
          <button
            type="button"
            onClick={() => handleSelect('command')}
            title="ORYN — Overview"
            className="flex min-w-0 items-center gap-2 rounded-md px-1 py-1 text-left hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
          >
            <span className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-primary)] text-[var(--text-on-accent)] shadow-[var(--accent-glow)]">
              <span className="h-3 w-3 rounded-full border-2 border-current" aria-hidden="true" />
            </span>
            <span className={`flex min-w-0 flex-col leading-tight ${visuallyCollapsed ? 'lg:hidden' : ''}`}>
              <span className="truncate text-[14px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">ORYN</span>
              <span className="truncate text-[11px] text-[var(--text-muted)]">Personal OS</span>
            </span>
          </button>

          <div className={`flex shrink-0 items-center gap-0.5 ${visuallyCollapsed ? 'lg:hidden' : ''}`}>
            <IconButton
              size="xs"
              onClick={onOpenDataModal}
              aria-label="Workspace settings, modules, and backups"
              title="Modules & backups"
            >
              <MoreHorizontal className="h-3.5 w-3.5" strokeWidth={1.6} />
            </IconButton>
            <IconButton
              size="xs"
              onClick={onToggleCollapse}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
              className="hidden lg:inline-flex"
            >
              <PanelLeftClose className="h-3.5 w-3.5" strokeWidth={1.5} />
            </IconButton>
            <IconButton
              size="xs"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="lg:hidden"
            >
              <X className="h-4 w-4" strokeWidth={1.5} />
            </IconButton>
          </div>
        </div>

        {visuallyCollapsed && (
          <div className="hidden lg:flex justify-center py-1">
            <Tooltip content="Expand sidebar" side="right">
              <IconButton size="sm" onClick={onToggleCollapse} aria-label="Expand sidebar">
                <PanelLeftOpen className="h-4 w-4" strokeWidth={1.5} />
              </IconButton>
            </Tooltip>
          </div>
        )}

        {onOpenQuickCapture && (
          <div className={`pt-1 pb-2 ${visuallyCollapsed ? 'lg:hidden px-2' : 'px-2'}`}>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onOpenQuickCapture}
                className="oryn-btn-primary flex h-8 flex-1 items-center gap-2 rounded-lg px-2.5 text-[13px] font-medium cursor-pointer"
              >
                <Plus className="h-4 w-4" strokeWidth={2} />
                Quick Create
                <span className="ml-auto rounded border border-white/25 px-1 font-mono text-[10px] opacity-80">C</span>
              </button>
              <IconButton
                size="sm"
                onClick={() => handleSelect('inbox')}
                aria-label="Open inbox"
                title="Inbox"
                className="h-8 w-8 rounded-lg border border-[var(--border-default)]"
              >
                <Inbox className="h-4 w-4" strokeWidth={1.6} />
              </IconButton>
            </div>
          </div>
        )}

        {/* Navigation Sections */}
        <nav
          aria-label="Workspace Navigation"
          className={`flex-1 overflow-y-auto py-1.5 space-y-3 ${
            visuallyCollapsed ? 'lg:px-1.5 px-2' : 'px-2'
          }`}
        >
          {sections.map((section) => {
            const isOpen = sectionsOpen[section.key];
            return (
              <div key={section.key} className="space-y-0.5">
                {!visuallyCollapsed && (
                  <button
                    type="button"
                    onClick={() => toggleSection(section.key)}
                    aria-expanded={isOpen}
                    className="flex h-6 w-full items-center gap-1 rounded px-2 text-left ui-section-label hover:text-[var(--text-secondary)] transition-colors cursor-pointer"
                  >
                    {isOpen ? (
                      <ChevronDown className="h-3 w-3 shrink-0" strokeWidth={1.5} />
                    ) : (
                      <ChevronRight className="h-3 w-3 shrink-0" strokeWidth={1.5} />
                    )}
                    <span>{section.label}</span>
                  </button>
                )}
                {visuallyCollapsed ? (
                  <div className="space-y-0.5">{section.items.map(renderNavItem)}</div>
                ) : (
                  <CollapsiblePanel open={isOpen}>
                    <div className="space-y-0.5">{section.items.map(renderNavItem)}</div>
                  </CollapsiblePanel>
                )}
              </div>
            );
          })}
        </nav>

        {/* Pinned Footer: Settings & Compact User Chip */}
        <div
          className={`shrink-0 border-t border-[var(--border-subtle)] py-2 space-y-0.5 ${
            visuallyCollapsed ? 'lg:px-1.5 px-2' : 'px-2'
          }`}
        >
          {renderNavItem(navRegistry.settings)}

          <Tooltip content={userEmail ? `Synced: ${userEmail}` : 'Local mode · Sign in to sync'} side="right" disabled={!visuallyCollapsed}>
            <button
              type="button"
              onClick={onAuthAction}
              disabled={isSyncing}
              title={userEmail ? `Synced: ${userEmail}` : 'Local mode · Sign in to sync'}
              className={`flex h-8 w-full items-center gap-2 rounded-md squircle-control text-[12px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer disabled:opacity-60 ${
                visuallyCollapsed ? 'lg:justify-center lg:px-0 px-1.5' : 'px-1.5'
              }`}
            >
              <span className="relative inline-flex shrink-0">
                <Avatar name={accountLabel} size="sm" />
                {(isSyncing || userEmail) && (
                  <span
                    aria-hidden="true"
                    className={`absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full border border-[var(--bg-shell)] ${
                      isSyncing ? 'bg-[var(--accent-primary)]' : 'bg-[var(--chart-income)]'
                    }`}
                  />
                )}
              </span>
              {isSyncing ? (
                <Skeleton className={`h-3 w-24 ${visuallyCollapsed ? 'lg:hidden' : ''}`} />
              ) : (
                <span className={`truncate ${visuallyCollapsed ? 'lg:hidden' : ''}`}>
                  {accountLabel}
                </span>
              )}
            </button>
          </Tooltip>
        </div>
      </aside>
    </>
  );
};
