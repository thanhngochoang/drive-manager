import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { TooltipProvider } from '@/ui/Tooltip';
import { PathBreadcrumb } from './PathBreadcrumb';

const segments = ['Drive của tôi', 'A', 'B', 'C', 'D'].map((name) => ({ id: name, name }));

function renderPath(count: number) {
  const onSelect = vi.fn();
  render(<TooltipProvider><PathBreadcrumb segments={segments.slice(0, count)} onSelect={onSelect} /></TooltipProvider>);
  return onSelect;
}

it('hiện đủ khi đường dẫn ngắn', () => {
  renderPath(3);
  expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual(['Drive của tôi', 'A', 'B']);
});

it('gộp phần giữa, giữ đoạn đầu và folder chứa file, mở được đoạn bị ẩn', async () => {
  const user = userEvent.setup();
  const onSelect = renderPath(5);
  expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual(['Drive của tôi', '…', 'C', 'D']);
  await user.click(screen.getByRole('button', { name: 'Hiện 2 folder bị ẩn' }));
  await user.click(await screen.findByRole('menuitem', { name: 'B' }));
  expect(onSelect).toHaveBeenCalledWith('B');
});
