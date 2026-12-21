"use client";

import { motion, useScroll, useSpring } from "framer-motion";

export function ScrollProgressBar() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 120,
    damping: 26,
    restDelta: 0.001,
  });

  return (
    <motion.div
      style={{ scaleX }}
      aria-hidden="true"
      className="fixed left-0 right-0 top-[env(safe-area-inset-top)] z-50 h-[3px] origin-left bg-gradient-to-r from-[#FF2E5B] via-[#E11D62] to-[#18181B]"
    />
  );
}
