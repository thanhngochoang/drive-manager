import { act, fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderApp } from '@/test/renderApp';
import type { Swipe } from '@/types/drive';

const WEDDING = 'video-cuoi.mp4';

describe('Quay lại', () => {
  const mouseButton = (button: number) => { fireEvent.mouseUp(document.body, { button }); };

  it('nút chuột lùi về đúng folder và bộ lọc trước đó', async () => {
    const { user, openPage } = await renderApp();
    await openPage('File nặng');
    await user.type(await screen.findByRole('searchbox', { name: 'Tìm theo tên' }), 'video');
    await openPage('Folder nặng');
    await user.click(await screen.findByRole('button', { name: 'Video' }));
    expect(await screen.findByRole('button', { name: 'Đám cưới' })).toBeVisible();

    mouseButton(3);
    expect(await screen.findByRole('button', { name: 'Công việc' })).toBeVisible();
    mouseButton(3);
    expect(await screen.findByRole('searchbox', { name: 'Tìm theo tên' })).toHaveValue('video');
    mouseButton(4);
    expect(await screen.findByRole('heading', { name: 'Folder nặng' })).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Quay lại' }));
    await user.keyboard('{Alt>}{ArrowLeft}{/Alt}');
    expect(await screen.findByRole('heading', { name: 'Tổng quan' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Quay lại' })).toBeDisabled();
  });

  it('vuốt touchpad hiện mũi tên, kéo hết mới lùi, trừ khi đang cuộn ngang nội dung', async () => {
    let send: (swipe: Swipe) => void = () => undefined;
    const { openPage } = await renderApp({
      onCreated: (created) => { created.onSwipe = (handler) => { send = handler; return () => undefined; }; },
    });
    const swipe = (direction: 'back' | 'forward', progress = 1) => {
      act(() => { send({ phase: 'move', direction, progress }); });
      const shown = screen.queryByTestId('swipe-indicator')?.style.transform;
      act(() => { send({ phase: 'end', direction, completed: progress === 1 }); });
      return shown;
    };
    // Trang đầu tiên không có gì để lùi nên không hiện mũi tên
    expect(swipe('back')).toBeUndefined();
    await openPage('File nặng');
    expect(swipe('back', 0.5)).toBe('translate(-50%, -50%)');
    expect(screen.getByRole('heading', { name: 'File nặng' })).toBeVisible();
    const clock = vi.spyOn(performance, 'now').mockReturnValue(50_000);
    const canvas = document.body.appendChild(document.createElement('div'));
    Object.defineProperties(canvas, { scrollWidth: { value: 900 }, clientWidth: { value: 300 } });
    canvas.scrollLeft = 40;
    fireEvent.scroll(canvas);
    expect(swipe('back')).toBe('translate(-100%, -50%)');
    expect(screen.getByRole('heading', { name: 'File nặng' })).toBeVisible();

    // Đã về mép trái, phần nảy thêm không tính là cuộn
    canvas.scrollLeft = 0;
    fireEvent.scroll(canvas);
    clock.mockReturnValue(52_000);
    canvas.scrollLeft = -20;
    fireEvent.scroll(canvas);
    expect(swipe('back')).toMatch(/^translate\(-?0%/);
    expect(await screen.findByRole('heading', { name: 'Tổng quan' })).toBeVisible();
    clock.mockRestore();
    canvas.remove();
  });

  it('không đổi trang khi hộp thoại đang mở', async () => {
    const { user, openPage } = await renderApp();
    await openPage('File nặng');
    await user.click(await screen.findByRole('button', { name: WEDDING }));
    await screen.findByRole('dialog');
    mouseButton(3);
    expect(screen.getByRole('dialog')).toBeVisible();
    expect(screen.getByRole('heading', { name: 'File nặng', hidden: true })).toBeInTheDocument();
  });
});
