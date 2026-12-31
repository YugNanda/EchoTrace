import { Coffee, Moon } from 'lucide-react';
import { useTheme } from '@/hooks/useTheme';
import { cn } from '@/lib/utils';

interface ThemeToggleProps {
  compact?: boolean;
  className?: string;
}

/**
 * Plain, borderless theme switcher toggling:
 * Obsidian Dark <-> Catppuccin Latte (soft eye-soothing light)
 */
export function ThemeToggle({ compact = false, className }: ThemeToggleProps) {
  const { isLight, label, nextLabel, toggleTheme } = useTheme();

  return (
    <button
      type="button"
      onClick={toggleTheme}
      title={`Theme: ${label} — click for ${nextLabel}`}
      aria-label={`Current theme ${label}. Switch to ${nextLabel}`}
      className={cn(
        'group inline-flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-transparent text-et-text-secondary transition-colors duration-150 hover:bg-et-surface/70 hover:text-et-text',
        compact ? 'w-8 px-0' : 'px-2 text-[12px] font-medium',
        className
      )}
    >
      {isLight ? (
        <Moon
          className="h-4 w-4 shrink-0 text-[#2A7D88] transition-transform duration-200 group-hover:-rotate-12"
          aria-hidden="true"
        />
      ) : (
        <Coffee
          className="h-4 w-4 shrink-0 text-[#94A3B8] transition-transform duration-200 group-hover:scale-110 group-hover:text-[#F8FAFC]"
          aria-hidden="true"
        />
      )}
      {!compact && <span className="hidden sm:inline">{label}</span>}
    </button>
  );
}
