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
  isModuleEnabled,
  SUPPORTED_CURRENCIES,
} from '../utils/osLogic';
import { EASE_SETTLE, SPRING_SNAPPY } from '../utils/motionConfig';
import { CollapsiblePanel } from './MotionPrimitives';
import { Tooltip } from './DesignSystem';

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
  const [moreOpen, setMoreOpen] = useState(false);

  useEffect(() => {
    if (['vault', 'contacts', 'reset', 'settings', 'student', 'agency', 'finance'].includes(activeView)) {
      setMoreOpen(true);
    }
  }, [activeView]);

  const renderNavItem = (item: NavItem) => {
    const Icon = item.icon;
    const isActive = activeView === item.id;
    const buttonEl = (
      <motion.button
        key={item.id}
        type="button"
        whileTap={{ scale: 0.99 }}
        onClick={() => handleSelect(item.id)}
        aria-current={isActive ? 'page' : undefined}
        className={`relative w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded text-[13px] font-medium transition-colors whitespace-nowrap ${
          visuallyCollapsed ? 'lg:justify-center lg:px-0 justify-between' : 'justify-between'
        } ${
          isActive
            ? 'text-[var(--text-primary)]'
            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
        }`}
      >
        {isActive && (
          <motion.span layoutId="sidebar-active-surface" transition={SPRING_SNAPPY} aria-hidden="true"
            className="absolute inset-0 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)]" />
        )}
        {isActive && (
          <motion.span layoutId="sidebar-active-rail" transition={SPRING_SNAPPY} aria-hidden="true"
            className="absolute left-0 top-1 bottom-1 w-[2px] bg-[var(--accent-primary)] z-10" />
        )}
        <span className="relative z-10 flex items-center gap-2.5 min-w-0 pl-0.5">
          <Icon className={`h-3.5 w-3.5 shrink-0 transition-colors ${isActive ? 'text-[var(--accent-primary)]' : 'text-[var(--text-muted)]'}`} />
          <span className={`truncate ${visuallyCollapsed ? 'lg:hidden' : ''}`}>{item.label}</span>
        </span>
        {item.count !== undefined && item.count > 0 && (
          <span className={`relative z-10 px-1.5 py-0.5 rounded font-mono text-[10px] tabular-nums ${
            isActive ? 'bg-[var(--accent-primary-soft)] text-[var(--accent-primary)] font-semibold' : 'bg-[var(--bg-surface)] text-[var(--text-muted)]'
          } ${visuallyCollapsed ? 'lg:hidden' : ''}`}>{item.count}</span>
        )}
      </motion.button>
    );
    return visuallyCollapsed ? <Tooltip key={item.id} content={item.label} side="right">{buttonEl}</Tooltip> : buttonEl;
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
      title: 'Today',
      items: [
        { id: 'command', label: 'Overview', icon: LayoutDashboard, count: todayPendingCount },
        { id: 'habits', label: 'Habits', icon: CheckSquare },
        { id: 'health', label: 'Gym', icon: Dumbbell },
        { id: 'calendar', label: 'Calendar', icon: Calendar },
      ],
    },
    {
      title: 'Organize',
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
            className="fixed inset-0 z-40 bg-[var(--bg-backdrop)] backdrop-blur-xs lg:hidden"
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
        className={`fixed inset-y-0 left-0 z-50 w-[280px] max-w-[86vw] flex flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-sunken)] transition-[width,transform] duration-250 ease-[cubic-bezier(0.16,1,0.3,1)] lg:sticky lg:top-0 lg:h-screen ${
          visuallyCollapsed ? 'lg:w-[56px]' : 'lg:w-[250px]'
        } lg:max-w-none lg:shrink-0 lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand + Owner Header */}
        <div
          className={`h-12 flex items-center justify-between border-b border-[var(--border-subtle)] shrink-0 ${
            visuallyCollapsed ? 'lg:px-2 px-3' : 'px-3'
          }`}
        >
          <motion.button
            type="button"
            whileTap={{ scale: 0.98 }}
            onClick={() => handleSelect('command')}
            title="ORYN · Overview"
            className={`flex items-center gap-2.5 text-left rounded min-w-0 ${
              visuallyCollapsed ? 'lg:mx-auto' : ''
            }`}
          >
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-[var(--border-default)] bg-[var(--bg-surface)] font-mono text-xs font-bold text-[var(--accent-primary)]">
              K
            </span>
            <div className={`min-w-0 ${visuallyCollapsed ? 'lg:hidden' : ''}`}>
              <span className="block font-display text-[13px] font-semibold tracking-tight text-[var(--text-primary)] whitespace-nowrap">
                ORYN
              </span>
              <span className="block text-[10px] text-[var(--text-muted)] truncate leading-tight">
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
              title="Personalize workspace name"
              className="p-1.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Collapse sidebar"
              title="Collapse sidebar (Cmd+\)"
              className="hidden lg:inline-flex p-1.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
            >
              <PanelLeftClose className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="p-1.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] lg:hidden"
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
                className="p-1.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
              >
                <PanelLeftOpen className="h-3.5 w-3.5" />
              </button>
            </Tooltip>
          </div>
        )}

        <CollapsiblePanel open={editingName && !visuallyCollapsed}>
          <form
            onSubmit={handleSaveName}
            className="flex items-center gap-1.5 px-3 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]"
          >
            <input
              type="text"
              aria-label="Your name or workspace label"
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              maxLength={60}
              placeholder="Owner name..."
              className="ui-input flex-1 min-w-0 px-2 py-1 text-xs"
            />
            <motion.button
              type="submit"
              whileTap={{ scale: 0.94 }}
              aria-label="Save owner name"
              className="p-1.5 rounded bg-[var(--accent-primary)] text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)] transition-colors"
            >
              <Check className="h-3.5 w-3.5" />
            </motion.button>
          </form>
        </CollapsiblePanel>

        {/* Navigation Links */}
        <nav
          aria-label="Workspace Navigation"
          className={`flex-1 overflow-y-auto py-3 space-y-4 ${visuallyCollapsed ? 'lg:px-1.5 px-2' : 'px-2'}`}
        >
          {sections.map((section) => (
            <div key={section.title} className="space-y-0.5">
              <p className={`px-2.5 pb-1 ui-section-label ${visuallyCollapsed ? 'lg:hidden' : ''}`}>{section.title}</p>
              {section.items.map(renderNavItem)}
            </div>
          ))}
          <div className="space-y-0.5">
            <Tooltip content="More" side="right" disabled={!visuallyCollapsed}>
              <button
                type="button"
                onClick={() => setMoreOpen((open) => !open)}
                aria-expanded={moreOpen}
                className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded text-[13px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors ${visuallyCollapsed ? 'lg:justify-center lg:px-0' : 'justify-between'}`}
              >
                <span className="flex items-center gap-2.5">
                  <MoreHorizontal className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                  <span className={visuallyCollapsed ? 'lg:hidden' : ''}>More</span>
                </span>
                <span className={visuallyCollapsed ? 'lg:hidden' : 'text-[var(--text-muted)]'}>{moreOpen ? '−' : '+'}</span>
              </button>
            </Tooltip>
            <AnimatePresence initial={false}>
              {moreOpen && !visuallyCollapsed && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.18, ease: EASE_SETTLE }}
                  className="overflow-hidden space-y-0.5"
                >
                  {moreItems.map(renderNavItem)}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </nav>

        {/* Footer Telemetry, Currency, Themes & Sync */}
        <div
          className={`p-2.5 border-t border-[var(--border-subtle)] space-y-2 ${
            visuallyCollapsed ? 'lg:px-1.5' : ''
          }`}
        >
          {(financeEnabled || academicsEnabled) && (
            <div
              className={`rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 space-y-1 text-xs ${
                visuallyCollapsed ? 'lg:hidden' : ''
              }`}
            >
              {financeEnabled && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-[var(--text-muted)]">Monthly Net</span>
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
                  <span className="text-[11px] text-[var(--text-muted)]">Study Streak</span>
                  <span className="font-mono text-[11px] font-medium tabular-nums text-[var(--text-primary)]">
                    {studyStreak} days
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
                className="hidden lg:flex w-full items-center justify-center py-1 rounded border border-[var(--border-default)] bg-[var(--bg-surface)] text-[10px] font-mono font-medium text-[var(--text-secondary)] hover:border-[var(--accent-primary)] transition-colors"
              >
                {currencyMeta.code}
              </button>
            </Tooltip>
          ) : null}

          <div
            className={`flex items-center gap-2 px-2 py-1 rounded border border-[var(--border-default)] bg-[var(--bg-surface)] ${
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
              className="w-full bg-transparent text-[11px] font-medium text-[var(--text-primary)] focus:outline-none cursor-pointer"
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
              {THEME_PRESETS.map((preset) => {
                const selected = preset.id === themeVariant;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onSelectThemeVariant(preset.id)}
                    aria-label={`Switch to ${preset.label} theme`}
                    title={preset.label}
                    className={`h-4 w-4 rounded flex items-center justify-center border transition-transform ${
                      selected
                        ? 'scale-110 border-[var(--accent-primary)]'
                        : 'border-[var(--border-default)] hover:scale-105'
                    }`}
                    style={{ backgroundColor: preset.swatches.canvas }}
                  >
                    <span
                      className="h-1.5 w-1.5 rounded-xs"
                      style={{ backgroundColor: preset.swatches.accent }}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-1">
            <motion.button
              type="button"
              whileTap={{ scale: 0.98 }}
              onClick={onAuthAction}
              disabled={isSyncing}
              title={userEmail ? `Synced: ${userEmail}` : 'Local Mode · Sync Cloud'}
              className={`flex-1 min-w-0 flex items-center gap-1.5 px-2 py-1 rounded text-[11px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors ${
                visuallyCollapsed ? 'lg:justify-center lg:px-1' : 'justify-between'
              }`}
            >
              <span className="flex items-center gap-1.5 min-w-0">
                {userEmail ? (
                  <Cloud className="h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]" />
                ) : (
                  <CloudOff className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                )}
                <span className={`truncate ${visuallyCollapsed ? 'lg:hidden' : ''}`}>
                  {isSyncing ? 'Syncing...' : userEmail ? userEmail : 'Local · Sync'}
                </span>
              </span>
            </motion.button>
            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={onOpenDataModal}
              aria-label="Workspace settings, modules, and backups"
              title="Settings, Modules & Backups"
              className={`p-1.5 rounded border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors shrink-0 ${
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
