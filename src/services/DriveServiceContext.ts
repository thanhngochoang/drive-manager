import { createContext, use } from 'react';
import type { DriveService } from './driveService';

export const DriveServiceContext = createContext<DriveService | null>(null);

export function useDriveService(): DriveService {
  const service = use(DriveServiceContext);
  if (service === null) throw new Error('useDriveService cần nằm trong DriveServiceContext');
  return service;
}
