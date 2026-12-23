import { QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { ThemeProvider } from '@/components/theme';
import { createQueryClient } from '@/lib/createQueryClient';
import type { DriveService } from '@/services/driveService';
import { DriveServiceContext } from '@/services/DriveServiceContext';
import { ToastProvider } from '@/ui/Toast';
import { TooltipProvider } from '@/ui/Tooltip';

export function AppProviders({ service, children }: { service: DriveService; children: ReactNode }) {
  const [client] = useState(createQueryClient);
  return (
    <DriveServiceContext value={service}>
      <QueryClientProvider client={client}>
        <ThemeProvider>
          <TooltipProvider>
            <ToastProvider>{children}</ToastProvider>
          </TooltipProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </DriveServiceContext>
  );
}
