import { screen, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { renderApp } from '@/test/renderApp';

const WEDDING = 'video-cuoi.mp4';

it('mở thông tin từ hộp xem trước, đóng thì vẫn còn bản xem trước', async () => {
  const { user, openPage } = await renderApp();
  await openPage('File nặng');
  await user.click(await screen.findByRole('button', { name: WEDDING }));
  await user.click(await screen.findByRole('button', { name: 'Thông tin' }));
  const dialog = await screen.findByRole('dialog', { name: 'Thông tin' });
  expect(within(dialog).getByText('Video MP4')).toBeVisible();
  expect(await within(dialog).findByText('1920 × 1080 px')).toBeVisible();
  await user.keyboard('{Escape}');
  expect(screen.queryByRole('dialog', { name: 'Thông tin' })).toBeNull();
  expect(screen.getByRole('dialog', { name: WEDDING })).toBeVisible();
});

it('mất mạng vẫn hiện phần đã biết; bấm vị trí thì mở folder đó', async () => {
  const { user, openPage, service } = await renderApp();
  vi.spyOn(service, 'getItemDetails').mockRejectedValue({ code: 'Offline', detail: '' });
  await openPage('File nặng');
  const row = (await screen.findByRole('button', { name: WEDDING })).closest<HTMLElement>('[role="row"]');
  await user.pointer({ target: row as HTMLElement, keys: '[MouseRight]' });
  await user.click(await screen.findByRole('menuitem', { name: 'Thông tin' }));
  const dialog = await screen.findByRole('dialog', { name: 'Thông tin' });
  expect(await within(dialog).findByRole('alert')).toBeVisible();
  await user.click(within(dialog).getByRole('button', { name: 'Đám cưới' }));
  expect(await screen.findByRole('heading', { name: 'Folder nặng' })).toBeVisible();
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('bấm tên ảnh trong thùng rác thì xem được', async () => {
  const { user, openPage } = await renderApp();
  await openPage('Thùng rác');
  await user.click(await screen.findByRole('button', { name: 'anh-mo.jpg' }));
  const dialog = await screen.findByRole('dialog', { name: 'anh-mo.jpg' });
  expect(await within(dialog).findByRole('img', { name: 'Xem trước anh-mo.jpg' })).toBeVisible();
});

it('mở folder đã xoá để xem ảnh bên trong, breadcrumb đưa về thùng rác', async () => {
  const { user, openPage, service } = await renderApp();
  await service.trashItems(['wedding']);
  await openPage('Thùng rác');
  await user.click(await screen.findByRole('button', { name: 'Đám cưới' }));
  await user.click(await screen.findByRole('button', { name: WEDDING }));
  expect(await screen.findByRole('dialog', { name: WEDDING })).toBeVisible();
  await user.keyboard('{Escape}');
  expect(screen.queryByRole('checkbox')).toBeNull();
  await user.click(within(screen.getByRole('navigation', { name: 'Vị trí' })).getByRole('button', { name: 'Thùng rác' }));
  expect(await screen.findByRole('button', { name: 'anh-mo.jpg' })).toBeVisible();
});
