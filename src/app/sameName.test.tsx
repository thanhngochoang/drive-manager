import { screen, waitFor, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { renderApp } from '@/test/renderApp';

async function openTab() {
  const app = await renderApp();
  const merge = vi.spyOn(app.service, 'mergeFolders');
  await app.openPage('File trùng');
  await app.user.click(await screen.findByRole('radio', { name: 'Folder trùng tên' }));
  const group = within(await screen.findByRole('group', { name: 'Folder trùng Đà Lạt' }));
  const confirm = async () => {
    const dialog = within(await screen.findByRole('dialog', { name: 'Gộp các folder trùng tên?' }));
    await waitFor(() => { expect(dialog.getByRole('button', { name: 'Gộp folder' })).toBeEnabled(); });
    await app.user.click(dialog.getByRole('button', { name: 'Gộp folder' }));
  };
  return { ...app, merge, group, confirm };
}

it('chọn folder trùng muốn gộp và folder muốn giữ', async () => {
  const { user, merge, group, confirm } = await openTab();
  // Folder nhiều mục nhất đứng đầu và được giữ sẵn
  expect(group.getByRole('checkbox', { name: 'Gộp Đà Lạt, 2 file' })).toBeDisabled();
  await user.click(group.getAllByRole('button', { name: 'Giữ Đà Lạt, 1 file' })[0] as HTMLElement);
  await user.click(group.getByRole('checkbox', { name: 'Gộp Đà Lạt, 2 file' }));
  expect(group.getByRole('checkbox', { name: 'Chọn cả nhóm Đà Lạt' })).toHaveAttribute('aria-checked', 'mixed');
  await user.click(within(screen.getByRole('region', { name: 'Mục đã chọn' })).getByRole('button', { name: 'Gộp' }));
  await confirm();
  expect(merge).toHaveBeenCalledWith([{ keepId: 'trip-2', folderIds: ['trip-2', 'trip-1'] }], expect.any(Function));
  // Còn hai folder cùng tên vì một cái không được chọn
  expect(await screen.findByText('Đã gộp 1 folder trùng tên')).toBeVisible();
  await waitFor(() => { expect(group.getByText('2 folder')).toBeVisible(); });
  expect(screen.queryByRole('region', { name: 'Mục đã chọn' })).toBeNull();
});

it('tự gộp tất cả folder trùng tên', async () => {
  const { user, merge, confirm } = await openTab();
  await user.click(screen.getByRole('button', { name: 'Tự gộp tất cả' }));
  await confirm();
  expect(merge).toHaveBeenCalledWith([{ keepId: 'trip-1', folderIds: ['trip-1', 'trip-2', 'trip-3'] }], expect.any(Function));
  expect(await screen.findByText('Không có folder trùng tên')).toBeVisible();
  await user.click(screen.getByRole('radio', { name: 'Từng file' }));
  expect(await screen.findByRole('button', { name: 'Chọn tất cả bản thừa' })).toBeVisible();
});

it('tick đầu nhóm thì chọn hoặc bỏ cả nhóm', async () => {
  const { user, group } = await openTab();
  const all = group.getByRole('checkbox', { name: 'Chọn cả nhóm Đà Lạt' });
  await user.click(all);
  expect(screen.getByRole('region', { name: 'Mục đã chọn' })).toHaveTextContent('Đã chọn 2');
  await user.click(all);
  expect(screen.queryByRole('region', { name: 'Mục đã chọn' })).toBeNull();
});
