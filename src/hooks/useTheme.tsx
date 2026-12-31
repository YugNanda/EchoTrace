import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';

export type ThemeMode = 'rose-pine-dawn' | 'catppuccin-latte' | 'dark';

export const THEME_ORDER: ThemeMode[] = ['rose-pine-dawn', 'catppuccin-latte', 'dark'];

export const THEME_LABELS: Record<ThemeMode, string> = {
  'rose-pine-dawn': 'Rosé Pine Dawn',
  'catppuccin-latte': 'Catppuccin Latte',
  dark: 'Obsidian Dark',
};

const STORAGE_KEY = 'echotrace.theme.v3';

interface ThemeContextValue {
  theme: ThemeMode;
  isLight: boolean;
  label: string;
  nextTheme: ThemeMode;
  nextLabel: string;
  setTheme: (mode: ThemeMode) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function loadInitialTheme(): ThemeMode {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === 'rose-pine-dawn' || saved === 'catppuccin-latte' || saved === 'dark') {
      return saved;
    }
  } catch {
    // ignore storage errors
  }
  return 'rose-pine-dawn';
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>(() => loadInitialTheme());

  useEffect(() => {
    const isLightMode = theme !== 'dark';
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
    setThemeState((prev) => {
      const idx = THEME_ORDER.indexOf(prev);
      return THEME_ORDER[(idx + 1) % THEME_ORDER.length];
    });
  }, []);

  const value = useMemo(() => {
    const idx = THEME_ORDER.indexOf(theme);
    const nextTheme = THEME_ORDER[(idx + 1) % THEME_ORDER.length];
    return {
      theme,
      isLight: theme !== 'dark',
      label: THEME_LABELS[theme],
      nextTheme,
      nextLabel: THEME_LABELS[nextTheme],
      setTheme,
      toggleTheme,
    };
  }, [theme, setTheme, toggleTheme]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}
