import React, { useState } from 'react';
import {
  BookOpen,
  Briefcase,
  Check,
  CheckSquare,
  Cloud,
  CloudOff,
  Compass,
  Database,
  FolderKanban,
  Globe2,
  GraduationCap,
  Inbox,
  LayoutDashboard,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  RefreshCw,
  Wallet,
  X,
} from 'lucide-react';
import { CurrencyCode, WorkspaceView } from '../types/os';
import { formatCurrency, getCurrencyMeta, SUPPORTED_CURRENCIES } from '../utils/osLogic';

interface SidebarProps {
  activeView: WorkspaceView;
  onSelectView: (view: WorkspaceView) => void;
  displayName: string;
  onUpdateDisplayName: (name: string) => void;
  currencyCode: CurrencyCode;
  onChangeCurrency: (code: CurrencyCode) => void;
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
  const currencyMeta = getCurrencyMeta(currencyCode);

  const sections: { title: string; items: NavItem[] }[] = [
    {
      title: 'WORKSPACE',
      items: [
        { id: 'command', label: 'Overview', icon: LayoutDashboard, count: todayPendingCount },
        { id: 'inbox', label: 'Inbox', icon: Inbox, count: inboxCount },
        { id: 'projects', label: 'Projects & Goals', icon: FolderKanban },
        { id: 'vault', label: 'Knowledge Vault', icon: BookOpen },
      ],
    },
    {
      title: 'DISCIPLINE',
      items: [
        { id: 'habits', label: 'Habit Matrix', icon: CheckSquare },
        { id: 'reset', label: 'Review Studio', icon: RefreshCw },
      ],
    },
    {
      title: 'OPERATIONS',
      items: [
        { id: 'student', label: 'Academics', icon: GraduationCap },
        { id: 'agency', label: 'Agency CRM', icon: Briefcase },
        { id: 'finance', label: 'Finance', icon: Wallet },
      ],
    },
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
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/70 backdrop-blur-[1px] lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}
      <aside
        aria-label="Workspace navigation rail"
        className={`fixed inset-y-0 left-0 z-50 w-[248px] flex flex-col border-r border-zinc-200 dark:border-[#141416] bg-zinc-50 dark:bg-[#050505] transition-all duration-150 lg:sticky lg:top-0 lg:h-screen ${
          collapsed ? 'lg:w-[60px]' : 'lg:w-[236px]'
        } lg:shrink-0 lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand + Owner Header + Collapse Toggle */}
        <div
          className={`h-12 flex items-center justify-between border-b border-zinc-200 dark:border-[#141416] shrink-0 ${
            collapsed ? 'lg:px-2 px-3.5' : 'px-3.5'
          }`}
        >
          <button
            type="button"
            onClick={() => handleSelect('command')}
            title="ArcOS 2027 · Overview"
            className={`flex items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#EF4444] rounded-[2px] min-w-0 ${
              collapsed ? 'lg:mx-auto' : ''
            }`}
          >
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[2px] border border-zinc-300 dark:border-[#27272A] bg-white dark:bg-[#09090B] text-zinc-950 dark:text-[#FAFAFA]">
              <Compass className="h-3.5 w-3.5 text-[#EF4444]" />
            </span>
            <div className={`min-w-0 ${collapsed ? 'lg:hidden' : ''}`}>
              <span className="block text-[13px] font-semibold tracking-[-0.025em] text-zinc-950 dark:text-[#FAFAFA] whitespace-nowrap">
                ArcOS 2027
              </span>
              <span className="block font-mono text-[10px] text-zinc-500 dark:text-[#71717A] truncate">
                {displayName}
              </span>
            </div>
          </button>

          <div className={`flex items-center gap-0.5 shrink-0 ${collapsed ? 'lg:hidden' : ''}`}>
            <button
              type="button"
              onClick={() => {
                setNameDraft(displayName);
                setEditingName((v) => !v);
              }}
              aria-label="Edit owner name"
              title="Personalize workspace name"
              className="p-1.5 rounded-[2px] text-zinc-400 hover:text-zinc-900 dark:text-[#71717A] dark:hover:text-[#FAFAFA] transition-colors"
            >
              <Pencil className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Collapse sidebar"
              title="Collapse sidebar (Cmd+\)"
              className="hidden lg:inline-flex p-1.5 rounded-[2px] text-zinc-400 hover:text-zinc-900 dark:text-[#71717A] dark:hover:text-[#FAFAFA] transition-colors"
            >
              <PanelLeftClose className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="p-1.5 rounded-[2px] text-zinc-500 hover:text-zinc-900 dark:text-[#71717A] dark:hover:text-[#FAFAFA] lg:hidden"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {collapsed && (
          <div className="hidden lg:flex justify-center py-2 border-b border-zinc-200 dark:border-[#141416]">
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Expand sidebar"
              title="Expand sidebar (Cmd+\)"
              className="p-1.5 rounded-[2px] text-zinc-400 hover:text-zinc-900 dark:text-[#71717A] dark:hover:text-[#FAFAFA] transition-colors"
            >
              <PanelLeftOpen className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {editingName && !collapsed && (
          <form
            onSubmit={handleSaveName}
            className="flex items-center gap-1.5 px-3 py-2 border-b border-zinc-200 dark:border-[#141416]"
          >
            <input
              type="text"
              aria-label="Your name or workspace label"
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              maxLength={60}
              placeholder="Owner name..."
              className="flex-1 min-w-0 rounded-[2px] border border-zinc-300 dark:border-[#27272A] bg-white dark:bg-[#09090B] px-2 py-1 text-xs text-zinc-900 dark:text-[#FAFAFA] focus:outline-none focus:border-[#EF4444]"
            />
            <button
              type="submit"
              aria-label="Save owner name"
              className="p-1 rounded-[2px] border border-[#EF4444] bg-[#09090B] text-[#FAFAFA]"
            >
              <Check className="h-3.5 w-3.5" />
            </button>
          </form>
        )}

        {/* Navigation Links */}
        <nav
          aria-label="Workspace Navigation"
          className={`flex-1 overflow-y-auto py-4 space-y-5 ${collapsed ? 'lg:px-1.5 px-0' : ''}`}
        >
          {sections.map((section) => (
            <div key={section.title} className="space-y-0.5">
              <p
                className={`px-3.5 pb-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-zinc-400 dark:text-[#52525B] ${
                  collapsed ? 'lg:hidden' : ''
                }`}
              >
                {section.title}
              </p>
              {section.items.map((item) => {
                const Icon = item.icon;
                const isActive = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelect(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                    title={collapsed ? item.label : undefined}
                    className={`relative w-full flex items-center gap-2.5 px-3.5 py-2 text-[12.5px] font-medium transition-colors whitespace-nowrap ${
                      collapsed ? 'lg:justify-center lg:px-2 justify-between' : 'justify-between'
                    } ${
                      isActive
                        ? 'bg-white dark:bg-[#000000] text-zinc-950 dark:text-[#FAFAFA] border-y border-zinc-200 dark:border-[#141416]'
                        : 'text-zinc-600 hover:text-zinc-950 hover:bg-zinc-100/70 dark:text-[#71717A] dark:hover:text-[#FAFAFA] dark:hover:bg-[#09090B]'
                    }`}
                  >
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="absolute left-0 top-0 bottom-0 w-[2px] bg-[#EF4444] shadow-[0_0_8px_rgba(239,68,68,0.45)]"
                      />
                    )}
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon
                        className={`h-3.5 w-3.5 shrink-0 transition-colors ${
                          isActive ? 'text-[#EF4444]' : 'text-zinc-400 dark:text-[#52525B]'
                        }`}
                      />
                      <span className={`truncate ${collapsed ? 'lg:hidden' : ''}`}>{item.label}</span>
                    </span>
                    {item.count !== undefined && item.count > 0 && (
                      <span
                        className={`font-mono text-[10px] tabular-nums ${
                          isActive
                            ? 'text-zinc-900 dark:text-[#FAFAFA]'
                            : 'text-zinc-400 dark:text-[#52525B]'
                        } ${collapsed ? 'lg:hidden' : ''}`}
                      >
                        {item.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Footer Telemetry, Currency & Sync */}
        <div
          className={`p-3 border-t border-zinc-200 dark:border-[#141416] space-y-2.5 ${
            collapsed ? 'lg:px-1.5' : ''
          }`}
        >
          <div className={`px-1 py-0.5 space-y-1.5 text-[11px] ${collapsed ? 'lg:hidden' : ''}`}>
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-500 dark:text-[#71717A]">
                Monthly Net
              </span>
              <span
                className={`font-mono font-medium tabular-nums ${
                  monthlyBalance >= 0
                    ? 'text-zinc-900 dark:text-[#FAFAFA]'
                    : 'text-[#EF4444]'
                }`}
              >
                {formatCurrency(monthlyBalance, currencyCode, { signed: true })}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-500 dark:text-[#71717A]">
                Continuity
              </span>
              <span className="font-mono font-medium tabular-nums text-zinc-900 dark:text-[#FAFAFA]">
                {studyStreak}D
              </span>
            </div>
          </div>

          {collapsed ? (
            <button
              type="button"
              onClick={() => handleSelect('finance')}
              title={`Currency: ${currencyMeta.code} (${currencyMeta.symbol.trim()})`}
              className="hidden lg:flex w-full items-center justify-center py-1.5 rounded-[2px] border border-zinc-200 dark:border-[#1F1F23] text-[10px] font-mono font-medium text-zinc-700 dark:text-[#A1A1AA] hover:border-[#EF4444]"
            >
              {currencyMeta.code}
            </button>
          ) : null}

          <div
            className={`flex items-center gap-2 px-2 py-1.5 rounded-[3px] border border-zinc-200 dark:border-[#1F1F23] bg-white dark:bg-[#09090B] ${
              collapsed ? 'lg:hidden' : ''
            }`}
          >
            <Globe2 className="h-3 w-3 shrink-0 text-zinc-400 dark:text-[#71717A]" />
            <label htmlFor="sidebar-currency-select" className="sr-only">
              Workspace currency
            </label>
            <select
              id="sidebar-currency-select"
              aria-label="Workspace currency"
              value={currencyCode}
              onChange={(e) => onChangeCurrency(e.target.value as CurrencyCode)}
              className="w-full bg-transparent font-mono text-[11px] text-zinc-800 dark:text-[#FAFAFA] focus:outline-none cursor-pointer"
            >
              {SUPPORTED_CURRENCIES.map((c) => (
                <option key={c.code} value={c.code} className="bg-white dark:bg-[#09090B]">
                  {c.code} ({c.symbol.trim()}) · {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onAuthAction}
              disabled={isSyncing}
              title={userEmail ? `Synced: ${userEmail}` : 'Local Mode · Sync Cloud'}
              className={`flex-1 min-w-0 flex items-center gap-2 px-2 py-1.5 rounded-[3px] text-[11px] font-mono border border-zinc-200 dark:border-[#1F1F23] bg-white dark:bg-[#09090B] text-zinc-700 dark:text-[#A1A1AA] hover:text-zinc-950 dark:hover:text-[#FAFAFA] hover:border-zinc-300 dark:hover:border-[#27272A] transition-colors ${
                collapsed ? 'lg:justify-center lg:px-1.5' : 'justify-between'
              }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                {userEmail ? (
                  <Cloud className="h-3 w-3 shrink-0 text-[#FAFAFA]" />
                ) : (
                  <CloudOff className="h-3 w-3 shrink-0 text-zinc-400 dark:text-[#52525B]" />
                )}
                <span className={`truncate ${collapsed ? 'lg:hidden' : ''}`}>
                  {isSyncing ? 'Syncing...' : userEmail ? userEmail : 'Local · Sync'}
                </span>
              </span>
            </button>
            <button
              type="button"
              onClick={onOpenDataModal}
              aria-label="Workspace data and backups"
              title="Backups & Reset Workspace"
              className={`p-1.5 rounded-[3px] border border-zinc-200 dark:border-[#1F1F23] bg-white dark:bg-[#09090B] text-zinc-500 dark:text-[#71717A] hover:text-zinc-900 dark:hover:text-[#FAFAFA] hover:border-zinc-300 dark:hover:border-[#27272A] transition-colors shrink-0 ${
                collapsed ? 'lg:hidden' : ''
              }`}
            >
              <Database className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
};
