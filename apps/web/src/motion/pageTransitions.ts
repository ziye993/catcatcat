import type { Transition, TargetAndTransition, Variants } from 'motion/react';
import { figmaSpringEase } from './figmaEntrance';

/** Shared easing from page transition design spec. */
export const easeEnter = [0.0, 0.0, 0.2, 1.0] as const;
export const easeExit = [0.4, 0.0, 1.0, 1.0] as const;
export const easeStandard = [0.4, 0.0, 0.2, 1.0] as const;
export const easeSpring = [0.34, 1.56, 0.64, 1.0] as const;
export const easeInOut = [0.42, 0.0, 0.58, 1.0] as const;

export const durationFast = 0.2;
export const durationNormal = 0.35;
export const durationSlow = 0.5;
export const staggerStep = 0.06;

export const enterTransition = (duration = durationNormal, delay = 0): Transition => ({
  duration,
  delay,
  ease: easeEnter,
});

export const exitTransition = (duration = durationNormal, delay = 0): Transition => ({
  duration,
  delay,
  ease: easeExit,
});

export const springTransition = (duration = 0.3, delay = 0): Transition => ({
  duration,
  delay,
  ease: easeSpring,
});

const enterT = enterTransition;
const exitT = exitTransition;

export const motionCssVars = {
  '--ease-enter': 'cubic-bezier(0.0, 0.0, 0.2, 1.0)',
  '--ease-exit': 'cubic-bezier(0.4, 0.0, 1.0, 1.0)',
  '--ease-standard': 'cubic-bezier(0.4, 0.0, 0.2, 1.0)',
  '--spring': 'cubic-bezier(0.34, 1.56, 0.64, 1.0)',
  '--duration-fast': '200ms',
  '--duration-normal': '350ms',
  '--duration-slow': '500ms',
  '--stagger-step': '60ms',
} as const;

/* —— login → home —— */
export const loginCardExit: Variants = {
  initial: { opacity: 1, scale: 1, y: 0 },
  animate: { opacity: 1, scale: 1, y: 0 },
  exit: {
    opacity: 0,
    scale: 0.95,
    y: -20,
    transition: exitT(0.3),
  },
};

export const homeLogoEnter = {
  initial: { opacity: 0, y: -30 } satisfies TargetAndTransition,
  animate: { opacity: 1, y: 0 } satisfies TargetAndTransition,
  transition: enterT(0.35, 0.1),
};

export const homeCardsEnter = {
  initial: { opacity: 0, y: 40 } satisfies TargetAndTransition,
  animate: { opacity: 1, y: 0 } satisfies TargetAndTransition,
  exit: { opacity: 0, x: -100 } satisfies TargetAndTransition,
  transition: enterT(0.4, 0.2),
  exitTransition: exitT(0.3),
};

export const homeStartEnter = {
  initial: { opacity: 0, scale: 0.8 } satisfies TargetAndTransition,
  animate: { opacity: 1, scale: 1 } satisfies TargetAndTransition,
  exit: { opacity: 0, scale: 0.9 } satisfies TargetAndTransition,
  transition: springTransition(0.3, 0.35),
};

export const homeInputEnter = {
  initial: { opacity: 0, y: 20 } satisfies TargetAndTransition,
  animate: { opacity: 1, y: 0 } satisfies TargetAndTransition,
  transition: enterT(0.25, 0.4),
};

export const homeCornerEnter = {
  initial: { opacity: 0, scale: 0 } satisfies TargetAndTransition,
  animate: { opacity: 1, scale: 1 } satisfies TargetAndTransition,
  transition: enterT(0.2, 0.3),
};

/* —— home → hero-select —— */
export const heroBgEnter = {
  initial: { opacity: 0 } satisfies TargetAndTransition,
  animate: { opacity: 1 } satisfies TargetAndTransition,
  exit: { opacity: 0 } satisfies TargetAndTransition,
  transition: enterT(0.35),
};

export const heroHeaderEnter = {
  initial: { opacity: 0, y: -20 } satisfies TargetAndTransition,
  animate: { opacity: 1, y: 0 } satisfies TargetAndTransition,
  transition: enterT(0.3, 0.2),
};

export const heroPanelEnter = {
  initial: { opacity: 0, x: 60 } satisfies TargetAndTransition,
  animate: { opacity: 1, x: 0 } satisfies TargetAndTransition,
  exit: { opacity: 0, x: 60 } satisfies TargetAndTransition,
  transition: enterT(0.4, 0.3),
};

export const heroBottomEnter = {
  initial: { opacity: 0, y: 30 } satisfies TargetAndTransition,
  animate: { opacity: 1, y: 0 } satisfies TargetAndTransition,
  exit: { opacity: 0, y: 20 } satisfies TargetAndTransition,
  transition: enterT(0.35, 0.4),
};

export const heroGridItemEnter = (index: number) => ({
  initial: { opacity: 0, scale: 0.8 } satisfies TargetAndTransition,
  animate: { opacity: 1, scale: 1 } satisfies TargetAndTransition,
  transition: enterT(0.25, 0.35 + index * staggerStep),
});

/* —— modals / drawer / toast / splash —— */
export const modalOverlay: Variants = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: enterT(0.25) },
  exit: { opacity: 0, transition: exitT(0.25, 0.1) },
};

export const modalCard: Variants = {
  initial: { opacity: 0, scale: 0.95, y: 10 },
  animate: { opacity: 1, scale: 1, y: 0, transition: enterT(0.3) },
  exit: { opacity: 0, scale: 0.95, transition: exitT(0.2) },
};

export const drawerPanel: Variants = {
  initial: { x: '100%' },
  animate: { x: 0, transition: enterT(0.35) },
  exit: { x: '100%', transition: exitT(0.3) },
};

export const drawerScrim: Variants = {
  initial: { opacity: 0 },
  animate: { opacity: 0.3, transition: enterT(0.3) },
  exit: { opacity: 0, transition: exitT(0.25) },
};

/** 居中猫窝抽屉：自下而上滑入（抽屉感） */
export const centerDrawerPanel: Variants = {
  initial: { opacity: 0, y: 48, scale: 0.96 },
  animate: { opacity: 1, y: 0, scale: 1, transition: enterT(0.35) },
  exit: { opacity: 0, y: 32, scale: 0.97, transition: exitT(0.25) },
};

export const centerDrawerScrim: Variants = {
  initial: { opacity: 0 },
  animate: { opacity: 0.65, transition: enterT(0.3) },
  exit: { opacity: 0, transition: exitT(0.25) },
};

export const toastEnter: Variants = {
  initial: { y: -120, opacity: 0 },
  animate: { y: 0, opacity: 1, transition: springTransition(0.35) },
  exit: { y: -120, opacity: 0, transition: exitT(0.25) },
};

export const splashOverlay: Variants = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: enterT(0.3) },
  exit: { opacity: 0, scale: 1.05, transition: exitT(0.4) },
};

export const splashCard: Variants = {
  initial: { opacity: 0, scale: 0.7 },
  animate: { opacity: 1, scale: 1, transition: springTransition(0.4) },
};

export const navForward: Variants = {
  initial: { x: '30%', opacity: 0.3 },
  animate: { x: 0, opacity: 1, transition: { duration: 0.35, ease: easeInOut } },
  exit: { x: '-30%', opacity: 0.3, transition: { duration: 0.35, ease: easeInOut } },
};

export const navBack: Variants = {
  initial: { x: '-30%', opacity: 0.3 },
  animate: { x: 0, opacity: 1, transition: { duration: 0.35, ease: easeInOut } },
  exit: { x: '30%', opacity: 0.3, transition: { duration: 0.35, ease: easeInOut } },
};

/* —— matchmaking → readycheck —— */
export const matchCardExit: TargetAndTransition = {
  scale: 0.95,
  filter: 'blur(4px)',
  transition: exitT(0.3),
};

export const matchProgressFillExit: TargetAndTransition = {
  width: '100%',
  transition: exitT(0.2),
};

export const readyCardEnter = {
  initial: { opacity: 0.85, scale: 0.97 },
  animate: { opacity: 1, scale: 1 },
  transition: enterT(0.35),
};

export const readyTitleEnter = {
  initial: { opacity: 0, y: -10 },
  animate: { opacity: 1, y: 0 },
  transition: enterT(0.25, 0.1),
};

export const readyVisualEnter = {
  initial: { opacity: 0, scale: 0.9 },
  animate: { opacity: 1, scale: 1 },
  transition: { duration: 0.35, delay: 0.2, ease: figmaSpringEase },
};

export const readyAvatarVariants: Variants = {
  hidden: { opacity: 0, scale: 0 },
  show: (i: number) => ({
    opacity: 1,
    scale: 1,
    transition: {
      delay: 0.3 + i * 0.08,
      duration: 0.2,
      ease: easeSpring,
    },
  }),
};

/* —— readycheck → game viewport —— */
export const readyCardExit: TargetAndTransition = {
  scale: 0.92,
  opacity: 0,
  transition: exitT(0.3),
};

/** Opacity-only — scaling the canvas parent forces expensive re-rasterization. */
export const gameMapEnter = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  transition: enterT(0.45),
};

export const gameHeaderEnter = {
  initial: { y: -65, opacity: 0 },
  animate: { y: 0, opacity: 1 },
  transition: enterT(0.3, 0.3),
};

export const gameOpsEnter = {
  initial: { y: -47, opacity: 0 },
  animate: { y: 0, opacity: 1 },
  transition: enterT(0.3, 0.4),
};

export const gameSidebarEnter = {
  initial: { x: 296, opacity: 0 },
  animate: { x: 0, opacity: 1 },
  transition: enterT(0.4, 0.5),
};

export const gameMinimapEnter = {
  initial: { opacity: 0, scale: 0.8 },
  animate: { opacity: 1, scale: 1 },
  transition: enterT(0.25, 0.6),
};

/* —— game → result —— */
export const gameChromeExit = {
  header: { y: -65, opacity: 0, transition: exitT(0.2) },
  ops: { y: -47, opacity: 0, transition: exitT(0.2) },
  sidebar: { x: 296, opacity: 0, transition: exitT(0.2) },
};

export const resultTitleEnter = {
  initial: { opacity: 0, scale: 0.8 },
  animate: { opacity: 1, scale: 1 },
  transition: { duration: 0.35, delay: 0.1, ease: figmaSpringEase },
};

export const resultCardVariants: Variants = {
  hidden: { opacity: 0, y: 80, scale: 0.9 },
  show: (i: number) => ({
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      delay: 0.3 + i * 0.12,
      duration: 0.4,
      ease: easeEnter,
    },
  }),
};

export const resultButtonsEnter = {
  initial: { opacity: 0, y: 20 },
  animate: { opacity: 1, y: 0 },
  transition: enterT(0.3, 0.7),
};

export const resultEmojiVariants: Variants = {
  hidden: { opacity: 0, y: 12 },
  show: (i: number) => ({
    opacity: 0.6,
    y: 0,
    transition: { delay: i * 0.1, duration: 0.45, ease: easeEnter },
  }),
};

/* —— matchmaking page entrance (spec §3) —— */
export const matchBgEnter = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  transition: enterT(0.5),
};

export const matchHeaderEnter = {
  initial: { opacity: 0, y: -10 },
  animate: { opacity: 1, y: 0 },
  transition: enterT(0.25, 0.1),
};

export const matchCardEnter = {
  initial: { opacity: 0, scale: 0.9, y: 20 },
  animate: { opacity: 1, scale: 1, y: 0 },
  transition: enterT(0.4, 0.2),
};

export const matchParticleVariants: Variants = {
  hidden: { opacity: 0, y: 16 },
  show: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { delay: i * 0.1, duration: 0.6, ease: easeEnter },
  }),
};
