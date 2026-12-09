import type { Transition } from 'motion/react';

export const EASE_SETTLE: [number, number, number, number] = [0.16, 1, 0.3, 1];

export const SPRING_SNAPPY: Transition = {
  type: 'spring',
  stiffness: 520,
  damping: 36,
  mass: 0.75,
};

export const SPRING_TACTILE: Transition = {
  type: 'spring',
  stiffness: 440,
  damping: 30,
  mass: 0.85,
};

export const SPRING_GENTLE: Transition = {
  type: 'spring',
  stiffness: 340,
  damping: 30,
  mass: 0.9,
};

export const PAGE_TRANSITION: Transition = {
  duration: 0.16,
  ease: EASE_SETTLE,
};

export const DRAW_TRANSITION: Transition = {
  duration: 0.45,
  ease: EASE_SETTLE,
};

export const BAR_TRANSITION: Transition = {
  duration: 0.35,
  ease: EASE_SETTLE,
};
