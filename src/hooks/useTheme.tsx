import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';

export type ThemeMode = 'dark' | 'catppuccin-latte';

export const THEME_LABELS: Record<ThemeMode, string> = {
  dark: 'Obsidian Dark',
  'catppuccin-latte': 'Catppuccin Latte',
};

const STORAGE_KEY = 'echotrace.theme.v4';

interface ThemeContextValue {
  theme: ThemeMode;
  isLight: boolean;
  label: string;
  nextLabel: string;
  setTheme: (mode: ThemeMode) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function loadInitialTheme(): ThemeMode {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === 'dark' || saved === 'catppuccin-latte') {
      return saved;
    }
  } catch {
    // ignore storage errors
  }
  return 'dark';
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>(() => loadInitialTheme());

  useEffect(() => {
    const isLightMode = theme === 'catppuccin-latte';
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.setAttribute('data-light-theme', String(isLightMode));
    document.documentElement.classList.toggle('dark', !isLightMode);
    try {
      window.localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  const setTheme = useCallback((mode: ThemeMode) => setThemeState(mode), []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => (prev === 'dark' ? 'catppuccin-latte' : 'dark'));
  }, []);

  const value = useMemo(
    () => ({
      theme,
      isLight: theme === 'catppuccin-latte',
      label: THEME_LABELS[theme],
      nextLabel: theme === 'dark' ? THEME_LABELS['catppuccin-latte'] : THEME_LABELS.dark,
      setTheme,
      toggleTheme,
    }),
    [theme, setTheme, toggleTheme]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}
