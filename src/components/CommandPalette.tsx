import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Briefcase,
  Calendar,
  CheckSquare,
  Compass,
  Database,
  Download,
  FolderKanban,
  Globe2,
  GraduationCap,
  HeartPulse,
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
import { AnimatePresence, motion } from 'motion/react';
import { CurrencyCode, OptionalModuleId, WorkspaceData, WorkspaceView } from '../types/os';
import {
  getShortcutNavigationOrder,
  isModuleEnabled,
  SUPPORTED_CURRENCIES,
} from '../utils/osLogic';
import { EASE_SETTLE, SPRING_GENTLE, SPRING_TAB } from '../utils/motionConfig';
import { THEME_PRESETS, ThemeVariant } from '../utils/themeTokens';
import { QuickCaptureTab } from './QuickCaptureModal';
import { Keycap } from './DesignSystem';

interface CommandItem {
  id: string;
  group: 'Navigate' | 'Quick Create' | 'Themes' | 'Modules' | 'Workspace' | 'Currency' | 'Records';
  label: string;
  hint?: string;
  shortcut?: string;
  keywords?: string;
  icon: React.ComponentType<{ className?: string }>;
  onRun: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  data: WorkspaceData;
  themeVariant: ThemeVariant;
  currencyCode: CurrencyCode;
  enabledModules: OptionalModuleId[];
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
  const inputRef = useRef<HTMLInputElement>(null);

  const academicsEnabled = isModuleEnabled(enabledModules, 'academics');
  const agencyEnabled = isModuleEnabled(enabledModules, 'agency');
  const financeEnabled = isModuleEnabled(enabledModules, 'finance');

  const dialogRef = useRef<HTMLDivElement>(null);
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    previouslyFocusedRef.current = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    setQuery('');
    setSelectedIndex(0);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 20);
    const handleDialogKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const focusable = Array.from(
        dialogRef.current?.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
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
    window.addEventListener('keydown', handleDialogKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', handleDialogKeyDown);
      if (previouslyFocusedRef.current?.isConnected) previouslyFocusedRef.current.focus();
    };
  }, [open]);

  const allItems = useMemo<CommandItem[]>(() => {
    const shortcutOrder = getShortcutNavigationOrder(enabledModules);
    const keycapForView = (view: WorkspaceView): string | undefined => {
      const idx = shortcutOrder.indexOf(view);
      return idx >= 0 && idx < 9 ? String(idx + 1) : undefined;
    };

    const navItems: CommandItem[] = [
      {
        id: 'nav-command',
        group: 'Navigate',
        label: 'Overview',
        hint: 'Daily execution & momentum',
        shortcut: keycapForView('command'),
        icon: LayoutDashboard,
        onRun: () => onNavigate('command'),
      },
      {
        id: 'nav-habits',
        group: 'Navigate',
        label: 'Habit Matrix',
        hint: 'Daily discipline & streaks',
        shortcut: keycapForView('habits'),
        icon: CheckSquare,
        onRun: () => onNavigate('habits'),
      },
      {
        id: 'nav-health',
        group: 'Navigate',
        label: 'Gym & Recovery',
        hint: 'Training split & session log',
        shortcut: keycapForView('health'),
        icon: HeartPulse,
        onRun: () => onNavigate('health'),
      },
      {
        id: 'nav-calendar',
        group: 'Navigate',
        label: 'Calendar',
        hint: 'Deadlines, bills & blocks',
        shortcut: keycapForView('calendar'),
        icon: Calendar,
        onRun: () => onNavigate('calendar'),
      },
      {
        id: 'nav-inbox',
        group: 'Navigate',
        label: 'Inbox',
        hint: `${data.vault.filter((v) => v.kind === 'inbox').length} waiting`,
        shortcut: keycapForView('inbox'),
        icon: Inbox,
        onRun: () => onNavigate('inbox'),
      },
      {
        id: 'nav-projects',
        group: 'Navigate',
        label: 'Projects & Goals',
        hint: 'Quarterly planning & milestones',
        shortcut: keycapForView('projects'),
        icon: FolderKanban,
        onRun: () => onNavigate('projects'),
      },
      {
        id: 'nav-vault',
        group: 'Navigate',
        label: 'Knowledge Vault',
        hint: 'Notes, reading, journals',
        shortcut: keycapForView('vault'),
        icon: BookOpen,
        onRun: () => onNavigate('vault'),
      },
      {
        id: 'nav-contacts',
        group: 'Navigate',
        label: 'Personal CRM',
        hint: 'Contacts, context & follow-ups',
        shortcut: keycapForView('contacts'),
        icon: Users,
        onRun: () => onNavigate('contacts'),
      },
      {
        id: 'nav-reset',
        group: 'Navigate',
        label: 'Review Studio',
        hint: 'Audit, heatmap & telemetry',
        shortcut: keycapForView('reset'),
        icon: RefreshCw,
        onRun: () => onNavigate('reset'),
      },
      {
        id: 'nav-settings',
        group: 'Navigate',
        label: 'Settings',
        hint: 'Appearance, modules & preferences',
        shortcut: '⌘,',
        icon: Settings,
        onRun: () => onNavigate('settings'),
      },
      ...(academicsEnabled
        ? [
            {
              id: 'nav-student',
              group: 'Navigate' as const,
              label: 'Academics',
              hint: 'Courses, exams & GPA',
              shortcut: keycapForView('student'),
              icon: GraduationCap,
              onRun: () => onNavigate('student'),
            },
          ]
        : []),
      ...(agencyEnabled
        ? [
            {
              id: 'nav-agency',
              group: 'Navigate' as const,
              label: 'Agency CRM',
              hint: 'Pipeline & client retainers',
              shortcut: keycapForView('agency'),
              icon: Briefcase,
              onRun: () => onNavigate('agency'),
            },
          ]
        : []),
      ...(financeEnabled
        ? [
            {
              id: 'nav-finance',
              group: 'Navigate' as const,
              label: 'Finance',
              hint: 'Cashflow & ledger',
              shortcut: keycapForView('finance'),
              icon: Wallet,
              onRun: () => onNavigate('finance'),
            },
          ]
        : []),
    ];

    const createItems: CommandItem[] = [
      {
        id: 'new-task',
        group: 'Quick Create',
        label: 'New Task',
        hint: 'Add to Today Queue or Week',
        shortcut: 'C',
        icon: Plus,
        onRun: () => onOpenQuickCapture('task'),
      },
      {
        id: 'new-inbox',
        group: 'Quick Create',
        label: 'Capture Note or Idea',
        hint: 'Send to Inbox or Knowledge Vault',
        icon: Plus,
        onRun: () => onOpenQuickCapture('inbox'),
      },
      {
        id: 'new-habit',
        group: 'Quick Create',
        label: 'New Habit',
        hint: 'Add to monthly matrix',
        icon: Plus,
        onRun: () => onOpenQuickCapture('habit'),
      },
      ...(agencyEnabled
        ? [
            {
              id: 'new-client',
              group: 'Quick Create' as const,
              label: 'New Agency Prospect',
              hint: 'Add deal to CRM pipeline',
              icon: Plus,
              onRun: () => onOpenQuickCapture('client'),
            },
          ]
        : []),
      ...(financeEnabled
        ? [
            {
              id: 'new-finance',
              group: 'Quick Create' as const,
              label: 'Log Income or Expense',
              hint: `Record in ${currencyCode}`,
              icon: Plus,
              onRun: () => onOpenQuickCapture('finance'),
            },
          ]
        : []),
    ];

    const themeItems: CommandItem[] = THEME_PRESETS.map((preset) => ({
      id: `theme-${preset.id}`,
      group: 'Themes',
      label: `Theme: ${preset.label}`,
      hint: preset.id === themeVariant ? 'Active theme' : `${preset.polarity} mode · ${preset.description}`,
      keywords: `theme appearance ${preset.label} ${preset.polarity} dark light`,
      icon: Palette,
      onRun: () => onSelectThemeVariant(preset.id),
    }));

    const moduleItems: CommandItem[] = [
      {
        id: 'mod-academics',
        group: 'Modules',
        label: `${academicsEnabled ? 'Hide' : 'Enable'} Academics Module`,
        hint: academicsEnabled ? 'Currently visible in ORYN' : 'Currently hidden (records preserved)',
        keywords: 'module toggle student academics gpa',
        icon: ToggleLeft,
        onRun: () => onToggleModule('academics'),
      },
      {
        id: 'mod-agency',
        group: 'Modules',
        label: `${agencyEnabled ? 'Hide' : 'Enable'} Agency CRM Module`,
        hint: agencyEnabled ? 'Currently visible in ORYN' : 'Currently hidden (records preserved)',
        keywords: 'module toggle agency crm clients',
        icon: ToggleLeft,
        onRun: () => onToggleModule('agency'),
      },
      {
        id: 'mod-finance',
        group: 'Modules',
        label: `${financeEnabled ? 'Hide' : 'Enable'} Finance Module`,
        hint: financeEnabled ? 'Currently visible in ORYN' : 'Currently hidden (records preserved)',
        keywords: 'module toggle finance ledger money',
        icon: ToggleLeft,
        onRun: () => onToggleModule('finance'),
      },
    ];

    const workspaceItems: CommandItem[] = [
      ...(onOpenAssistant
        ? [
            {
              id: 'open-assistant',
              group: 'Workspace' as const,
              label: 'Open Workspace Assistant',
              hint: 'Query records or trigger actions',
              shortcut: 'A',
              keywords: 'ai assistant chat query audit',
              icon: Sparkles,
              onRun: onOpenAssistant,
            },
          ]
        : []),
      {
        id: 'toggle-sidebar',
        group: 'Workspace',
        label: 'Toggle Compact Sidebar Rail',
        shortcut: '⌘\\',
        icon: PanelLeft,
        onRun: onToggleSidebarCollapse,
      },
      {
        id: 'open-data-modal',
        group: 'Workspace',
        label: 'Workspace Settings, Modules & Backups',
        hint: 'Toggle modules, export, import, or reset',
        keywords: 'backup export import blank clear reset modules settings',
        icon: Database,
        onRun: onOpenDataModal,
      },
      {
        id: 'export-backup-json',
        group: 'Workspace',
        label: 'Export JSON Backup Now',
        hint: 'Download local ORYN snapshot',
        keywords: 'download backup json export',
        icon: Download,
        onRun: onExportBackup,
      },
    ];

    const currencyItems: CommandItem[] = SUPPORTED_CURRENCIES.map((cur) => ({
      id: `cur-${cur.code}`,
      group: 'Currency',
      label: `Use ${cur.code} (${cur.symbol.trim()})`,
      hint: cur.name,
      keywords: `currency money ${cur.name} ${cur.code}`,
      icon: Globe2,
      onRun: () => onChangeCurrency(cur.code),
    }));

    const recordItems: CommandItem[] = [
      ...data.tasks
        .filter((t) => (t.domain === 'student' ? academicsEnabled : t.domain === 'agency' ? agencyEnabled : true))
        .slice(0, 8)
        .map((t) => ({
          id: `rec-task-${t.id}`,
          group: 'Records' as const,
          label: t.title,
          hint: `Task · ${t.dueDate}`,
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
        hint: `${p.quarter} Goal`,
        icon: FolderKanban,
        onRun: () => onNavigate('projects'),
      })),
      ...(agencyEnabled
        ? data.clients.slice(0, 6).map((c) => ({
            id: `rec-client-${c.id}`,
            group: 'Records' as const,
            label: `${c.company} — ${c.name}`,
            hint: `CRM · ${c.stage}`,
            icon: Briefcase,
            onRun: () => onNavigate('agency'),
          }))
        : []),
      ...(academicsEnabled
        ? data.courses.slice(0, 6).map((course) => ({
            id: `rec-course-${course.id}`,
            group: 'Records' as const,
            label: `${course.code}: ${course.name}`,
            hint: `Grade ${course.letterGrade}`,
            icon: GraduationCap,
            onRun: () => onNavigate('student'),
          }))
        : []),
    ];

    return [
      ...navItems,
      ...createItems,
      ...themeItems,
      ...moduleItems,
      ...workspaceItems,
      ...currencyItems,
      ...recordItems,
    ];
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

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return allItems.filter((item) => item.group !== 'Currency' && item.group !== 'Records').slice(0, 18);
    }
    return allItems
      .filter((item) => {
        const hay = `${item.label} ${item.hint ?? ''} ${item.group} ${item.shortcut ?? ''} ${item.keywords ?? ''}`.toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 16);
  }, [allItems, query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  const runItem = (item: CommandItem | undefined) => {
    if (!item) return;
    onClose();
    item.onRun();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (filteredItems.length === 0 ? 0 : (prev + 1) % filteredItems.length));
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) =>
        filteredItems.length === 0 ? 0 : (prev - 1 + filteredItems.length) % filteredItems.length,
      );
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      runItem(filteredItems[selectedIndex]);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14, ease: EASE_SETTLE }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-start justify-center bg-[var(--bg-backdrop)] pt-[12vh] px-4"
          role="dialog"
          aria-modal="true"
          aria-label="ORYN Command Palette"
        >
          <motion.div
            ref={dialogRef}
            initial={{ opacity: 0, scale: 0.98, y: -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: -4 }}
            transition={SPRING_GENTLE}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={handleKeyDown}
            className="surface-floating w-full max-w-xl rounded-[14px] squircle-panel border border-[var(--border-default)] bg-[var(--bg-surface)] overflow-hidden"
          >
            <div className="flex items-center gap-3 px-4 py-3 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
              <Search className="h-4 w-4 text-[var(--text-primary)] shrink-0" />
              <input
                ref={inputRef}
                type="text"
                aria-label="Search commands, modules, currencies, themes, or records"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Jump to route, run action, switch theme, or search..."
                className="flex-1 bg-transparent text-xs sm:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
              />
              <Keycap className="hidden sm:inline-flex">ESC</Keycap>
            </div>

            <div className="max-h-[380px] overflow-y-auto p-1.5 space-y-0.5">
              {filteredItems.length === 0 ? (
                <p className="px-4 py-8 text-center text-xs text-[var(--text-muted)]">
                  No matching commands for &ldquo;{query}&rdquo;.
                </p>
              ) : (
                filteredItems.map((item, idx) => {
                  const Icon = item.icon;
                  const selected = idx === selectedIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onMouseEnter={() => setSelectedIndex(idx)}
                      onClick={() => runItem(item)}
                      className={`relative w-full flex items-center justify-between gap-3 px-3 py-2 rounded-[8px] text-left transition-colors ${
                        selected ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {selected && (
                        <motion.span
                          layoutId="cmd-selected-row"
                          transition={SPRING_TAB}
                          aria-hidden="true"
                          className="absolute inset-0 rounded-[8px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] shadow-[var(--surface-highlight)]"
                        />
                      )}
                      <span className="relative z-10 flex items-center gap-2.5 min-w-0">
                        <Icon
                          className={`h-3.5 w-3.5 shrink-0 ${
                            selected ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
                          }`}
                        />
                        <span className="min-w-0">
                          <span className="block text-xs font-medium truncate">{item.label}</span>
                          {item.hint && (
                            <span className="block text-[11px] text-[var(--text-muted)] truncate">
                              {item.hint}
                            </span>
                          )}
                        </span>
                      </span>

                      <span className="relative z-10 flex items-center gap-1.5 shrink-0">
                        <span className="font-mono text-[10px] text-[var(--text-muted)]">
                          {item.group}
                        </span>
                        {item.shortcut && <Keycap>{item.shortcut}</Keycap>}
                        {selected && <ArrowRight className="h-3.5 w-3.5 text-[var(--text-primary)]" />}
                      </span>
                    </button>
                  );
                })
              )}
            </div>

            <div className="px-4 py-2 border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
              <span className="truncate">Press 1–9 for views · C to capture</span>
              <span className="inline-flex items-center gap-1.5 font-mono text-[10px] shrink-0">
                <Keycap>↑↓</Keycap>
                <span>Navigate</span>
                <Keycap>↵</Keycap>
                <span>Run</span>
              </span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
