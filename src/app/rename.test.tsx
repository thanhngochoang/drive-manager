import { screen, waitFor, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import { renderApp } from '@/test/renderApp';

async function openRename(name: string) {
  const app = await renderApp();
  await app.openPage('Folder');
  await app.user.pointer({ target: await screen.findByRole('button', { name }), keys: '[MouseRight]' });
  await app.user.click(await screen.findByRole('menuitem', { name: 'Đổi tên…' }));
  return { ...app, input: await screen.findByRole('textbox', { name: 'Tên mới' }) };
}

it('đổi tên file, chọn sẵn phần trước đuôi', async () => {
  const { user, input } = await openRename('podcast-tap-12.mp3');
  expect(input).toHaveFocus();
  await waitFor(() => { expect((input as HTMLInputElement).selectionEnd).toBe('podcast-tap-12'.length); });
  expect(screen.getByRole('button', { name: 'Đổi tên' })).toBeDisabled();
  await user.keyboard('tap-moi');
  expect(input).toHaveValue('tap-moi.mp3');
  await user.keyboard('{Enter}');
  expect(await screen.findByText('Đã đổi tên thành tap-moi.mp3')).toBeVisible();
  expect(await screen.findByRole('button', { name: 'tap-moi.mp3' })).toBeVisible();
});

it('không cho trùng tên trong cùng folder, và nhắc khi mất đuôi file', async () => {
  const { user, input } = await openRename('Video');
  await user.clear(input);
  await user.type(input, 'Ảnh{Enter}');
  const dialog = screen.getByRole('dialog', { name: 'Đổi tên folder' });
  expect(await within(dialog).findByText('Trong folder này đã có tên đó')).toBeVisible();
  await user.click(within(dialog).getByRole('button', { name: 'Huỷ' }));
  await waitFor(() => { expect(screen.queryByRole('dialog')).toBeNull(); });
  await user.pointer({ target: screen.getByRole('button', { name: 'podcast-tap-12.mp3' }), keys: '[MouseRight]' });
  await user.click(await screen.findByRole('menuitem', { name: 'Đổi tên…' }));
  await user.clear(await screen.findByRole('textbox', { name: 'Tên mới' }));
  await user.type(screen.getByRole('textbox', { name: 'Tên mới' }), 'nhac');
  expect(screen.getByText('Tên mới không còn đuôi .mp3')).toBeVisible();
});
