import { screen, waitFor, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import { renderApp } from '@/test/renderApp';

async function openMerge(name: string, options?: Parameters<typeof renderApp>[0]) {
  const app = await renderApp(options);
  await app.openPage('Folder');
  await app.user.pointer({ target: await screen.findByRole('button', { name }), keys: '[MouseRight]' });
  await app.user.click(await screen.findByRole('menuitem', { name: 'Gộp folder trùng tên…' }));
  return app;
}

it('gộp mọi folder trùng tên bên trong một folder', async () => {
  const { user, service } = await openMerge('Video');
  const dialog = await screen.findByRole('dialog', { name: 'Gộp các folder trùng tên?' });
  const row = within(await within(dialog).findByRole('list', { name: 'Các folder sẽ gộp' })).getByText('Đà Lạt').closest('li');
  expect(row).toHaveTextContent('3 folder');
  expect(within(dialog).getByText('Có 1 folder đang chia sẻ')).toBeVisible();
  await user.click(within(dialog).getByRole('button', { name: 'Gộp folder' }));
  expect(await screen.findByText('Đã gộp 2 folder trùng tên')).toBeVisible();
  const sort = { key: 'name', descending: false } as const;
  const { items } = (await service.listFolder('travel', sort, 0, 50)).children;
  expect(items.filter((item) => item.name === 'Đà Lạt').map((item) => item.fileCount)).toEqual([4]);
});

it('không có gì để gộp thì nói rõ', async () => {
  const { user } = await openMerge('Ảnh');
  const dialog = await screen.findByRole('dialog', { name: 'Không có folder trùng tên' });
  expect(within(dialog).queryByRole('button', { name: 'Gộp folder' })).toBeNull();
  await user.click(within(dialog).getByText('Đóng'));
  await waitFor(() => { expect(screen.queryByRole('dialog')).toBeNull(); });
});

it('báo mục không gộp được', async () => {
  const { user } = await openMerge('Video', { failIds: ['trip-3'] });
  await user.click(await screen.findByRole('button', { name: 'Gộp folder' }));
  expect(await screen.findByRole('dialog', { name: '1 mục chưa gộp được' })).toBeVisible();
});

it('gộp các folder tự chọn, dù khác tên, vào folder muốn giữ', async () => {
  const { user, openPage, service } = await renderApp();
  await openPage('Folder');
  await user.click(await screen.findByRole('checkbox', { name: 'Chọn Ảnh' }));
  const actions = within(screen.getByRole('region', { name: 'Mục đã chọn' }));
  expect(actions.queryByRole('button', { name: 'Gộp' })).toBeNull();
  await user.click(screen.getByRole('checkbox', { name: 'Chọn Công việc' }));
  await user.click(screen.getByRole('checkbox', { name: 'Chọn Thư mục trống' }));
  await user.click(actions.getByRole('button', { name: 'Gộp' }));
  const dialog = within(await screen.findByRole('dialog', { name: 'Gộp 3 folder thành một?' }));
  await user.click(await dialog.findByRole('radio', { name: 'Giữ Thư mục trống' }));
  await waitFor(() => { expect(dialog.getByRole('button', { name: 'Gộp folder' })).toBeEnabled(); });
  await user.click(dialog.getByRole('button', { name: 'Gộp folder' }));
  expect(await screen.findByText('Đã gộp 2 folder vào Thư mục trống')).toBeVisible();
  const sort = { key: 'name', descending: false } as const;
  const { items } = (await service.listFolder('empty', sort, 0, 50)).children;
  expect(items.map((item) => item.name)).toEqual(expect.arrayContaining(['2024', '2025', 'Dự án A', 'bao-cao-quy-3.pdf']));
  await waitFor(() => { expect(screen.queryByRole('checkbox', { name: 'Chọn Công việc' })).toBeNull(); });
});
