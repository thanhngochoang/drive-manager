import { useLayoutEffect, useMemo, useState, type ReactNode } from 'react';
import { applyTheme, loadThemeChoice, resolveTheme, saveThemeChoice, type ThemeChoice } from '@/lib/theme';
import { ThemeContext } from './themeContext';

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [choice, setChoice] = useState<ThemeChoice>(loadThemeChoice);

  useLayoutEffect(() => {
    const system = matchMedia('(prefers-color-scheme: dark)');
    const update = () => { applyTheme(resolveTheme(choice, system.matches)); };
    update();
    system.addEventListener('change', update);
    return () => { system.removeEventListener('change', update); };
  }, [choice]);

  const value = useMemo(() => ({
    choice,
    setChoice: (next: ThemeChoice) => { saveThemeChoice(next); setChoice(next); },
  }), [choice]);
  return <ThemeContext value={value}>{children}</ThemeContext>;
}
