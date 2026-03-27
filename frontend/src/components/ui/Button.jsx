import { motion } from 'motion/react';

const variants = {
  primary: 'bg-[#0f0f0f] text-white hover:bg-[#1a1a1a] shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_1px_2px_rgba(0,0,0,0.3)]',
  secondary: 'bg-transparent border border-[#e5e7eb] text-[#374151] hover:bg-[#f9fafb]',
  ghost: 'bg-transparent text-[#374151] hover:bg-[#f4f4f5]',
  danger: 'border border-[#ef4444] text-[#ef4444] hover:bg-[#ef4444] hover:text-white',
};

export default function Button({ variant = 'primary', children, className = '', icon: Icon, iconRight: IconRight, onClick, size = 'md' }) {
  const sizeClass = size === 'sm'
    ? 'h-[30px] px-3 text-[12px]'
    : size === 'lg'
      ? 'h-[42px] px-5 text-[14px]'
      : 'h-[34px] px-4 text-[13px]';

  return (
    <motion.button
      whileHover={{ scale: 1.01 }}
      whileTap={{ scale: 0.98 }}
      onClick={onClick}
      className={`inline-flex items-center justify-center gap-2 rounded-[6px] font-sans font-medium cursor-pointer transition-colors duration-150 ${sizeClass} ${variants[variant]} ${className}`}
    >
      {Icon && <Icon size={14} />}
      {children}
      {IconRight && <IconRight size={14} />}
    </motion.button>
  );
}
