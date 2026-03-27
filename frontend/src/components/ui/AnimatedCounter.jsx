import { motion, useMotionValue, useTransform, animate } from 'motion/react';
import { useEffect } from 'react';

export default function AnimatedCounter({ value, duration = 1.2, decimals = 0 }) {
  const count = useMotionValue(0);
  const rounded = useTransform(count, (v) =>
    decimals > 0 ? v.toFixed(decimals) : Math.round(v).toLocaleString()
  );

  useEffect(() => {
    const controls = animate(count, value, { duration, ease: 'easeOut' });
    return controls.stop;
  }, [value, count, duration]);

  return <motion.span>{rounded}</motion.span>;
}
