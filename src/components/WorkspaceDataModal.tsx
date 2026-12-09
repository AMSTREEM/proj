import React, { useEffect, useRef, useState } from 'react';
import { Download, Eraser, RotateCcw, Upload, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { WorkspaceData } from '../types/os';
import { validateImportedWorkspace } from '../utils/osLogic';

interface WorkspaceDataModalProps {
  open: boolean;
  data: WorkspaceData;
  onClose: () => void;
  onExportBackup: () => void;
  onImportWorkspace: (imported: WorkspaceData) => void;
  onStartBlank: () => void;
  onRestoreSample: () => void;
}

export const WorkspaceDataModal: React.FC<WorkspaceDataModalProps> = ({
  open,
  data,
  onClose,
  onExportBackup,
  onImportWorkspace,
  onStartBlank,
  onRestoreSample,
}) => {
  const [confirmMode, setConfirmMode] = useState<'none' | 'blank' | 'sample'>('none');
  const [importError, setImportError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) {
      setConfirmMode('none');
      setImportError('');
      return;
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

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
        setImportError('This file does not match a valid ArcOS 2027 JSON backup.');
        return;
      }
      onImportWorkspace(validated);
      onClose();
    } catch {
      setImportError('Could not read file. Choose a valid JSON backup exported from ArcOS 2027.');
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Workspace Data & Backups"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.98, y: 6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: 6 }}
            transition={{ duration: 0.15, ease: 'easeOut' }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-[3px] border border-zinc-300 dark:border-[#1F1F23] bg-white dark:bg-[#000000] overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-zinc-200 dark:border-[#141416] bg-zinc-50 dark:bg-[#050505]">
              <div>
                <h2 className="text-xs font-semibold uppercase tracking-[0.06em] text-zinc-950 dark:text-[#FAFAFA]">
                  Workspace Data &amp; Backups
                </h2>
                <p className="font-mono text-[11px] text-zinc-500 dark:text-[#71717A]">
                  Export portable backups, restore JSON snapshots, or start blank
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close workspace data dialog"
                className="p-1 rounded-[2px] text-zinc-400 hover:text-zinc-900 dark:hover:text-[#FAFAFA]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-5">
              {/* Current Snapshot Counts */}
              <div className="rounded-[2px] border border-zinc-200 dark:border-[#1F1F23] bg-zinc-50 dark:bg-[#050505] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-500 dark:text-[#71717A]">
                  Current Workspace
                </span>
                <span className="font-mono text-[11px] tabular-nums text-zinc-800 dark:text-[#FAFAFA]">
                  {data.tasks.length} tasks · {data.habits.length} habits · {data.projects.length} goals · {data.vault.length} notes
                </span>
              </div>

              {/* Export / Import */}
              <div className="space-y-2.5">
                <p className="font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-600 dark:text-[#71717A]">
                  Portable JSON Backup
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={onExportBackup}
                    className="flex items-center justify-center gap-2 px-3.5 py-2 rounded-[2px] border border-zinc-200 dark:border-[#27272A] bg-white dark:bg-[#09090B] text-xs font-medium text-zinc-900 dark:text-[#FAFAFA] hover:border-[#EF4444] transition-colors"
                  >
                    <Download className="h-3.5 w-3.5 text-[#EF4444]" />
                    <span>Export Backup (.json)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex items-center justify-center gap-2 px-3.5 py-2 rounded-[2px] border border-zinc-200 dark:border-[#27272A] bg-white dark:bg-[#09090B] text-xs font-medium text-zinc-900 dark:text-[#FAFAFA] hover:border-[#EF4444] transition-colors"
                  >
                    <Upload className="h-3.5 w-3.5 text-zinc-500 dark:text-[#A1A1AA]" />
                    <span>Import Backup (.json)</span>
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json,application/json"
                    aria-label="Import ArcOS JSON backup file"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </div>
                {importError && (
                  <p role="alert" className="text-xs text-[#EF4444]">
                    {importError}
                  </p>
                )}
              </div>

              {/* Reset / Clean Slate */}
              <div className="pt-4 border-t border-zinc-200 dark:border-[#141416] space-y-3">
                <p className="font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-600 dark:text-[#71717A]">
                  Workspace Onboarding &amp; Reset
                </p>

                {confirmMode === 'none' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setConfirmMode('blank')}
                      className="flex items-center justify-center gap-2 px-3.5 py-2 rounded-[2px] border border-zinc-200 dark:border-[#27272A] bg-white dark:bg-[#09090B] text-xs font-medium text-zinc-800 dark:text-[#FAFAFA] hover:border-[#EF4444] transition-colors"
                    >
                      <Eraser className="h-3.5 w-3.5 text-zinc-500 dark:text-[#A1A1AA]" />
                      <span>Start Blank Workspace</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmMode('sample')}
                      className="flex items-center justify-center gap-2 px-3.5 py-2 rounded-[2px] border border-zinc-200 dark:border-[#27272A] bg-white dark:bg-[#09090B] text-xs font-medium text-zinc-800 dark:text-[#FAFAFA] hover:border-[#EF4444] transition-colors"
                    >
                      <RotateCcw className="h-3.5 w-3.5 text-zinc-500 dark:text-[#A1A1AA]" />
                      <span>Restore Sample Data</span>
                    </button>
                  </div>
                )}

                {confirmMode === 'blank' && (
                  <div className="rounded-[2px] border border-[#EF4444]/40 bg-[#EF4444]/5 p-3.5 space-y-2.5">
                    <p className="text-xs text-zinc-700 dark:text-[#A1A1AA] leading-relaxed">
                      Clear all sample tasks, habits, courses, clients, and ledger entries to begin fresh? Your name, theme, and currency stay intact, and you can undo right after.
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onStartBlank();
                          onClose();
                        }}
                        className="px-3 py-1.5 rounded-[2px] font-mono text-[10px] uppercase tracking-[0.06em] border border-[#EF4444] bg-[#09090B] text-[#FAFAFA]"
                      >
                        Confirm Blank Slate
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmMode('none')}
                        className="px-3 py-1.5 font-mono text-[10px] uppercase text-zinc-600 dark:text-[#71717A] hover:text-zinc-900 dark:hover:text-[#FAFAFA]"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {confirmMode === 'sample' && (
                  <div className="rounded-[2px] border border-zinc-300 dark:border-[#27272A] bg-zinc-50 dark:bg-[#050505] p-3.5 space-y-2.5">
                    <p className="text-xs text-zinc-700 dark:text-[#A1A1AA] leading-relaxed">
                      Replace current entries with the 2027 sample workspace template? You can undo right after if needed.
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onRestoreSample();
                          onClose();
                        }}
                        className="px-3 py-1.5 rounded-[2px] font-mono text-[10px] uppercase tracking-[0.06em] border border-[#EF4444] bg-[#09090B] text-[#FAFAFA]"
                      >
                        Confirm Restore Sample
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmMode('none')}
                        className="px-3 py-1.5 font-mono text-[10px] uppercase text-zinc-600 dark:text-[#71717A] hover:text-zinc-900 dark:hover:text-[#FAFAFA]"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
