export default function MonoLabel({ children, className = '' }) {
  return (
    <span className={`font-mono text-[11px] text-[#9ca3af] tracking-[0.15em] uppercase ${className}`}>
      <span className="text-[#d1d5db]">// </span>{children}
    </span>
  );
}
