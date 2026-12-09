import React from 'react';
import { RotateCcw, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

export interface ToastMessage {
  id: string;
  text: string;
  onUndo?: () => void;
}

interface ToastBannerProps {
  toast: ToastMessage | null;
  onDismiss: () => void;
}

export const ToastBanner: React.FC<ToastBannerProps> = ({ toast, onDismiss }) => {
  return (
    <div className="fixed bottom-20 left-4 sm:left-auto lg:bottom-5 right-4 sm:right-6 z-50 pointer-events-none flex justify-end">
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            role="status"
            aria-live="polite"
            className="pointer-events-auto flex items-center gap-3 rounded-[2px] border border-zinc-300 dark:border-[#27272A] border-l-2 border-l-[#EF4444] bg-white dark:bg-[#050505] px-3.5 py-2.5 text-xs text-zinc-800 dark:text-[#FAFAFA]"
          >
            <span className="max-w-[260px] truncate font-mono text-[11px]">{toast.text}</span>
            {toast.onUndo && (
              <button
                type="button"
                onClick={() => {
                  toast.onUndo?.();
                  onDismiss();
                }}
                className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.06em] font-medium text-[#EF4444] hover:underline whitespace-nowrap"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Undo</span>
              </button>
            )}
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss notification"
              className="p-0.5 text-zinc-400 hover:text-zinc-700 dark:hover:text-[#FAFAFA]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
