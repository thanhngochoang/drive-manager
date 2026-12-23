import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

// Chạy song song với cargo thì máy chậm, 1 giây mặc định không đủ
configure({ asyncUtilTimeout: 4000 });

afterEach(() => {
  cleanup();
  localStorage.clear();
});

// jsdom không tính layout; cho danh sách ảo một khung nhìn để có hàng mà vẽ.
Object.defineProperties(Element.prototype, {
  clientHeight: { configurable: true, get: () => 800 },
  clientWidth: { configurable: true, get: () => 1000 },
});
Element.prototype.scrollIntoView = () => undefined;
Element.prototype.hasPointerCapture = () => false;
Element.prototype.setPointerCapture = () => undefined;
Element.prototype.releasePointerCapture = () => undefined;

vi.stubGlobal('ResizeObserver', class {
  observe() { /* không cần */ }
  unobserve() { /* không cần */ }
  disconnect() { /* không cần */ }
});
vi.stubGlobal('matchMedia', (query: string) => ({
  matches: false, media: query,
  addEventListener: () => undefined, removeEventListener: () => undefined,
}));

// jsdom không có trình phát video
HTMLMediaElement.prototype.load = () => undefined;
