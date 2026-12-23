import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '@/app/App';
import type { DriveService } from '@/services/driveService';
import { createMockDriveService } from '@/services/mockDriveService';

type MockOptions = Parameters<typeof createMockDriveService>[0] & {
  /** Theo dõi service trước khi app mở */
  onCreated?: (service: DriveService) => void;
};

/** Mở cả app với dữ liệu giả và chờ quét xong. */
export async function renderApp({ onCreated, ...options }: MockOptions = {}) {
  const service = createMockDriveService({ latency: 0, ...options });
  onCreated?.(service);
  const user = userEvent.setup();
  render(<App service={service} />);
  await screen.findByRole('heading', { name: 'Tổng quan' });
  const openPage = async (name: string) => {
    await user.click(screen.getByRole('button', { name }));
    await screen.findByRole('heading', { name });
  };
  return { service, user, openPage };
}
