import { expect, it } from 'vitest';
import { loadThemeChoice, resolveTheme, saveThemeChoice } from './theme';

it('nhớ lựa chọn và bỏ qua giá trị hỏng', () => {
  expect(loadThemeChoice()).toBe('system');
  saveThemeChoice('dracula');
  expect(loadThemeChoice()).toBe('dracula');
  localStorage.setItem('drive-manager.theme', 'neon');
  expect(loadThemeChoice()).toBe('system');
});

it('theo hệ thống chỉ dùng Sáng hoặc Tối', () => {
  expect(resolveTheme('system', true)).toBe('dark');
  expect(resolveTheme('system', false)).toBe('light');
  expect(resolveTheme('dracula', false)).toBe('dracula');
});
