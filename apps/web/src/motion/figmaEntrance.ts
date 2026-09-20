import type { Transition, TargetAndTransition } from 'motion/react';

/**
 * Figma CUSTOM_SPRING from get_motion_context codeSnippets — keep verbatim.
 * Do not replace with cubic-bezier.
 */
export const figmaSpringEase = (t: number) =>
  1 -
  Math.exp(-t * 7.1866) *
    (Math.cos(t * 22.3441) + 0.3216 * Math.sin(t * 22.3441));

type Entrance = {
  initial: TargetAndTransition;
  animate: TargetAndTransition;
  transition: Transition;
};

/** Figma prototype loops for preview; app plays once on mount. */
function once(e: Entrance): Entrance {
  const transition = { ...e.transition } as Transition & Record<string, unknown>;
  for (const key of Object.keys(transition)) {
    const track = transition[key];
    if (track && typeof track === 'object' && 'repeat' in track) {
      const { repeat: _r, ...rest } = track as Record<string, unknown>;
      transition[key] = rest;
    }
  }
  return { ...e, transition };
}

function lastOf(v: number | number[] | undefined, fallback: number): number {
  if (Array.isArray(v)) return v[v.length - 1] ?? fallback;
  if (typeof v === 'number') return v;
  return fallback;
}

/** Final resting pose (last keyframe) for reduced-motion / skip. */
export function resting(e: Entrance): TargetAndTransition {
  const a = e.animate as Record<string, number | number[] | undefined>;
  const out: TargetAndTransition = {};
  for (const [k, v] of Object.entries(a)) {
    if (typeof v === 'number' || Array.isArray(v)) {
      (out as Record<string, number>)[k] = lastOf(v, 1);
    }
  }
  return out;
}

/* —— Lobby (screens-cloud 2:7, duration 1.8s) —— */
export const lobbyBg = once({
  initial: { opacity: 0 },
  animate: { opacity: [0, 1, 1] },
  transition: {
    opacity: { duration: 1.8, times: [0, 0.4444, 1], ease: ['easeOut', 'linear'] },
  },
});

export const lobbyParticles = once({
  initial: { opacity: 0, y: 15 },
  animate: { opacity: [0, 0, 1, 1], y: [15, 15, 0, 0] },
  transition: {
    opacity: {
      duration: 1.8,
      times: [0, 0.1667, 0.6111, 1],
      ease: ['linear', 'easeOut', 'linear'],
    },
    y: {
      duration: 1.8,
      times: [0, 0.1667, 0.6111, 1],
      ease: ['linear', 'easeOut', 'linear'],
    },
  },
});

export const lobbyBrand = once({
  initial: { opacity: 0, y: -25 },
  animate: { opacity: [0, 0, 1, 1], y: [-25, -25, 0, 0] },
  transition: {
    opacity: {
      duration: 1.8,
      times: [0, 0.1111, 0.4444, 1],
      ease: ['linear', 'easeOut', 'linear'],
    },
    y: {
      duration: 1.8,
      times: [0, 0.1111, 0.4444, 1],
      ease: ['linear', 'easeOut', 'linear'],
    },
  },
});

export const lobbyStars = once({
  initial: { opacity: 0, y: 20 },
  animate: { opacity: [0, 0, 1, 1], y: [20, 20, 0, 0] },
  transition: {
    opacity: {
      duration: 1.8,
      times: [0, 0.2778, 0.5556, 1],
      ease: ['linear', 'easeOut', 'linear'],
    },
    y: {
      duration: 1.8,
      times: [0, 0.2778, 0.5556, 1],
      ease: ['linear', 'easeOut', 'linear'],
    },
  },
});

export const lobbyInput = once({
  initial: { opacity: 0, y: 25 },
  animate: { opacity: [0, 0, 1, 1], y: [25, 25, 0, 0] },
  transition: {
    opacity: {
      duration: 1.8,
      times: [0, 0.3889, 0.6111, 1],
      ease: ['linear', 'easeOut', 'linear'],
    },
    y: {
      duration: 1.8,
      times: [0, 0.3889, 0.6111, 1],
      ease: ['linear', 'easeOut', 'linear'],
    },
  },
});

export const lobbyCta = once({
  initial: { opacity: 0, scale: 0.7 },
  animate: { opacity: [0, 0, 1, 1], scale: [0.7, 0.7, 1, 1] },
  transition: {
    opacity: {
      duration: 1.8,
      times: [0, 0.4722, 0.6389, 1],
      ease: ['linear', 'easeOut', 'linear'],
    },
    scale: {
      duration: 1.8,
      times: [0, 0.4722, 0.8056, 1],
      ease: ['linear', figmaSpringEase, 'linear'],
    },
  },
});

/* —— Matchmaking —— */
export const matchAmbient = once({
  initial: { opacity: 0, scale: 0.7 },
  animate: { opacity: [0, 0, 1, 1], scale: [0.7, 0.7, 1, 1] },
  transition: {
    opacity: {
      duration: 1.8,
      times: [0, 0.1111, 0.2778, 1],
      ease: ['linear', 'easeOut', 'linear'],
    },
    scale: {
      duration: 1.8,
      times: [0, 0.1111, 0.5, 1],
      ease: ['linear', figmaSpringEase, 'linear'],
    },
  },
});

/** Same track as lobbyStars / star-cat-section (2:28) */
export const matchInfo = lobbyStars;

export const matchWalk = once({
  initial: { opacity: 0, y: 15 },
  animate: { opacity: [0, 0, 1, 1], y: [15, 15, 0, 0] },
  transition: {
    opacity: {
      duration: 1.8,
      times: [0, 0.3889, 0.6111, 1],
      ease: ['linear', 'easeOut', 'linear'],
    },
    y: {
      duration: 1.8,
      times: [0, 0.3889, 0.6111, 1],
      ease: ['linear', 'easeOut', 'linear'],
    },
  },
});

export const matchFooter = once({
  initial: { opacity: 0 },
  animate: { opacity: [0, 0, 1, 1] },
  transition: {
    opacity: {
      duration: 1.8,
      times: [0, 0.5, 0.7222, 1],
      ease: ['linear', 'easeOut', 'linear'],
    },
  },
});

/* —— HighFive / readycheck —— */
export const readyTitle = once({
  initial: { opacity: 0, y: -20 },
  animate: { opacity: [0, 0, 1, 1], y: [-20, -20, 0, 0] },
  transition: {
    opacity: {
      duration: 1.8,
      times: [0, 0.0833, 0.3611, 1],
      ease: ['linear', 'easeOut', 'linear'],
    },
    y: {
      duration: 1.8,
      times: [0, 0.0833, 0.3611, 1],
      ease: ['linear', 'easeOut', 'linear'],
    },
  },
});

export const readyVisual = once({
  initial: { opacity: 0, scale: 0.7 },
  animate: { opacity: [0, 0, 1, 1], scale: [0.7, 0.7, 1, 1] },
  transition: {
    opacity: {
      duration: 1.8,
      times: [0, 0.1944, 0.3611, 1],
      ease: ['linear', 'easeOut', 'linear'],
    },
    scale: {
      duration: 1.8,
      times: [0, 0.1944, 0.5833, 1],
      ease: ['linear', figmaSpringEase, 'linear'],
    },
  },
});

export const readyConfirmed = once({
  initial: { opacity: 0, y: 15 },
  animate: { opacity: [0, 0, 1, 1], y: [15, 15, 0, 0] },
  transition: {
    opacity: {
      duration: 1.8,
      times: [0, 0.3333, 0.5556, 1],
      ease: ['linear', 'easeOut', 'linear'],
    },
    y: {
      duration: 1.8,
      times: [0, 0.3333, 0.5556, 1],
      ease: ['linear', 'easeOut', 'linear'],
    },
  },
});

export const readyCta = once({
  initial: { opacity: 0, scale: 0.7 },
  animate: { opacity: [0, 0, 1, 1], scale: [0.7, 0.7, 1, 1] },
  transition: {
    opacity: {
      duration: 1.8,
      times: [0, 0.4444, 0.6111, 1],
      ease: ['linear', 'easeOut', 'linear'],
    },
    scale: {
      duration: 1.8,
      times: [0, 0.4444, 0.7778, 1],
      ease: ['linear', figmaSpringEase, 'linear'],
    },
  },
});

export const readyWarn = once({
  initial: { opacity: 0 },
  animate: { opacity: [0, 0, 1, 1] },
  transition: {
    opacity: {
      duration: 1.8,
      times: [0, 0.5556, 0.7778, 1],
      ease: ['linear', 'easeOut', 'linear'],
    },
  },
});

/* —— Countdown —— */
export const countdownWaveOuter = once({
  initial: { opacity: 0, scale: 0.3 },
  animate: { opacity: [0, 0, 0.6, 1, 1], scale: [0.3, 0.3, 1, 1] },
  transition: {
    opacity: {
      duration: 1.8,
      times: [0, 0.1111, 0.2778, 0.5, 1],
      ease: ['linear', 'easeOut', 'easeOut', 'linear'],
    },
    scale: {
      duration: 1.8,
      times: [0, 0.1111, 0.5, 1],
      ease: ['linear', 'easeOut', 'linear'],
    },
  },
});

export const countdownWaveMid = once({
  initial: { opacity: 0, scale: 0.4 },
  animate: { opacity: [0, 0, 1, 1], scale: [0.4, 0.4, 1, 1] },
  transition: {
    opacity: {
      duration: 1.8,
      times: [0, 0.1667, 0.3889, 1],
      ease: ['linear', 'easeOut', 'linear'],
    },
    scale: {
      duration: 1.8,
      times: [0, 0.1667, 0.4722, 1],
      ease: ['linear', 'easeOut', 'linear'],
    },
  },
});

export const countdownWaveInner = once({
  initial: { opacity: 0, scale: 0.5 },
  animate: { opacity: [0, 0, 1, 1], scale: [0.5, 0.5, 1, 1] },
  transition: {
    opacity: {
      duration: 1.8,
      times: [0, 0.1944, 0.3611, 1],
      ease: ['linear', 'easeOut', 'linear'],
    },
    scale: {
      duration: 1.8,
      times: [0, 0.1944, 0.4444, 1],
      ease: ['linear', 'easeOut', 'linear'],
    },
  },
});

export const countdownNumeral = once({
  initial: { opacity: 0, scale: 0.2 },
  animate: { opacity: [0, 0, 1, 1], scale: [0.2, 0.2, 1, 1] },
  transition: {
    opacity: {
      duration: 1.8,
      times: [0, 0.0556, 0.2222, 1],
      ease: ['linear', 'easeOut', 'linear'],
    },
    scale: {
      duration: 1.8,
      times: [0, 0.0556, 0.3889, 1],
      ease: ['linear', figmaSpringEase, 'linear'],
    },
  },
});

export const countdownPill = once({
  initial: { opacity: 0, y: 20 },
  animate: { opacity: [0, 0, 1, 1], y: [20, 20, 0, 0] },
  transition: {
    opacity: {
      duration: 1.8,
      times: [0, 0.3333, 0.5556, 1],
      ease: ['linear', 'easeOut', 'linear'],
    },
    y: {
      duration: 1.8,
      times: [0, 0.3333, 0.5556, 1],
      ease: ['linear', 'easeOut', 'linear'],
    },
  },
});

/** Digit tick — lighter pop than full numeral entrance (not in Figma; UX only) */
export const countdownTick: Entrance = {
  initial: { opacity: 0.4, scale: 0.55 },
  animate: { opacity: 1, scale: 1 },
  transition: {
    opacity: { duration: 0.28, ease: 'easeOut' },
    scale: { duration: 0.45, ease: figmaSpringEase },
  },
};

/* —— Desktop HUD (Frame 2:204, duration 2s) —— */
export const hudLeft = once({
  initial: { opacity: 0, y: -20 },
  animate: { opacity: [0, 1, 1], y: [-20, 0, 0] },
  transition: {
    opacity: { duration: 2, times: [0, 0.2, 1], ease: ['easeOut', 'linear'] },
    y: { duration: 2, times: [0, 0.2, 1], ease: ['easeOut', 'linear'] },
  },
});

export const hudRight = once({
  initial: { opacity: 0, y: -20 },
  animate: { opacity: [0, 0, 1, 1], y: [-20, -20, 0, 0] },
  transition: {
    opacity: {
      duration: 2,
      times: [0, 0.05, 0.25, 1],
      ease: ['linear', 'easeOut', 'linear'],
    },
    y: {
      duration: 2,
      times: [0, 0.05, 0.25, 1],
      ease: ['linear', 'easeOut', 'linear'],
    },
  },
});

export const hudMap = once({
  initial: { opacity: 0, y: 30 },
  animate: { opacity: [0, 0, 1, 1], y: [30, 30, 0, 0] },
  transition: {
    opacity: {
      duration: 2,
      times: [0, 0.15, 0.4, 1],
      ease: ['linear', 'easeOut', 'linear'],
    },
    y: {
      duration: 2,
      times: [0, 0.15, 0.4, 1],
      ease: ['linear', 'easeOut', 'linear'],
    },
  },
});

export const hudSide = once({
  initial: { opacity: 0, x: 40 },
  animate: { opacity: [0, 0, 1, 1], x: [40, 40, 0, 0] },
  transition: {
    opacity: {
      duration: 2,
      times: [0, 0.1, 0.4, 1],
      ease: ['linear', 'easeOut', 'linear'],
    },
    x: {
      duration: 2,
      times: [0, 0.1, 0.4, 1],
      ease: ['linear', 'easeOut', 'linear'],
    },
  },
});

export const hudTicker = once({
  initial: { opacity: 0, y: 25 },
  animate: { opacity: [0, 0, 1, 1], y: [25, 25, 0, 0] },
  transition: {
    opacity: {
      duration: 2,
      times: [0, 0.15, 0.4, 1],
      ease: ['linear', 'easeOut', 'linear'],
    },
    y: {
      duration: 2,
      times: [0, 0.15, 0.4, 1],
      ease: ['linear', 'easeOut', 'linear'],
    },
  },
});

/* —— Podium (desktop Frame) —— */
export const podiumOverlay = once({
  initial: { opacity: 0 },
  animate: { opacity: [0, 0, 1, 1] },
  transition: {
    opacity: {
      duration: 2,
      times: [0, 0.15, 0.55, 1],
      ease: ['linear', 'easeOut', 'linear'],
    },
  },
});

export const podiumHeader = once({
  initial: { opacity: 0, y: -30 },
  animate: { opacity: [0, 0, 1, 1], y: [-30, -30, 0, 0] },
  transition: {
    opacity: {
      duration: 2,
      times: [0, 0.05, 0.3, 1],
      ease: ['linear', 'easeOut', 'linear'],
    },
    y: {
      duration: 2,
      times: [0, 0.05, 0.3, 1],
      ease: ['linear', 'easeOut', 'linear'],
    },
  },
});

export const podiumStage = once({
  initial: { opacity: 0, scale: 0.7 },
  animate: { opacity: [0, 0, 1, 1], scale: [0.7, 0.7, 1, 1] },
  transition: {
    opacity: {
      duration: 2,
      times: [0, 0.15, 0.3, 1],
      ease: ['linear', 'easeOut', 'linear'],
    },
    scale: {
      duration: 2,
      times: [0, 0.15, 0.55, 1],
      ease: ['linear', figmaSpringEase, 'linear'],
    },
  },
});

export function podiumSlot(place: 1 | 2 | 3): Entrance {
  if (place === 1) {
    return once({
      initial: { opacity: 0, y: 40 },
      animate: { opacity: [0, 0, 1, 1], y: [40, 40, 0, 0] },
      transition: {
        opacity: {
          duration: 2,
          times: [0, 0.175, 0.475, 1],
          ease: ['linear', 'easeOut', 'linear'],
        },
        y: {
          duration: 2,
          times: [0, 0.175, 0.475, 1],
          ease: ['linear', 'easeOut', 'linear'],
        },
      },
    });
  }
  if (place === 2) {
    return once({
      initial: { opacity: 0, y: 30 },
      animate: { opacity: [0, 0, 1, 1], y: [30, 30, 0, 0] },
      transition: {
        opacity: {
          duration: 2,
          times: [0, 0.25, 0.5, 1],
          ease: ['linear', 'easeOut', 'linear'],
        },
        y: {
          duration: 2,
          times: [0, 0.25, 0.5, 1],
          ease: ['linear', 'easeOut', 'linear'],
        },
      },
    });
  }
  return once({
    initial: { opacity: 0, y: 30 },
    animate: { opacity: [0, 0, 1, 1], y: [30, 30, 0, 0] },
    transition: {
      opacity: {
        duration: 2,
        times: [0, 0.275, 0.525, 1],
        ease: ['linear', 'easeOut', 'linear'],
      },
      y: {
        duration: 2,
        times: [0, 0.275, 0.525, 1],
        ease: ['linear', 'easeOut', 'linear'],
      },
    },
  });
}

export const podiumRest = once({
  initial: { opacity: 0, y: 15 },
  animate: { opacity: [0, 0, 1, 1], y: [15, 15, 0, 0] },
  transition: {
    opacity: {
      duration: 2,
      times: [0, 0.4, 0.6, 1],
      ease: ['linear', 'easeOut', 'linear'],
    },
    y: {
      duration: 2,
      times: [0, 0.4, 0.6, 1],
      ease: ['linear', 'easeOut', 'linear'],
    },
  },
});

export const podiumActions = once({
  initial: { opacity: 0, y: 20 },
  animate: { opacity: [0, 0, 1, 1], y: [20, 20, 0, 0] },
  transition: {
    opacity: {
      duration: 2,
      times: [0, 0.475, 0.675, 1],
      ease: ['linear', 'easeOut', 'linear'],
    },
    y: {
      duration: 2,
      times: [0, 0.475, 0.675, 1],
      ease: ['linear', 'easeOut', 'linear'],
    },
  },
});

export const podiumCta = once({
  initial: { opacity: 0, scale: 0.7 },
  animate: { opacity: [0, 0, 1, 1], scale: [0.7, 0.7, 1, 1] },
  transition: {
    opacity: {
      duration: 2,
      times: [0, 0.5, 0.65, 1],
      ease: ['linear', 'easeOut', 'linear'],
    },
    scale: {
      duration: 2,
      times: [0, 0.5, 0.75, 1],
      ease: ['linear', figmaSpringEase, 'linear'],
    },
  },
});

export type { Entrance };
