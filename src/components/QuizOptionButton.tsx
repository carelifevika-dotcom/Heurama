import { motion } from 'motion/react';

interface QuizOptionButtonProps {
  name: string;
  label: string;
  checked: boolean;
  onChange: () => void;
}

export function QuizOptionButton({ name, label, checked, onChange }: QuizOptionButtonProps) {
  return (
    <motion.label
      initial={false}
      animate={{ scale: checked ? 1.008 : 1 }}
      whileHover={{ scale: checked ? 1.008 : 1.003 }}
      whileTap={{ scale: 0.985 }}
      transition={{ type: 'spring', stiffness: 480, damping: 24, mass: 0.65 }}
      className={`group relative flex cursor-pointer items-center gap-3 rounded-lg border px-3.5 py-2.5 text-sm transition-colors duration-150 focus-within:ring-2 focus-within:ring-[#8C6A36] focus-within:ring-offset-2 dark:focus-within:ring-offset-[#0D0E10] ${
        checked
          ? 'border-[#8C6A36] bg-[#111214] text-white shadow-sm dark:bg-[#1C1E23]'
          : 'border-[#E4E2DC] bg-white text-slate-800 hover:border-[#D4D1C9] hover:bg-[#FAF9F7]/70 dark:border-white/[0.08] dark:bg-[#15171B] dark:text-slate-200 dark:hover:border-slate-700'
      }`}
    >
      <input
        type="radio"
        name={name}
        checked={checked}
        onChange={onChange}
        className="sr-only"
      />
      <span
        aria-hidden="true"
        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-colors duration-150 ${
          checked
            ? 'border-[#8C6A36] bg-[#8C6A36]/20'
            : 'border-[#D4D1C9] bg-white group-hover:border-slate-400 dark:border-slate-600 dark:bg-[#111215] dark:group-hover:border-slate-500'
        }`}
      >
        <motion.span
          initial={false}
          animate={{ scale: checked ? 1 : 0, opacity: checked ? 1 : 0 }}
          transition={{ type: 'spring', stiffness: 560, damping: 22, mass: 0.55 }}
          className="h-2 w-2 rounded-full bg-[#8C6A36]"
        />
      </span>
      <span className="leading-snug">{label}</span>
    </motion.label>
  );
}
