import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderApp } from '@/test/renderApp';

const WEDDING = 'video-cuoi.mp4';

describe('File nặng', () => {
  it('chọn, xác nhận, xoá rồi hoàn tác', async () => {
    const { user, openPage, service } = await renderApp();
    const trash = vi.spyOn(service, 'trashItems');
    await openPage('File nặng');
    await user.click(await screen.findByRole('checkbox', { name: `Chọn ${WEDDING}` }));
    expect(screen.getByRole('region', { name: 'Mục đã chọn' })).toHaveTextContent('Đã chọn 1, 2,1 GB');

    await user.click(screen.getByRole('button', { name: 'Vào thùng rác' }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('Drive của tôi › Video › Đám cưới')).toBeVisible();
    expect(dialog).toHaveTextContent('Có 1 mục đang chia sẻ');
    expect(trash).not.toHaveBeenCalled();

    await user.click(within(dialog).getByRole('button', { name: 'Vào thùng rác' }));
    await waitFor(() => { expect(screen.queryByRole('checkbox', { name: `Chọn ${WEDDING}` })).toBeNull(); });
    expect(screen.queryByRole('region', { name: 'Mục đã chọn' })).toBeNull();

    await user.click(await screen.findByRole('button', { name: 'Hoàn tác' }));
    expect(await screen.findByRole('checkbox', { name: `Chọn ${WEDDING}` })).not.toBeChecked();
  });

  it('huỷ thì không xoá gì', async () => {
    const { user, openPage, service } = await renderApp();
    const trash = vi.spyOn(service, 'trashItems');
    await openPage('File nặng');
    await user.click(await screen.findByRole('checkbox', { name: `Chọn ${WEDDING}` }));
    await user.click(screen.getByRole('button', { name: 'Vào thùng rác' }));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Huỷ' }));
    expect(trash).not.toHaveBeenCalled();
    expect(screen.getByRole('checkbox', { name: `Chọn ${WEDDING}` })).toBeChecked();
  });

  it('đổi bộ lọc thì bỏ chọn', async () => {
    const { user, openPage } = await renderApp();
    await openPage('File nặng');
    await user.click(await screen.findByRole('checkbox', { name: `Chọn ${WEDDING}` }));
    await user.type(screen.getByRole('searchbox', { name: 'Tìm theo tên' }), 'zip');
    await waitFor(() => { expect(screen.queryByRole('region', { name: 'Mục đã chọn' })).toBeNull(); });
  });

  it('báo từng mục lỗi và giữ nguyên lựa chọn đó', async () => {
    const id = `wedding/${WEDDING}/1015`;
    const { user, openPage } = await renderApp({ failIds: [id] });
    await openPage('File nặng');
    await user.click(await screen.findByRole('checkbox', { name: `Chọn ${WEDDING}` }));
    await user.click(screen.getByRole('button', { name: 'Vào thùng rác' }));
    const confirm = within(await screen.findByRole('dialog')).getByRole('button', { name: 'Vào thùng rác' });
    await waitFor(() => { expect(confirm).toBeEnabled(); });
    await user.click(confirm);
    const failure = await screen.findByRole('dialog', { name: '1 mục chưa xoá được' });
    expect(failure).toHaveTextContent('Bạn không có quyền với mục này');
    await user.click(within(failure).getByRole('button', { name: 'Đã hiểu' }));
    expect(screen.getByRole('checkbox', { name: `Chọn ${WEDDING}` })).toBeChecked();

    await user.click(screen.getByRole('button', { name: /^Tài khoản/ }));
    await user.click(await screen.findByRole('menuitem', { name: 'Nhật ký lỗi…' }));
    const log = await screen.findByRole('dialog', { name: 'Nhật ký lỗi' });
    expect(await within(log).findByText(WEDDING)).toBeVisible();
    expect(log).toHaveTextContent('Không xoá được');
    await user.click(within(log).getByRole('button', { name: 'Xoá nhật ký' }));
    expect(await within(log).findByText('Chưa có lỗi nào.')).toBeVisible();
  });
});

describe('File trùng', () => {
  it('đổi bản giữ và gửi đúng lựa chọn cho Rust', async () => {
    const { user, openPage, service } = await renderApp();
    const trash = vi.spyOn(service, 'trashDuplicates');
    await openPage('File trùng');
    const group = await screen.findByRole('group', { name: `Nhóm trùng ${WEDDING}` });
    expect(within(group).getByRole('checkbox', { name: `Chọn xoá ${WEDDING}` })).toBeDisabled();

    await user.click(within(group).getByRole('button', { name: 'Giữ bản video-cuoi (1).mp4' }));
    expect(within(group).getByRole('checkbox', { name: 'Chọn xoá video-cuoi (1).mp4' })).toBeDisabled();
    await user.click(within(group).getByRole('checkbox', { name: `Chọn xoá ${WEDDING}` }));

    await user.click(screen.getByRole('button', { name: 'Vào thùng rác' }));
    const confirm = within(await screen.findByRole('dialog')).getByRole('button', { name: 'Vào thùng rác' });
    await waitFor(() => { expect(confirm).toBeEnabled(); });
    await user.click(confirm);
    await waitFor(() => {
      expect(trash).toHaveBeenCalledWith([
        { keepId: 'old-pc/video-cuoi (1).mp4/1200', trashIds: [`wedding/${WEDDING}/1015`] },
      ], expect.any(Function));
    });
  });

  it('nhóm theo cặp folder: giữ một folder thì chọn hết bản trùng ở folder kia', async () => {
    const { user, openPage, service } = await renderApp();
    const trash = vi.spyOn(service, 'trashDuplicates');
    await openPage('File trùng');
    await user.click(await screen.findByRole('radio', { name: 'Cặp folder' }));
    const pair = (await screen.findByRole('button', { name: 'Giữ folder Đám cưới' })).closest<HTMLElement>('[role="group"]');
    if (pair === null) throw new Error('không thấy cặp folder');
    await user.click(within(pair).getByRole('button', { name: 'Xem file' }));
    expect(within(pair).getByRole('button', { name: WEDDING })).toBeVisible();
    const keep = within(pair).getByRole('button', { name: 'Giữ folder Đám cưới' });
    await user.click(keep);
    expect(keep).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('button', { name: 'Vào thùng rác' }));
    const confirm = within(await screen.findByRole('dialog')).getByRole('button', { name: 'Vào thùng rác' });
    await waitFor(() => { expect(confirm).toBeEnabled(); });
    await user.click(confirm);
    await waitFor(() => {
      expect(trash).toHaveBeenCalledWith([
        { keepId: `wedding/${WEDDING}/1015`, trashIds: ['old-pc/video-cuoi (1).mp4/1200'] },
      ], expect.any(Function));
    });
  });

  it('chọn tất cả bản thừa luôn chừa lại một bản mỗi nhóm', async () => {
    const { user, openPage } = await renderApp();
    await openPage('File trùng');
    await user.click(await screen.findByRole('button', { name: 'Chọn tất cả bản thừa' }));
    await screen.findByRole('region', { name: 'Mục đã chọn' });
    for (const group of screen.getAllByRole('group')) {
      const boxes = within(group).getAllByRole('checkbox');
      expect(boxes.filter((box) => box.getAttribute('aria-checked') === 'true')).toHaveLength(boxes.length - 1);
    }
  });
});

describe('Sơ đồ thư mục', () => {
  it('mở cấp 1 sẵn, bấm để mở nhánh, breadcrumb đổi theo', async () => {
    const { user, openPage } = await renderApp();
    await openPage('Folder');
    await user.click(screen.getByRole('radio', { name: 'Sơ đồ' }));
    const wedding = await screen.findByRole('treeitem', { name: /^Đám cưới/ });
    expect(wedding).toHaveAttribute('aria-expanded', 'false');
    await user.click(wedding);
    expect(await screen.findByRole('treeitem', { name: /^anh-cuoi\.rar/ })).toBeVisible();
    expect(wedding).toHaveAttribute('aria-selected', 'true');
    expect(within(screen.getByRole('navigation', { name: 'Vị trí' })).getByText('Đám cưới')).toHaveAttribute('aria-current', 'location');

    await user.keyboard('{ArrowLeft}');
    expect(screen.queryByRole('treeitem', { name: /^anh-cuoi\.rar/ })).toBeNull();
    await user.keyboard('{ArrowLeft}');
    expect(screen.getByRole('treeitem', { name: /^Video/ })).toHaveFocus();
  });

  it('hiện thêm các mục bị gộp', async () => {
    const { user, openPage } = await renderApp();
    await openPage('Folder');
    await user.click(screen.getByRole('radio', { name: 'Sơ đồ' }));
    await user.click(await screen.findByRole('treeitem', { name: /^2025/ }));
    await user.click(await screen.findByRole('treeitem', { name: /^Còn 132 mục/ }));
    expect(await screen.findByRole('treeitem', { name: /^Còn 112 mục/ })).toBeVisible();
  });
});

describe('Thùng rác', () => {
  it('chỉ dọn sạch sau khi tích xác nhận', async () => {
    const { user, openPage, service } = await renderApp();
    const empty = vi.spyOn(service, 'emptyTrash');
    await openPage('Thùng rác');
    await user.click(await screen.findByRole('button', { name: 'Dọn sạch thùng rác' }));
    const dialog = await screen.findByRole('dialog');
    const confirm = within(dialog).getByRole('button', { name: 'Xoá vĩnh viễn' });
    expect(confirm).toBeDisabled();
    await user.click(within(dialog).getByRole('checkbox', { name: 'Tôi hiểu không thể khôi phục' }));
    await user.click(confirm);
    expect(await screen.findByText('Thùng rác trống')).toBeVisible();
    expect(empty).toHaveBeenCalledOnce();
  });

  it('khôi phục mục đã chọn', async () => {
    const { user, openPage } = await renderApp();
    await openPage('Thùng rác');
    await user.click(await screen.findByRole('checkbox', { name: 'Chọn cai-dat-cu.zip' }));
    await user.click(screen.getByRole('button', { name: 'Khôi phục' }));
    await waitFor(() => { expect(screen.queryByText('cai-dat-cu.zip')).toBeNull(); });
  });
});

describe('Phiên đăng nhập', () => {
  it('hết hạn giữa chừng thì về màn hình đăng nhập kèm lý do', async () => {
    const { user, service } = await renderApp();
    vi.spyOn(service, 'listFiles').mockRejectedValue({ code: 'AuthExpired', detail: '' });
    await user.click(screen.getByRole('button', { name: 'File nặng' }));
    expect(await screen.findByText('Phiên đăng nhập đã hết hạn')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Đăng nhập với Google' }));
    expect(await screen.findByRole('heading', { name: 'Tổng quan' })).toBeVisible();
  });

  it('đổi theme trong menu tài khoản và nhớ lựa chọn', async () => {
    const { user } = await renderApp();
    await user.click(screen.getByRole('button', { name: /^Tài khoản/ }));
    await user.click(await screen.findByRole('menuitemradio', { name: 'Dracula' }));
    expect(document.documentElement).toHaveAttribute('data-theme', 'dracula');
    expect(localStorage.getItem('drive-manager.theme')).toBe('dracula');
  });
});
