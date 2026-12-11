import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Calendar,
  Briefcase,
  Check,
  CheckSquare,
  Cloud,
  CloudOff,
  FolderKanban,
  Globe2,
  GraduationCap,
  Dumbbell,
  Inbox,
  LayoutDashboard,
  ChevronDown,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  RefreshCw,
  SlidersHorizontal,
  Settings,
  Wallet,
  Users,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { CurrencyCode, OptionalModuleId, WorkspaceView } from '../types/os';
import {
  formatCurrency,
  getCurrencyMeta,
  getShortcutNavigationOrder,
  isModuleEnabled,
  SUPPORTED_CURRENCIES,
} from '../utils/osLogic';
import { EASE_SETTLE, SPRING_TAB } from '../utils/motionConfig';
import { CollapsiblePanel } from './MotionPrimitives';
import { Keycap, Skeleton, Tooltip } from './DesignSystem';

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
}

interface NavItem {
  id: WorkspaceView;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  count?: number;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeView,
  onSelectView,
  displayName,
  onUpdateDisplayName,
  currencyCode,
  onChangeCurrency,
  enabledModules,
  inboxCount,
  todayPendingCount,
  monthlyBalance,
  studyStreak,
  userEmail,
  isSyncing,
  onAuthAction,
  mobileOpen,
  onCloseMobile,
  collapsed,
  onToggleCollapse,
  onOpenDataModal,
}) => {
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(displayName);
  const [hoverExpanded, setHoverExpanded] = useState(false);
  const sidebarRef = useRef<HTMLElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseMobileRef = useRef(onCloseMobile);
  onCloseMobileRef.current = onCloseMobile;

  useEffect(() => {
    if (!mobileOpen) return;
    previousFocusRef.current = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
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
      ).filter((element) => element.getClientRects().length > 0 && !element.closest('[aria-hidden="true"]'));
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
  const currencyMeta = getCurrencyMeta(currencyCode);
  const [moreOpen, setMoreOpen] = useState(true);

  useEffect(() => {
    if (['vault', 'contacts', 'reset', 'settings', 'student', 'agency', 'finance'].includes(activeView)) {
      setMoreOpen(true);
    }
  }, [activeView]);

  const shortcutOrder = getShortcutNavigationOrder(enabledModules);
  const shortcutMap = new Map<WorkspaceView, number>();
  shortcutOrder.slice(0, 9).forEach((viewId, idx) => {
    shortcutMap.set(viewId, idx + 1);
  });

  const renderNavItem = (item: NavItem) => {
    const Icon = item.icon;
    const isActive = activeView === item.id;
    const shortcutNum = shortcutMap.get(item.id);
    const buttonEl = (
      <motion.button
        key={item.id}
        type="button"
        whileTap={{ scale: 0.99 }}
        transition={SPRING_TAB}
        onClick={() => handleSelect(item.id)}
        aria-label={item.label}
        aria-current={isActive ? 'page' : undefined}
        className={`oryn-nav-item relative w-full flex items-center gap-2 px-2.5 py-1.5 rounded-[8px] text-[12px] font-medium transition-colors whitespace-nowrap ${
          visuallyCollapsed ? 'lg:justify-center lg:px-0 justify-between' : 'justify-between'
        } ${
          isActive
            ? 'text-[var(--text-primary)]'
            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
        }`}
      >
        {isActive && (
          <motion.span
            layoutId="sidebar-active-surface"
            transition={SPRING_TAB}
            aria-hidden="true"
            className="oryn-nav-active-surface absolute inset-0 rounded-[8px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] shadow-[var(--surface-highlight)]"
          />
        )}
        {isActive && (
          <motion.span
            layoutId="sidebar-active-rail"
            transition={SPRING_TAB}
            aria-hidden="true"
            className="oryn-nav-active-rail absolute left-0 top-1.5 bottom-1.5 w-[2px] rounded-full bg-[var(--text-primary)] z-10"
          />
        )}
        <span className="relative z-10 flex items-center gap-2 min-w-0 pl-0.5">
          <Icon className={`h-3.5 w-3.5 shrink-0 transition-colors ${isActive ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]'}`} />
          <span className={`truncate ${visuallyCollapsed ? 'lg:hidden' : ''}`}>{item.label}</span>
        </span>
        <span className={`relative z-10 flex items-center gap-1.5 shrink-0 ${visuallyCollapsed ? 'lg:hidden' : ''}`}>
          {item.count !== undefined && item.count > 0 && (
            <span
              className={`px-1.5 py-0.5 rounded-[5px] border font-mono text-[10px] tabular-nums ${
                isActive
                  ? 'bg-[var(--bg-surface)] border-[var(--border-strong)] text-[var(--text-primary)] font-semibold'
                  : 'bg-[var(--bg-sunken)] border-[var(--border-subtle)] text-[var(--text-muted)]'
              }`}
            >
              {item.count}
            </span>
          )}
          {shortcutNum !== undefined && (
            <Keycap className="hidden lg:inline-flex opacity-80">{shortcutNum}</Keycap>
          )}
        </span>
      </motion.button>
    );
    const tooltipLabel = shortcutNum !== undefined ? `${item.label} · ${shortcutNum}` : item.label;
    return visuallyCollapsed ? <Tooltip key={item.id} content={tooltipLabel} side="right">{buttonEl}</Tooltip> : buttonEl;
  };

  const academicsEnabled = isModuleEnabled(enabledModules, 'academics');
  const agencyEnabled = isModuleEnabled(enabledModules, 'agency');
  const financeEnabled = isModuleEnabled(enabledModules, 'finance');

  const operationsItems: NavItem[] = [
    ...(academicsEnabled ? [{ id: 'student' as const, label: 'Academics', icon: GraduationCap }] : []),
    ...(agencyEnabled ? [{ id: 'agency' as const, label: 'Agency CRM', icon: Briefcase }] : []),
    ...(financeEnabled ? [{ id: 'finance' as const, label: 'Finance', icon: Wallet }] : []),
  ];

  const sections: { title: string; items: NavItem[] }[] = [
    {
      title: 'TODAY',
      items: [
        { id: 'command', label: 'Overview', icon: LayoutDashboard, count: todayPendingCount },
        { id: 'habits', label: 'Habits', icon: CheckSquare },
        { id: 'health', label: 'Gym', icon: Dumbbell },
        { id: 'calendar', label: 'Calendar', icon: Calendar },
      ],
    },
    {
      title: 'WORKSPACE',
      items: [
        { id: 'inbox', label: 'Inbox', icon: Inbox, count: inboxCount },
        { id: 'projects', label: 'Projects & Goals', icon: FolderKanban },
      ],
    },
  ];
  const moreItems: NavItem[] = [
    { id: 'vault', label: 'Knowledge Vault', icon: BookOpen },
    { id: 'contacts', label: 'Personal CRM', icon: Users },
    { id: 'reset', label: 'Review Studio', icon: RefreshCw },
    { id: 'settings', label: 'Settings', icon: Settings },
    ...operationsItems,
  ];

  const handleSelect = (view: WorkspaceView) => {
    onSelectView(view);
    onCloseMobile();
  };

  const handleSaveName = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = nameDraft.trim();
    if (cleaned) {
      onUpdateDisplayName(cleaned);
    }
    setEditingName(false);
  };

  return (
    <>
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16, ease: EASE_SETTLE }}
            className="fixed inset-0 z-40 bg-[var(--bg-backdrop)] lg:hidden"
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
        className={`oryn-sidebar fixed inset-y-0 left-0 z-50 w-[272px] max-w-[86vw] flex flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] transition-[width,transform] duration-250 ease-[cubic-bezier(0.16,1,0.3,1)] lg:sticky lg:top-0 lg:h-screen ${
          visuallyCollapsed ? 'lg:w-[56px]' : 'lg:w-[244px]'
        } lg:max-w-none lg:shrink-0 lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand + Owner Header */}
        <div
          className={`oryn-sidebar-brand h-[60px] flex items-center justify-between border-b border-[var(--border-subtle)] shrink-0 ${
            visuallyCollapsed ? 'lg:px-2 px-3' : 'px-3'
          }`}
        >
          <motion.button
            type="button"
            whileTap={{ scale: 0.98 }}
            onClick={() => handleSelect('command')}
            title="ORYN · Overview"
            className={`flex items-center gap-2.5 text-left min-w-0 ${
              visuallyCollapsed ? 'lg:mx-auto' : ''
            }`}
          >
            <span className="oryn-brand-mark flex h-8 w-8 shrink-0 items-center justify-center border border-[var(--border-strong)] bg-[var(--bg-surface)] font-display text-xl text-[var(--text-primary)]">
              O
            </span>
            <div className={`min-w-0 ${visuallyCollapsed ? 'lg:hidden' : ''}`}>
              <span className="block font-mono text-[12px] font-semibold tracking-[0.2em] text-[var(--text-primary)] whitespace-nowrap">
                ORYN
              </span>
              <span className="block font-mono text-[9px] uppercase tracking-[0.14em] text-[var(--text-muted)] truncate leading-tight mt-0.5">
                {displayName}
              </span>
            </div>
          </motion.button>

          <div className={`flex items-center gap-0.5 shrink-0 ${visuallyCollapsed ? 'lg:hidden' : ''}`}>
            <button
              type="button"
              onClick={() => {
                setNameDraft(displayName);
                setEditingName((v) => !v);
              }}
              aria-label="Edit owner name"
              title="Edit workspace owner"
              className="p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Collapse sidebar"
              title="Collapse sidebar (Cmd+\)"
              className="hidden lg:inline-flex p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
            >
              <PanelLeftClose className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] lg:hidden"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {visuallyCollapsed && (
          <div className="hidden lg:flex justify-center py-1.5 border-b border-[var(--border-subtle)]">
            <Tooltip content="Expand sidebar (⌘\)" side="right">
              <button
                type="button"
                onClick={onToggleCollapse}
                aria-label="Expand sidebar"
                className="p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
              >
                <PanelLeftOpen className="h-3.5 w-3.5" />
              </button>
            </Tooltip>
          </div>
        )}

        <CollapsiblePanel open={editingName && !visuallyCollapsed}>
          <form
            onSubmit={handleSaveName}
            className="flex items-center gap-1.5 px-3 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-sunken)]"
          >
            <input
              type="text"
              aria-label="Your name or workspace label"
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              maxLength={60}
              placeholder="Workspace owner name"
              className="ui-input flex-1 min-w-0 px-2 py-1 text-xs"
            />
            <motion.button
              type="submit"
              whileTap={{ scale: 0.94 }}
              aria-label="Save owner name"
              className="p-1.5 rounded-[2px] bg-[var(--accent-primary)] text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)] transition-colors"
            >
              <Check className="h-3.5 w-3.5" />
            </motion.button>
          </form>
        </CollapsiblePanel>

        {/* Navigation Links */}
        <nav
          aria-label="Workspace Navigation"
          className={`oryn-sidebar-nav flex-1 overflow-y-auto py-2.5 space-y-3 ${visuallyCollapsed ? 'lg:px-1.5 px-2' : 'px-2'}`}
        >
          {sections.map((section) => (
            <div key={section.title} className="oryn-nav-group space-y-0.5">
              <p className={`oryn-nav-heading px-2.5 pb-1 ${visuallyCollapsed ? 'lg:hidden' : ''}`}>{section.title}</p>
              {section.items.map(renderNavItem)}
            </div>
          ))}
          <div className="oryn-nav-group space-y-0.5">
            <p className={`oryn-nav-heading px-2.5 pb-1 ${visuallyCollapsed ? 'lg:hidden' : ''}`}>SYSTEM</p>
            <Tooltip content="Library & systems" side="right" disabled={!visuallyCollapsed}>
              <button
                type="button"
                onClick={() => setMoreOpen((open) => !open)}
                aria-expanded={moreOpen}
                className={`oryn-nav-more w-full flex items-center gap-2 px-2.5 py-1.5 rounded-[8px] text-[12px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors ${visuallyCollapsed ? 'lg:justify-center lg:px-0' : 'justify-between'}`}
              >
                <span className="flex items-center gap-2">
                  <FolderKanban className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                  <span className={visuallyCollapsed ? 'lg:hidden' : ''}>Library &amp; systems</span>
                </span>
                <span className={visuallyCollapsed ? 'lg:hidden' : 'text-[var(--text-muted)] font-mono text-[10px]'}>
                  {moreOpen ? <ChevronDown className="h-3.5 w-3.5" /> : '+'}
                </span>
              </button>
            </Tooltip>
            <AnimatePresence initial={false}>
              {moreOpen && !visuallyCollapsed && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.16, ease: EASE_SETTLE }}
                  className="overflow-hidden space-y-0.5 pt-0.5"
                >
                  {moreItems.map(renderNavItem)}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </nav>

        {/* Footer Telemetry, Currency & Sync */}
        <div
          className={`oryn-sidebar-footer p-2.5 border-t border-[var(--border-subtle)] space-y-1.5 ${
            visuallyCollapsed ? 'lg:px-1.5' : ''
          }`}
        >
          {(financeEnabled || academicsEnabled) && (
            <div
              className={`oryn-sidebar-metrics px-2.5 py-1.5 space-y-1 rounded-[8px] text-xs border border-[var(--border-subtle)] bg-[var(--bg-sunken)] ${
                visuallyCollapsed ? 'lg:hidden' : ''
              }`}
            >
              {financeEnabled && (
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--text-muted)]">Monthly Net</span>
                  <span
                    className={`font-mono text-[11px] font-medium tabular-nums ${
                      monthlyBalance >= 0
                        ? 'text-[var(--semantic-success)]'
                        : 'text-[var(--semantic-danger)]'
                    }`}
                  >
                    {formatCurrency(monthlyBalance, currencyCode, { signed: true })}
                  </span>
                </div>
              )}
              {academicsEnabled && (
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--text-muted)]">Study Streak</span>
                  <span className="font-mono text-[11px] font-medium tabular-nums text-[var(--text-primary)]">
                    {studyStreak}d
                  </span>
                </div>
              )}
            </div>
          )}

          {visuallyCollapsed && (financeEnabled || agencyEnabled) ? (
            <Tooltip content={`Currency: ${currencyMeta.code}`} side="right">
              <button
                type="button"
                onClick={() => handleSelect(financeEnabled ? 'finance' : 'agency')}
                className="hidden lg:flex w-full items-center justify-center py-1 border border-[var(--border-default)] bg-[var(--bg-surface)] text-[10px] font-mono font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] transition-colors"
              >
                {currencyMeta.code}
              </button>
            </Tooltip>
          ) : null}

          <div
            className={`flex items-center gap-2 px-2 py-1 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] ${
              visuallyCollapsed ? 'lg:hidden' : ''
            }`}
          >
            <Globe2 className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
            <label htmlFor="sidebar-currency-select" className="sr-only">
              Workspace currency
            </label>
            <select
              id="sidebar-currency-select"
              aria-label="Workspace currency"
              value={currencyCode}
              onChange={(e) => onChangeCurrency(e.target.value as CurrencyCode)}
              className="w-full bg-transparent font-mono text-[11px] font-medium text-[var(--text-primary)] focus:outline-none cursor-pointer"
            >
              {SUPPORTED_CURRENCIES.map((c) => (
                <option
                  key={c.code}
                  value={c.code}
                  className="bg-[var(--bg-surface)] text-[var(--text-primary)]"
                >
                  {c.code} ({c.symbol.trim()}) · {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1">
            <motion.button
              type="button"
              whileTap={{ scale: 0.98 }}
              onClick={onAuthAction}
              disabled={isSyncing}
              title={userEmail ? `Synced: ${userEmail}` : 'Local Mode · Sync Cloud'}
              className={`flex-1 min-w-0 flex items-center gap-1.5 px-2 py-1 rounded-[8px] font-mono text-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors ${
                visuallyCollapsed ? 'lg:justify-center lg:px-1' : 'justify-between'
              }`}
            >
              <span className="flex items-center gap-1.5 min-w-0 flex-1">
                {userEmail ? (
                  <Cloud className="h-3.5 w-3.5 shrink-0 text-[var(--text-primary)]" />
                ) : (
                  <CloudOff className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                )}
                {isSyncing ? (
                  <Skeleton className={`h-2.5 w-20 rounded-[4px] ${visuallyCollapsed ? 'lg:hidden' : ''}`} />
                ) : (
                  <span className={`truncate ${visuallyCollapsed ? 'lg:hidden' : ''}`}>
                    {userEmail ? userEmail : 'Local · Sync'}
                  </span>
                )}
              </span>
            </motion.button>
            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={onOpenDataModal}
              aria-label="Workspace settings, modules, and backups"
              title="Settings, Modules & Backups"
              className={`p-1.5 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors shrink-0 ${
                visuallyCollapsed ? 'lg:hidden' : ''
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
            </motion.button>
          </div>
        </div>
      </aside>
    </>
  );
};
