import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { FileDrag } from '@/types/drive';
import { renderApp } from '@/test/renderApp';

const WEDDING = 'video-cuoi.mp4';

type App = Awaited<ReturnType<typeof renderApp>>;

async function openMenu({ user }: App, rowName: string) {
  const row = (await screen.findByRole('button', { name: rowName })).closest<HTMLElement>('[role="row"]');
  if (row === null) throw new Error('không thấy hàng');
  await user.pointer({ target: row, keys: '[MouseRight]' });
  return screen.findByRole('menu');
}

describe('Menu chuột phải', () => {
  it('chuyển file sang folder khác rồi hoàn tác', async () => {
    const app = await renderApp();
    const { user, openPage, service } = app;
    const move = vi.spyOn(service, 'moveItems');
    await openPage('File nặng');
    await user.click(within(await openMenu(app, WEDDING)).getByRole('menuitem', { name: 'Di chuyển…' }));
    const dialog = await screen.findByRole('dialog', { name: `Chuyển ${WEDDING}` });
    const confirm = within(dialog).getByRole('button', { name: 'Chuyển vào đây' });
    for (const name of ['Video', 'Đám cưới']) await user.click(await within(dialog).findByRole('button', { name: new RegExp(`^${name}`) }));
    expect(await within(dialog).findByText('Các mục đang nằm ở đây rồi. Hãy mở folder khác.')).toBeVisible();
    expect(confirm).toBeDisabled();

    await user.click(within(dialog).getByRole('button', { name: 'Drive của tôi' }));
    await user.click(await within(dialog).findByRole('button', { name: /^Công việc/ }));
    await waitFor(() => { expect(confirm).toBeEnabled(); });
    await user.click(confirm);
    expect(await screen.findByText('Đã chuyển 1 mục vào Công việc')).toBeVisible();
    expect(move).toHaveBeenLastCalledWith([`wedding/${WEDDING}/1015`], expect.any(String), expect.any(Function));

    await user.click(screen.getByRole('button', { name: 'Hoàn tác' }));
    expect(await screen.findByText('Đã chuyển về chỗ cũ')).toBeVisible();
    expect(move).toHaveBeenLastCalledWith([`wedding/${WEDDING}/1015`], 'wedding', expect.any(Function));
  });

  it('đưa file ngoài folder của mình vào Drive, có cảnh báo và không có hoàn tác', async () => {
    const app = await renderApp();
    const { user, openPage } = app;
    await openPage('Folder nặng');
    await user.click(await screen.findByRole('button', { name: 'Ngoài folder của bạn' }));
    await user.click(within(await openMenu(app, 'tai-lieu-nhom.pdf')).getByRole('menuitem', { name: 'Di chuyển…' }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Đang nằm trong folder của người khác');
    const confirm = within(dialog).getByRole('button', { name: 'Chuyển vào đây' });
    await waitFor(() => { expect(confirm).toBeEnabled(); });
    await user.click(confirm);
    expect(await screen.findByText('Đã chuyển 1 mục vào Drive của tôi')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Hoàn tác' })).toBeNull();
  });

  it('bấm vào mục đang chọn thì tác động cả lựa chọn', async () => {
    const app = await renderApp();
    const { user, openPage, service } = app;
    const download = vi.spyOn(service, 'downloadItems');
    await openPage('File nặng');
    const boxes = (await screen.findAllByRole('checkbox')).slice(1, 3);
    for (const box of boxes) await user.click(box);
    const name = boxes[0]?.getAttribute('aria-label')?.replace('Chọn ', '') ?? '';
    const menu = await openMenu(app, name);
    expect(menu).toHaveTextContent('2 mục đã chọn');
    await user.click(within(menu).getByRole('menuitem', { name: 'Tải xuống' }));
    expect(download.mock.calls[0]?.[0]).toHaveLength(2);
    expect(await screen.findByText('Đã tải xong 2 mục')).toBeVisible();
  });
});

describe('Xem trước', () => {
  it('bấm tên file để xem, đóng khi đang tải thì dừng việc tải', async () => {
    const { user, openPage, service } = await renderApp();
    const cancel = vi.spyOn(service, 'cancelPreview');
    await openPage('File nặng');
    await user.click(await screen.findByRole('button', { name: WEDDING }));
    const video = await screen.findByLabelText<HTMLVideoElement>(`Video ${WEDDING}`);
    expect(video.src).toContain(encodeURIComponent(`wedding/${WEDDING}`));
    fireEvent.error(video);
    expect(await screen.findByText('Không phát được video này')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(screen.getByLabelText<HTMLVideoElement>(`Video ${WEDDING}`).src).not.toBe('');
    await user.keyboard('{Escape}');
    // Video tải dần khi xem nên đóng là phải dừng
    expect(cancel).toHaveBeenCalledOnce();

    vi.spyOn(service, 'previewFile').mockReturnValue(new Promise(() => undefined));
    await user.click(screen.getAllByRole('button', { name: /\.(zip|rar)$/ })[0] as HTMLElement);
    expect(await screen.findByText('Đang mở bản xem trước…')).toBeVisible();
    await user.keyboard('{Escape}');
    expect(cancel).toHaveBeenCalledTimes(2);
  });
});

describe('Tải lên', () => {
  it('kéo thả vào folder đang mở rồi thấy file mới', async () => {
    let drag: (event: FileDrag) => void = () => undefined;
    const app = await renderApp({ onDragHandler: (handler) => { drag = handler; } });
    const { user, openPage } = app;
    const upload = vi.spyOn(app.service, 'startUpload');
    await openPage('Folder nặng');
    await user.click(await screen.findByRole('button', { name: 'Công việc' }));
    drag({ phase: 'enter', count: 1 });
    expect(await screen.findByText('Thả để tải 1 mục lên Drive')).toBeVisible();
    const draft = await app.service.pickUpload(false);
    if (draft) drag({ phase: 'drop', draft });
    const dialog = await screen.findByRole('dialog', { name: 'Tải 2 mục lên đâu?' });
    await waitFor(() => { expect(within(dialog).getByText('Công việc')).toHaveAttribute('aria-current', 'location'); });
    await user.click(within(dialog).getByRole('button', { name: 'Folder mới' }));
    await user.type(within(dialog).getByRole('textbox', { name: 'Tên folder mới' }), 'Báo giá{Enter}');
    await waitFor(() => { expect(within(dialog).getByText('Báo giá')).toHaveAttribute('aria-current', 'location'); });
    expect(within(dialog).getByRole('radio', { name: 'Giữ bản mới hơn' })).toBeChecked();
    await user.click(within(dialog).getByRole('radio', { name: 'Giữ cả hai' }));
    await user.click(within(dialog).getByRole('button', { name: 'Tải lên đây' }));
    expect(upload).toHaveBeenCalledWith(expect.anything(), expect.stringContaining('Báo giá'), 'keepBoth');
    expect(await screen.findByText('Đã tải xong 2 mục')).toBeVisible();
    await user.click(await screen.findByRole('button', { name: 'Báo giá' }));
    expect(await screen.findByRole('button', { name: 'anh-bia.psd' })).toBeVisible();
  });

  it('bấm tải lần nữa khi đang tải thì không tạo thêm', async () => {
    const app = await renderApp({ latency: 20 });
    await app.openPage('File nặng');
    for (let time = 0; time < 2; time += 1) {
      await app.user.click(within(await openMenu(app, WEDDING)).getByRole('menuitem', { name: 'Tải xuống' }));
    }
    expect(await screen.findByText('Bỏ qua 1 mục trùng')).toBeVisible();
    expect(screen.getAllByRole('button', { name: `Huỷ tải ${WEDDING}` })).toHaveLength(1);
  });

  it('lỗi thì báo lý do và thử lại được', async () => {
    const id = `wedding/${WEDDING}/1015`;
    const app = await renderApp({ failIds: [id] });
    await app.openPage('File nặng');
    await app.user.click(within(await openMenu(app, WEDDING)).getByRole('menuitem', { name: 'Tải xuống' }));
    const panel = await screen.findByRole('region', { name: 'Tải xuống và tải lên' });
    expect(await within(panel).findByText('1 mục lỗi')).toBeVisible();
    await app.user.click(within(panel).getByRole('button', { name: `Thử lại ${WEDDING}` }));
    expect(await within(panel).findByText('Đã tải xong 1 mục')).toBeVisible();
    await app.user.click(within(panel).getByRole('button', { name: 'Xoá mục đã xong' }));
    await waitFor(() => { expect(screen.queryByRole('region', { name: 'Tải xuống và tải lên' })).toBeNull(); });
  });
});

describe('Cài đặt', () => {
  it('đổi thư mục tải về và nhớ lựa chọn', async () => {
    const { user } = await renderApp();
    const open = async () => {
      await user.click(screen.getByRole('button', { name: /^Tài khoản/ }));
      await user.click(await screen.findByRole('menuitem', { name: 'Cài đặt…' }));
    };
    await open();
    expect(await screen.findByText('/Users/thu/Downloads')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Đổi…' }));
    expect(await screen.findByText('/Users/thu/Documents/Từ Drive')).toBeVisible();
    await user.keyboard('{Escape}');
    await open();
    expect(await screen.findByText('/Users/thu/Documents/Từ Drive')).toBeVisible();
  });
});

describe('Kết quả đã lưu', () => {
  it('vào app ngay rồi chỉ hỏi phần thay đổi', async () => {
    const { service } = await renderApp({ scanned: true, onCreated: (created) => { vi.spyOn(created, 'startScan'); } });
    await waitFor(() => { expect(service.startScan).toHaveBeenCalledExactlyOnceWith(false, expect.any(Function)); });
    expect(await screen.findByText(/^Cập nhật lúc \d{2}:\d{2}$/)).toBeVisible();
  });
});
