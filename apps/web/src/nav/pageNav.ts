export type NavDir = 'forward' | 'back';

let navDirection: NavDir = 'forward';

export function setNavDirection(dir: NavDir) {
  navDirection = dir;
}

export function getNavDirection(): NavDir {
  return navDirection;
}

export const pageEnterTransition = {
  duration: 0.35,
  ease: 'easeInOut' as const,
};

export function pageEnterVariants(dir: NavDir = getNavDirection()) {
  const fromX = dir === 'forward' ? '30%' : '-30%';
  return {
    initial: { x: fromX, opacity: 0.3 },
    animate: { x: 0, opacity: 1 },
    exit: {
      x: dir === 'forward' ? '-30%' : '30%',
      opacity: 0.3,
    },
    transition: pageEnterTransition,
  };
}
