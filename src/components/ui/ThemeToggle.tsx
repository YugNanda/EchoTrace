import { Moon, Sun } from 'lucide-react';
import { useTheme } from '@/hooks/useTheme';
import { cn } from '@/lib/utils';

interface ThemeToggleProps {
  compact?: boolean;
  className?: string;
}

export function ThemeToggle({ compact = false, className }: ThemeToggleProps) {
  const { isLight, toggleTheme } = useTheme();

  return (
    <button
      type="button"
      onClick={toggleTheme}
      title={isLight ? 'Switch to Obsidian Dark' : 'Switch to Solarized Light'}
      aria-label={isLight ? 'Switch to Obsidian Dark theme' : 'Switch to Solarized Light theme'}
      className={cn(
        'group inline-flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-transparent text-et-text-secondary transition-colors duration-150 hover:bg-et-surface/70 hover:text-et-text',
        compact ? 'w-8 px-0' : 'px-2 text-[12px] font-medium',
        className
      )}
    >
      {isLight ? (
        <Moon
          className="h-4 w-4 shrink-0 text-et-cyan transition-transform duration-200 group-hover:-rotate-12"
          aria-hidden="true"
        />
      ) : (
        <Sun
          className="h-4 w-4 shrink-0 text-et-warning transition-transform duration-200 group-hover:rotate-45"
          aria-hidden="true"
        />
      )}
      {!compact && <span className="hidden sm:inline">{isLight ? 'Dark' : 'Solarized'}</span>}
    </button>
  );
}

