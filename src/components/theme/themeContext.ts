import { createContext, use } from 'react';
import type { ThemeChoice } from '@/lib/theme';

interface ThemeState {
  choice: ThemeChoice;
  setChoice: (choice: ThemeChoice) => void;
}

export const ThemeContext = createContext<ThemeState | null>(null);

export function useTheme(): ThemeState {
  const theme = use(ThemeContext);
  if (theme === null) throw new Error('useTheme cần nằm trong ThemeProvider');
  return theme;
}
