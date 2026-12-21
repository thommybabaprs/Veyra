import { motion } from 'framer-motion';

interface SpringSwitchProps {
  checked: boolean;
  disabled?: boolean;
  accent?: 'emerald' | 'coral' | 'obsidian';
  onToggle: () => void;
  id?: string;
  ariaLabel?: string;
}

export function SpringSwitch({
  checked,
  disabled = false,
  accent = 'emerald',
  onToggle,
  id,
  ariaLabel
}: SpringSwitchProps) {
  const bg = !checked
    ? 'bg-[#dde0e6] border-black/10'
    : accent === 'coral'
      ? 'bg-[#e03e14] border-[#c2310b]'
      : accent === 'obsidian'
        ? 'bg-[#12151c] border-[#0a0c10]'
        : 'bg-[#059669] border-[#047857]';

  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={onToggle}
      className={`relative inline-flex h-[26px] w-[46px] shrink-0 items-center rounded-full border p-[2px] transition-colors duration-200 cursor-pointer disabled:opacity-40 disabled:cursor-default ${bg}`}
    >
      <motion.span
        layout
        transition={{ type: 'spring', stiffness: 520, damping: 32 }}
        className={`h-[20px] w-[20px] rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.22),0_1px_1px_rgba(0,0,0,0.12)] ${
          checked ? 'ml-auto' : 'mr-auto'
        }`}
      />
    </button>
  );
}
