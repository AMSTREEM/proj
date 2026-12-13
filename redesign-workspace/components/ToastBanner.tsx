import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, RotateCcw, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { SPRING_SNAPPY } from '../utils/motionConfig';

export const DEFAULT_TOAST_DURATION_MS = 5000;

export type ToastTone = 'default' | 'undo' | 'error';

export interface ToastMessage {
  id: string;
  text: string;
  onUndo?: () => void;
  durationMs?: number;
  tone?: ToastTone;
}

interface ToastBannerProps {
  toast: ToastMessage | null;
  onDismiss: () => void;
  onPauseChange?: (paused: boolean) => void;
}

export const ToastBanner: React.FC<ToastBannerProps> = ({
  toast,
  onDismiss,
  onPauseChange,
}) => {
  const durationMs = toast?.durationMs ?? DEFAULT_TOAST_DURATION_MS;
  const [paused, setPaused] = useState(false);
  const [remainingMs, setRemainingMs] = useState(durationMs);
  const remainingRef = useRef(durationMs);
  const lastTickRef = useRef<number>(Date.now());
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;

  useEffect(() => {
    setPaused(false);
    remainingRef.current = durationMs;
    setRemainingMs(durationMs);
    lastTickRef.current = Date.now();
  }, [toast?.id, durationMs]);

  useEffect(() => {
    onPauseChange?.(paused);
  }, [paused, onPauseChange]);

  const hasToast = Boolean(toast);
  useEffect(() => {
    if (!hasToast || paused || durationMs <= 0) return;
    lastTickRef.current = Date.now();
    const interval = window.setInterval(() => {
      const now = Date.now();
      const elapsed = now - lastTickRef.current;
      lastTickRef.current = now;
      const next = Math.max(0, remainingRef.current - elapsed);
      remainingRef.current = next;
      setRemainingMs(next);
      if (next <= 0) {
        window.clearInterval(interval);
        onDismissRef.current();
      }
    }, 50);
    return () => window.clearInterval(interval);
  }, [hasToast, paused, durationMs]);

  const progressRatio = durationMs > 0 ? Math.max(0, Math.min(1, remainingMs / durationMs)) : 0;
  const remainingSeconds = Math.max(1, Math.ceil(remainingMs / 1000));
  const tone: ToastTone = toast?.tone ?? (toast?.onUndo ? 'undo' : 'default');
  const isError = tone === 'error';

  return (
    <div className="fixed bottom-16 left-3 sm:left-auto lg:bottom-4 right-3 sm:right-5 z-50 pointer-events-none flex justify-end">
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.98 }}
            transition={SPRING_SNAPPY}
            onMouseEnter={() => setPaused(true)}
            onMouseLeave={() => setPaused(false)}
            onFocus={() => setPaused(true)}
            onBlur={() => setPaused(false)}
            role={isError ? 'alert' : 'status'}
            aria-live={isError ? 'assertive' : 'polite'}
            data-toast-tone={tone}
            className={`surface-floating squircle-surface pointer-events-auto relative overflow-hidden flex items-center gap-2 rounded-xl border px-3 py-2 text-xs text-[var(--text-primary)] bg-[var(--bg-elevated)] ${
              isError ? 'border-[var(--accent)]/60' : 'border-[var(--border-strong)]'
            }`}
          >
            {isError && (
              <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" aria-hidden="true" />
            )}
            <span className="max-w-[260px] sm:max-w-[320px] truncate text-xs font-medium text-[var(--text-primary)]">
              {toast.text}
            </span>
            {toast.onUndo && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={() => {
                  toast.onUndo?.();
                  onDismiss();
                }}
                className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] px-2 py-1 font-mono text-[11px] font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] transition-colors whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Undo</span>
                <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                  {remainingSeconds}s
                </span>
              </motion.button>
            )}
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss notification"
              className="p-1 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors shrink-0"
            >
              <X className="h-3.5 w-3.5" />
            </button>
            {durationMs > 0 && (
              <span
                aria-hidden="true"
                className="absolute bottom-0 inset-x-0 h-[2px] bg-[var(--border-subtle)] origin-left"
              >
                <span
                  className={`block h-full w-full origin-left transition-[transform] duration-75 ease-linear ${
                    isError || tone === 'undo' ? 'bg-[var(--accent)]' : 'bg-[var(--text-primary)]'
                  }`}
                  style={{ transform: `scaleX(${progressRatio})` }}
                />
              </span>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
