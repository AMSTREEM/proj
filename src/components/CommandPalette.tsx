import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Briefcase,
  CheckSquare,
  Compass,
  Database,
  Download,
  FolderKanban,
  Globe2,
  GraduationCap,
  Inbox,
  LayoutDashboard,
  Moon,
  PanelLeft,
  Plus,
  RefreshCw,
  Search,
  Sun,
  Wallet,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { CurrencyCode, ThemeMode, WorkspaceData, WorkspaceView } from '../types/os';
import { SUPPORTED_CURRENCIES } from '../utils/osLogic';
import { QuickCaptureTab } from './QuickCaptureModal';

interface CommandItem {
  id: string;
  group: 'Navigate' | 'Quick Create' | 'Workspace' | 'Currency' | 'Records';
  label: string;
  hint?: string;
  keywords?: string;
  icon: React.ComponentType<{ className?: string }>;
  onRun: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  data: WorkspaceData;
  theme: ThemeMode;
  currencyCode: CurrencyCode;
  onClose: () => void;
  onNavigate: (view: WorkspaceView) => void;
  onOpenQuickCapture: (tab: QuickCaptureTab) => void;
  onChangeCurrency: (code: CurrencyCode) => void;
  onToggleTheme: () => void;
  onToggleSidebarCollapse: () => void;
  onOpenDataModal: () => void;
  onExportBackup: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  data,
  theme,
  currencyCode,
  onClose,
  onNavigate,
  onOpenQuickCapture,
  onChangeCurrency,
  onToggleTheme,
  onToggleSidebarCollapse,
  onOpenDataModal,
  onExportBackup,
}) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
      const timer = window.setTimeout(() => inputRef.current?.focus(), 20);
      return () => window.clearTimeout(timer);
    }
  }, [open]);

  const allItems = useMemo<CommandItem[]>(() => {
    const navItems: CommandItem[] = [
      {
        id: 'nav-command',
        group: 'Navigate',
        label: 'Overview',
        hint: 'Daily command & telemetry',
        icon: LayoutDashboard,
        onRun: () => onNavigate('command'),
      },
      {
        id: 'nav-inbox',
        group: 'Navigate',
        label: 'Inbox',
        hint: `${data.vault.filter((v) => v.kind === 'inbox').length} waiting`,
        icon: Inbox,
        onRun: () => onNavigate('inbox'),
      },
      {
        id: 'nav-projects',
        group: 'Navigate',
        label: 'Projects & Goals',
        hint: '2027 quarterly roadmap',
        icon: FolderKanban,
        onRun: () => onNavigate('projects'),
      },
      {
        id: 'nav-vault',
        group: 'Navigate',
        label: 'Knowledge Vault',
        hint: 'Notes, reading, journals',
        icon: BookOpen,
        onRun: () => onNavigate('vault'),
      },
      {
        id: 'nav-habits',
        group: 'Navigate',
        label: 'Habit Matrix',
        hint: 'Monthly discipline grid',
        icon: CheckSquare,
        onRun: () => onNavigate('habits'),
      },
      {
        id: 'nav-reset',
        group: 'Navigate',
        label: 'Review Studio',
        hint: 'Diagrams, heatmap & audit',
        icon: RefreshCw,
        onRun: () => onNavigate('reset'),
      },
      {
        id: 'nav-student',
        group: 'Navigate',
        label: 'Academics',
        hint: 'Courses, exams & GPA',
        icon: GraduationCap,
        onRun: () => onNavigate('student'),
      },
      {
        id: 'nav-agency',
        group: 'Navigate',
        label: 'Agency CRM',
        hint: 'Pipeline & client retainers',
        icon: Briefcase,
        onRun: () => onNavigate('agency'),
      },
      {
        id: 'nav-finance',
        group: 'Navigate',
        label: 'Finance',
        hint: 'Cashflow & ledger',
        icon: Wallet,
        onRun: () => onNavigate('finance'),
      },
    ];

    const createItems: CommandItem[] = [
      {
        id: 'new-task',
        group: 'Quick Create',
        label: 'New Task',
        hint: 'Personal, Academics, or Agency',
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
      {
        id: 'new-client',
        group: 'Quick Create',
        label: 'New Agency Prospect',
        hint: 'Add deal to CRM pipeline',
        icon: Plus,
        onRun: () => onOpenQuickCapture('client'),
      },
      {
        id: 'new-finance',
        group: 'Quick Create',
        label: 'Log Income or Expense',
        hint: `Record in ${currencyCode}`,
        icon: Plus,
        onRun: () => onOpenQuickCapture('finance'),
      },
    ];

    const workspaceItems: CommandItem[] = [
      {
        id: 'toggle-theme',
        group: 'Workspace',
        label: theme === 'dark' ? 'Switch to Light Appearance' : 'Switch to Dark Appearance',
        hint: 'Theme preference',
        icon: theme === 'dark' ? Sun : Moon,
        onRun: onToggleTheme,
      },
      {
        id: 'toggle-sidebar',
        group: 'Workspace',
        label: 'Toggle Compact Sidebar Rail',
        hint: 'Cmd+\\',
        icon: PanelLeft,
        onRun: onToggleSidebarCollapse,
      },
      {
        id: 'open-data-modal',
        group: 'Workspace',
        label: 'Workspace Data, Backups & Start Blank',
        hint: 'Export, import, or reset workspace',
        keywords: 'backup export import blank clear reset',
        icon: Database,
        onRun: onOpenDataModal,
      },
      {
        id: 'export-backup-json',
        group: 'Workspace',
        label: 'Export JSON Backup Now',
        hint: 'Download local snapshot',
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
      ...data.tasks.slice(0, 8).map((t) => ({
        id: `rec-task-${t.id}`,
        group: 'Records' as const,
        label: t.title,
        hint: `Task · ${t.dueDate}`,
        icon: Compass,
        onRun: () => onNavigate(t.domain === 'student' ? 'student' : t.domain === 'agency' ? 'agency' : 'command'),
      })),
      ...data.projects.slice(0, 6).map((p) => ({
        id: `rec-proj-${p.id}`,
        group: 'Records' as const,
        label: p.title,
        hint: `${p.quarter} Goal`,
        icon: FolderKanban,
        onRun: () => onNavigate('projects'),
      })),
      ...data.clients.slice(0, 6).map((c) => ({
        id: `rec-client-${c.id}`,
        group: 'Records' as const,
        label: `${c.company} — ${c.name}`,
        hint: `CRM · ${c.stage}`,
        icon: Briefcase,
        onRun: () => onNavigate('agency'),
      })),
      ...data.courses.slice(0, 6).map((course) => ({
        id: `rec-course-${course.id}`,
        group: 'Records' as const,
        label: `${course.code}: ${course.name}`,
        hint: `Grade ${course.letterGrade}`,
        icon: GraduationCap,
        onRun: () => onNavigate('student'),
      })),
    ];

    return [...navItems, ...createItems, ...workspaceItems, ...currencyItems, ...recordItems];
  }, [
    currencyCode,
    data.clients,
    data.courses,
    data.projects,
    data.tasks,
    data.vault,
    onChangeCurrency,
    onExportBackup,
    onNavigate,
    onOpenDataModal,
    onOpenQuickCapture,
    onToggleSidebarCollapse,
    onToggleTheme,
    theme,
  ]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return allItems.filter((item) => item.group !== 'Currency' && item.group !== 'Records').slice(0, 14);
    }
    return allItems
      .filter((item) => {
        const hay = `${item.label} ${item.hint ?? ''} ${item.group} ${item.keywords ?? ''}`.toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 14);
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
          transition={{ duration: 0.14 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 pt-[12vh] px-4"
          role="dialog"
          aria-modal="true"
          aria-label="Command Palette"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.98, y: -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: -6 }}
            transition={{ duration: 0.15, ease: 'easeOut' }}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={handleKeyDown}
            className="w-full max-w-xl rounded-[3px] border border-zinc-300 dark:border-[#1F1F23] bg-white dark:bg-[#050505] overflow-hidden"
          >
            <div className="flex items-center gap-3 px-4 py-3 border-b border-zinc-200 dark:border-[#141416] bg-white dark:bg-[#000000]">
              <Search className="h-3.5 w-3.5 text-[#EF4444] shrink-0" />
              <input
                ref={inputRef}
                type="text"
                aria-label="Search commands, views, currencies, or records"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Jump to module, create entry, switch currency (e.g. NGN), or search records..."
                className="flex-1 bg-transparent text-xs font-mono text-zinc-900 dark:text-[#FAFAFA] placeholder:text-zinc-400 dark:placeholder:text-[#52525B] focus:outline-none"
              />
              <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded-[2px] border border-zinc-200 dark:border-[#27272A] font-mono text-[10px] text-zinc-400 dark:text-[#71717A]">
                ESC
              </kbd>
            </div>

            <div className="max-h-[360px] overflow-y-auto divide-y divide-zinc-100 dark:divide-[#141416]">
              {filteredItems.length === 0 ? (
                <p className="px-4 py-8 text-center font-mono text-xs text-zinc-500 dark:text-[#71717A]">
                  NO MATCHING COMMANDS FOR &ldquo;{query.toUpperCase()}&rdquo;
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
                      className={`w-full flex items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors ${
                        selected
                          ? 'bg-zinc-100 dark:bg-[#09090B] text-zinc-950 dark:text-[#FAFAFA] border-l-2 border-l-[#EF4444]'
                          : 'text-zinc-700 dark:text-[#A1A1AA] border-l-2 border-l-transparent'
                      }`}
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        <Icon
                          className={`h-3.5 w-3.5 shrink-0 ${
                            selected ? 'text-[#EF4444]' : 'text-zinc-400 dark:text-[#52525B]'
                          }`}
                        />
                        <span className="min-w-0">
                          <span className="block text-xs font-medium truncate">{item.label}</span>
                          {item.hint && (
                            <span className="block font-mono text-[10px] text-zinc-500 dark:text-[#71717A] truncate">
                              {item.hint}
                            </span>
                          )}
                        </span>
                      </span>

                      <span className="flex items-center gap-2 shrink-0">
                        <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-400 dark:text-[#52525B]">
                          {item.group}
                        </span>
                        {selected && <ArrowRight className="h-3 w-3 text-[#EF4444]" />}
                      </span>
                    </button>
                  );
                })
              )}
            </div>

            <div className="px-4 py-2 border-t border-zinc-200 dark:border-[#141416] bg-zinc-50 dark:bg-[#000000] flex items-center justify-between font-mono text-[10px] text-zinc-500 dark:text-[#71717A]">
              <span>TYPE &ldquo;NGN&rdquo;, &ldquo;AGENCY&rdquo;, OR &ldquo;NEW&rdquo;</span>
              <span>↑↓ NAVIGATE · ↵ SELECT</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
