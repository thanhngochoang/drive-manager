import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { renderApp } from '@/test/renderApp';

it('phóng to ảnh, tải bản nét khi cần, rồi đưa về vừa khung', async () => {
  const { user, openPage, service } = await renderApp();
  const large = vi.spyOn(service, 'getLargeImage').mockResolvedValue('data:image/png;base64,AAAA');
  await openPage('Folder');
  await user.type(screen.getByRole('searchbox', { name: 'Tìm theo tên' }), 'langbiang');
  await user.click(await screen.findByRole('button', { name: 'langbiang.jpg' }));
  const toolbar = within(await screen.findByRole('toolbar', { name: 'Phóng to ảnh' }));
  expect(toolbar.getByText('100%')).toBeVisible();
  expect(toolbar.getByRole('button', { name: 'Thu nhỏ' })).toBeDisabled();
  expect(large).not.toHaveBeenCalled();

  await user.click(toolbar.getByRole('button', { name: 'Phóng to' }));
  expect(toolbar.getByText('150%')).toBeVisible();
  await waitFor(() => { expect(screen.getByRole('img', { name: 'Xem trước langbiang.jpg' })).toHaveAttribute('src', 'data:image/png;base64,AAAA'); });
  await user.click(toolbar.getByRole('button', { name: 'Vừa khung' }));
  expect(toolbar.getByText('100%')).toBeVisible();

  const area = screen.getByRole('group', { name: 'Vùng xem ảnh' });
  await user.dblClick(area);
  expect(toolbar.getByText('300%')).toBeVisible();
  fireEvent.wheel(area, { deltaY: 5000, ctrlKey: true });
  expect(toolbar.getByText('100%')).toBeVisible();
  fireEvent.keyDown(area, { key: '+' });
  expect(toolbar.getByText('150%')).toBeVisible();
  expect(large).toHaveBeenCalledTimes(1);
});
