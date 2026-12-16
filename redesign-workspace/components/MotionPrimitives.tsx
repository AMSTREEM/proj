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
  CHECK_DRAW_TRANSITION,
  CLIP_REVEAL_INITIAL,
  CLIP_REVEAL_LINE_TRANSITION,
  CLIP_REVEAL_OPEN,
  CLIP_REVEAL_TRANSITION,
  DIAGRAM_REVEAL_TRANSITION,
  isReducedMotionActive,
  PATH_DRAW_TRANSITION,
  shouldDismissSwipe,
  SPRINGS,
  SWIPE_DISMISS_THRESHOLDS,
} from '../utils/motionConfig';
import { getSharedSheetStack } from '../utils/workspaceUiHelpers';

export interface SegmentedOption<T extends string> {
  id: T;
  label: string;
  count?: number;
}

interface SegmentedControlProps<T extends string> {
  options: ReadonlyArray<SegmentedOption<NoInfer<T>>>;
  value: T;
  onChange: (next: NoInfer<T>) => void;
  layoutId: string;
  ariaLabel?: string;
  className?: string;
  fullWidth?: boolean;
  /** Set when options actually control associated role="tabpanel" elements */
  controlsPanels?: boolean;
  panelIdPrefix?: string;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  layoutId,
  ariaLabel,
  className = '',
  fullWidth = false,
  controlsPanels = false,
  panelIdPrefix,
}: SegmentedControlProps<T>) {
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const isTablist = controlsPanels || Boolean(panelIdPrefix);
  const activeIdx = Math.max(0, options.findIndex((opt) => opt.id === value));

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const count = options.length;
    if (count === 0) return;
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = (activeIdx + 1) % count;
    else if (e.key === 'ArrowLeft') nextIdx = (activeIdx - 1 + count) % count;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = count - 1;
    if (nextIdx === null) return;
    e.preventDefault();
    const target = options[nextIdx];
    onChange(target.id);
    window.requestAnimationFrame(() => buttonRefs.current[nextIdx]?.focus());
  };

  return (
    <div
      role={isTablist ? 'tablist' : 'radiogroup'}
      aria-label={ariaLabel}
      onKeyDown={handleKeyDown}
      className={`inline-flex max-w-full flex-nowrap items-center gap-0.5 overflow-x-auto rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-sunken)] p-0.5 ${
        fullWidth ? 'w-full' : ''
      } ${className}`}
    >
      {options.map((opt, idx) => {
        const active = value === opt.id;
        return (
          <motion.button
            key={opt.id}
            ref={(el) => {
              buttonRefs.current[idx] = el;
            }}
            type="button"
            role={isTablist ? 'tab' : 'radio'}
            id={panelIdPrefix ? `${panelIdPrefix}-tab-${opt.id}` : undefined}
            aria-selected={isTablist ? active : undefined}
            aria-checked={!isTablist ? active : undefined}
            aria-controls={panelIdPrefix ? `${panelIdPrefix}-panel-${opt.id}` : undefined}
            tabIndex={idx === activeIdx ? 0 : -1}
            whileTap={{ scale: 0.985 }}
            transition={SPRINGS.press}
            onClick={() => onChange(opt.id)}
            className={`relative inline-flex h-7 shrink-0 items-center justify-center rounded-[4px] px-2.5 text-[12.5px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
              fullWidth ? 'flex-1' : ''
            } ${
              active
                ? 'text-[var(--text-primary)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                transition={SPRINGS.toggle}
                aria-hidden="true"
                className="absolute inset-0 rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-default)] shadow-[var(--shadow-sm)]"
              />
            )}
            <span className="relative z-10 inline-flex items-center gap-1.5">
              <span>{opt.label}</span>
              {opt.count !== undefined && (
                <span data-num="" className="font-mono text-[11px] text-[var(--text-muted)]">
                  {opt.count}
                </span>
              )}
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
}) => {
  return (
    <motion.button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={onToggle}
      whileTap={{ scale: 0.94 }}
      transition={SPRINGS.press}
      className="oryn-check-pop relative inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[4px] cursor-pointer"
    >
      <span
        className={`flex h-4 w-4 items-center justify-center rounded-[3px] border transition-colors ${
          checked
            ? 'bg-[var(--accent-primary)] border-[var(--accent-primary)] text-[var(--text-on-accent)]'
            : 'border-[var(--border-strong)] bg-transparent hover:border-[var(--text-muted)]'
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
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={CHECK_DRAW_TRANSITION}
            >
              <motion.path
                d="M2.4 6.2L4.9 8.6L9.6 3.5"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                exit={{ pathLength: 0 }}
                transition={CHECK_DRAW_TRANSITION}
              />
            </motion.svg>
          )}
        </AnimatePresence>
      </span>
    </motion.button>
  );
};

interface CollapsiblePanelProps {
  open: boolean;
  children: React.ReactNode;
  className?: string;
  id?: string;
}

export const CollapsiblePanel: React.FC<CollapsiblePanelProps> = ({
  open,
  children,
  className = '',
  id,
}) => {
  const innerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = innerRef.current;
    if (!el) return;
    if (open) {
      el.removeAttribute('inert');
    } else {
      el.setAttribute('inert', '');
    }
  }, [open]);

  return (
    <div
      id={id}
      data-open={open ? 'true' : 'false'}
      aria-hidden={!open}
      className={`oryn-collapsible ${className}`}
    >
      <div ref={innerRef} className="oryn-collapsible-inner">
        {children}
      </div>
    </div>
  );
};

interface MotionProgressBarProps {
  percent: number;
  accent?: 'accent' | 'crimson' | 'neutral' | 'success' | 'student' | 'agency' | 'warning';
  heightClass?: string;
  title?: string;
  ariaLabel?: string;
}

const PROGRESS_FILL_CLASS: Record<NonNullable<MotionProgressBarProps['accent']>, string> = {
  accent: 'bg-[var(--accent-primary)]',
  crimson: 'bg-[var(--accent-primary)]',
  success: 'bg-[var(--semantic-success)]',
  student: 'bg-[var(--domain-student)]',
  agency: 'bg-[var(--domain-agency)]',
  warning: 'bg-[var(--semantic-warning)]',
  neutral: 'bg-[var(--accent-primary)]',
};

export const MotionProgressBar: React.FC<MotionProgressBarProps> = ({
  percent,
  accent = 'accent',
  heightClass = 'h-[2px]',
  title,
  ariaLabel = 'Progress',
}) => {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const prefersReducedMotion = useReducedMotion();
  const reduced = Boolean(prefersReducedMotion) || isReducedMotionActive();
  const fillColor = PROGRESS_FILL_CLASS[accent];

  return (
    <div
      role="progressbar"
      aria-label={title ?? ariaLabel}
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
      title={title}
      className={`${heightClass} w-full rounded-full bg-[var(--border-subtle)] overflow-hidden`}
    >
      <motion.div
        initial={reduced ? false : { scaleX: 0 }}
        animate={{ scaleX: clamped / 100 }}
        transition={BAR_TRANSITION}
        style={{ transformOrigin: 'left center' }}
        className={`h-full w-full rounded-full ${fillColor}`}
      />
    </div>
  );
};

interface RollingNumberProps {
  value: number;
  suffix?: string;
  className?: string;
}

export const RollingNumber: React.FC<RollingNumberProps> = ({
  value,
  suffix = '',
  className = '',
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [display, setDisplay] = useState(0);
  const currentRef = useRef(0);
  const reduced = Boolean(prefersReducedMotion) || isReducedMotionActive();

  useEffect(() => {
    if (reduced) {
      currentRef.current = value;
      return;
    }
    const controls = animate(currentRef.current, value, {
      duration: 0.28,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (latest) => {
        const rounded = Math.round(latest);
        if (rounded !== currentRef.current) {
          currentRef.current = rounded;
          setDisplay(rounded);
        }
      },
      onComplete: () => {
        currentRef.current = value;
        setDisplay(value);
      },
    });
    return () => controls.stop();
  }, [reduced, value]);

  return (
    <span data-num="" className={`font-mono tabular-nums ${className}`}>
      {reduced ? value : display}
      {suffix}
    </span>
  );
};

const STAGE_REVEAL_SESSION_PREFIX = 'oryn_stage_revealed_v1:';

function hasRevealedStage(stageKey: string): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return window.sessionStorage.getItem(`${STAGE_REVEAL_SESSION_PREFIX}${stageKey}`) === '1';
  } catch {
    return false;
  }
}

function markStageRevealed(stageKey: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(`${STAGE_REVEAL_SESSION_PREFIX}${stageKey}`, '1');
  } catch {
    // Ignore restricted sessionStorage
  }
}

interface ClipPathStageRevealProps {
  children: React.ReactNode;
  className?: string;
  stageKey?: string;
  playOnce?: boolean;
}

/**
 * Initial Home reveal expanding vertically from a 1px horizontal center hairline,
 * played once per browser session and skipped under reduced motion.
 */
export const ClipPathStageReveal: React.FC<ClipPathStageRevealProps> = ({
  children,
  className = '',
  stageKey = 'command-center-home',
  playOnce = true,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [skipReveal] = useState<boolean>(
    () =>
      Boolean(prefersReducedMotion) ||
      isReducedMotionActive() ||
      (playOnce && hasRevealedStage(stageKey)),
  );
  const [settledState, setSettledState] = useState<boolean>(skipReveal);
  const settled = settledState || skipReveal || Boolean(prefersReducedMotion) || isReducedMotionActive();

  useEffect(() => {
    if (playOnce) {
      markStageRevealed(stageKey);
    }
    if (settled) {
      return;
    }
    const fallbackTimer = window.setTimeout(() => setSettledState(true), 560);
    return () => window.clearTimeout(fallbackTimer);
  }, [playOnce, settled, stageKey]);

  return (
    <motion.div
      data-stage-reveal={settled ? 'settled' : 'revealing'}
      initial={skipReveal ? false : { clipPath: CLIP_REVEAL_INITIAL }}
      animate={{ clipPath: settled ? 'none' : CLIP_REVEAL_OPEN }}
      transition={skipReveal ? { duration: 0 } : CLIP_REVEAL_TRANSITION}
      onAnimationComplete={() => setSettledState(true)}
      style={{ willChange: settled ? 'auto' : 'clip-path' }}
      className={`relative ${className}`}
    >
      {!settled && (
        <motion.div
          aria-hidden="true"
          initial={{ opacity: 0.9, scaleX: 0.16 }}
          animate={{ opacity: 0, scaleX: 1 }}
          transition={CLIP_REVEAL_LINE_TRANSITION}
          className="pointer-events-none absolute inset-x-0 top-1/2 z-30 h-px -translate-y-1/2 bg-[var(--border-strong)]"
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
  wrapperClassName?: string;
  alignTop?: boolean;
  className?: string;
  contentRef?: React.RefObject<HTMLDivElement | null>;
  enablePredictiveBack?: boolean;
  children: React.ReactNode | ((ctx: SwipeSheetRenderContext) => React.ReactNode);
}

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

let openSheetLockCount = 0;
let savedBodyOverflow = '';

export const SwipeToDismissSheet: React.FC<SwipeToDismissSheetProps> = ({
  onDismiss,
  variant = 'sheet',
  ariaLabel,
  ariaLabelledBy,
  backdropClassName = 'bg-black/50',
  wrapperClassName,
  alignTop = false,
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
  const internalRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const setPanelRef = useCallback(
    (node: HTMLDivElement | null) => {
      internalRef.current = node;
      if (contentRef) {
        contentRef.current = node;
      }
    },
    [contentRef],
  );

  const onDismissRef = useRef(onDismiss);
  useEffect(() => {
    onDismissRef.current = onDismiss;
  });

  const dragY = useMotionValue(0);
  const dragX = useMotionValue(0);
  const backProgress = useMotionValue(0);

  useEffect(() => {
    dragX.stop();
    dragY.stop();
    backProgress.stop();
    dragX.set(0);
    dragY.set(0);
    backProgress.set(0);
  }, [backProgress, dragX, dragY]);

  // Body scroll lock & focus restore
  useEffect(() => {
    if (typeof document === 'undefined') return;
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (openSheetLockCount === 0) {
      savedBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    openSheetLockCount += 1;

    return () => {
      openSheetLockCount = Math.max(0, openSheetLockCount - 1);
      if (openSheetLockCount === 0) {
        document.body.style.overflow = savedBodyOverflow;
      }
      if (previousFocusRef.current?.isConnected) {
        previousFocusRef.current.focus();
      }
    };
  }, []);

  // Built-in focus trap and Escape dismiss
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onDismissRef.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const root = internalRef.current;
      if (!root) return;
      const focusable = Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
        (el) => el.getClientRects().length > 0 && !el.closest('[aria-hidden="true"]'),
      );
      if (focusable.length === 0) {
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
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Shared browser history stack (single sentinel entry, safe across rapid A->B swaps)
  useEffect(() => {
    if (!enablePredictiveBack) return;
    const stack = getSharedSheetStack();
    if (!stack) return;
    return stack.register(sheetId, () => onDismissRef.current());
  }, [enablePredictiveBack, sheetId]);

  const edgeSwipeRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    lastX: number;
    lastTime: number;
    velocityX: number;
  } | null>(null);

  const backdropOpacity = useTransform(() => {
    const dragFade =
      variant === 'drawer'
        ? Math.min(1, Math.max(0, dragX.get()) / 280)
        : Math.min(1, Math.max(0, dragY.get()) / 240);
    const backFade = Math.min(1, Math.max(0, backProgress.get()));
    return Math.max(0.2, 1 - Math.max(dragFade, backFade) * 0.78);
  });

  const panelScale = useTransform(() => {
    const back = Math.min(1, Math.max(0, backProgress.get()));
    const dragPct =
      variant === 'drawer'
        ? Math.min(1, Math.max(0, dragX.get()) / 320)
        : Math.min(1, Math.max(0, dragY.get()) / 320);
    return 1 - back * 0.05 - dragPct * 0.02;
  });

  const predictiveShiftX = useTransform(backProgress, [0, 1], [0, 24]);
  const predictiveOpacity = useTransform(backProgress, [0, 1], [1, 0.75]);

  const startDrag = useCallback(
    (event: React.PointerEvent) => {
      if (reducedMotion) return;
      if (variant === 'sheet' && !isMobile) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest('button, a, input, select, textarea, [role="tab"], [role="radio"]')) {
        return;
      }
      dragX.stop();
      dragY.stop();
      dragControls.start(event);
    },
    [dragControls, dragX, dragY, isMobile, reducedMotion, variant],
  );

  const handleDragEnd = useCallback(
    (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
      if (variant === 'drawer') {
        if (shouldDismissSwipe(info.offset.x, info.velocity.x, 'drawer')) {
          onDismissRef.current();
          return;
        }
        animate(dragX, 0, { ...SPRINGS.sheet, velocity: info.velocity.x });
        return;
      }
      if (shouldDismissSwipe(info.offset.y, info.velocity.y, 'sheet')) {
        onDismissRef.current();
        return;
      }
      animate(dragY, 0, { ...SPRINGS.sheet, velocity: info.velocity.y });
    },
    [dragX, dragY, variant],
  );

  const handleRootPointerDown = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (!enablePredictiveBack || reducedMotion) return;
      if (event.clientX > SWIPE_DISMISS_THRESHOLDS.predictiveEdgePx) return;
      backProgress.stop();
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
    [backProgress, enablePredictiveBack, reducedMotion],
  );

  const handleRootPointerMove = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      const state = edgeSwipeRef.current;
      if (!state || !state.active || event.pointerId !== state.pointerId) return;
      const dx = event.clientX - state.startX;
      const dy = Math.abs(event.clientY - state.startY);
      if (dy > Math.max(24, dx * 1.15) && dx < 18) {
        edgeSwipeRef.current = null;
        animate(backProgress, 0, SPRINGS.sheet);
        return;
      }
      const now = performance.now();
      const dt = Math.max(1, now - state.lastTime);
      state.velocityX = ((event.clientX - state.lastX) / dt) * 1000;
      state.lastX = event.clientX;
      state.lastTime = now;
      backProgress.set(Math.min(1, Math.max(0, dx / 140)));
    },
    [backProgress],
  );

  const handleRootPointerEnd = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      const state = edgeSwipeRef.current;
      if (!state || !state.active || event.pointerId !== state.pointerId) return;
      const dx = event.clientX - state.startX;
      const vx = state.velocityX;
      edgeSwipeRef.current = null;
      if (shouldDismissSwipe(dx, vx, 'predictive')) {
        onDismissRef.current();
      } else {
        animate(backProgress, 0, { ...SPRINGS.sheet, velocity: vx / 140 });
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
        ? { opacity: 0, y: 24 }
        : { opacity: 0, scale: 0.985, y: -4 }
      : { opacity: 0, x: 28 };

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
        ? { opacity: 0, y: 20 }
        : { opacity: 0, scale: 0.985, y: -4 }
      : { opacity: 0, x: 24 };

  const sheetAlignCls = alignTop
    ? 'fixed inset-0 z-50 flex items-end sm:items-start justify-center p-0 sm:px-4 sm:pt-[14vh]'
    : 'fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4';

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={reducedMotion ? { duration: 0 } : { duration: 0.12 }}
      onPointerDown={handleRootPointerDown}
      onPointerMove={handleRootPointerMove}
      onPointerUp={handleRootPointerEnd}
      onPointerCancel={handleRootPointerEnd}
      className={isSheet ? sheetAlignCls : 'fixed inset-0 z-50 flex justify-end'}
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
          wrapperClassName ??
          (isSheet
            ? 'relative z-10 w-full max-w-lg flex justify-center pointer-events-none'
            : 'relative z-10 h-full w-full max-w-lg flex justify-end pointer-events-none')
        }
      >
        <motion.div
          ref={setPanelRef}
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
          transition={reducedMotion ? { duration: 0 } : SPRINGS.sheet}
          onClick={(e) => e.stopPropagation()}
          style={{
            y: isSheet ? dragY : undefined,
            x: !isSheet ? dragX : undefined,
          }}
          className={
            isSheet
              ? `pointer-events-auto w-full rounded-t-[8px] rounded-b-none sm:rounded-[8px] squircle-panel border border-[var(--border-default)] bg-[var(--bg-floating)] overflow-hidden flex flex-col max-h-[92dvh] sm:max-h-[84dvh] safe-area-bottom safe-area-x ${className}`
              : `pointer-events-auto flex h-full w-full flex-col rounded-none sm:rounded-l-[8px] border-l border-[var(--border-default)] bg-[var(--bg-floating)] safe-area-top safe-area-bottom safe-area-right ${className}`
          }
        >
          {isSheet && (
            <div
              onPointerDown={startDrag}
              className="sm:hidden flex items-center justify-center pt-2 pb-1 bg-[var(--bg-floating)] cursor-grab active:cursor-grabbing touch-none select-none shrink-0"
              aria-hidden="true"
            >
              <span className="h-1 w-9 rounded-full bg-[var(--border-strong)]" />
            </div>
          )}
          {renderedChildren}
        </motion.div>
      </motion.div>
    </motion.div>
  );
};

interface LivePulseDotProps {
  color?: string;
  size?: 'xs' | 'sm';
  label?: string;
  className?: string;
}

export const LivePulseDot: React.FC<LivePulseDotProps> = ({
  color = 'var(--accent-primary)',
  size = 'sm',
  label,
  className = '',
}) => {
  const prefersReducedMotion = useReducedMotion();
  const reduced = Boolean(prefersReducedMotion) || isReducedMotionActive();
  const boxCls = size === 'xs' ? 'h-2 w-2' : 'h-2.5 w-2.5';
  const dotCls = size === 'xs' ? 'h-1.5 w-1.5' : 'h-1.5 w-1.5';

  return (
    <span
      title={label}
      aria-hidden={label ? undefined : 'true'}
      aria-label={label}
      className={`relative inline-flex shrink-0 items-center justify-center ${boxCls} ${className}`}
    >
      {!reduced && (
        <span
          aria-hidden="true"
          style={{ backgroundColor: color }}
          className="oryn-pulse absolute inset-0 rounded-full opacity-60"
        />
      )}
      <span
        aria-hidden="true"
        style={{ backgroundColor: color }}
        className={`relative rounded-full ${dotCls}`}
      />
    </span>
  );
};

interface SingleRowDiagramHeaderProps {
  title: React.ReactNode;
  leftSlot?: React.ReactNode;
  rightSlot?: React.ReactNode;
  className?: string;
}

export const SingleRowDiagramHeader: React.FC<SingleRowDiagramHeaderProps> = ({
  title,
  leftSlot,
  rightSlot,
  className = '',
}) => {
  return (
    <div
      className={`flex h-9 min-h-[36px] items-center justify-between gap-x-3 overflow-hidden ${className}`}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <div className="flex min-w-0 items-center gap-2 text-[12px] font-medium tracking-[0.01em] text-[var(--text-secondary)]">
          {title}
        </div>
        {leftSlot}
      </div>
      {rightSlot && (
        <div className="flex shrink-0 items-center gap-2.5 text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
          {rightSlot}
        </div>
      )}
    </div>
  );
};

interface AnimatedSvgPathProps
  extends Omit<React.ComponentProps<typeof motion.path>, 'initial' | 'animate' | 'transition'> {
  revealKey?: string | number;
  delay?: number;
}

export const AnimatedSvgPath: React.FC<AnimatedSvgPathProps> = ({
  revealKey,
  delay = 0,
  ...pathProps
}) => {
  const prefersReducedMotion = useReducedMotion();
  const reduced = Boolean(prefersReducedMotion) || isReducedMotionActive();

  return (
    <motion.path
      pathLength={1}
      key={revealKey !== undefined ? String(revealKey) : undefined}
      initial={reduced ? false : { pathLength: 0, opacity: 0.45 }}
      animate={{ pathLength: 1, opacity: 1 }}
      transition={
        reduced
          ? { duration: 0 }
          : {
              pathLength: { ...PATH_DRAW_TRANSITION, duration: 0.28, ease: 'easeOut', delay },
              opacity: { duration: 0.28, ease: 'easeOut', delay },
            }
      }
      {...pathProps}
      className={`oryn-svg-draw ${pathProps.className ?? ""}`}
    />
  );
};

interface DiagramPanelRevealProps {
  revealKey?: string | number;
  children: React.ReactNode;
  className?: string;
}

export const DiagramPanelReveal: React.FC<DiagramPanelRevealProps> = ({
  revealKey,
  children,
  className = '',
}) => {
  const prefersReducedMotion = useReducedMotion();
  const reduced = Boolean(prefersReducedMotion) || isReducedMotionActive();

  return (
    <motion.div
      key={revealKey !== undefined ? String(revealKey) : undefined}
      initial={reduced ? false : { opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reduced ? { duration: 0 } : DIAGRAM_REVEAL_TRANSITION}
      className={className}
    >
      {children}
    </motion.div>
  );
};
