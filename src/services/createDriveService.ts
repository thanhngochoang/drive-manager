import { isTauri } from '@tauri-apps/api/core';
import type { DriveService } from './driveService';
import { tauriDriveService } from './tauriDriveService';

/** Dữ liệu giả chỉ có trong bản phát triển mở bằng trình duyệt thường. */
export async function createDriveService(): Promise<DriveService> {
  if (import.meta.env.DEV && !isTauri()) {
    const { createMockDriveService } = await import('./mockDriveService');
    return createMockDriveService();
  }
  return tauriDriveService;
}
