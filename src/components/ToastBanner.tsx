import React from 'react';
import { RotateCcw, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { SPRING_SNAPPY } from '../utils/motionConfig';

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
    <div className="fixed bottom-16 left-4 sm:left-auto lg:bottom-4 right-4 sm:right-5 z-50 pointer-events-none flex justify-end">
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.98 }}
            transition={SPRING_SNAPPY}
            role="status"
            aria-live="polite"
            style={{ boxShadow: 'var(--shadow-popover)' }}
            className="pointer-events-auto flex items-center gap-3 rounded-md border border-[var(--border-default)] border-l-2 border-l-[var(--accent-primary)] bg-[var(--bg-elevated)] px-3 py-2 text-xs text-[var(--text-primary)]"
          >
            <span className="max-w-[260px] truncate text-xs font-medium">{toast.text}</span>
            {toast.onUndo && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.95 }}
                onClick={() => {
                  toast.onUndo?.();
                  onDismiss();
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-primary)] hover:underline whitespace-nowrap"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Undo</span>
              </motion.button>
            )}
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss notification"
              className="p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
