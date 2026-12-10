import React, { useEffect, useRef, useState } from 'react';
import { Briefcase, Download, Eraser, GraduationCap, RotateCcw, Upload, Wallet, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { OptionalModuleId, WorkspaceData } from '../types/os';
import { isModuleEnabled, validateImportedWorkspace } from '../utils/osLogic';
import { EASE_SETTLE, SPRING_GENTLE } from '../utils/motionConfig';
import { CollapsiblePanel } from './MotionPrimitives';
import { ActionButton } from './DesignSystem';

interface WorkspaceDataModalProps {
  open: boolean;
  data: WorkspaceData;
  enabledModules: OptionalModuleId[];
  onToggleModule: (moduleId: OptionalModuleId) => void;
  onClose: () => void;
  onExportBackup: () => void;
  onImportWorkspace: (imported: WorkspaceData) => void;
  onStartBlank: () => void;
  onRestoreSample: () => void;
}

const MODULE_DESCRIPTIONS: {
  id: OptionalModuleId;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    id: 'academics',
    label: 'Academics',
    description: 'Course GPA projection, exams, and study streak',
    icon: GraduationCap,
  },
  {
    id: 'agency',
    label: 'Agency CRM',
    description: 'Client pipeline, retainers, and deliverables',
    icon: Briefcase,
  },
  {
    id: 'finance',
    label: 'Finance',
    description: 'Accounts, multi-currency ledger, and cashflow',
    icon: Wallet,
  },
];

export const WorkspaceDataModal: React.FC<WorkspaceDataModalProps> = ({
  open,
  data,
  enabledModules,
  onToggleModule,
  onClose,
  onExportBackup,
  onImportWorkspace,
  onStartBlank,
  onRestoreSample,
}) => {
  const [confirmMode, setConfirmMode] = useState<'none' | 'blank' | 'sample'>('none');
  const [importError, setImportError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const dialogRef = useRef<HTMLDivElement>(null);
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) {
      setConfirmMode('none');
      setImportError('');
      return;
    }
    previouslyFocusedRef.current = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    const handleKey = (event: KeyboardEvent) => {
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
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('keydown', handleKey);
      if (previouslyFocusedRef.current?.isConnected) previouslyFocusedRef.current.focus();
    };
  }, [open]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportError('');
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      const validated = validateImportedWorkspace(parsed);
      if (!validated) {
        setImportError('This file does not match a valid ORYN JSON backup.');
        return;
      }
      onImportWorkspace(validated);
      onClose();
    } catch {
      setImportError('Could not read file. Choose a valid JSON backup exported from ORYN.');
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--bg-backdrop)] backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-label="ORYN Settings, Modules & Backups"
        >
          <motion.div
            ref={dialogRef}
            initial={{ opacity: 0, scale: 0.98, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: 6 }}
            transition={SPRING_GENTLE}
            onClick={(e) => e.stopPropagation()}
            style={{ boxShadow: 'var(--shadow-popover)' }}
            className="w-full max-w-lg rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] overflow-hidden"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
              <div>
                <h2 className="font-display text-xs font-semibold tracking-tight text-[var(--text-primary)]">
                  Workspace Settings, Modules &amp; Backups
                </h2>
                <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                  Configure active modules, export portable JSON backups, or reset data
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close workspace settings dialog"
                className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-4 space-y-4 max-h-[82vh] overflow-y-auto">
              <div className="rounded border border-[var(--border-subtle)] bg-[var(--bg-sunken)] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-medium text-[var(--text-secondary)]">Current Workspace</span>
                <span className="font-mono text-[11px] tabular-nums text-[var(--text-primary)]">
                  {data.tasks.length} tasks · {data.habits.length} habits · {data.projects.length} goals · {data.vault.length} notes
                </span>
              </div>

              {/* Optional Modules */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="ui-section-label">Optional Modules</p>
                  <span className="text-[10px] text-[var(--text-muted)]">
                    Hidden modules keep all stored records safe
                  </span>
                </div>
                <div className="border border-[var(--border-subtle)] rounded divide-y divide-[var(--border-subtle)] bg-[var(--bg-surface)]">
                  {MODULE_DESCRIPTIONS.map((mod) => {
                    const enabled = isModuleEnabled(enabledModules, mod.id);
                    const Icon = mod.icon;
                    return (
                      <div
                        key={mod.id}
                        className="flex items-center justify-between gap-3 px-3 py-2"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Icon
                            className={`h-3.5 w-3.5 shrink-0 ${
                              enabled ? 'text-[var(--accent-primary)]' : 'text-[var(--text-muted)]'
                            }`}
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-[var(--text-primary)]">
                              {mod.label}
                            </p>
                            <p className="text-[11px] text-[var(--text-muted)] truncate">
                              {mod.description}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={enabled}
                          aria-label={`Toggle ${mod.label} module`}
                          onClick={() => onToggleModule(mod.id)}
                          className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded border transition-colors ${
                            enabled
                              ? 'bg-[var(--accent-primary)] border-[var(--accent-primary)]'
                              : 'bg-[var(--bg-sunken)] border-[var(--border-default)]'
                          }`}
                        >
                          <span
                            className={`inline-block h-3.5 w-3.5 rounded-xs bg-white transition-transform ${
                              enabled ? 'translate-x-4.5' : 'translate-x-0.5'
                            }`}
                          />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Portable JSON Backup */}
              <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2">
                <p className="ui-section-label">Portable JSON Backup</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <ActionButton variant="secondary" size="md" onClick={onExportBackup}>
                    <Download className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                    <span>Export Backup (.json)</span>
                  </ActionButton>
                  <ActionButton
                    variant="secondary"
                    size="md"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Upload className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                    <span>Import Backup (.json)</span>
                  </ActionButton>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json,application/json"
                    aria-label="Import ORYN JSON backup file"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </div>
                {importError && (
                  <p role="alert" className="text-xs text-[var(--semantic-danger)]">
                    {importError}
                  </p>
                )}
              </div>

              {/* Reset Options */}
              <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2.5">
                <p className="ui-section-label">Workspace Reset</p>

                {confirmMode === 'none' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <ActionButton
                      variant="secondary"
                      size="md"
                      onClick={() => setConfirmMode('blank')}
                    >
                      <Eraser className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                      <span>Start Blank Workspace</span>
                    </ActionButton>
                    <ActionButton
                      variant="secondary"
                      size="md"
                      onClick={() => setConfirmMode('sample')}
                    >
                      <RotateCcw className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                      <span>Restore Sample Data</span>
                    </ActionButton>
                  </div>
                )}

                <CollapsiblePanel open={confirmMode === 'blank'}>
                  <div className="rounded border border-[var(--semantic-danger)]/35 bg-[var(--semantic-danger-soft)] p-3 space-y-2.5">
                    <p className="text-xs text-[var(--text-primary)] leading-relaxed">
                      Clear all sample tasks, habits, courses, clients, and ledger entries to begin fresh? Your name, theme, currency, and module selection stay intact, and you can undo right after.
                    </p>
                    <div className="flex items-center gap-2">
                      <ActionButton
                        variant="danger"
                        onClick={() => {
                          onStartBlank();
                          onClose();
                        }}
                      >
                        Confirm Blank Slate
                      </ActionButton>
                      <ActionButton variant="ghost" onClick={() => setConfirmMode('none')}>
                        Cancel
                      </ActionButton>
                    </div>
                  </div>
                </CollapsiblePanel>

                <CollapsiblePanel open={confirmMode === 'sample'}>
                  <div className="rounded border border-[var(--border-default)] bg-[var(--bg-sunken)] p-3 space-y-2.5">
                    <p className="text-xs text-[var(--text-primary)] leading-relaxed">
                      Replace current entries with the 2027 sample workspace template? You can undo right after if needed.
                    </p>
                    <div className="flex items-center gap-2">
                      <ActionButton
                        variant="primary"
                        onClick={() => {
                          onRestoreSample();
                          onClose();
                        }}
                      >
                        Confirm Restore Sample
                      </ActionButton>
                      <ActionButton variant="ghost" onClick={() => setConfirmMode('none')}>
                        Cancel
                      </ActionButton>
                    </div>
                  </div>
                </CollapsiblePanel>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
