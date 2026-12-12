import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Briefcase,
  Calendar,
  CheckSquare,
  Compass,
  Database,
  Download,
  Dumbbell,
  FolderKanban,
  Globe2,
  GraduationCap,
  Inbox,
  LayoutDashboard,
  Palette,
  PanelLeft,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Sparkles,
  ToggleLeft,
  Users,
  Wallet,
} from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import { CurrencyCode, OptionalModuleId, WorkspaceData, WorkspaceView } from '../types/os';
import {
  isModuleEnabled,
  SUPPORTED_CURRENCIES,
} from '../utils/osLogic';
import {
  DOMAIN_ENTITY_TONE,
  EntityTone,
  getSidebarViewOrder,
  VIEW_ENTITY_TONE,
} from '../utils/workspaceUiHelpers';
import { THEME_PRESETS, ThemeVariant } from '../utils/themeTokens';
import { QuickCaptureTab } from './QuickCaptureModal';
import { SwipeToDismissSheet } from './MotionPrimitives';
import { IconTile, Keycap } from './DesignSystem';

const RECENT_COMMANDS_KEY = 'oryn_recent_commands_v1';

type CommandGroup = 'Recent' | 'Navigate' | 'Create' | 'Records' | 'Settings';
const GROUP_ORDER: CommandGroup[] = ['Recent', 'Navigate', 'Create', 'Records', 'Settings'];

interface CommandItem {
  id: string;
  group: Exclude<CommandGroup, 'Recent'>;
  label: string;
  hint?: string;
  shortcut?: string;
  keywords?: string;
  entity?: EntityTone;
  numericHint?: boolean;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  onRun: () => void;
}

function readRecentIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RECENT_COMMANDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string').slice(0, 4) : [];
  } catch {
    return [];
  }
}

function pushRecentId(id: string): string[] {
  const next = [id, ...readRecentIds().filter((item) => item !== id)].slice(0, 4);
  try {
    window.localStorage.setItem(RECENT_COMMANDS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}

interface CommandPaletteProps {
  open: boolean;
  data: WorkspaceData;
  themeVariant: ThemeVariant;
  currencyCode: CurrencyCode;
  enabledModules: OptionalModuleId[];
  favoriteViews?: WorkspaceView[];
  onClose: () => void;
  onNavigate: (view: WorkspaceView) => void;
  onOpenQuickCapture: (tab: QuickCaptureTab) => void;
  onOpenAssistant?: () => void;
  onChangeCurrency: (code: CurrencyCode) => void;
  onSelectThemeVariant: (variant: ThemeVariant) => void;
  onToggleModule: (moduleId: OptionalModuleId) => void;
  onToggleSidebarCollapse: () => void;
  onOpenDataModal: () => void;
  onExportBackup: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  data,
  themeVariant,
  currencyCode,
  enabledModules,
  favoriteViews = [],
  onClose,
  onNavigate,
  onOpenQuickCapture,
  onOpenAssistant,
  onChangeCurrency,
  onSelectThemeVariant,
  onToggleModule,
  onToggleSidebarCollapse,
  onOpenDataModal,
  onExportBackup,
}) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [recentIds, setRecentIds] = useState<string[]>(readRecentIds);
  const inputRef = useRef<HTMLInputElement>(null);

  const academicsEnabled = isModuleEnabled(enabledModules, 'academics');
  const agencyEnabled = isModuleEnabled(enabledModules, 'agency');
  const financeEnabled = isModuleEnabled(enabledModules, 'finance');

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setSelectedIndex(0);
    setRecentIds(readRecentIds());
    const timer = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(timer);
  }, [open]);

  const allItems = useMemo<CommandItem[]>(() => {
    const shortcutOrder = getSidebarViewOrder(enabledModules, favoriteViews);
    const keycapForView = (view: WorkspaceView): string | undefined => {
      const idx = shortcutOrder.indexOf(view);
      return idx >= 0 && idx < 9 ? String(idx + 1) : undefined;
    };

    const navRegistry: Record<Exclude<WorkspaceView, 'settings'>, CommandItem> = {
      command: { id: 'nav-command', group: 'Navigate', label: 'Overview', entity: VIEW_ENTITY_TONE.command, shortcut: keycapForView('command'), icon: LayoutDashboard, onRun: () => onNavigate('command') },
      inbox: { id: 'nav-inbox', group: 'Navigate', label: 'Inbox', entity: VIEW_ENTITY_TONE.inbox, hint: `${data.vault.filter((v) => v.kind === 'inbox').length}`, numericHint: true, shortcut: keycapForView('inbox'), icon: Inbox, onRun: () => onNavigate('inbox') },
      projects: { id: 'nav-projects', group: 'Navigate', label: 'Projects & Goals', entity: VIEW_ENTITY_TONE.projects, shortcut: keycapForView('projects'), icon: FolderKanban, onRun: () => onNavigate('projects') },
      habits: { id: 'nav-habits', group: 'Navigate', label: 'Habits', entity: VIEW_ENTITY_TONE.habits, shortcut: keycapForView('habits'), icon: CheckSquare, onRun: () => onNavigate('habits') },
      health: { id: 'nav-health', group: 'Navigate', label: 'Gym', entity: VIEW_ENTITY_TONE.health, shortcut: keycapForView('health'), icon: Dumbbell, onRun: () => onNavigate('health') },
      calendar: { id: 'nav-calendar', group: 'Navigate', label: 'Calendar', entity: VIEW_ENTITY_TONE.calendar, shortcut: keycapForView('calendar'), icon: Calendar, onRun: () => onNavigate('calendar') },
      contacts: { id: 'nav-contacts', group: 'Navigate', label: 'Personal CRM', entity: VIEW_ENTITY_TONE.contacts, shortcut: keycapForView('contacts'), icon: Users, onRun: () => onNavigate('contacts') },
      vault: { id: 'nav-vault', group: 'Navigate', label: 'Knowledge Vault', entity: VIEW_ENTITY_TONE.vault, shortcut: keycapForView('vault'), icon: BookOpen, onRun: () => onNavigate('vault') },
      student: { id: 'nav-student', group: 'Navigate', label: 'Academics', entity: VIEW_ENTITY_TONE.student, shortcut: keycapForView('student'), icon: GraduationCap, onRun: () => onNavigate('student') },
      agency: { id: 'nav-agency', group: 'Navigate', label: 'Agency CRM', entity: VIEW_ENTITY_TONE.agency, shortcut: keycapForView('agency'), icon: Briefcase, onRun: () => onNavigate('agency') },
      finance: { id: 'nav-finance', group: 'Navigate', label: 'Finance', entity: VIEW_ENTITY_TONE.finance, shortcut: keycapForView('finance'), icon: Wallet, onRun: () => onNavigate('finance') },
      reset: { id: 'nav-reset', group: 'Navigate', label: 'Review Studio', entity: VIEW_ENTITY_TONE.reset, shortcut: keycapForView('reset'), icon: RefreshCw, onRun: () => onNavigate('reset') },
    };

    const navItems: CommandItem[] = shortcutOrder
      .filter((v): v is Exclude<WorkspaceView, 'settings'> => v !== 'settings')
      .map((v) => navRegistry[v]);

    const createItems: CommandItem[] = [
      { id: 'new-task', group: 'Create', label: 'New task', entity: 'accent', shortcut: 'C', icon: Plus, onRun: () => onOpenQuickCapture('task') },
      { id: 'new-inbox', group: 'Create', label: 'New note or idea', entity: 'vault', icon: Plus, onRun: () => onOpenQuickCapture('inbox') },
      { id: 'new-habit', group: 'Create', label: 'New habit', entity: 'life', icon: Plus, onRun: () => onOpenQuickCapture('habit') },
      ...(agencyEnabled
        ? [{ id: 'new-client', group: 'Create' as const, label: 'New agency lead', entity: 'agency' as const, icon: Plus, onRun: () => onOpenQuickCapture('client') }]
        : []),
      ...(financeEnabled
        ? [{ id: 'new-finance', group: 'Create' as const, label: 'Log transaction', entity: 'finance' as const, hint: currencyCode, icon: Plus, onRun: () => onOpenQuickCapture('finance') }]
        : []),
      ...(onOpenAssistant
        ? [{ id: 'open-assistant', group: 'Create' as const, label: 'Ask workspace assistant', entity: 'accent' as const, shortcut: 'A', keywords: 'ai chat query', icon: Sparkles, onRun: onOpenAssistant }]
        : []),
    ];

    const recordItems: CommandItem[] = [
      ...data.tasks
        .filter((t) => (t.domain === 'student' ? academicsEnabled : t.domain === 'agency' ? agencyEnabled : true))
        .slice(0, 8)
        .map((t) => ({
          id: `rec-task-${t.id}`,
          group: 'Records' as const,
          label: t.title,
          entity: DOMAIN_ENTITY_TONE[t.domain],
          hint: t.dueDate,
          numericHint: true,
          icon: Compass,
          onRun: () =>
            onNavigate(
              t.domain === 'student' && academicsEnabled
                ? 'student'
                : t.domain === 'agency' && agencyEnabled
                  ? 'agency'
                  : 'command',
            ),
        })),
      ...data.projects.slice(0, 6).map((p) => ({
        id: `rec-proj-${p.id}`,
        group: 'Records' as const,
        label: p.title,
        entity: 'life' as const,
        hint: p.quarter,
        numericHint: true,
        icon: FolderKanban,
        onRun: () => onNavigate('projects'),
      })),
      ...(agencyEnabled
        ? data.clients.slice(0, 6).map((c) => ({
            id: `rec-client-${c.id}`,
            group: 'Records' as const,
            label: `${c.company} — ${c.name}`,
            entity: 'agency' as const,
            hint: c.stage,
            icon: Briefcase,
            onRun: () => onNavigate('agency'),
          }))
        : []),
      ...(academicsEnabled
        ? data.courses.slice(0, 6).map((course) => ({
            id: `rec-course-${course.id}`,
            group: 'Records' as const,
            label: `${course.code}: ${course.name}`,
            entity: 'student' as const,
            hint: course.letterGrade,
            icon: GraduationCap,
            onRun: () => onNavigate('student'),
          }))
        : []),
    ];

    const settingsItems: CommandItem[] = [
      { id: 'nav-settings', group: 'Settings', label: 'Open settings', shortcut: '⌘,', keywords: 'preferences appearance', icon: Settings, onRun: () => onNavigate('settings') },
      { id: 'toggle-sidebar', group: 'Settings', label: 'Toggle sidebar', shortcut: '⌘\\', icon: PanelLeft, onRun: onToggleSidebarCollapse },
      { id: 'open-data-modal', group: 'Settings', label: 'Modules & backups', keywords: 'export import reset clear data', icon: Database, onRun: onOpenDataModal },
      { id: 'export-backup-json', group: 'Settings', label: 'Export JSON backup', keywords: 'download snapshot', icon: Download, onRun: onExportBackup },
      ...THEME_PRESETS.map((preset) => ({
        id: `theme-${preset.id}`,
        group: 'Settings' as const,
        label: `Theme: ${preset.label}`,
        hint: preset.id === themeVariant ? 'Active' : preset.polarity,
        keywords: `theme appearance color ${preset.label} ${preset.polarity} dark light`,
        icon: Palette,
        onRun: () => onSelectThemeVariant(preset.id),
      })),
      {
        id: 'mod-academics',
        group: 'Settings',
        label: `${academicsEnabled ? 'Hide' : 'Enable'} Academics module`,
        keywords: 'module student gpa courses',
        icon: ToggleLeft,
        onRun: () => onToggleModule('academics'),
      },
      {
        id: 'mod-agency',
        group: 'Settings',
        label: `${agencyEnabled ? 'Hide' : 'Enable'} Agency CRM module`,
        keywords: 'module clients retainers pipeline',
        icon: ToggleLeft,
        onRun: () => onToggleModule('agency'),
      },
      {
        id: 'mod-finance',
        group: 'Settings',
        label: `${financeEnabled ? 'Hide' : 'Enable'} Finance module`,
        keywords: 'module ledger cashflow money',
        icon: ToggleLeft,
        onRun: () => onToggleModule('finance'),
      },
      ...SUPPORTED_CURRENCIES.map((cur) => ({
        id: `cur-${cur.code}`,
        group: 'Settings' as const,
        label: `Currency: ${cur.code} (${cur.symbol.trim()})`,
        hint: cur.name,
        keywords: `currency money ${cur.name} ${cur.code}`,
        icon: Globe2,
        onRun: () => onChangeCurrency(cur.code),
      })),
    ];

    return [...navItems, ...createItems, ...recordItems, ...settingsItems];
  }, [
    academicsEnabled,
    agencyEnabled,
    currencyCode,
    data.clients,
    data.courses,
    data.projects,
    data.tasks,
    data.vault,
    enabledModules,
    favoriteViews,
    financeEnabled,
    onChangeCurrency,
    onExportBackup,
    onNavigate,
    onOpenAssistant,
    onOpenDataModal,
    onOpenQuickCapture,
    onSelectThemeVariant,
    onToggleModule,
    onToggleSidebarCollapse,
    themeVariant,
  ]);

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase();
    const map = new Map<CommandGroup, CommandItem[]>();
    GROUP_ORDER.forEach((g) => map.set(g, []));

    if (!q) {
      const byId = new Map(allItems.map((i) => [i.id, i]));
      const recents = recentIds
        .map((id) => byId.get(id))
        .filter((item): item is CommandItem => Boolean(item));
      const recentSet = new Set(recents.map((r) => r.id));
      map.set('Recent', recents);
      for (const item of allItems) {
        if (recentSet.has(item.id)) continue;
        if (item.group === 'Records') continue;
        if (item.id.startsWith('cur-')) continue;
        const bucket = map.get(item.group)!;
        if (item.group === 'Settings' && bucket.length >= 6) continue;
        bucket.push(item);
      }
    } else {
      let total = 0;
      for (const item of allItems) {
        if (total >= 20) break;
        const hay = `${item.label} ${item.hint ?? ''} ${item.group} ${item.shortcut ?? ''} ${item.keywords ?? ''}`.toLowerCase();
        if (hay.includes(q)) {
          map.get(item.group)!.push(item);
          total += 1;
        }
      }
    }

    const sections: { group: CommandGroup; items: CommandItem[] }[] = [];
    for (const g of GROUP_ORDER) {
      const items = map.get(g) ?? [];
      if (items.length > 0) sections.push({ group: g, items });
    }
    return sections;
  }, [allItems, query, recentIds]);

  const flatItems = useMemo(() => grouped.flatMap((section) => section.items), [grouped]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  const runItem = (item: CommandItem | undefined) => {
    if (!item) return;
    setRecentIds(pushRecentId(item.id));
    onClose();
    item.onRun();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (flatItems.length === 0 ? 0 : (prev + 1) % flatItems.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) =>
        flatItems.length === 0 ? 0 : (prev - 1 + flatItems.length) % flatItems.length,
      );
    } else if (e.key === 'Enter') {
      e.preventDefault();
      runItem(flatItems[selectedIndex]);
    }
  };

  let runningIdx = -1;

  return (
    <AnimatePresence>
      {open && (
        <SwipeToDismissSheet
          variant="sheet"
          alignTop
          backdropClassName="bg-black/50"
          wrapperClassName="relative z-10 w-full max-w-[680px] flex justify-center pointer-events-none"
          className="p-1.5"
          onDismiss={onClose}
          ariaLabel="ORYN Command Palette"
        >
          <div onKeyDown={handleKeyDown} className="flex flex-col min-h-0">
            <div className="flex h-10 shrink-0 items-center gap-2.5 border-b border-[var(--border-subtle)] px-2.5">
              <Search className="h-4 w-4 shrink-0 text-[var(--text-muted)]" strokeWidth={1.5} />
              <input
                ref={inputRef}
                type="text"
                aria-label="Search commands, modules, currencies, themes, or records"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Type a command or search..."
                className="min-w-0 flex-1 bg-transparent text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
              />
              <Keycap className="hidden sm:inline-flex">Esc</Keycap>
            </div>

            <div role="listbox" aria-label="Commands" className="max-h-96 overflow-y-auto py-1">
              {flatItems.length === 0 ? (
                <p className="px-3 py-8 text-center text-[13px] text-[var(--text-muted)]">
                  No results for &ldquo;{query}&rdquo;.
                </p>
              ) : (
                grouped.map((section) => (
                  <div key={section.group} className="pb-1">
                    <p className="ui-section-label px-2.5 pt-2 pb-1">{section.group}</p>
                    {section.items.map((item) => {
                      runningIdx += 1;
                      const idx = runningIdx;
                      const Icon = item.icon;
                      const selected = idx === selectedIndex;
                      return (
                        <button
                          key={`${section.group}-${item.id}`}
                          type="button"
                          role="option"
                          aria-selected={selected}
                          onMouseEnter={() => setSelectedIndex(idx)}
                          onClick={() => runItem(item)}
                          className={`flex h-9 w-full items-center justify-between gap-3 rounded-md squircle-control px-2 text-left transition-colors cursor-pointer ${
                            selected
                              ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-2.5">
                            <IconTile
                              entity={item.entity ?? 'vault'}
                              size="sm"
                              muted={!selected}
                              icon={<Icon className="h-3.5 w-3.5" strokeWidth={1.6} />}
                            />
                            <span className="truncate text-[13px] font-medium">{item.label}</span>
                            {item.hint && (
                              <span
                                data-num={item.numericHint ? '' : undefined}
                                className={`hidden sm:inline truncate text-[12px] text-[var(--text-muted)] ${
                                  item.numericHint ? 'font-mono tabular-nums' : ''
                                }`}
                              >
                                {item.hint}
                              </span>
                            )}
                          </span>
                          {item.shortcut && <Keycap>{item.shortcut}</Keycap>}
                        </button>
                      );
                    })}
                  </div>
                ))
              )}
            </div>
          </div>
        </SwipeToDismissSheet>
      )}
    </AnimatePresence>
  );
};
