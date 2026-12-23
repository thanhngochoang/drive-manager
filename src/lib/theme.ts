export const THEME_CHOICES = [
  { value: 'system', label: 'Theo hệ thống' },
  { value: 'light', label: 'Sáng' },
  { value: 'dark', label: 'Tối' },
  { value: 'dracula', label: 'Dracula' },
] as const;

export type ThemeChoice = (typeof THEME_CHOICES)[number]['value'];
type Theme = Exclude<ThemeChoice, 'system'>;

const STORAGE_KEY = 'drive-manager.theme';

export function isThemeChoice(value: unknown): value is ThemeChoice {
  return THEME_CHOICES.some((choice) => choice.value === value);
}

export function loadThemeChoice(): ThemeChoice {
  const stored = localStorage.getItem(STORAGE_KEY);
  return isThemeChoice(stored) ? stored : 'system';
}

export function saveThemeChoice(choice: ThemeChoice): void {
  localStorage.setItem(STORAGE_KEY, choice);
}

export function resolveTheme(choice: ThemeChoice, systemIsDark: boolean): Theme {
  if (choice !== 'system') return choice;
  return systemIsDark ? 'dark' : 'light';
}

export function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
}
