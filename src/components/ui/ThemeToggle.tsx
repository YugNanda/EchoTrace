import { Coffee, Moon, Sunrise } from 'lucide-react';
import { useTheme } from '@/hooks/useTheme';
import { cn } from '@/lib/utils';

interface ThemeToggleProps {
  compact?: boolean;
  className?: string;
}

/**
 * Plain, borderless theme switcher cycling:
 * Rosé Pine Dawn -> Catppuccin Latte -> Obsidian Dark
 */
export function ThemeToggle({ compact = false, className }: ThemeToggleProps) {
  const { theme, label, nextLabel, toggleTheme } = useTheme();

  const Icon =
    theme === 'rose-pine-dawn'
      ? Sunrise
      : theme === 'catppuccin-latte'
        ? Coffee
        : Moon;

  const iconColor =
    theme === 'rose-pine-dawn'
      ? 'text-[#B4637A]'
      : theme === 'catppuccin-latte'
        ? 'text-[#179299]'
        : 'text-[#22D3EE]';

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
      <Icon
        className={cn(
          'h-4 w-4 shrink-0 transition-transform duration-200 group-hover:scale-110',
          iconColor
        )}
        aria-hidden="true"
      />
      {!compact && <span className="hidden sm:inline">{label}</span>}
    </button>
  );
}
