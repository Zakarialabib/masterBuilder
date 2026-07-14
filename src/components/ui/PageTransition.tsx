import { motion, type HTMLMotionProps, useReducedMotion } from "framer-motion";
import { type ReactNode } from "react";

/**
 * Page-level transition wrapper. Every route renders inside this so navigation
 * feels like a single continuous surface rather than a hard swap. The motion
 * variants are tuned for "calm premium" — short, eased, no bounce. Honors the
 * OS `prefers-reduced-motion` setting (disables transform/blur, keeps a fade).
 */
const pageVariants = {
  initial: { opacity: 0, y: 12, filter: "blur(4px)" },
  enter: { opacity: 1, y: 0, filter: "blur(0px)" },
  exit: { opacity: 0, y: -8, filter: "blur(4px)" },
};

export function PageTransition({ children }: { children: ReactNode }) {
  const reduce = useReducedMotion() || getComputedStyle(document.documentElement).getPropertyValue("--reduce-motion") === "1";
  const variants = reduce
    ? { initial: { opacity: 0 }, enter: { opacity: 1 }, exit: { opacity: 0 } }
    : pageVariants;
  return (
    <motion.div
      variants={variants}
      initial="initial"
      animate="enter"
      exit="exit"
      transition={{ duration: reduce ? 0.15 : 0.28, ease: [0.22, 1, 0.36, 1] }}
      className="h-full"
    >
      {children}
    </motion.div>
  );
}

/** Reusable entrance for groups of cards (staggered). Respects reduced motion. */
export function StaggerGroup({ children }: { children: ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      initial={reduce ? false : "hidden"}
      animate="show"
      variants={{ show: { transition: { staggerChildren: reduce ? 0 : 0.05 } } }}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({ children, ...rest }: { children: ReactNode } & HTMLMotionProps<"div">) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 16 },
        show: { opacity: 1, y: 0, transition: { duration: 0.3, ease: [0.22, 1, 0.36, 1] } },
      }}
      {...(reduce ? {} : rest)}
    >
      {children}
    </motion.div>
  );
}

/**
 * Shimmering skeleton placeholder for loading states (keeps layout calm).
 * Honors OS reduced-motion: drops the pulse animation to a static dim block
 * so the screen doesn't shimmer for users who opt out of motion.
 */
export function Skeleton({ className = "" }: { className?: string }) {
  const reduce = useReducedMotion();
  return (
    <div
      className={`rounded-md bg-white/[0.06] ${reduce ? "" : "animate-pulse"} ${className}`}
      aria-busy="true"
      aria-hidden="true"
    />
  );
}
