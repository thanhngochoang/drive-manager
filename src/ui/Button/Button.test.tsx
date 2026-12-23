import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { Button } from './Button';

it('không bấm được khi đang xử lý', async () => {
  const onClick = vi.fn();
  render(<Button loading onClick={onClick}>Lưu</Button>);
  const button = screen.getByRole('button', { name: 'Lưu' });
  await userEvent.click(button);
  expect(button).toBeDisabled();
  expect(onClick).not.toHaveBeenCalled();
});
