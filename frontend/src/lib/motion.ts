import type { Transition } from "motion/react";

/** Shared enterprise easing curve — crisp deceleration with zero bounce. */
export const EASE_OUT_EXPO: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const MOTION_TIMINGS = {
  micro: 0.14,
  hover: 0.18,
  card: 0.22,
  page: 0.2,
  modal: 0.24,
  stagger: 0.045,
} as const;

export const PAGE_TRANSITION: Transition = {
  duration: MOTION_TIMINGS.page,
  ease: EASE_OUT_EXPO,
};

export const CARD_TRANSITION: Transition = {
  duration: MOTION_TIMINGS.card,
  ease: EASE_OUT_EXPO,
};

export const SPRING_NAV: Transition = {
  type: "spring",
  stiffness: 420,
  damping: 36,
  mass: 0.8,
};

export const MODAL_TRANSITION: Transition = {
  duration: MOTION_TIMINGS.modal,
  ease: EASE_OUT_EXPO,
};
