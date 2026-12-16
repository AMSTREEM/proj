import type { Transition } from 'motion/react';

export const EASE_SETTLE: [number, number, number, number] = [0.16, 1, 0.3, 1];
export const EASE_REVEAL: [number, number, number, number] = [0.19, 1, 0.22, 1];

/**
 * Three canonical interruptible springs.
 * Retargeting mid-flight preserves velocity without overshoot or queued lag.
 */
export const SPRINGS = {
  press: {
    type: 'spring',
    stiffness: 700,
    damping: 40,
    mass: 0.7,
    restDelta: 0.001,
    restSpeed: 0.01,
  },
  toggle: {
    type: 'spring',
    stiffness: 520,
    damping: 30,
    mass: 0.8,
    restDelta: 0.001,
    restSpeed: 0.01,
  },
  sheet: {
    type: 'spring',
    stiffness: 420,
    damping: 38,
    mass: 0.85,
    restDelta: 0.001,
    restSpeed: 0.01,
  },
} as const satisfies Record<string, Transition>;

export const SPRING_SNAPPY: Transition = SPRINGS.press;
export const SPRING_TAB: Transition = SPRINGS.toggle;
export const SPRING_TACTILE: Transition = SPRINGS.toggle;
export const SPRING_GENTLE: Transition = SPRINGS.sheet;
export const SPRING_SHEET: Transition = SPRINGS.sheet;
export const BAR_TRANSITION: Transition = SPRINGS.toggle;

export const CHECK_DRAW_TRANSITION: Transition = {
  duration: 0.14,
  ease: EASE_SETTLE,
};

export const PAGE_TRANSITION: Transition = {
  duration: 0.22,
  ease: EASE_SETTLE,
};

export const DRAW_TRANSITION: Transition = {
  duration: 0.24,
  ease: EASE_SETTLE,
};

export const CLIP_REVEAL_INITIAL = 'inset(49.8% 0% 49.8% 0%)' as const;
export const CLIP_REVEAL_OPEN = 'inset(0% 0% 0% 0%)' as const;

export const CLIP_REVEAL_TRANSITION: Transition = {
  duration: 0.38,
  ease: EASE_REVEAL,
};

export const CLIP_REVEAL_LINE_TRANSITION: Transition = {
  duration: 0.32,
  ease: EASE_SETTLE,
};

export const EASE_DIAGRAM: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const DIAGRAM_REVEAL_TRANSITION: Transition = {
  duration: 0.26,
  ease: EASE_SETTLE,
};

export const PATH_DRAW_TRANSITION: Transition = {
  duration: 0.36,
  ease: EASE_DIAGRAM,
};

export const NODE_HOVER_TRANSITION: Transition = {
  duration: 0.18,
  ease: 'easeOut',
};

export const AMBIENT_PULSE_TRANSITION: Transition = {
  duration: 2.2,
  repeat: Infinity,
  ease: [0, 0, 0.2, 1],
};

export const SWIPE_DISMISS_THRESHOLDS = {
  distanceY: 92,
  velocityY: 420,
  distanceX: 88,
  velocityX: 400,
  predictiveEdgePx: 32,
  predictiveDistanceX: 72,
  predictiveVelocityX: 360,
} as const;

export function shouldDismissSwipe(
  offset: number,
  velocity: number,
  mode: 'sheet' | 'drawer' | 'predictive',
): boolean {
  if (mode === 'predictive') {
    return (
      offset > SWIPE_DISMISS_THRESHOLDS.predictiveDistanceX ||
      velocity > SWIPE_DISMISS_THRESHOLDS.predictiveVelocityX
    );
  }
  if (mode === 'drawer') {
    return (
      offset > SWIPE_DISMISS_THRESHOLDS.distanceX ||
      velocity > SWIPE_DISMISS_THRESHOLDS.velocityX
    );
  }
  return (
    offset > SWIPE_DISMISS_THRESHOLDS.distanceY ||
    velocity > SWIPE_DISMISS_THRESHOLDS.velocityY
  );
}

export function isReducedMotionActive(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return false;
  }
  const prefersReduced =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  return prefersReduced || document.documentElement.dataset.motion === 'reduced';
}
