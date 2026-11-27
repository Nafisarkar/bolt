import { motion } from "motion/react";

export function MotionCard() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: "easeOut" }}
      whileHover={{ scale: 1.02 }}
    >
      <strong>Motion</strong>
      <p>This card animates with motion/react.</p>
    </motion.div>
  );
}
