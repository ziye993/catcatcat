import { type ReactNode } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { navBack, navForward } from '../motion/pageTransitions';
import { getNavDirection } from './pageNav';

type Props = {
  children: ReactNode;
  className?: string;
};

/** Shared enter animation for meta/social screens (spec item 11). */
export function MetaPage({ children, className = '' }: Props) {
  const reduced = useReducedMotion();
  const dir = getNavDirection();
  const variants = dir === 'back' ? navBack : navForward;
  const dirClass = dir === 'back' ? 'nav-back' : 'nav-forward';

  if (reduced) {
    return <div className={`${className} ${dirClass}`}>{children}</div>;
  }

  return (
    <motion.div
      className={`${className} ${dirClass}`}
      variants={variants}
      initial="initial"
      animate="animate"
    >
      {children}
    </motion.div>
  );
}
