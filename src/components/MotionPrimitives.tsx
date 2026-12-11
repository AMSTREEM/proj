import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  AnimatePresence,
  animate,
  motion,
  PanInfo,
  useDragControls,
  useMotionValue,
  useReducedMotion,
  useTransform,
} from 'motion/react';
import {
  BAR_TRANSITION,
  CLIP_REVEAL_TRANSITION,
  isReducedMotionActive,
  SPRING_SHEET,
  SPRING_SNAPPY,
  SPRING_TAB,
  SPRING_TACTILE,
  SWIPE_DISMISS_THRESHOLDS,
} from '../utils/motionConfig';

export interface SegmentedOption<T extends string> {
  id: T;
  label: string;
}

interface SegmentedControlProps<T extends string> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (next: T) => void;
  layoutId: string;
  ariaLabel?: string;
  className?: string;
  fullWidth?: boolean;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  layoutId,
  ariaLabel,
  className = '',
  fullWidth = false,
}: SegmentedControlProps<T>) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`inline-flex flex-wrap items-center gap-0.5 rounded-[10px] squircle-control border border-[var(--border-subtle)] bg-[var(--bg-sunken)] p-0.5 shadow-[var(--surface-recess)] ${
        fullWidth ? 'w-full' : ''
      } ${className}`}
    >
      {options.map((opt) => {
        const active = value === opt.id;
        return (
          <motion.button
            key={opt.id}
            type="button"
            role="tab"
            aria-selected={active}
            whileTap={{ scale: 0.985 }}
            transition={SPRING_TAB}
            onClick={() => onChange(opt.id)}
            className={`relative px-2.5 py-1 font-mono text-[11px] rounded-[8px] squircle-control transition-colors whitespace-nowrap shrink-0 ${
              fullWidth ? 'flex-1 text-center' : ''
            } ${
              active
                ? 'text-[var(--text-primary)] font-medium'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                transition={SPRING_TAB}
                aria-hidden="true"
                className="absolute inset-0 rounded-[8px] squircle-control bg-[var(--bg-surface)] border border-[var(--border-default)] shadow-[var(--shadow-surface)]"
              />
            )}
            <span className="relative z-10 inline-flex items-center justify-center">
              <span>{opt.label}</span>
            </span>
          </motion.button>
        );
      })}
    </div>
  );
}

interface TactileCheckboxProps {
  checked: boolean;
  onToggle: () => void;
  ariaLabel: string;
  size?: 'sm' | 'md';
}

export const TactileCheckbox: React.FC<TactileCheckboxProps> = ({
  checked,
  onToggle,
  ariaLabel,
  size = 'md',
}) => {
  const dim = size === 'sm' ? 'h-4 w-4' : 'h-[17px] w-[17px]';
  return (
    <motion.button
      type="button"
      onClick={onToggle}
      aria-label={ariaLabel}
      aria-pressed={checked}
      whileHover={{ scale: 1.04 }}
      whileTap={{ scale: 0.9 }}
      transition={SPRING_SNAPPY}
      className={`relative flex ${dim} shrink-0 items-center justify-center rounded-[6px] squircle-control border transition-colors ${
        checked
          ? 'bg-[var(--text-primary)] border-[var(--text-primary)] text-[var(--bg-surface)] shadow-[var(--surface-highlight)]'
          : 'border-[var(--border-default)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] shadow-[var(--surface-recess)]'
      }`}
    >
      <AnimatePresence initial={false}>
        {checked && (
          <motion.svg
            key="check"
            viewBox="0 0 12 12"
            className="h-2.5 w-2.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={{ opacity: 0, scale: 0.72 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.72 }}
            transition={SPRING_SNAPPY}
          >
            <motion.path
              d="M2.5 6.2L4.9 8.6L9.6 3.5"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={SPRING_SNAPPY}
            />
          </motion.svg>
        )}
      </AnimatePresence>
    </motion.button>
  );
};

interface CollapsiblePanelProps {
  open: boolean;
  children: React.ReactNode;
  className?: string;
}

export const CollapsiblePanel: React.FC<CollapsiblePanelProps> = ({
  open,
  children,
  className = '',
}) => {
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={{ opacity: 0, height: 0 }}
          transition={{
            height: SPRING_TACTILE,
            opacity: { duration: 0.14, ease: [0.16, 1, 0.3, 1] },
          }}
          className={`overflow-hidden ${className}`}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
};

interface MotionProgressBarProps {
  percent: number;
  accent?: 'crimson' | 'neutral' | 'success' | 'student' | 'agency' | 'warning';
  heightClass?: string;
  title?: string;
}

export const MotionProgressBar: React.FC<MotionProgressBarProps> = ({
  percent,
  accent = 'neutral',
  heightClass = 'h-1',
  title,
}) => {
  const clamped = Math.max(0, Math.min(100, percent));
  const fillColor =
    accent === 'success'
      ? 'bg-[var(--semantic-success)]'
      : accent === 'student'
        ? 'bg-[var(--domain-student)]'
        : accent === 'agency'
          ? 'bg-[var(--domain-agency)]'
          : accent === 'warning'
            ? 'bg-[var(--semantic-warning)]'
            : 'bg-[var(--text-primary)]';

  return (
    <div
      title={title}
      className={`${heightClass} w-full rounded-[4px] bg-[var(--bg-sunken)] overflow-hidden border border-[var(--border-subtle)]`}
    >
      <motion.div
        initial={{ scaleX: 0 }}
        animate={{ scaleX: clamped / 100 }}
        transition={BAR_TRANSITION}
        style={{ transformOrigin: 'left center' }}
        className={`h-full w-full rounded-[3px] ${fillColor}`}
      />
    </div>
  );
};

const revealedStageKeys = new Set<string>();

interface ClipPathStageRevealProps {
  children: React.ReactNode;
  className?: string;
  stageKey?: string;
  playOnce?: boolean;
}

/**
 * Initial Command Center / Home stage reveal:
 * Starts masked behind a thin 2px horizontal center hairline (`inset(49.9% 0% 49.9% 0%)`)
 * and smoothly expands vertically to reveal the full viewport (`inset(0% 0% 0% 0%)`),
 * then clears clip-path on completion so sticky headers and popovers remain unconstrained.
 */
export const ClipPathStageReveal: React.FC<ClipPathStageRevealProps> = ({
  children,
  className = '',
  stageKey = 'command-center-home',
  playOnce = true,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const skipReveal =
    Boolean(prefersReducedMotion) ||
    isReducedMotionActive() ||
    (playOnce && revealedStageKeys.has(stageKey));

  const [settled, setSettled] = useState<boolean>(skipReveal);

  useEffect(() => {
    if (playOnce) {
      revealedStageKeys.add(stageKey);
    }
    if (skipReveal) {
      setSettled(true);
    }
  }, [playOnce, skipReveal, stageKey]);

  return (
    <motion.div
      data-stage-reveal={settled ? 'settled' : 'revealing'}
      initial={skipReveal ? false : { clipPath: 'inset(49.9% 0% 49.9% 0%)' }}
      animate={{ clipPath: settled ? 'none' : 'inset(0% 0% 0% 0%)' }}
      transition={skipReveal ? { duration: 0 } : CLIP_REVEAL_TRANSITION}
      onAnimationComplete={() => setSettled(true)}
      style={{ willChange: settled ? 'auto' : 'clip-path' }}
      className={`relative ${className}`}
    >
      {!settled && (
        <motion.div
          aria-hidden="true"
          initial={{ opacity: 0.9, scaleX: 0.18 }}
          animate={{ opacity: 0, scaleX: 1 }}
          transition={CLIP_REVEAL_TRANSITION}
          className="pointer-events-none absolute inset-x-0 top-1/2 z-30 h-[2px] -translate-y-1/2 bg-[var(--border-strong)]"
        />
      )}
      {children}
    </motion.div>
  );
};

function useIsMobileViewport(breakpointPx = 640): boolean {
  const [isMobile, setIsMobile] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia(`(max-width: ${breakpointPx - 1}px)`).matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia(`(max-width: ${breakpointPx - 1}px)`);
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, [breakpointPx]);

  return isMobile;
}

export interface SwipeSheetRenderContext {
  startDrag: (event: React.PointerEvent) => void;
  isMobile: boolean;
}

interface SwipeToDismissSheetProps {
  onDismiss: () => void;
  variant?: 'sheet' | 'drawer';
  ariaLabel?: string;
  ariaLabelledBy?: string;
  backdropClassName?: string;
  className?: string;
  contentRef?: React.RefObject<HTMLDivElement | null>;
  enablePredictiveBack?: boolean;
  children: React.ReactNode | ((ctx: SwipeSheetRenderContext) => React.ReactNode);
}

/**
 * Reusable mobile modal/drawer container with interruptible damped spring physics,
 * drag-velocity dismiss thresholds, left-edge predictive-back gesture preview,
 * and browser popstate back integration.
 */
export const SwipeToDismissSheet: React.FC<SwipeToDismissSheetProps> = ({
  onDismiss,
  variant = 'sheet',
  ariaLabel,
  ariaLabelledBy,
  backdropClassName = 'bg-[var(--bg-backdrop)]',
  className = '',
  contentRef,
  enablePredictiveBack = true,
  children,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const reducedMotion = Boolean(prefersReducedMotion) || isReducedMotionActive();
  const isMobile = useIsMobileViewport(640);
  const dragControls = useDragControls();
  const sheetId = useId();

  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;
  const dismissedByPopstateRef = useRef(false);

  const dragY = useMotionValue(0);
  const dragX = useMotionValue(0);
  const backProgress = useMotionValue(0);

  const edgeSwipeRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    lastX: number;
    lastTime: number;
    velocityX: number;
  } | null>(null);

  // Coupled transforms driven by drag & predictive-back progress
  const backdropOpacity = useTransform(() => {
    const dragFade =
      variant === 'drawer'
        ? Math.min(1, Math.max(0, dragX.get()) / 280)
        : Math.min(1, Math.max(0, dragY.get()) / 240);
    const backFade = Math.min(1, Math.max(0, backProgress.get()));
    return Math.max(0.18, 1 - Math.max(dragFade, backFade) * 0.78);
  });

  const panelScale = useTransform(() => {
    const back = Math.min(1, Math.max(0, backProgress.get()));
    if (variant === 'drawer') {
      const dragPct = Math.min(1, Math.max(0, dragX.get()) / 320);
      return 1 - back * 0.065 - dragPct * 0.02;
    }
    const dragPct = Math.min(1, Math.max(0, dragY.get()) / 320);
    return 1 - back * 0.065 - dragPct * 0.03;
  });

  const predictiveShiftX = useTransform(backProgress, [0, 1], [0, 26]);
  const predictiveOpacity = useTransform(backProgress, [0, 1], [1, 0.72]);

  // Predictive Back via browser History API (popstate)
  useEffect(() => {
    if (!enablePredictiveBack || typeof window === 'undefined') return;
    dismissedByPopstateRef.current = false;
    const prevState = (window.history.state && typeof window.history.state === 'object'
      ? window.history.state
      : {}) as Record<string, unknown>;
    try {
      window.history.pushState({ ...prevState, __orynSheetId: sheetId }, '');
    } catch {
      return;
    }

    const handlePopState = () => {
      const currentState = window.history.state as Record<string, unknown> | null;
      if (currentState?.__orynSheetId !== sheetId) {
        dismissedByPopstateRef.current = true;
        onDismissRef.current();
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      const currentState = window.history.state as Record<string, unknown> | null;
      if (!dismissedByPopstateRef.current && currentState?.__orynSheetId === sheetId) {
        try {
          window.history.back();
        } catch {
          // Ignore environments blocking history mutations
        }
      }
    };
  }, [enablePredictiveBack, sheetId]);

  const startDrag = useCallback(
    (event: React.PointerEvent) => {
      if (reducedMotion) return;
      if (variant === 'sheet' && !isMobile) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest('button, a, input, select, textarea, [role="tab"]')) return;
      dragControls.start(event);
    },
    [dragControls, isMobile, reducedMotion, variant],
  );

  const handleDragEnd = useCallback(
    (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
      if (variant === 'drawer') {
        if (
          info.offset.x > SWIPE_DISMISS_THRESHOLDS.distanceX ||
          info.velocity.x > SWIPE_DISMISS_THRESHOLDS.velocityX
        ) {
          onDismissRef.current();
          return;
        }
        animate(dragX, 0, SPRING_SHEET);
        return;
      }

      if (
        info.offset.y > SWIPE_DISMISS_THRESHOLDS.distanceY ||
        info.velocity.y > SWIPE_DISMISS_THRESHOLDS.velocityY
      ) {
        onDismissRef.current();
        return;
      }
      animate(dragY, 0, SPRING_SHEET);
    },
    [dragX, dragY, variant],
  );

  // Left-edge predictive-back gesture recognizer
  const handleRootPointerDown = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (!enablePredictiveBack || reducedMotion) return;
      if (event.clientX > SWIPE_DISMISS_THRESHOLDS.predictiveEdgePx) return;
      edgeSwipeRef.current = {
        active: true,
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        lastX: event.clientX,
        lastTime: performance.now(),
        velocityX: 0,
      };
    },
    [enablePredictiveBack, reducedMotion],
  );

  const handleRootPointerMove = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    const state = edgeSwipeRef.current;
    if (!state || !state.active || event.pointerId !== state.pointerId) return;
    const dx = event.clientX - state.startX;
    const dy = Math.abs(event.clientY - state.startY);
    if (dy > Math.max(24, dx * 1.15) && dx < 18) {
      edgeSwipeRef.current = null;
      animate(backProgress, 0, SPRING_SHEET);
      return;
    }
    const now = performance.now();
    const dt = Math.max(1, now - state.lastTime);
    state.velocityX = ((event.clientX - state.lastX) / dt) * 1000;
    state.lastX = event.clientX;
    state.lastTime = now;
    backProgress.set(Math.min(1, Math.max(0, dx / 140)));
  }, [backProgress]);

  const handleRootPointerEnd = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      const state = edgeSwipeRef.current;
      if (!state || !state.active || event.pointerId !== state.pointerId) return;
      const dx = event.clientX - state.startX;
      const vx = state.velocityX;
      edgeSwipeRef.current = null;
      if (
        dx > SWIPE_DISMISS_THRESHOLDS.predictiveDistanceX ||
        vx > SWIPE_DISMISS_THRESHOLDS.predictiveVelocityX
      ) {
        onDismissRef.current();
      } else {
        animate(backProgress, 0, SPRING_SHEET);
      }
    },
    [backProgress],
  );

  const isSheet = variant === 'sheet';
  const dragAxis = reducedMotion ? false : isSheet ? (isMobile ? 'y' : false) : 'x';

  const renderedChildren =
    typeof children === 'function' ? children({ startDrag, isMobile }) : children;

  const initialMotion = reducedMotion
    ? { opacity: 0 }
    : isSheet
      ? isMobile
        ? { opacity: 0, y: 28 }
        : { opacity: 0, scale: 0.97, y: 10 }
      : { opacity: 0, x: 36 };

  const animateMotion = reducedMotion
    ? { opacity: 1 }
    : isSheet
      ? isMobile
        ? { opacity: 1, y: 0 }
        : { opacity: 1, scale: 1, y: 0 }
      : { opacity: 1, x: 0 };

  const exitMotion = reducedMotion
    ? { opacity: 0 }
    : isSheet
      ? isMobile
        ? { opacity: 0, y: 24 }
        : { opacity: 0, scale: 0.97, y: 8 }
      : { opacity: 0, x: 32 };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={reducedMotion ? { duration: 0 } : { duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
      onPointerDown={handleRootPointerDown}
      onPointerMove={handleRootPointerMove}
      onPointerUp={handleRootPointerEnd}
      onPointerCancel={handleRootPointerEnd}
      className={
        isSheet
          ? 'fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4'
          : 'fixed inset-0 z-[70] flex justify-end'
      }
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
    >
      <motion.div
        aria-hidden="true"
        onClick={() => onDismissRef.current()}
        style={{ opacity: backdropOpacity }}
        className={`absolute inset-0 ${backdropClassName}`}
      />

      <motion.div
        style={{
          scale: panelScale,
          opacity: predictiveOpacity,
          x: isSheet ? predictiveShiftX : 0,
        }}
        className={
          isSheet
            ? 'relative z-10 w-full max-w-lg flex justify-center pointer-events-none'
            : 'relative z-10 h-full w-full max-w-[520px] flex justify-end pointer-events-none'
        }
      >
        <motion.div
          ref={contentRef}
          drag={dragAxis}
          dragControls={dragControls}
          dragListener={false}
          dragConstraints={isSheet ? { top: 0 } : { left: 0 }}
          dragElastic={isSheet ? { top: 0.04, bottom: 0.36 } : { left: 0.04, right: 0.36 }}
          dragMomentum={false}
          onDragEnd={handleDragEnd}
          initial={initialMotion}
          animate={animateMotion}
          exit={exitMotion}
          transition={reducedMotion ? { duration: 0 } : SPRING_SHEET}
          onClick={(e) => e.stopPropagation()}
          style={{
            y: isSheet ? dragY : undefined,
            x: !isSheet ? dragX : undefined,
          }}
          className={
            isSheet
              ? `pointer-events-auto surface-floating w-full rounded-t-[16px] rounded-b-none sm:rounded-[14px] squircle-panel border border-[var(--border-default)] bg-[var(--bg-surface)] overflow-hidden flex flex-col max-h-[92dvh] sm:max-h-[88dvh] safe-area-bottom ${className}`
              : `pointer-events-auto surface-floating flex h-full w-full flex-col rounded-none sm:rounded-l-[14px] border-l border-[var(--border-default)] bg-[var(--bg-canvas)] safe-area-top safe-area-bottom ${className}`
          }
        >
          {isSheet && (
            <div
              onPointerDown={startDrag}
              className="sm:hidden flex items-center justify-center pt-2 pb-1 bg-[var(--bg-elevated)] cursor-grab active:cursor-grabbing touch-none select-none shrink-0"
              aria-hidden="true"
            >
              <span className="h-1 w-9 rounded-full bg-[var(--border-strong)]/70" />
            </div>
          )}
          {renderedChildren}
        </motion.div>
      </motion.div>
    </motion.div>
  );
};
