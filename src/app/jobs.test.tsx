import { act, screen, waitFor, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import type { OnProgress } from '@/services/driveService';
import { renderApp } from '@/test/renderApp';
import type { BatchResult } from '@/types/drive';

it('xoá chạy nền, việc sau xếp hàng, bỏ được việc đang chờ', async () => {
  const { user, openPage, service } = await renderApp();
  let report: OnProgress = () => undefined;
  let finish: (result: BatchResult) => void = () => undefined;
  const trash = vi.spyOn(service, 'trashItems').mockImplementation((_ids, onProgress) => {
    if (onProgress) report = onProgress;
    return new Promise((resolve) => { finish = resolve; });
  });
  const remove = async (name: string) => {
    await user.click(await screen.findByRole('checkbox', { name: `Chọn ${name}` }));
    await user.click(screen.getByRole('button', { name: 'Vào thùng rác' }));
    const confirm = within(await screen.findByRole('dialog')).getByRole('button', { name: 'Vào thùng rác' });
    await waitFor(() => { expect(confirm).toBeEnabled(); });
    await user.click(confirm);
    await waitFor(() => { expect(screen.queryByRole('dialog')).toBeNull(); });
  };
  await openPage('File nặng');
  await remove('video-cuoi.mp4');
  const panel = screen.getByRole('region', { name: 'Việc đang chạy' });
  act(() => { report({ done: 12, failed: 1, total: 40 }); });
  expect(within(panel).getByText('Đã xoá 12/40 mục, 1 mục lỗi')).toBeVisible();
  // Mục đang xoá không chọn lại được
  expect(screen.getByRole('checkbox', { name: 'Chọn video-cuoi.mp4' })).toBeDisabled();

  await remove('da-lat.mp4');
  await remove('backup-2022.zip');
  expect(within(panel).getAllByText('Đang chờ: xoá 1 mục')).toHaveLength(2);
  expect(trash).toHaveBeenCalledTimes(1);
  const [cancel] = within(panel).getAllByRole('button', { name: 'Bỏ việc xoá đang chờ' });
  if (cancel) await user.click(cancel);
  expect(screen.getByRole('checkbox', { name: 'Chọn da-lat.mp4' })).toBeEnabled();

  // Sang trang khác vẫn chạy tiếp và vẫn báo kết quả; chưa xong thì không cho dọn sạch thùng rác
  await openPage('Thùng rác');
  expect(await screen.findByRole('button', { name: 'Dọn sạch thùng rác' })).toBeDisabled();
  await act(async () => { finish({ succeeded: ['a'], failed: [], leftBehind: [] }); await Promise.resolve(); });
  expect(await screen.findByText('Đã chuyển 1 mục vào thùng rác')).toBeVisible();
  await waitFor(() => { expect(trash).toHaveBeenCalledTimes(2); });
  expect(trash.mock.lastCall?.[0][0]).toContain('backup-2022.zip');
  await act(async () => { finish({ succeeded: ['b'], failed: [], leftBehind: [] }); await Promise.resolve(); });
  await waitFor(() => { expect(screen.queryByRole('region', { name: 'Việc đang chạy' })).toBeNull(); });
});
