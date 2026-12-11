import type { Transition } from 'motion/react';

export const EASE_SETTLE: [number, number, number, number] = [0.16, 1, 0.3, 1];
export const EASE_REVEAL: [number, number, number, number] = [0.19, 1, 0.22, 1];

/**
 * Critically / near-critically damped interruptible springs.
 * Tuned so rapid tab switches, hovers, and pointer retargets preserve momentum
 * without overshoot stalls or queued animation lag.
 */
export const SPRING_SNAPPY: Transition = {
  type: 'spring',
  stiffness: 580,
  damping: 44,
  mass: 0.8,
  restDelta: 0.001,
  restSpeed: 0.01,
};

export const SPRING_TAB: Transition = {
  type: 'spring',
  stiffness: 620,
  damping: 46,
  mass: 0.78,
  restDelta: 0.001,
  restSpeed: 0.01,
};

export const SPRING_TACTILE: Transition = {
  type: 'spring',
  stiffness: 460,
  damping: 38,
  mass: 0.82,
  restDelta: 0.001,
  restSpeed: 0.01,
};

export const SPRING_GENTLE: Transition = {
  type: 'spring',
  stiffness: 380,
  damping: 36,
  mass: 0.9,
  restDelta: 0.001,
  restSpeed: 0.01,
};

export const SPRING_SHEET: Transition = {
  type: 'spring',
  stiffness: 420,
  damping: 38,
  mass: 0.85,
  restDelta: 0.001,
  restSpeed: 0.01,
};

export const PAGE_TRANSITION: Transition = {
  duration: 0.14,
  ease: EASE_SETTLE,
};

export const DRAW_TRANSITION: Transition = {
  duration: 0.42,
  ease: EASE_SETTLE,
};

export const BAR_TRANSITION: Transition = {
  type: 'spring',
  stiffness: 320,
  damping: 34,
  mass: 0.9,
  restDelta: 0.001,
  restSpeed: 0.01,
};

export const CLIP_REVEAL_TRANSITION: Transition = {
  duration: 0.56,
  ease: EASE_REVEAL,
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

export function isReducedMotionActive(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return false;
  }
  const prefersReduced =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  return prefersReduced || document.documentElement.dataset.motion === 'reduced';
}
