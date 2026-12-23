import { screen, waitFor, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { renderApp } from '@/test/renderApp';

it('xem folder dạng lưới ảnh, chọn và mở được, nhớ kiểu xem sang folder khác', async () => {
  const { user, openPage, service } = await renderApp();
  const thumbnail = vi.spyOn(service, 'getThumbnail');
  await openPage('Folder nặng');
  await user.click(await screen.findByRole('radio', { name: 'Lưới' }));
  await user.click(await screen.findByRole('button', { name: 'Video' }));
  await user.click(await screen.findByRole('button', { name: 'Đám cưới' }));
  const file = await screen.findByRole('button', { name: 'video-cuoi.mp4' });
  await waitFor(() => { expect(file.querySelector('img')).not.toBeNull(); });
  // Folder thì không có ảnh để hỏi
  expect(thumbnail.mock.calls.flat()).not.toContain('wedding');

  await user.click(screen.getByRole('checkbox', { name: 'Chọn video-cuoi.mp4' }));
  expect(screen.getByRole('region', { name: 'Mục đã chọn' })).toHaveTextContent('Đã chọn 1');
  await user.pointer({ target: file, keys: '[MouseRight]' });
  expect(within(await screen.findByRole('menu')).getByRole('menuitem', { name: 'Vào thùng rác' })).toBeVisible();
  await user.keyboard('{Escape}');
  await user.click(file);
  expect(await screen.findByRole('dialog', { name: 'video-cuoi.mp4' })).toBeVisible();
});

it('xếp folder theo tên, bấm tiêu đề cột để đảo, nhớ sang folder khác', async () => {
  const { user, openPage } = await renderApp();
  await openPage('Folder nặng');
  const names = () => screen.getAllByRole('checkbox', { name: /^Chọn (?!tất cả)/ }).map((box) => box.getAttribute('aria-label')?.slice(5));
  await screen.findByRole('checkbox', { name: 'Chọn Video' });
  expect(names()[0]).toBe('Video');
  await user.click(screen.getByRole('combobox', { name: 'Sắp xếp' }));
  await user.click(await screen.findByRole('option', { name: 'Tên A đến Z' }));
  await waitFor(() => { expect(names()[0]).toBe('Ảnh'); });
  await user.click(screen.getByRole('button', { name: 'Tên' }));
  await waitFor(() => { expect(names()[0]).toBe('Video'); });
  await user.click(screen.getByRole('button', { name: 'Video' }));
  await screen.findByRole('button', { name: 'Đám cưới' });
  expect(screen.getByRole('combobox', { name: 'Sắp xếp' })).toHaveTextContent('Tên Z đến A');
});

it('trang Folder xếp theo tên, mở folder từ menu thì vẫn ở trang đó', async () => {
  const { user, openPage } = await renderApp();
  await openPage('Folder');
  await screen.findByRole('checkbox', { name: 'Chọn Video' });
  expect(screen.getByRole('combobox', { name: 'Sắp xếp' })).toHaveTextContent('Tên A đến Z');
  await user.pointer({ target: screen.getByRole('button', { name: 'Video' }), keys: '[MouseRight]' });
  await user.click(await screen.findByRole('menuitem', { name: 'Mở folder' }));
  await screen.findByRole('button', { name: 'Đám cưới' });
  expect(screen.getByRole('heading', { name: 'Folder' })).toBeVisible();
  await openPage('Folder nặng');
  expect(screen.getByRole('combobox', { name: 'Sắp xếp' })).toHaveTextContent('Nặng nhất trước');
});

it('tìm theo tên trong folder đang mở và folder con, hiện vị trí từng mục', async () => {
  const { user, openPage } = await renderApp();
  await openPage('Folder');
  await user.click(await screen.findByRole('radio', { name: 'Sơ đồ' }));
  await user.type(screen.getByRole('searchbox', { name: 'Tìm theo tên' }), 'cuoi');
  // Đang xem sơ đồ thì kết quả vẫn hiện dạng danh sách
  const row = (await screen.findByRole('button', { name: 'video-cuoi.mp4' })).closest<HTMLElement>('[role="row"]');
  expect(within(row as HTMLElement).getByRole('button', { name: 'Đám cưới' })).toBeVisible();
  await user.type(screen.getByRole('searchbox', { name: 'Tìm theo tên' }), 'xyz');
  expect(await screen.findByText('Không có tên nào khớp')).toBeVisible();
  await user.clear(screen.getByRole('searchbox', { name: 'Tìm theo tên' }));
  expect(await screen.findByRole('tree')).toBeVisible();
  await openPage('Folder nặng');
  expect(screen.queryByRole('searchbox')).toBeNull();
});
