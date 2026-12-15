import React, { useEffect, useRef, useState } from 'react';
import { Briefcase, Download, Eraser, GraduationCap, RotateCcw, Upload, Wallet, X } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import { OptionalModuleId, WorkspaceData } from '../types/os';
import { isModuleEnabled, validateImportedWorkspace } from '../utils/osLogic';
import { EntityTone } from '../utils/workspaceUiHelpers';
import { CollapsiblePanel, SwipeToDismissSheet } from './MotionPrimitives';
import { ActionButton, IconTile, Toggle } from './DesignSystem';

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
  entity: EntityTone;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    id: 'academics',
    label: 'Academics',
    description: 'Course GPA projection, exams, and study streak',
    entity: 'student',
    icon: GraduationCap,
  },
  {
    id: 'agency',
    label: 'Agency CRM',
    description: 'Client pipeline, retainers, and deliverables',
    entity: 'agency',
    icon: Briefcase,
  },
  {
    id: 'finance',
    label: 'Finance',
    description: 'Accounts, multi-currency ledger, and cashflow',
    entity: 'finance',
    icon: Wallet,
  },
];

export const WorkspaceDataModal: React.FC<WorkspaceDataModalProps> = (props) => (
  <AnimatePresence>
    {props.open && <WorkspaceDataModalBody {...props} />}
  </AnimatePresence>
);

const WorkspaceDataModalBody: React.FC<WorkspaceDataModalProps> = ({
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
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    previouslyFocusedRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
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
      ).filter(
        (element) =>
          element.getClientRects().length > 0 && !element.closest('[aria-hidden="true"]'),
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
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('keydown', handleKey);
      if (previouslyFocusedRef.current?.isConnected) previouslyFocusedRef.current.focus();
    };
  }, []);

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
    <SwipeToDismissSheet
          variant="sheet"
          onDismiss={onClose}
          ariaLabel="ORYN Settings, Modules & Backups"
          contentRef={dialogRef}
        >
          {({ startDrag }) => (
            <>
              <div
                onPointerDown={startDrag}
                className="flex items-center justify-between px-4 py-3 border-b border-[var(--border-subtle)] bg-[var(--bg-floating)] touch-none sm:touch-auto select-none sm:select-auto shrink-0"
              >
                <div>
                  <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
                    Workspace Settings, Modules &amp; Backups
                  </h2>
                  <p className="text-[12px] text-[var(--text-muted)] mt-0.5">
                    Configure active modules, export portable JSON backups, or reset data
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close workspace settings dialog"
                  className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="p-4 space-y-5 overflow-y-auto flex-1 min-h-0">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border-subtle)] text-[12px]">
                  <span className="font-medium text-[var(--text-secondary)]">
                    Current workspace
                  </span>
                  <span className="text-[var(--text-muted)]">
                    <span className="font-mono tabular-nums text-[var(--text-primary)]">
                      {data.tasks.length}
                    </span>{' '}
                    tasks ·{' '}
                    <span className="font-mono tabular-nums text-[var(--text-primary)]">
                      {data.habits.length}
                    </span>{' '}
                    habits ·{' '}
                    <span className="font-mono tabular-nums text-[var(--text-primary)]">
                      {data.projects.length}
                    </span>{' '}
                    goals ·{' '}
                    <span className="font-mono tabular-nums text-[var(--text-primary)]">
                      {data.vault.length}
                    </span>{' '}
                    notes
                  </span>
                </div>

                {/* Optional Modules */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[12px] font-semibold text-[var(--text-primary)]">
                      Optional modules
                    </p>
                    <span className="text-[11px] text-[var(--text-muted)]">
                      Hidden modules keep all stored records safe
                    </span>
                  </div>
                  <div className="border-t border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)]">
                    {MODULE_DESCRIPTIONS.map((mod) => {
                      const enabled = isModuleEnabled(enabledModules, mod.id);
                      const Icon = mod.icon;
                      return (
                        <div
                          key={mod.id}
                          className="flex items-center justify-between gap-3 py-2.5"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <IconTile
                              entity={mod.entity}
                              icon={<Icon className="h-3.5 w-3.5" />}
                              size="sm"
                              muted={!enabled}
                            />
                            <div className="min-w-0">
                              <p className="text-[13px] font-medium text-[var(--text-primary)]">
                                {mod.label}
                              </p>
                              <p className="text-[12px] text-[var(--text-muted)] truncate">
                                {mod.description}
                              </p>
                            </div>
                          </div>
                          <Toggle
                            checked={enabled}
                            onChange={() => onToggleModule(mod.id)}
                            ariaLabel={`Toggle ${mod.label} module`}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Portable JSON Backup */}
                <div className="pt-4 border-t border-[var(--border-subtle)] space-y-2.5">
                  <p className="text-[12px] font-semibold text-[var(--text-primary)]">
                    Portable JSON backup
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <ActionButton variant="secondary" size="md" onClick={onExportBackup}>
                      <Download className="h-3.5 w-3.5 text-[var(--text-muted)]" />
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
                    <p role="alert" className="text-[12px] text-[var(--semantic-danger)]">
                      {importError}
                    </p>
                  )}
                </div>

                {/* Reset Options */}
                <div className="pt-4 border-t border-[var(--border-subtle)] space-y-2.5">
                  <p className="text-[12px] font-semibold text-[var(--text-primary)]">
                    Workspace reset
                  </p>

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
                    <div className="rounded-md border border-[var(--semantic-danger)]/35 bg-[var(--semantic-danger-soft)] p-3 space-y-2.5">
                      <p className="text-[12px] text-[var(--text-primary)] leading-relaxed">
                        Clear all sample tasks, habits, courses, clients, and ledger entries to
                        begin fresh? Your name, theme, currency, and module selection stay intact,
                        and you can undo right after.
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
                    <div className="rounded-md border border-[var(--border-default)] bg-[var(--bg-sunken)] p-3 space-y-2.5">
                      <p className="text-[12px] text-[var(--text-primary)] leading-relaxed">
                        Replace current entries with the sample workspace template? You can
                        undo right after if needed.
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
            </>
          )}
    </SwipeToDismissSheet>
  );
};
