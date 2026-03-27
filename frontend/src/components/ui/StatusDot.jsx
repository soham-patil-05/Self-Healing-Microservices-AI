import { motion } from 'motion/react';

const presets = {
  healthy: { color: '#10b981', speed: 3 },
  degraded: { color: '#f59e0b', speed: 1 },
  crashed: { color: '#ef4444', speed: 1 },
  unreachable: { color: '#9ca3af', speed: 0 },
  nominal: { color: '#10b981', speed: 3 },
};

export default function StatusDot({ status = 'healthy', size = 8, className = '' }) {
  const key = status.toLowerCase();
  const preset = presets[key] || presets.healthy;

  return (
    <span className={`relative inline-flex items-center justify-center ${className}`} style={{ width: size, height: size }}>
      {preset.speed > 0 && (
        <motion.span
          className="absolute inset-0 rounded-full"
          style={{ backgroundColor: preset.color }}
          animate={{ scale: [1, 1.8, 1], opacity: [0.6, 0, 0.6] }}
          transition={{ duration: preset.speed, repeat: Infinity, ease: 'easeInOut' }}
        />
      )}
      <span
        className="relative rounded-full block"
        style={{ width: size, height: size, backgroundColor: preset.color }}
      />
    </span>
  );
}
